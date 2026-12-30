-- Loading facts: a repeated load changes nothing, a new fact never touches a person's work, and a suspicious
-- load is refused as a whole.
begin;
select plan(105);

insert into grants.member (id, email, name, role, auth_id) values
  ('11111111-1111-1111-1111-111111111111', 'jan@example.test',  'Jan Testowy', 'owner',
   '99999999-9999-9999-9999-999999999991');
insert into grants.project (id, code, name, position) values
  ('22222222-2222-2222-2222-222222222222', 'alfa', 'Projekt Alfa', 11),
  ('33333333-3333-3333-3333-333333333333', 'beta', 'Projekt Beta', 12);
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999991","email":"jan@example.test"}';

-- the demo programmes of the two real workspaces are not part of these loads
update grants.item set deleted_at = now() where project_id in (select id from grants.project where code in ('kih', 'senior'));

-- what the dashboard would export; a test edits it and loads it again
create temporary table export (project text, src text, key text, "row" jsonb);
insert into export
select 'alfa', 'items', 'OPP-91' || lpad(n::text, 2, '0') || '-K', jsonb_build_object(
  'key', 'OPP-91' || lpad(n::text, 2, '0') || '-K', 'typ', 'program', 'program', 'Nabór ' || n,
  'operator', 'Operator', 'nabor', case when n = 5 then 'zapowiedziany' else 'aktywny' end,
  'termin0', private.today() + 30, 'wartosc', 'do 100', 'url', 'https://example.test/' || n,
  'status0', case when n in (2, 5) then 'obserwuje' when n = 3 then 'nie' else 'decyzja' end,
  'priorytet0', 'P1', 'dopasowanie', 4, 'naklad', 2, 'szanse', 0, 'ocena', 'tak', 'dlaczego', 'pasuje',
  'naklad_dni', 7.5, 'wartosc_pkt', 3)
from generate_series(1, 10) n;
insert into export values
  ('alfa', 'items', 'APP-9101', '{"key":"APP-9101","typ":"zgłoszenie","program":"Dawny wniosek","edycja":"2026",
    "status0":"odrzucone","zlozono0":"2026-03-01","powiazany":"OPP-9101-K"}'),
  ('alfa', 'items', 'ACT-9101', '{"key":"ACT-9101","typ":"zadanie","program":"Zadzwonić","status0":"otwarte",
    "termin0":"2027-02-01","osoba0":"Ola","powiazany":"OPP-9101-K"}'),
  ('alfa', 'resources', 'RES-9101', '{"key":"RES-9101","grupa":"huby","nazwa":"Hub","opis":"opis","po_co":"kontakt",
    "przydatnosc":2,"programy":[{"key":"OPP-9101-K"}]}');
update export set "row" = "row" || '{"powiazania":[{"key":"OPP-9102-K","typ":"synergia","uwaga":"razem"}]}'
 where key = 'OPP-9101-K';

create function pg_temp.load(p_force boolean default false) returns jsonb language sql as $$
  select private.import_facts(jsonb_agg(jsonb_build_object('project', project, 'src', src, 'row', "row")), p_force)
  from export $$;
create function pg_temp.edit(p_key text, p_change jsonb) returns void language sql as $$
  update export set "row" = "row" || p_change where key = p_key $$;
create function pg_temp.st(p_key text) returns text language sql as $$
  select state from api.items('alfa') where key = p_key $$;
create function pg_temp.opp(p_no text) returns grants.opportunity language sql as $$
  select o from grants.opportunity o where opp_no = p_no $$;
create function pg_temp.yesterday() returns void language sql as $$
  update grants.item set imported_at = now() - interval '1 day', decided_at = decided_at - interval '1 day'
   where project_id = '22222222-2222-2222-2222-222222222222';
  update grants.opportunity set deadline_changed_at = deadline_changed_at - interval '2 days',
         opened_at = opened_at - interval '2 days' where opp_no like 'OPP-91%' $$;
create temporary table zero as select
  '{"opportunities":{"added":0,"updated":0},"items":{"added":0,"updated":0},"answers":0,"deadlines_changed":0}'::jsonb as r;

-- ---- the first load, and the same one again
select is(pg_temp.load(),
  '{"opportunities":{"added":10,"updated":0},"items":{"added":12,"updated":0},"answers":0,"deadlines_changed":0}'::jsonb,
  'the first load adds everything');
select is(pg_temp.load(), (select r from zero), 'the same load again does nothing');
select results_eq($$ select title, operator, value_text, effort_days, value_score, fit, chance, state from api.items('alfa') where key = 'OPP-9101-K' $$,
  $$ values ('Nabór 1', 'Operator', 'do 100', 7.5, 3::smallint, 4::smallint, 0::smallint, 'ocena') $$, 'the facts land where they belong');
select results_eq($$ select deadline_changed_at, previous_deadline_on, opened_at from grants.opportunity where opp_no = 'OPP-9101' $$,
  $$ values (null::timestamptz, null::date, null::timestamptz) $$, 'a first deadline is not a change, nor is an open call an opening');
select is((select past_applications from api.items('alfa') where key = 'OPP-9101-K'),
  '[{"key":"APP-9101","title":"Dawny wniosek","edition":"2026","submitted_on":"2026-03-01","status":"odrzucone"}]'::jsonb,
  'an application points at the programme it was filed in');
select results_eq($$ select related_key, owner, deadline_on, state from api.items('alfa') where key = 'ACT-9101' $$,
  $$ values ('OPP-9101-K', 'Ola', date '2027-02-01', null::text) $$, 'and so does a task');
select is((select links from api.items('alfa') where key = 'OPP-9101-K'),
  '[{"key":"OPP-9102-K","type":"synergia","note":"razem"}]'::jsonb, 'links between programmes are loaded');
select results_eq($$ select name, purpose, usefulness, opportunity_keys from api.resources('alfa') $$,
  $$ values ('Hub', 'kontakt', 2::smallint, array['OPP-9101-K']) $$, 'and resources');

-- ---- first come, first served: the work has to be done by the day the call opens
select pg_temp.edit('OPP-9104-K', jsonb_build_object('otwarcie', private.today() + 20, 'termin_opis', 'Decyduje kolejność zgłoszeń: wniosek gotowy na otwarcie.'));
select pg_temp.edit('OPP-9106-K', jsonb_build_object('otwarcie', private.today() + 20));
select pg_temp.edit('OPP-9107-K', jsonb_build_object('otwarcie', private.today() - 1, 'termin_opis', 'Decyduje kolejność zgłoszeń.'));
select pg_temp.load();
select is((select start_by from api.items('alfa') where key = 'OPP-9104-K'), private.today() + 20 - 11, 'the opening counts when the order of applications decides');
select is((select start_by from api.items('alfa') where key = 'OPP-9106-K'), private.today() + 30 - 11, 'in any other call the deadline counts');
select is((select start_by from api.items('alfa') where key = 'OPP-9107-K'), private.today() + 30 - 11, 'and so it does once the call is open');

-- ---- people's work stays
select pg_temp.yesterday();
update grants.item set status = 'wyjasnic', question = 'Czy trzeba spółki?', reason = 'powód', note = 'notatka',
  owner_id = '11111111-1111-1111-1111-111111111111', decided_at = now() - interval '1 hour', priority = 'P3'
 where legacy_key = 'OPP-9101-K';
create temporary table kept as select * from grants.item where legacy_key = 'OPP-9101-K';
select pg_temp.edit('OPP-9101-K', '{"wartosc":"do 200","dlaczego":"pasuje bardziej","priorytet0":"P0"}');
select is(pg_temp.load(),
  '{"opportunities":{"added":0,"updated":1},"items":{"added":0,"updated":1},"answers":0,"deadlines_changed":0}'::jsonb,
  'a changed fact updates one row');
select is((select value_text from api.items('alfa') where key = 'OPP-9101-K'), 'do 200', 'with the new value');
select results_eq($$ select status, question, reason, note, owner_id, priority, decided_at, changed_at, imported_at
                     from grants.item where legacy_key = 'OPP-9101-K' $$,
  $$ select status, question, reason, note, owner_id, priority, decided_at, changed_at, imported_at from kept $$,
  'and everything a person wrote is as it was');
select pg_temp.edit('RES-9101', '{"opis":"nowy opis","przydatnosc":3}');
select pg_temp.load();
select results_eq($$ select description, usefulness from api.resources('alfa') $$,
  $$ values ('nowy opis', 3::smallint) $$, 'a resource is brought up to date too');

-- ---- deadlines and openings
select is(pg_temp.st('OPP-9102-K'), 'obserwujemy', 'an observed programme sleeps');
select pg_temp.edit('OPP-9102-K', jsonb_build_object('termin0', private.today() + 60));
select pg_temp.edit('OPP-9103-K', jsonb_build_object('termin0', private.today() + 60));
select is(pg_temp.load()->>'deadlines_changed', '2', 'two of ten deadlines may change');
select results_eq($$ select previous_deadline_on, deadline_on, deadline_changed_at from grants.opportunity where opp_no = 'OPP-9102' $$,
  $$ values (private.today() + 30, private.today() + 60, now()) $$, 'the old deadline is kept');
select is(pg_temp.st('OPP-9102-K'), 'ocena', 'a new deadline wakes an observed programme');
select is(pg_temp.st('OPP-9103-K'), 'odrzucone_claude', 'but not one that was turned down');
update grants.item set status = 'nie', reason = 'nie', decided_at = now() - interval '1 day' where legacy_key = 'OPP-9103-K';
select is(pg_temp.st('OPP-9103-K'), 'nie_dla_nas', 'by whoever');
select is(pg_temp.load(), (select r from zero), 'and it counts once');
select is(pg_temp.st('OPP-9105-K'), 'obserwujemy', 'an announced call sleeps');
select pg_temp.edit('OPP-9105-K', '{"nabor":"aktywny"}');
select pg_temp.load();
select is((pg_temp.opp('OPP-9105')).opened_at, now(), 'when it opens, the day is noted');
select is(pg_temp.st('OPP-9105-K'), 'ocena', 'and it wakes');
select pg_temp.edit('OPP-9104-K', '{"nabor":"zakończony"}');
select pg_temp.load();
select is(pg_temp.st('OPP-9104-K'), 'minal', 'a closed call is accepted and shown as gone');
select pg_temp.edit('OPP-9104-K', '{"nabor":"aktywny"}');
select pg_temp.load();
select is((pg_temp.opp('OPP-9104')).opened_at, now(), 'a closed call that opens again has opened');
select pg_temp.edit('OPP-9104-K', '{"nabor":"stały"}');
select pg_temp.load();
update grants.opportunity set opened_at = null where opp_no = 'OPP-9104';
select pg_temp.edit('OPP-9104-K', '{"nabor":"aktywny"}');
select pg_temp.load();
select is((pg_temp.opp('OPP-9104')).opened_at, null, 'one that was always open has not');
select pg_temp.edit('OPP-9104-K', '{"nabor":"niepotwierdzony"}');
select pg_temp.load();
select pg_temp.edit('OPP-9104-K', '{"nabor":"stały"}');
select pg_temp.load();
select is((pg_temp.opp('OPP-9104')).opened_at, now(), 'a continuous call that starts has');
select pg_temp.edit('OPP-9104-K', '{"nabor":"aktywny"}');
select pg_temp.load();

-- ---- a suspicious load
create temporary table before_bad as select * from export;
create function pg_temp.restore() returns void language sql as $$
  delete from export where true; insert into export select * from before_bad $$;
select pg_temp.edit(key, jsonb_build_object('termin0', private.today() + 90)) from export
 where key in ('OPP-9106-K', 'OPP-9107-K', 'OPP-9108-K');
select pg_temp.edit('OPP-9110-K', '{"wartosc":"inna kwota"}');
select throws_ok($$ select pg_temp.load() $$, 'P0001', 'too_many_changes: deadlines 3 of 10', 'three of ten deadlines may not');
select is((pg_temp.opp('OPP-9110')).value_text, 'do 100', 'then nothing else is written either');
select is(pg_temp.load(true)->>'deadlines_changed', '3', 'unless the owner agreed');
select is((pg_temp.opp('OPP-9110')).value_text, 'inna kwota', 'then all of it is');
delete from before_bad where true; insert into before_bad select * from export;

select pg_temp.edit('OPP-9106-K', '{"dopasowanie":1}');
select pg_temp.edit('OPP-9107-K', '{"szanse":5}');
select lives_ok($$ select pg_temp.load() $$, 'two of ten scores may change');
select pg_temp.edit('OPP-9106-K', '{"ocena":"nie"}');
select pg_temp.edit('OPP-9107-K', '{"status0":"nie"}');
select pg_temp.edit('OPP-9108-K', '{"wartosc_pkt":5}');
select throws_ok($$ select pg_temp.load() $$, 'P0001', 'too_many_changes: scores 3 of 10', 'three may not');
select is((select seed_status from grants.item where legacy_key = 'OPP-9107-K'), 'decyzja', 'and nothing is written');
select lives_ok($$ select pg_temp.load(true) $$, 'unless the owner agreed');
select is(pg_temp.st('OPP-9107-K'), 'odrzucone_claude', 'then the new verdict shows');

-- Claude's verdict may change; whether a programme is being worked on is for people to say
select pg_temp.edit('OPP-9108-K', '{"status0":"przygotowanie"}');
select pg_temp.load(true);
select is(pg_temp.st('OPP-9108-K'), 'ocena', 'a load cannot put a programme in progress');
update grants.item set seed_status = 'zlozone' where legacy_key = 'OPP-9109-K';
select pg_temp.load(true);
select is(pg_temp.st('OPP-9109-K'), 'w_toku', 'nor take one out of it');
select is(pg_temp.load(), (select r from zero), 'and does not count it as a change either');
update grants.item set seed_status = 'decyzja' where legacy_key = 'OPP-9109-K';
select pg_temp.edit('OPP-9108-K', '{"status0":"decyzja"}');

delete from before_bad where true; insert into before_bad select * from export;
delete from export where key = 'OPP-9109-K';
select pg_temp.edit('OPP-9110-K', '{"wartosc":"jeszcze inna"}');
select throws_ok($$ select pg_temp.load() $$, 'P0001', 'would_remove: 1', 'a programme left out stops the load');
create temporary table one_problem as select * from export;
select pg_temp.edit(key, jsonb_build_object('termin0', private.today() + 200, 'dopasowanie', 0)) from export
 where key in ('OPP-9102-K', 'OPP-9104-K', 'OPP-9105-K');
select throws_ok($$ select pg_temp.load() $$, 'P0001',
  'would_remove: 1; too_many_changes: deadlines 3 of 9; too_many_changes: scores 3 of 9',
  'everything the owner would agree to is named at once');
delete from export where true; insert into export select * from one_problem;
select is((pg_temp.opp('OPP-9110')).value_text, 'inna kwota', 'and nothing is written');
select lives_ok($$ select pg_temp.load(true) $$, 'when the owner agreed, the rest is loaded');
select is(pg_temp.st('OPP-9109-K'), 'ocena', 'and the missing programme stays where it was');
select pg_temp.restore();
delete from export where key = 'APP-9101';
select throws_ok($$ select pg_temp.load() $$, 'P0001', 'would_remove: 1', 'the same goes for an application');
select pg_temp.restore();
delete from export where key = 'ACT-9101';
select lives_ok($$ select pg_temp.load() $$, 'a finished task may disappear from the export');
select pg_temp.restore();
select pg_temp.load(true);

-- a deadline the export loses for one load
select pg_temp.edit('OPP-9101-K', '{"termin0":null}');
select pg_temp.load();
select pg_temp.edit('OPP-9101-K', jsonb_build_object('termin0', private.today() + 30));
select pg_temp.load();
select results_eq($$ select previous_deadline_on, deadline_on, deadline_changed_at from grants.opportunity where opp_no = 'OPP-9101' $$,
  $$ values (null::date, private.today() + 30, null::timestamptz) $$, 'the same deadline coming back is not a new one');
select pg_temp.edit('OPP-9101-K', '{"termin0":null}');
select pg_temp.load();
select pg_temp.edit('OPP-9101-K', jsonb_build_object('termin0', private.today() + 90));
select pg_temp.load();
select results_eq($$ select previous_deadline_on, deadline_on, deadline_changed_at from grants.opportunity where opp_no = 'OPP-9101' $$,
  $$ values (private.today() + 30, private.today() + 90, now()) $$, 'another one is, and the last known one is kept');

-- ---- answers
create temporary table answers as select jsonb_agg(jsonb_build_object('project', 'alfa', 'src', 'answers', 'row',
  jsonb_build_object('key', 'OPP-9101-K', 'ref', 'odp-1', 'pytanie_z', decided_at, 'odpowiedz', 'Nie trzeba.'))) as a
from api.items('alfa') where key = 'OPP-9101-K';
select is(pg_temp.st('OPP-9101-K'), 'pytanie', 'a question waits');
select is((select private.import_facts(a) from answers), (select jsonb_set(r, '{answers}', '1') from zero),
  'answers alone are a load of their own, and leave no programme out');
select is(pg_temp.st('OPP-9101-K'), 'ocena', 'the answer brings the programme back');
select results_eq($$ select kind, author, body from api.history('alfa', 'OPP-9101-K') $$,
  $$ values ('odpowiedz', 'Claude', 'Nie trzeba.') $$, 'and is in the history, signed by Claude');
select is((select private.import_facts(a) from answers), (select r from zero), 'the same answer lands once');
select is((select private.import_facts(jsonb_set(a, '{0,row,odpowiedz}', '"Jednak trzeba."'))->>'answers' from answers), '1',
  'a corrected one replaces it');
select throws_ok($$ select private.import_facts(jsonb_set(a, '{0,row,key}', '"OPP-9102-K"')) from answers $$,
  'P0001', 'bad_value: OPP-9102-K', 'a reference used for another programme is refused, not lost');
select throws_ok($$ select private.import_facts(a || a) from answers $$,
  'P0001', 'bad_value: OPP-9101-K', 'and so is one used twice');
select throws_ok($$ select private.import_facts('[{"project":"alfa","src":"answers","row":{"key":"OPP-9999-K","ref":"odp-2","pytanie_z":"2026-12-01T10:00:00Z","odpowiedz":"x"}}]') $$,
  'P0001', 'unknown_item: OPP-9999-K', 'an answer to nothing is refused');
select throws_ok(format($$ select private.import_facts('[{"project":"alfa","src":"answers","row":%s}]') $$, a),
  'P0001', 'bad_value: OPP-9101-K', 'and so is one ' || why)
from (values
  ('without a reference',       '{"key":"OPP-9101-K","pytanie_z":"2026-12-01T10:00:00Z","odpowiedz":"x"}'),
  ('that names no question',    '{"key":"OPP-9101-K","ref":"odp-3","odpowiedz":"x"}'),
  ('with a date that is not one','{"key":"OPP-9101-K","ref":"odp-3","pytanie_z":"wczoraj","odpowiedz":"x"}'),
  ('without a text',            '{"key":"OPP-9101-K","ref":"odp-3","pytanie_z":"2026-12-01T10:00:00Z","odpowiedz":" "}')) v(why, a);

-- ---- taking over a programme somebody typed in
create temporary table own as select
  api.add_item('alfa', 'Dopisany', 'program', null, 'https://example.test/dopisany') as a,
  api.add_item('alfa', 'Dopisany drugi', 'program') as b,
  api.add_item('alfa', 'Dopisany trzeci', 'program') as c,
  api.add_item('alfa', 'Dopisany czwarty', 'program') as d;
select is(pg_temp.load(), (select r from zero), 'a typed-in programme is not something the export has to know');
select api.add_opinion('alfa', (select a from own), 'Warto');
select api.decide('alfa', array[(select a from own)], 'obserwuje', jsonb_build_object((select a from own), '{"state":"ocena","decided_at":null}'::jsonb));
insert into export
select 'alfa', 'items', 'OPP-9120-K', jsonb_build_object('key', 'OPP-9120-K', 'typ', 'program', 'program', 'Pełna nazwa',
  'nabor', 'aktywny', 'status0', 'decyzja', 'dopasowanie', 5, 'zastepuje', a) from own;
select is(pg_temp.load()->'items', '{"added":0,"updated":1}'::jsonb, 'the export takes it over instead of adding a second one');
select results_eq($$ select key, title, state, added_by_hand, fit from api.items('alfa') where title in ('Pełna nazwa', 'Dopisany') $$,
  $$ values ('OPP-9120-K', 'Pełna nazwa', 'obserwujemy', false, 5::smallint) $$, 'with its number, its facts and the decision made before');
select is((select count(*)::int from api.history('alfa', 'OPP-9120-K')), 2, 'and its opinion and history');
select is(pg_temp.load(), (select r from zero), 'taking over happens once');
select is((select former_key from api.items('alfa') where key = 'OPP-9120-K'), (select a from own), 'a link sent under the old key still finds it');

insert into grants.opportunity (opp_no, name) values ('OPP-9121', 'Z drugiego projektu');
insert into grants.item (project_id, item_type, legacy_key, title, opportunity_id)
select '33333333-3333-3333-3333-333333333333', 'program', 'OPP-9121-L', 'Z drugiego projektu', id
from grants.opportunity where opp_no = 'OPP-9121';
insert into export values ('beta', 'items', 'OPP-9121-L',
  '{"key":"OPP-9121-L","typ":"program","program":"Z drugiego projektu"}');
insert into export
select 'alfa', 'items', 'OPP-9121-K', jsonb_build_object('key', 'OPP-9121-K', 'typ', 'program', 'program', 'Wspólny',
  'status0', 'decyzja', 'zastepuje', b) from own;
select lives_ok($$ select pg_temp.load() $$, 'a programme the other project knows is taken over too');
select is((select count(distinct opportunity_id)::int from grants.item where legacy_key in ('OPP-9121-K', 'OPP-9121-L')), 1,
  'both projects then share its facts');
select is((select count(*)::int from grants.opportunity where name = 'Dopisany drugi'), 0, 'and the typed-in copy is gone');

select pg_temp.edit('OPP-9101-K', jsonb_build_object('zastepuje', (select c from own)));
select throws_ok($$ select pg_temp.load() $$, 'P0001', 'adopt_conflict: ' || (select c from own),
  'a programme already on the list cannot take over a second row');
select pg_temp.edit('OPP-9101-K', '{"zastepuje":"OWN-999999"}');
select lives_ok($$ select pg_temp.load() $$, 'one that was taken over long ago is not looked for again');
select api.remove_item('alfa', (select d from own));
insert into export
select 'alfa', 'items', 'OPP-9122-K', jsonb_build_object('key', 'OPP-9122-K', 'typ', 'program', 'program', 'Usunięty',
  'status0', 'nie', 'zastepuje', d) from own;
select is(pg_temp.load()->'items', '{"added":1,"updated":0}'::jsonb, 'a removed row is left alone and the programme comes as new');

delete from export where key in ('OPP-9122-K');
update grants.item set deleted_at = now() where legacy_key = 'OPP-9122-K';
select pg_temp.edit('OPP-9101-K', '{"zastepuje":null}');

-- what the person typed stays until the export knows better
create temporary table typed as select
  api.add_item('alfa', 'Z terminem', 'program', null, 'https://example.test/z-terminem', private.today() + 40) as a,
  api.add_item('alfa', 'Wspólny dopisany', 'program', null, 'https://example.test/wspolny', private.today() + 50) as shared_alfa,
  api.add_item('beta', 'Wspólny dopisany', 'program') as shared_beta;
insert into export
select 'alfa', 'items', 'OPP-9123-K', jsonb_build_object('key', 'OPP-9123-K', 'typ', 'program', 'program', 'Z terminem',
  'status0', 'decyzja', 'zastepuje', a) from typed;
select pg_temp.load();
create function pg_temp.typed_facts(p_key text) returns table (d integer, u text) language sql as $$
  select deadline_on - private.today(), url from api.items('alfa') where key = p_key $$;
select results_eq($$ select * from pg_temp.typed_facts('OPP-9123-K') $$, $$ values (40, 'https://example.test/z-terminem') $$,
  'taking over keeps the deadline and the link the export does not know');
select is(pg_temp.load(), (select r from zero), 'the next load leaves them too');
select results_eq($$ select * from pg_temp.typed_facts('OPP-9123-K') $$, $$ values (40, 'https://example.test/z-terminem') $$, 'as they were');
select pg_temp.edit('OPP-9123-K', jsonb_build_object('termin0', private.today() + 70, 'url', 'https://example.test/operator'));
select pg_temp.load();
select results_eq($$ select * from pg_temp.typed_facts('OPP-9123-K') $$, $$ values (70, 'https://example.test/operator') $$,
  'a fact from the operator replaces them');
select pg_temp.edit('OPP-9123-K', '{"termin0":null}');
select pg_temp.load();
select results_eq($$ select * from pg_temp.typed_facts('OPP-9123-K') $$, $$ values (null::integer, 'https://example.test/operator') $$,
  'and when it is withdrawn, the typed one does not come back');

-- one programme typed in by both projects
insert into export
select p, 'items', k, jsonb_build_object('key', k, 'typ', 'program', 'program', 'Wspólny pełny', 'status0', 'decyzja', 'zastepuje', z)
from typed, lateral (values ('alfa', 'OPP-9124-K', shared_alfa), ('beta', 'OPP-9124-L', shared_beta)) v(p, k, z);
select lives_ok($$ select pg_temp.load() $$, 'a programme both projects typed in is taken over in one load');
select is((select count(distinct opportunity_id)::int from grants.item where legacy_key in ('OPP-9124-K', 'OPP-9124-L')), 1,
  'and has one set of facts');
select results_eq($$ select * from pg_temp.typed_facts('OPP-9124-K') $$, $$ values (50, 'https://example.test/wspolny') $$,
  'with what either of them typed');

-- the same morning run answers a question asked under the old key
create temporary table asked as select api.add_item('alfa', 'Z pytaniem', 'program') as a;
select api.decide('alfa', array[a], 'wyjasnic', jsonb_build_object(a, '{"state":"ocena","decided_at":null}'::jsonb), null, 'Czy warto?')
from asked;
insert into export
select 'alfa', 'items', 'OPP-9125-K', jsonb_build_object('key', 'OPP-9125-K', 'typ', 'program', 'program', 'Z pytaniem',
  'status0', 'decyzja', 'zastepuje', a) from asked
union all
select 'alfa', 'answers', 'odp-9125', jsonb_build_object('key', a, 'ref', 'odp-9125', 'pytanie_z', i.decided_at, 'odpowiedz', 'Warto.')
from asked join grants.item i on i.legacy_key = a;
select lives_ok($$ select pg_temp.load() $$, 'an answer may name the key the question was asked under');
select is(pg_temp.st('OPP-9125-K'), 'ocena', 'and brings the programme back under its new one');
select lives_ok($$ select pg_temp.load() $$, 'the next load as well');
delete from export where key = 'odp-9125';

-- a whole project left out
create temporary table all_projects as select * from export;
delete from export where project = 'beta';
select throws_ok($$ select pg_temp.load() $$, 'P0001', 'would_remove: 2', 'a project left out altogether counts as left out');
delete from export where true; insert into export select * from all_projects;
select is((select array_agg(code order by position) from grants.project where code in ('kih', 'senior')), array['kih', 'senior'],
  'where the two projects disagree about a shared fact, kih comes first');
select isnt((select position from grants.project where code = 'kih'), (select position from grants.project where code = 'senior'),
  'and not by accident');

-- ---- malformed loads, and who may call it
select throws_ok($$ select private.import_facts('[{"project":"nie-ma","src":"items","row":{}}]') $$,
  'P0001', 'unknown_project: nie-ma', 'an unknown project');
select throws_ok($$ select private.import_facts('[{"project":"alfa","src":"items","row":{"key":"OPP-9130-K","typ":"cos"}}]') $$,
  'P0001', 'bad_value: OPP-9130-K', 'an unknown type');
select throws_ok(format($$ select private.import_facts('[{"project":"alfa","src":"items","row":%s}]', true) $$, r),
  'P0001', 'bad_value: ' || (r::jsonb->>'key'), why)
from (values
  ('a programme without a name',      '{"key":"OPP-9130-K","typ":"program","status0":"decyzja"}'),
  ('a date that is not one',          '{"key":"OPP-9130-K","typ":"program","program":"X","termin0":"wkrótce"}'),
  ('a date written the Polish way',   '{"key":"OPP-9130-K","typ":"program","program":"X","termin0":"01.02.2027"}'),
  ('a date that does not exist',      '{"key":"OPP-9130-K","typ":"program","program":"X","otwarcie":"2027-02-30"}'),
  ('a number that is not one',        '{"key":"OPP-9130-K","typ":"program","program":"X","naklad_dni":"dużo"}'),
  ('a number that does not fit',      '{"key":"OPP-9130-K","typ":"program","program":"X","dopasowanie":99999999}'),
  ('a programme number with a digit too many', '{"key":"OPP-91301-K","typ":"program","program":"X"}'),
  ('the key of a row a person typed', '{"key":"OWN-0001","typ":"zadanie","program":"X"}')) v(why, r);
select throws_ok($$ select private.import_facts('[{"project":"alfa","src":"resources","row":{"key":"RES-9130","grupa":"huby"}}]') $$,
  'P0001', 'bad_value: RES-9130', 'a resource without a name');
select throws_ok($$ select private.import_facts('[{"project":"alfa","src":"items","row":{"key":"OPP-9130-K","typ":"program","program":"X","nabor":"chyba otwarty"}}]', true) $$,
  'P0001', 'bad_value: opportunity_call_state_check', 'a word outside the vocabulary names the rule it breaks');
select throws_ok($$ select private.import_facts('[{"src":"items","row":{"key":"OPP-9130-K","typ":"program","program":"X"}}]') $$,
  'P0001', 'unknown_project', 'a row that names no project');
select throws_ok($$ select private.import_facts('{}') $$, 'P0001', 'bad_value', 'not a list');
insert into export select * from export where key = 'OPP-9110-K';
select throws_ok($$ select pg_temp.load() $$, 'P0001', 'bad_value: OPP-9110-K', 'the same key twice');
select is((select array_agg(r) from unnest(array['anon','authenticated','service_role']) r
           where has_function_privilege(r, 'private.import_facts(jsonb, boolean)', 'execute')),
  null, 'nobody can call it yet');

select * from finish();
rollback;
