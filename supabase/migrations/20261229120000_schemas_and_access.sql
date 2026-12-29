-- Schemas, roles and the membership check.
--
-- Layout (docs/DATA_MODEL.md 1):
--   grants   tables, never exposed through the Data API
--   api      security definer RPCs the client calls; the only exposed schema
--   private  helpers, never exposed
--
-- Every table has RLS on with no policies, so nothing is reachable except through an api RPC.

create schema if not exists grants;
create schema if not exists api;
create schema if not exists private;

revoke all on schema grants from anon, authenticated;
revoke all on schema private from anon, authenticated;
grant usage on schema api to authenticated;
revoke all on schema api from anon;

-- Who may use the application. Rows are created by hand (there is no sign-up); auth_id is filled on
-- the member's first sign-in, so an account can be allowed before it exists.
create table grants.member (
  id          uuid primary key default gen_random_uuid(),
  email       text not null unique check (position('@' in email) > 1),
  name        text not null,
  role        text not null default 'member' check (role in ('owner', 'member')),
  auth_id     uuid unique,
  created_at  timestamptz not null default now()
);
alter table grants.member enable row level security;

comment on table grants.member is
  'Allowlist of people who may use the application. No sign-up: rows are added by the owner.';

-- Resolves the caller to a member row, binding auth_id on first use.
create function private.current_member()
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

  select * into v_member from grants.member where auth_id = v_uid;
  if found then
    return v_member;
  end if;

  update grants.member
     set auth_id = v_uid
   where auth_id is null
     and lower(email) = v_email
  returning * into v_member;

  return v_member;
end;
$$;

create function private.require_member()
returns grants.member
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member grants.member;
begin
  v_member := private.current_member();
  if v_member.id is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  return v_member;
end;
$$;

create function private.require_owner()
returns grants.member
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member grants.member;
begin
  v_member := private.require_member();
  if v_member.role <> 'owner' then
    raise exception 'not_an_owner' using errcode = '42501';
  end if;
  return v_member;
end;
$$;

revoke all on function private.current_member() from public;
revoke all on function private.require_member() from public;
revoke all on function private.require_owner() from public;
