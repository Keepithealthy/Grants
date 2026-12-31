-- Nothing is reachable except through an api function, and only for an allowlisted, signed-in account.
begin;
select plan(16);

select has_schema('grants', 'schema grants exists');
select has_schema('api',    'schema api exists');
select has_schema('private','schema private exists');

select is(
  (select count(*)::int from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'api' and c.relkind in ('r','v','m','f','p')),
  0, 'schema api holds no tables or views, only functions');

select is(
  (select count(*)::int from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'grants' and c.relkind = 'r' and not c.relrowsecurity),
  0, 'every table in grants has row level security on');

select is(
  (select count(*)::int from pg_policy p
     join pg_class c on c.oid = p.polrelid
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'grants'),
  0, 'no policies on grants tables, so only security definer functions reach them');

select is(
  (select count(*)::int from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'api' and not p.prosecdef),
  0, 'every api function is security definer');

select is(
  (select count(*)::int from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'api'
      and coalesce(array_to_string(p.proconfig, ','), '') not like '%search_path=%'),
  0, 'every api function pins an empty search_path');

select ok(not has_schema_privilege('anon', 'grants', 'usage'), 'anon cannot use schema grants');
select ok(not has_schema_privilege('anon', 'api', 'usage'),    'anon cannot use schema api');
select ok(has_schema_privilege('authenticated', 'api', 'usage'), 'authenticated can use schema api');

select is(
  (select count(*)::int from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'api'
      and has_function_privilege('anon', p.oid, 'execute')),
  0, 'anon cannot execute any api function');

select is(
  (select count(*)::int from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'api'
      and not has_function_privilege('authenticated', p.oid, 'execute')),
  0, 'authenticated can execute every api function');

select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'api' and 'p_project' = any (p.proargnames)
      and p.prosrc not like '%private.require_project(%'),
  null, 'every api function that takes a project checks access to it');

select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'api'
      and p.prosrc !~ '\mbegin\s+(perform|v_\w+\s*:=)\s+private\.require_(member|owner|project)\('),
  null, 'every api function asks who is calling before it does anything');

select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
  null, 'nobody outside the database can run a helper');

select * from finish();
rollback;
