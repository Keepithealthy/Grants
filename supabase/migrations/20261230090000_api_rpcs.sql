-- The api schema: the only schema the Data API exposes, and it holds nothing but functions.
-- Every function is security definer, runs with an empty search_path and starts with private.require_member().
-- See docs/CONTRACT.md.

create function api.me()
returns table (id uuid, email text, name text, role text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member grants.member;
begin
  v_member := private.require_member();
  return query select v_member.id, v_member.email, v_member.name, v_member.role;
end;
$$;

create function api.items(p_project text)
returns table (
  key text, item_type text, title text,
  operator text, kind text, scope text, country text, call_state text,
  opens_on date, deadline_on date, deadline_note text,
  value_text text, contribution_text text, state_aid_text text, eligibility text,
  trl_text text, consortium_text text, obligations_text text, missing_info text,
  url text, doc_url text, verification text, checked_on date,
  applies_to text, sort_score numeric, fit smallint, effort smallint, chance smallint, assessment text,
  why text, blocker text, application_note text,
  status text, priority text, working_deadline date, next_step text, next_step_due date,
  owner text, owner_before text, note text, folder_url text, reason text, submitted_on date,
  pinned boolean, reviewed_at timestamptz, handed_over_at timestamptz, handover_text text,
  added_by_hand boolean, changed_at timestamptz,
  related_key text, steps jsonb, links jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
begin
  perform private.require_member();

  select p.id into v_project from grants.project p where p.code = p_project;
  if v_project is null then
    raise exception 'unknown_project';
  end if;

  return query
  select
    i.legacy_key, i.item_type, i.title,
    o.operator, coalesce(o.kind, i.kind), coalesce(o.scope, i.scope),
    o.country_text, o.call_state,
    o.opens_on,
    coalesce(i.due_on, o.deadline_on, i.seed_due_on),
    o.deadline_note,
    o.value_text, o.contribution_text, o.state_aid_text, o.eligibility,
    o.trl_text, o.consortium_text, o.obligations_text, coalesce(o.missing_info, i.missing_info),
    coalesce(o.url, i.url), o.doc_url,
    coalesce(o.verification, i.verification), coalesce(o.checked_on, i.checked_on),
    i.applies_to, i.sort_score, i.fit, i.effort, i.chance, i.assessment,
    i.why, i.blocker, i.application_note,
    coalesce(i.status, i.seed_status),
    coalesce(i.priority, i.seed_priority),
    i.working_deadline,
    coalesce(i.next_step, i.seed_next_step),
    coalesce(i.next_step_due, i.seed_next_step_due),
    coalesce(i.owner, i.seed_owner),
    i.owner_before, i.note, i.folder_url, i.reason, i.submitted_on,
    i.pinned, i.reviewed_at, i.handed_over_at, i.handover_text,
    i.added_by_hand, i.changed_at,
    r.legacy_key,
    jsonb_build_object(
      'regulamin', i.step_regulamin, 'warunki', i.step_warunki, 'budzet', i.step_budzet,
      'dokumenty', i.step_dokumenty, 'wniosek', i.step_wniosek, 'kontrola', i.step_kontrola,
      'wyslany', i.step_wyslany),
    coalesce((
      select jsonb_agg(jsonb_build_object('key', t.legacy_key, 'type', l.link_type, 'note', l.note)
                       order by t.legacy_key)
      from grants.item_link l
      join grants.item t on t.id = l.to_item_id
      where l.from_item_id = i.id
    ), '[]'::jsonb)
  from grants.item i
  left join grants.opportunity o on o.id = i.opportunity_id
  left join grants.item r on r.id = i.related_item_id
  where i.project_id = v_project
    and i.deleted_at is null
  order by i.sort_score desc nulls last, i.legacy_key;
end;
$$;

create function api.resources(p_project text)
returns table (
  key text, resource_group text, name text, type_text text, country text,
  description text, state_note text, url text, verification text, checked_on date,
  purpose text, usefulness smallint, opportunity_keys text[]
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
begin
  perform private.require_member();

  select p.id into v_project from grants.project p where p.code = p_project;
  if v_project is null then
    raise exception 'unknown_project';
  end if;

  return query
  select
    r.res_no, r.resource_group, r.name, r.type_text, r.country_text,
    r.description, r.state_note, r.url, r.verification, r.checked_on,
    pr.purpose, pr.usefulness,
    coalesce((
      select array_agg(i.legacy_key order by i.legacy_key)
      from grants.resource_opportunity ro
      join grants.item i on i.opportunity_id = ro.opportunity_id and i.project_id = ro.project_id
      where ro.project_id = v_project and ro.resource_id = r.id
    ), array[]::text[])
  from grants.project_resource pr
  join grants.resource r on r.id = pr.resource_id
  where pr.project_id = v_project
  order by pr.usefulness desc nulls last, r.name;
end;
$$;

-- Applies one patch to one or more rows. Only person-owned columns can be named; the import's columns are
-- not reachable from here at all, because each one below is written out by hand.
create function api.save(p_project text, p_keys text[], p_patch jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member  grants.member;
  v_project uuid;
  v_allowed text[] := array[
    'status','priority','due_on','working_deadline','next_step','next_step_due','owner','owner_before',
    'note','folder_url','reason','submitted_on','pinned','reviewed_at','handed_over_at','handover_text',
    'step_regulamin','step_warunki','step_budzet','step_dokumenty','step_wniosek','step_kontrola','step_wyslany'];
  v_bad     text[];
  v_before  jsonb;
  v_changed integer;
begin
  v_member := private.require_member();

  select p.id into v_project from grants.project p where p.code = p_project;
  if v_project is null then
    raise exception 'unknown_project';
  end if;

  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'bad_value';
  end if;

  select array_agg(k) into v_bad
  from jsonb_object_keys(p_patch) k
  where k <> all (v_allowed);
  if v_bad is not null then
    raise exception 'unknown_field: %', array_to_string(v_bad, ', ');
  end if;

  if p_keys is null or cardinality(p_keys) = 0 then
    raise exception 'unknown_item';
  end if;

  -- statuses before the write, so only real changes reach the history
  select jsonb_object_agg(i.legacy_key, to_jsonb(coalesce(i.status, i.seed_status)))
    into v_before
  from grants.item i
  where i.project_id = v_project and i.legacy_key = any (p_keys) and i.deleted_at is null;

  if v_before is null then
    raise exception 'unknown_item';
  end if;

  begin
    update grants.item i set
      status           = case when p_patch ? 'status'           then nullif(p_patch->>'status', '')                   else i.status end,
      priority         = case when p_patch ? 'priority'         then nullif(p_patch->>'priority', '')                 else i.priority end,
      due_on           = case when p_patch ? 'due_on'           then nullif(p_patch->>'due_on', '')::date             else i.due_on end,
      working_deadline = case when p_patch ? 'working_deadline' then nullif(p_patch->>'working_deadline', '')::date   else i.working_deadline end,
      next_step        = case when p_patch ? 'next_step'        then nullif(p_patch->>'next_step', '')                else i.next_step end,
      next_step_due    = case when p_patch ? 'next_step_due'    then nullif(p_patch->>'next_step_due', '')::date      else i.next_step_due end,
      owner            = case when p_patch ? 'owner'            then nullif(p_patch->>'owner', '')                    else i.owner end,
      owner_before     = case when p_patch ? 'owner_before'     then nullif(p_patch->>'owner_before', '')             else i.owner_before end,
      note             = case when p_patch ? 'note'             then nullif(p_patch->>'note', '')                     else i.note end,
      folder_url       = case when p_patch ? 'folder_url'       then nullif(p_patch->>'folder_url', '')               else i.folder_url end,
      reason           = case when p_patch ? 'reason'           then nullif(p_patch->>'reason', '')                   else i.reason end,
      submitted_on     = case when p_patch ? 'submitted_on'     then nullif(p_patch->>'submitted_on', '')::date       else i.submitted_on end,
      pinned           = case when p_patch ? 'pinned'           then coalesce((p_patch->>'pinned')::boolean, false)   else i.pinned end,
      reviewed_at      = case when p_patch ? 'reviewed_at'      then nullif(p_patch->>'reviewed_at', '')::timestamptz else i.reviewed_at end,
      handed_over_at   = case when p_patch ? 'handed_over_at'   then nullif(p_patch->>'handed_over_at','')::timestamptz else i.handed_over_at end,
      handover_text    = case when p_patch ? 'handover_text'    then nullif(p_patch->>'handover_text', '')            else i.handover_text end,
      step_regulamin   = case when p_patch ? 'step_regulamin'   then coalesce((p_patch->>'step_regulamin')::boolean, false) else i.step_regulamin end,
      step_warunki     = case when p_patch ? 'step_warunki'     then coalesce((p_patch->>'step_warunki')::boolean, false)   else i.step_warunki end,
      step_budzet      = case when p_patch ? 'step_budzet'      then coalesce((p_patch->>'step_budzet')::boolean, false)    else i.step_budzet end,
      step_dokumenty   = case when p_patch ? 'step_dokumenty'   then coalesce((p_patch->>'step_dokumenty')::boolean, false) else i.step_dokumenty end,
      step_wniosek     = case when p_patch ? 'step_wniosek'     then coalesce((p_patch->>'step_wniosek')::boolean, false)   else i.step_wniosek end,
      step_kontrola    = case when p_patch ? 'step_kontrola'    then coalesce((p_patch->>'step_kontrola')::boolean, false)  else i.step_kontrola end,
      step_wyslany     = case when p_patch ? 'step_wyslany'     then coalesce((p_patch->>'step_wyslany')::boolean, false)   else i.step_wyslany end,
      changed_at       = now()
    where i.project_id = v_project
      and i.legacy_key = any (p_keys)
      and i.deleted_at is null;
  exception
    when check_violation or invalid_text_representation or datetime_field_overflow then
      raise exception 'bad_value';
  end;

  get diagnostics v_changed = row_count;

  if p_patch ? 'status' then
    insert into grants.status_change (item_id, from_status, to_status, changed_by)
    select i.id, v_before->>i.legacy_key, coalesce(i.status, i.seed_status), v_member.id
    from grants.item i
    where i.project_id = v_project
      and i.legacy_key = any (p_keys)
      and i.deleted_at is null
      and coalesce(i.status, i.seed_status) is distinct from (v_before->>i.legacy_key);
  end if;

  return v_changed;
end;
$$;

create function api.add_item(p_project text, p_title text, p_item_type text, p_related_key text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
  v_related uuid;
  v_key     text;
begin
  perform private.require_member();

  select p.id into v_project from grants.project p where p.code = p_project;
  if v_project is null then
    raise exception 'unknown_project';
  end if;

  if p_item_type not in ('zadanie', 'zgloszenie') then
    raise exception 'bad_value';
  end if;
  if coalesce(btrim(p_title), '') = '' then
    raise exception 'bad_value';
  end if;

  if p_related_key is not null then
    select i.id into v_related
    from grants.item i
    where i.project_id = v_project and i.legacy_key = p_related_key and i.deleted_at is null;
    if v_related is null then
      raise exception 'unknown_item';
    end if;
  end if;

  select 'OWN-' || lpad((count(*) + 1)::text, 4, '0') into v_key
  from grants.item i
  where i.project_id = v_project and i.legacy_key like 'OWN-%';

  insert into grants.item (project_id, item_type, legacy_key, title, related_item_id, added_by_hand,
                           status, changed_at)
  values (v_project, p_item_type, v_key, btrim(p_title), v_related, true,
          case when p_item_type = 'zadanie' then 'otwarte' else 'przygotowanie' end, now());

  return v_key;
end;
$$;

-- Only a row somebody typed in can be removed: an imported row would come back with the next import.
create function api.remove_item(p_project text, p_key text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
  v_own     boolean;
  v_changed integer;
begin
  perform private.require_member();

  select p.id into v_project from grants.project p where p.code = p_project;
  if v_project is null then
    raise exception 'unknown_project';
  end if;

  select i.added_by_hand into v_own
  from grants.item i
  where i.project_id = v_project and i.legacy_key = p_key and i.deleted_at is null;

  if v_own is null then
    raise exception 'unknown_item';
  end if;
  if not v_own then
    raise exception 'not_your_row';
  end if;

  update grants.item i
     set deleted_at = now(), changed_at = now()
   where i.project_id = v_project and i.legacy_key = p_key and i.deleted_at is null;

  get diagnostics v_changed = row_count;
  return v_changed;
end;
$$;

create function api.history(p_project text, p_key text)
returns table (changed_at timestamptz, from_status text, to_status text, changed_by_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
  v_item    uuid;
begin
  perform private.require_member();

  select p.id into v_project from grants.project p where p.code = p_project;
  if v_project is null then
    raise exception 'unknown_project';
  end if;

  select i.id into v_item
  from grants.item i
  where i.project_id = v_project and i.legacy_key = p_key;
  if v_item is null then
    raise exception 'unknown_item';
  end if;

  return query
  select c.changed_at, c.from_status, c.to_status, m.name
  from grants.status_change c
  left join grants.member m on m.id = c.changed_by
  where c.item_id = v_item
  order by c.changed_at desc;
end;
$$;

-- Nothing in api is reachable without a signed-in, allowlisted account.
revoke all on all functions in schema api from public, anon;
grant execute on function
  api.me(),
  api.items(text),
  api.resources(text),
  api.save(text, text[], jsonb),
  api.add_item(text, text, text, text),
  api.remove_item(text, text),
  api.history(text, text)
to authenticated;
