-- Deciding. api.decide is the only way a status changes; api.save keeps the fields that are not a decision.

-- The rules of docs/SPEC.md section 3 in one place: null when the move is allowed, otherwise the error to raise.
create function private.decision_problem(
  p_item_type text, p_state text, p_to text, p_is_owner boolean, p_new_edition boolean)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_item_type = 'zadanie' then 'bad_value'
    -- stages: only for what the owner has taken, or a past application
    when p_to in ('zlozone', 'przyznane', 'odrzucone') then
      case when p_state in ('w_toku', 'zakonczone') then null else 'bad_value' end
    when p_to = 'przygotowanie' then
      case when p_is_owner then null else 'not_an_owner' end
    when p_item_type = 'zgloszenie' then 'bad_value'
    -- back to the queue: a taken programme is the owner's to change, a finished one is anyone's once it reopens
    when p_to = 'decyzja' and p_state = 'w_toku' then
      case when p_is_owner then null else 'not_an_owner' end
    when p_to = 'decyzja' and p_state = 'zakonczone' then
      case when p_is_owner or p_new_edition then null else 'not_an_owner' end
    when p_state in ('w_toku', 'zakonczone') then 'bad_value'
  end
$$;

-- Moves rows to p_to, or undoes the caller's own last decision ('cofnij'). All rows move or none does.
-- p_seen maps each key to the state the caller had on screen; if a row has moved on since, nothing is written.
create function api.decide(
  p_project text, p_keys text[], p_to text, p_seen jsonb,
  p_reason text default null, p_question text default null, p_person uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project  uuid;
  v_member   grants.member;
  v_today    date := private.today();
  v_keys     text[];
  v_reason   text := btrim(coalesce(p_reason, ''), E' \t\r\n');
  v_question text := btrim(coalesce(p_question, ''), E' \t\r\n');
  v_person   grants.member;
  v_stale    text;
  v_problem  text;
  v_count    integer;
begin
  v_project := private.require_project(p_project);
  v_member  := private.require_member();

  if p_to is null
     or p_to not in ('decyzja', 'zgoda', 'przygotowanie', 'zlozone', 'przyznane', 'odrzucone', 'obserwuje',
                     'wyjasnic', 'odpuszczone', 'nie', 'cofnij')
     or (p_to <> 'cofnij' and coalesce(jsonb_typeof(p_seen), '') <> 'object')
     or (p_to = 'nie' and length(v_reason) not between 1 and 300)
     or (p_to = 'wyjasnic' and length(v_question) not between 1 and 1000) then
    raise exception 'bad_value';
  end if;
  if p_person is not null then
    select m.* into v_person from grants.member m where m.id = p_person and private.sees_project(m, v_project);
    if v_person.id is null then
      raise exception 'bad_value';
    end if;
  end if;

  select array_agg(distinct k) into v_keys from unnest(p_keys) k;

  -- Two people deciding at once queue up here; the second then sees what the first one did.
  perform 1
  from grants.item i
  where i.project_id = v_project and i.legacy_key = any (v_keys) and i.deleted_at is null
  order by i.id
  for update;
  get diagnostics v_count = row_count;
  if v_count = 0 or v_count <> cardinality(v_keys) then
    raise exception 'unknown_item';
  end if;

  if p_to = 'cofnij' then
    select string_agg(i.legacy_key, ', ' order by i.legacy_key) into v_stale
    from grants.item i
    left join lateral (
      select c.kind, c.changed_by, c.changed_at, c.before
      from grants.status_change c where c.item_id = i.id order by c.id desc limit 1
    ) last on true
    where i.project_id = v_project and i.legacy_key = any (v_keys)
      and (last.kind = 'decyzja' and last.changed_by = v_member.id and last.before is not null
           and last.changed_at > now() - interval '15 minutes') is not true;
    if v_stale is not null then
      raise exception 'changed_meanwhile: %', v_stale;
    end if;

    with last as (
      select distinct on (c.item_id) c.item_id, c.before
      from grants.status_change c
      join grants.item i on i.id = c.item_id
      where i.project_id = v_project and i.legacy_key = any (v_keys)
      order by c.item_id, c.id desc
    ), undone as (
      update grants.item i set
        status       = last.before->>'status',
        reason       = last.before->>'reason',
        question     = last.before->>'question',
        owner_id     = (last.before->>'owner_id')::uuid,
        submitted_on = (last.before->>'submitted_on')::date,
        decided_at   = (last.before->>'decided_at')::timestamptz,
        decided_by   = (last.before->>'decided_by')::uuid,
        changed_at   = now()
      from last, grants.item was
      where i.id = last.item_id and was.id = i.id
      returning i.id, coalesce(was.status, was.seed_status) as from_status, coalesce(i.status, i.seed_status) as to_status
    )
    insert into grants.status_change (item_id, kind, from_status, to_status, changed_by)
    select u.id, 'cofniecie', u.from_status, u.to_status, v_member.id from undone u;
    return v_count;
  end if;

  select
    string_agg(w.legacy_key, ', ' order by w.legacy_key)
      filter (where w.item_type <> 'zadanie' and w.state is distinct from (p_seen->>w.legacy_key)),
    -- both are possible in one bulk change; a missing right is the more useful thing to say
    max(w.problem)
  into v_stale, v_problem
  from (
    select i.legacy_key, i.item_type, s.state,
      private.decision_problem(i.item_type, s.state, p_to, v_member.role = 'owner',
        private.reopened(o, coalesce(i.decided_at, i.imported_at), v_today)) as problem
    from grants.item i
    left join grants.opportunity o on o.id = i.opportunity_id
    cross join lateral (select private.item_state(i, o, v_today) as state) s
    where i.project_id = v_project and i.legacy_key = any (v_keys)
  ) w;
  if v_stale is not null then
    raise exception 'changed_meanwhile: %', v_stale;
  end if;
  if v_problem = 'not_an_owner' then
    raise exception 'not_an_owner' using errcode = '42501';
  elsif v_problem is not null then
    raise exception '%', v_problem;
  end if;
  if p_to = 'przygotowanie' and v_person.id is null and exists (
    select 1 from grants.item i
    where i.project_id = v_project and i.legacy_key = any (v_keys)
      and i.item_type = 'program' and i.owner_id is null
  ) then
    raise exception 'bad_value';
  end if;

  with decided as (
    update grants.item i set
      status       = p_to,
      reason       = case when p_to = 'nie' then v_reason end,
      question     = case when p_to = 'wyjasnic' then v_question end,
      owner_id     = case when p_to = 'przygotowanie' then coalesce(v_person.id, i.owner_id)
                          when p_to = 'decyzja'       then null
                          else i.owner_id end,
      submitted_on = case when p_to in ('przyznane', 'odrzucone') then i.submitted_on
                          when p_to = 'zlozone' then
                            coalesce(i.submitted_on, case when i.seed_submitted_on is null then v_today end) end,
      decided_at   = now(),
      decided_by   = v_member.id,
      changed_at   = now()
    from grants.item was
    where i.project_id = v_project and i.legacy_key = any (v_keys) and was.id = i.id
    returning i.id, i.owner_id, coalesce(was.status, was.seed_status) as from_status,
      jsonb_build_object(
        'status', was.status, 'reason', was.reason, 'question', was.question, 'owner_id', was.owner_id,
        'submitted_on', was.submitted_on, 'decided_at', was.decided_at, 'decided_by', was.decided_by) as before
  )
  insert into grants.status_change (item_id, from_status, to_status, detail, before, changed_by)
  select d.id, d.from_status, p_to,
    case p_to when 'nie'           then v_reason
              when 'wyjasnic'      then v_question
              when 'przygotowanie' then (select m.name from grants.member m where m.id = d.owner_id) end,
    d.before, v_member.id
  from decided d;
  return v_count;
end;
$$;

-- Applies one patch to one or more rows. Only person-owned columns can be named; the import's columns are not
-- reachable from here at all, because each one below is written out by hand. Nor is anything that belongs to a
-- decision (api.decide) or, later, to Plane.
create or replace function api.save(p_project text, p_keys text[], p_patch jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
  v_allowed text[] := array[
    'owner','priority','working_deadline','note','folder_url','submitted_on','pinned','reviewed_at',
    'handed_over_at','handover_text'];
  v_bad     text[];
  v_owner   uuid;
  v_changed integer;
begin
  v_project := private.require_project(p_project);

  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'bad_value';
  end if;

  select array_agg(k) into v_bad
  from jsonb_object_keys(p_patch) k
  where k <> all (v_allowed);
  if v_bad is not null then
    raise exception 'unknown_field: %', array_to_string(v_bad, ', ');
  end if;

  begin
    if nullif(p_patch->>'owner', '') is not null then
      select m.id into v_owner
      from grants.member m
      where m.id = (p_patch->>'owner')::uuid and private.sees_project(m, v_project);
      if v_owner is null then
        raise exception 'bad_value';
      end if;
    end if;

    update grants.item i set
      owner_id         = case when p_patch ? 'owner'            then v_owner                                          else i.owner_id end,
      priority         = case when p_patch ? 'priority'         then nullif(p_patch->>'priority', '')                 else i.priority end,
      working_deadline = case when p_patch ? 'working_deadline' then nullif(p_patch->>'working_deadline', '')::date   else i.working_deadline end,
      note             = case when p_patch ? 'note'             then nullif(p_patch->>'note', '')                     else i.note end,
      folder_url       = case when p_patch ? 'folder_url'       then nullif(p_patch->>'folder_url', '')               else i.folder_url end,
      submitted_on     = case when p_patch ? 'submitted_on'     then nullif(p_patch->>'submitted_on', '')::date       else i.submitted_on end,
      pinned           = case when p_patch ? 'pinned'           then coalesce((p_patch->>'pinned')::boolean, false)   else i.pinned end,
      reviewed_at      = case when p_patch ? 'reviewed_at'      then nullif(p_patch->>'reviewed_at', '')::timestamptz else i.reviewed_at end,
      handed_over_at   = case when p_patch ? 'handed_over_at'   then nullif(p_patch->>'handed_over_at','')::timestamptz else i.handed_over_at end,
      handover_text    = case when p_patch ? 'handover_text'    then nullif(p_patch->>'handover_text', '')            else i.handover_text end,
      changed_at       = now()
    where i.project_id = v_project
      and i.legacy_key = any (p_keys)
      and i.deleted_at is null;
  exception
    when check_violation or invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
      raise exception 'bad_value';
  end;

  get diagnostics v_changed = row_count;
  if v_changed = 0 then
    raise exception 'unknown_item';
  end if;
  return v_changed;
end;
$$;

revoke all on function private.decision_problem(text, text, text, boolean, boolean) from public;
revoke all on all functions in schema api from public, anon;
grant execute on function api.decide(text, text[], text, jsonb, text, text, uuid) to authenticated;
