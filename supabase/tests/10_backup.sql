-- A backup holds what people did; the programmes themselves come back with the next import.
begin;
select plan(13);

insert into grants.member (id, email, name, role, auth_id) values
  ('11111111-1111-1111-1111-111111111111', 'jan@example.test', 'Jan Testowy', 'owner', '99999999-9999-9999-9999-999999999991'),
  ('11111111-1111-1111-1111-111111111112', 'ola@example.test', 'Ola Testowa', 'member', '99999999-9999-9999-9999-999999999992');
insert into grants.project (id, code, name, position) values ('22222222-2222-2222-2222-222222222222', 'alfa', 'Projekt Alfa', 11);
insert into grants.member_project (member_id, project_id) values
  ('11111111-1111-1111-1111-111111111112', '22222222-2222-2222-2222-222222222222');
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999991","email":"jan@example.test"}';
delete from grants.item where project_id <> '22222222-2222-2222-2222-222222222222';
delete from grants.opportunity where true;

create temporary table export as
select 'OPP-92' || lpad(n::text, 2, '0') || '-K' as key, jsonb_build_object(
  'key', 'OPP-92' || lpad(n::text, 2, '0') || '-K', 'typ', 'program', 'program', 'Nabór ' || n, 'nabor', 'aktywny',
  'termin0', private.today() + 30, 'naklad_dni', 5, 'wartosc', 'do 100', 'kto', 'firmy', 'dlaczego', 'pasuje',
  'status0', case when n in (4, 6) then 'obserwuje' else 'decyzja' end) as "row"
from generate_series(1, 12) n;
insert into export values ('APP-9201', '{"key":"APP-9201","typ":"zgłoszenie","program":"Dawny wniosek",
  "status0":"wyjasnic","powiazany":"OPP-9205-K"}');
create function pg_temp.load() returns jsonb language sql as $$
  select private.import_facts(jsonb_agg(jsonb_build_object('project', 'alfa', 'src', 'items', 'row', "row"))) from export $$;
create function pg_temp.decide(p_key text, p_to text) returns integer language sql as $$
  select api.decide('alfa', array[p_key], p_to,
    (select jsonb_build_object(key, jsonb_build_object('state', state, 'decided_at', decided_at, 'deadline_on', deadline_on))
     from api.items('alfa') where key = p_key),
    case p_to when 'nie' then 'za daleko' end, null, case p_to when 'przygotowanie' then '11111111-1111-1111-1111-111111111112'::uuid end) $$;

select pg_temp.load();
update grants.item set imported_at = now() - interval '9 days' where true;
select pg_temp.decide('OPP-9201-K', 'przygotowanie');
select pg_temp.decide('OPP-9202-K', 'nie');
select api.add_opinion('alfa', 'OPP-9203-K', 'Warto');
select api.save('alfa', array['APP-9201'], '{"note":"Zadzwonić"}');
create temporary table own as select api.add_item('alfa', 'Dopisany', 'program', null, 'https://example.test/x', private.today() + 40) as key;
select pg_temp.decide((select key from own), 'obserwuje');
-- nobody touched this one, but its new deadline woke it
update export set "row" = "row" || jsonb_build_object('termin0', private.today() + 60) where key = 'OPP-9204-K';
select pg_temp.load();
select is((select state from api.items('alfa') where key = 'OPP-9204-K'), 'ocena', 'the fixture has a programme woken by a new deadline');

create temporary table seen as select * from api.items('alfa');
create temporary table told as select k.key, h.* from seen k cross join lateral api.history('alfa', k.key) h;
create temporary table copy as select private.backup() as doc;

select throws_ok($$ select private.restore((select doc from copy)) $$, 'P0001', 'not_empty', 'a restore never writes over data');

select ok((select doc::text from copy) not like '%do 100%', 'facts the import brings back are left out');
select is((select jsonb_array_length(doc->'item') from copy), 7, 'and so are programmes nothing happened to');

delete from grants.item where true;
delete from grants.opportunity where true;
delete from grants.member_project where true;
delete from grants.member where true;
alter sequence grants.own_key_seq restart;
select lives_ok($$ select private.restore((select doc from copy)) $$, 'it goes into an empty database');
select is((select count(*)::int from grants.member where auth_id is not null), 0, 'accounts are matched again by e-mail');
select is(pg_temp.load()->'items'->>'added', '7', 'the import adds the rest');

select set_eq($$ select to_jsonb(i) from api.items('alfa') i $$, $$ select to_jsonb(s) from seen s $$,
  'every programme looks as it did');
select set_eq($$ select k.key, h.at, h.kind, h.author, h.from_status, h.to_status, h.body from seen k cross join lateral api.history('alfa', k.key) h $$,
  $$ select key, at, kind, author, from_status, to_status, body from told $$, 'with its history and opinions');
update export set "row" = "row" || jsonb_build_object('termin0', private.today() + 70) where key = 'OPP-9206-K';
update grants.item set imported_at = now() - interval '1 day' where legacy_key = 'OPP-9206-K';
select pg_temp.load();
select is((select state from api.items('alfa') where key = 'OPP-9206-K'), 'ocena', 'an export that came after the copy still wakes what it woke');
select lives_ok($$ select api.add_opinion('alfa', 'OPP-9203-K', 'Nadal warto') $$, 'people go on working');
select isnt(api.add_item('alfa', 'Następny', 'program'), (select key from own), 'and a new row gets a number of its own');
select is(has_function_privilege('authenticated', 'private.backup()', 'execute')
       or has_function_privilege('authenticated', 'private.restore(jsonb)', 'execute'), false, 'nobody signed in can run either');

select * from finish();
rollback;
