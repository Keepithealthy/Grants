-- Who sees which project. The owner sees every one; anyone else only those granted here. A project a person cannot
-- see answers exactly like one that does not exist, so its code cannot be guessed.

create table grants.member_project (
  member_id   uuid not null references grants.member(id) on delete cascade,
  project_id  uuid not null references grants.project(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (member_id, project_id)
);
alter table grants.member_project enable row level security;
create index member_project_by_project on grants.member_project (project_id);
comment on table grants.member_project is
  'Projects granted to members. Rows are added by the owner; the owner needs none.';

-- Sign-in compares addresses without regard to case; two rows for one person would lock them out.
create unique index member_email_once on grants.member (lower(email));

-- The caller's row on the allowlist. The first call of an allowlisted e-mail binds the row to the account; so does the
-- first call after the owner deleted that account and set it up again.
create or replace function private.current_member()
returns grants.member
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_email  text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_member grants.member;
begin
  if v_uid is null then
    return null;
  end if;

  select * into v_member from grants.member m where m.auth_id = v_uid;
  if found then
    return v_member;
  end if;

  update grants.member m
     set auth_id = v_uid
   where (m.auth_id is null or not exists (select 1 from auth.users u where u.id = m.auth_id))
     and lower(m.email) = v_email
  returning * into v_member;
  if not found then
    -- another call of the same person, a moment earlier, may have bound it
    select * into v_member from grants.member m where m.auth_id = v_uid;
  end if;

  return v_member;
end;
$$;

create function private.sees_project(p_member grants.member, p_project uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_member.role = 'owner'
      or exists (select 1 from grants.member_project a
                 where a.member_id = p_member.id and a.project_id = p_project)
$$;
revoke all on function private.sees_project(grants.member, uuid) from public;

-- The first statement of every api function that takes a project.
create function private.require_project(p_project text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member  grants.member;
  v_project uuid;
begin
  v_member := private.require_member();

  select p.id into v_project
  from grants.project p
  where p.code = p_project and private.sees_project(v_member, p.id);
  if v_project is null then
    raise exception 'unknown_project';
  end if;
  return v_project;
end;
$$;
revoke all on function private.require_project(text) from public;

drop function api.me();
create function api.me()
returns table (id uuid, email text, name text, role text, projects text[])
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member grants.member;
begin
  v_member := private.require_member();
  return query
  select v_member.id, v_member.email, v_member.name, v_member.role,
    coalesce((
      select array_agg(p.code order by p.position, p.code)
      from grants.project p
      where private.sees_project(v_member, p.id)
    ), array[]::text[]);
end;
$$;

-- Everyone who can lead work in a project: whoever can see it.
create function api.people(p_project text)
returns table (id uuid, name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
begin
  v_project := private.require_project(p_project);
  return query
  select m.id, m.name
  from grants.member m
  where private.sees_project(m, v_project)
  order by m.name, m.id;
end;
$$;

drop function api.items(text);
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
  related_key text, steps jsonb, links jsonb,
  state text, start_by date, effort_days numeric, value_score smallint,
  previous_deadline_on date, new_edition boolean, question text, owner_id uuid,
  decided_at timestamptz, decided_by_name text, past_applications jsonb, former_key text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
  v_today   date := private.today();
begin
  v_project := private.require_project(p_project);

  return query
  select
    i.legacy_key, i.item_type, i.title,
    o.operator, coalesce(o.kind, i.kind), coalesce(o.scope, i.scope),
    o.country_text, o.call_state,
    o.opens_on,
    w.deadline_on,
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
    coalesce(lead.name, i.seed_owner),
    i.owner_before, i.note, i.folder_url, i.reason, private.submitted_on(i),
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
    ), '[]'::jsonb),
    w.state,
    -- first come, first served: the work has to be ready when the call opens
    private.start_by(case when o.deadline_note like 'Decyduje kolejność zgłoszeń%' and o.opens_on >= v_today
                          then o.opens_on else w.deadline_on end, o.effort_days),
    o.effort_days, i.value_score, o.previous_deadline_on,
    coalesce(w.state = 'zakonczone'
             and private.reopened(o, private.decided_since(i), v_today), false),
    i.question, i.owner_id, i.decided_at, decider.name,
    coalesce((
      select jsonb_agg(jsonb_build_object(
                         'key', a.legacy_key, 'title', a.title, 'edition', a.edition,
                         'submitted_on', a.submitted_on, 'status', a.status)
                       order by a.submitted_on desc nulls last, a.legacy_key desc)
      from (
        select a.legacy_key, a.title, a.edition, private.submitted_on(a) as submitted_on,
               coalesce(a.status, a.seed_status) as status
        from grants.item a
        where a.related_item_id = i.id and a.item_type = 'zgloszenie' and a.deleted_at is null
        union all
        -- filed in the app, finished, and assessed or taken again since
        select i.legacy_key, i.title, null, (c.before->>'submitted_on')::date, c.from_status
        from (select h.*, lead(h.kind) over (order by h.id) as next_kind
              from grants.status_change h where h.item_id = i.id) c
        where i.item_type = 'program' and c.kind = 'decyzja' and c.from_status in ('przyznane', 'odrzucone')
          and c.to_status in ('decyzja', 'przygotowanie') and c.next_kind is distinct from 'cofniecie'
      ) a
    ), '[]'::jsonb),
    i.former_key
  from grants.item i
  left join grants.opportunity o on o.id = i.opportunity_id
  left join grants.item r on r.id = i.related_item_id
  left join grants.member lead on lead.id = i.owner_id
  left join grants.member decider on decider.id = i.decided_by
  cross join lateral (
    select coalesce(i.due_on, o.deadline_on, i.seed_due_on) as deadline_on,
           private.item_state(i, o, v_today) as state
  ) w
  where i.project_id = v_project
    and i.deleted_at is null
  order by i.sort_score desc nulls last, i.legacy_key;
end;
$$;

create or replace function api.resources(p_project text)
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
  v_project := private.require_project(p_project);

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

-- Only a row somebody typed in can be removed: an imported row would come back with the next import. A programme
-- somebody has decided on is the owner's to remove: otherwise a taken one could be made to disappear.
create or replace function api.remove_item(p_project text, p_key text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
  v_own     boolean;
  v_decided boolean;
  v_changed integer;
begin
  v_project := private.require_project(p_project);

  select i.added_by_hand,
         i.item_type = 'program' and i.decided_at is not null
    into v_own, v_decided
  from grants.item i
  where i.project_id = v_project and i.legacy_key = p_key and i.deleted_at is null
  for update;

  if v_own is null then
    raise exception 'unknown_item';
  end if;
  if not v_own then
    raise exception 'not_your_row';
  end if;
  if v_decided and (private.require_member()).role <> 'owner' then
    raise exception 'not_an_owner' using errcode = '42501';
  end if;

  update grants.item i
     set deleted_at = now(), changed_at = now()
   where i.project_id = v_project and i.legacy_key = p_key and i.deleted_at is null;

  get diagnostics v_changed = row_count;
  return v_changed;
end;
$$;

create function api.add_opinion(p_project text, p_key text, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
  v_item    uuid;
  v_body    text := btrim(coalesce(p_body, ''), E' \t\r\n');
begin
  v_project := private.require_project(p_project);

  if v_body = '' or length(v_body) > 2000 then
    raise exception 'bad_value';
  end if;

  select i.id into v_item
  from grants.item i
  where i.project_id = v_project and i.legacy_key = p_key and i.deleted_at is null;
  if v_item is null then
    raise exception 'unknown_item';
  end if;

  insert into grants.opinion (item_id, author_id, body)
  values (v_item, (private.require_member()).id, v_body);
end;
$$;

drop function api.history(text, text);
create function api.history(p_project text, p_key text)
returns table (at timestamptz, kind text, author text, from_status text, to_status text, body text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
  v_item    uuid;
begin
  v_project := private.require_project(p_project);

  select i.id into v_item
  from grants.item i
  where i.project_id = v_project and i.legacy_key = p_key;
  if v_item is null then
    raise exception 'unknown_item';
  end if;

  return query
  select h.at, h.kind, h.author, h.from_status, h.to_status, h.body
  from (
    select c.changed_at as at, c.kind, m.name as author, c.from_status, c.to_status, c.detail as body, c.id
    from grants.status_change c
    left join grants.member m on m.id = c.changed_by
    where c.item_id = v_item
    union all
    select p.created_at, p.kind, case when p.author_id is null then 'Claude' else m.name end, null, null, p.body, p.id
    from grants.opinion p
    left join grants.member m on m.id = p.author_id
    where p.item_id = v_item
  ) h
  order by h.at desc, h.id desc;
end;
$$;

revoke all on all functions in schema api from public, anon;
grant execute on function
  api.me(),
  api.people(text),
  api.items(text),
  api.add_opinion(text, text, text),
  api.history(text, text)
to authenticated;
