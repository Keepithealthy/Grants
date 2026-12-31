-- The owner runs the list of people from the app: who sees which project, who is invited, and the link that lets them in.

-- The day a person last opened the app; only api.me writes it.
alter table grants.member add column seen_on date;

-- A link for somebody who has no password yet or has forgotten it. It works once, for a week, and a person has one at a
-- time: a new one replaces the old. The owner sees the link when it is made; only its fingerprint is kept.
create table grants.invitation (
  member_id   uuid primary key references grants.member(id) on delete cascade,
  token_hash  bytea not null unique,
  last_day    date not null
);
alter table grants.invitation enable row level security;
comment on table grants.invitation is
  'Links that let a person set a password. Made by the owner in the app, removed by the Edge Function "start" when used.';

-- As before, the first call of a person on the list binds their row to the account they came with, by its address. Now an
-- unused link stands in the way: somebody else may have made an account under that address, and only whoever has used the
-- link is the person it was sent to.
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
     and not exists (select 1 from grants.invitation i where i.member_id = m.id)
     and lower(m.email) = v_email
  returning * into v_member;
  if not found then
    -- another call of the same person, a moment earlier, may have bound it
    select * into v_member from grants.member m where m.auth_id = v_uid;
  end if;

  return v_member;
end;
$$;

create function private.projects_of(p_member grants.member)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(p.code order by p.position, p.code), '{}')
  from grants.project p
  where private.sees_project(p_member, p.id)
$$;

create or replace function api.me()
returns table (id uuid, email text, name text, role text, projects text[])
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member grants.member;
begin
  v_member := private.require_member();
  update grants.member m
     set seen_on = private.today()
   where m.id = v_member.id and m.seen_on is distinct from private.today();
  return query select v_member.id, v_member.email, v_member.name, v_member.role, private.projects_of(v_member);
end;
$$;

-- Everyone on the list. `link_until` is the last day of a link that still works. `leads_unseen` counts the programmes in
-- progress a person leads in a project they do not see: whoever loses access keeps their name on them, and the owner has to
-- know that nobody is looking after these any more.
create function api.access()
returns table (
  id uuid, name text, email text, role text, projects text[], seen_on date, link_until date, leads_unseen integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_owner();
  return query
  select m.id, m.name, m.email, m.role, private.projects_of(m), m.seen_on, i.last_day,
         (select count(*)::integer
          from grants.item w
          left join grants.opportunity o on o.id = w.opportunity_id
          where w.owner_id = m.id and w.deleted_at is null and not private.sees_project(m, w.project_id)
            and private.item_state(w, o, private.today()) = 'w_toku')
  from grants.member m
  left join grants.invitation i on i.member_id = m.id and i.last_day >= private.today()
  order by m.role = 'owner' desc, m.name, m.id;
end;
$$;

-- Gives a person one project or takes it away. Returns their row of the list as it is from now on.
create function api.set_access(p_member uuid, p_project text, p_on boolean)
returns table (
  id uuid, name text, email text, role text, projects text[], seen_on date, link_until date, leads_unseen integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
begin
  perform private.require_owner();
  v_project := private.require_project(p_project);
  if p_on is null or not exists (select 1 from grants.member m where m.id = p_member and m.role = 'member') then
    raise exception 'bad_value';
  end if;

  if p_on then
    insert into grants.member_project (member_id, project_id) values (p_member, v_project) on conflict do nothing;
  else
    delete from grants.member_project a where a.member_id = p_member and a.project_id = v_project;
  end if;

  return query select a.* from api.access() a where a.id = p_member;
end;
$$;

create function private.new_link(p_member uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := encode(extensions.gen_random_bytes(16), 'hex');
begin
  insert into grants.invitation (member_id, token_hash, last_day)
  values (p_member, sha256(convert_to(v_token, 'UTF8')), private.today() + 7)
  on conflict (member_id) do update set token_hash = excluded.token_hash, last_day = excluded.last_day;
  return v_token;
end;
$$;

-- Puts a person on the list and returns the secret part of their link.
create function api.add_person(p_name text, p_email text, p_projects text[])
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name   text := btrim(coalesce(p_name, ''), E' \t\r\n');
  v_email  text := lower(btrim(coalesce(p_email, ''), E' \t\r\n'));
  v_member uuid;
begin
  perform private.require_owner();
  -- What the HTML standard calls an address, with a dot in the domain. The account service refuses any other, and only
  -- when the person already comes to set a password.
  if length(v_name) not between 1 and 80 or length(v_email) > 254
     or v_email !~ ('^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+'
                    '@[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$') then
    raise exception 'bad_value';
  end if;
  if exists (select 1 from unnest(p_projects) c where not exists (select 1 from grants.project p where p.code = c)) then
    raise exception 'unknown_project';
  end if;

  insert into grants.member (email, name) values (v_email, v_name) on conflict do nothing returning id into v_member;
  if v_member is null then
    raise exception 'already_exists';
  end if;
  insert into grants.member_project (member_id, project_id)
  select v_member, p.id from grants.project p where p.code = any (p_projects);
  return private.new_link(v_member);
end;
$$;

-- A new link for somebody on the list. There is none for the owner: whoever got hold of it would become the owner.
create function api.new_link(p_member uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_owner();
  if not exists (select 1 from grants.member m where m.id = p_member and m.role = 'member') then
    raise exception 'bad_value';
  end if;
  return private.new_link(p_member);
end;
$$;

-- Whom a link is for, while it works; for the Edge Function "start". The row stays locked until the end of the caller's
-- transaction, so a link used twice at the same moment works once. `account_id` and `email` are those of the account the
-- person already signs in with, if there is one.
create function private.invited(p_token text)
returns table (member_id uuid, name text, email text, projects text[], account_id uuid)
language sql
security definer
set search_path = ''
as $$
  select m.id, m.name, coalesce(account.email, m.email), private.projects_of(m), account.id
  from grants.invitation i
  join grants.member m on m.id = i.member_id and m.role = 'member'
  left join lateral (
    select u.id, u.email from auth.users u
    where u.id = m.auth_id or lower(u.email) = lower(m.email)
    order by u.id is distinct from m.auth_id limit 1
  ) account on true
  where i.token_hash = sha256(convert_to(p_token, 'UTF8')) and i.last_day >= private.today()
  for update of i
$$;

-- The owner may also let a taken programme go, without sending it back to the queue first.
create or replace function private.decision_problem(
  p_item_type text, p_state text, p_to text, p_is_owner boolean, p_new_edition boolean)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_item_type = 'zadanie' then 'bad_value'
    -- a new edition of a finished programme has not been filed, and is the owner's to take
    when p_to = 'zlozone' and p_state = 'zakonczone' and p_new_edition then 'bad_value'
    -- stages: only for what the owner has taken, or a past application
    when p_to in ('zlozone', 'przyznane', 'odrzucone') then
      case when p_state in ('w_toku', 'zakonczone') then null else 'bad_value' end
    when p_to = 'przygotowanie' then
      case when p_is_owner then null else 'not_an_owner' end
    when p_item_type = 'zgloszenie' then 'bad_value'
    -- out of progress: a taken programme is the owner's to change, a finished one is anyone's once it reopens
    when p_to in ('decyzja', 'odpuszczone') and p_state = 'w_toku' then
      case when p_is_owner then null else 'not_an_owner' end
    when p_to = 'decyzja' and p_state = 'zakonczone' then
      case when p_is_owner or p_new_edition then null else 'not_an_owner' end
    when p_state in ('w_toku', 'zakonczone') then 'bad_value'
  end
$$;

revoke all on function private.projects_of(grants.member), private.new_link(uuid), private.invited(text) from public;
revoke all on all functions in schema api from public, anon;
grant execute on function
  api.access(),
  api.set_access(uuid, text, boolean),
  api.add_person(text, text, text[]),
  api.new_link(uuid)
to authenticated;
