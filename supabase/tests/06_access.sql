-- Who sees which project, and what the reading functions return.
begin;
select plan(38);

insert into grants.member (id, email, name, role, auth_id) values
  ('11111111-1111-1111-1111-111111111111', 'jan@example.test',  'Jan Testowy', 'owner',
   '99999999-9999-9999-9999-999999999991'),
  ('11111111-1111-1111-1111-111111111112', 'ola@example.test',  'Ola Testowa', 'member',
   '99999999-9999-9999-9999-999999999992'),
  ('11111111-1111-1111-1111-111111111113', 'ewa@example.test',  'Ewa Bezdostępu', 'member',
   '99999999-9999-9999-9999-999999999993');
-- the seed's owner sees every project too, so it would show up in api.people
delete from grants.member where email like '%@local.test';

insert into grants.project (id, code, name, position) values
  ('22222222-2222-2222-2222-222222222222', 'alfa', 'Projekt Alfa', 101),
  ('33333333-3333-3333-3333-333333333333', 'beta', 'Projekt Beta', 102);
insert into grants.member_project (member_id, project_id) values
  ('11111111-1111-1111-1111-111111111112', '22222222-2222-2222-2222-222222222222');

insert into grants.opportunity (id, opp_no, name, deadline_on, previous_deadline_on, deadline_changed_at,
                                effort_days, call_state) values
  ('44444444-4444-4444-4444-444444444441', 'OPP-9001', 'Nabór pierwszy', private.today() + 20,
   private.today() + 5, now(), 10, 'aktywny'),
  ('44444444-4444-4444-4444-444444444442', 'OPP-9002', 'Nabór drugi', private.today() + 60, null, now(), null, 'aktywny');

insert into grants.item (id, project_id, item_type, legacy_key, opportunity_id, title, seed_status, seed_owner,
                         value_score, status, question, owner_id, decided_at, decided_by) values
  ('55555555-5555-5555-5555-555555555551', '22222222-2222-2222-2222-222222222222', 'program', 'OPP-9001-A',
   '44444444-4444-4444-4444-444444444441', 'Nabór pierwszy', 'decyzja', 'Osoba z importu', 4, null, null, null, null, null),
  ('55555555-5555-5555-5555-555555555552', '22222222-2222-2222-2222-222222222222', 'program', 'OPP-9002-A',
   '44444444-4444-4444-4444-444444444442', 'Nabór drugi', 'decyzja', 'Osoba z importu', null, 'odrzucone',
   'Czy możemy?', '11111111-1111-1111-1111-111111111112', now() - interval '30 days',
   '11111111-1111-1111-1111-111111111111');
insert into grants.item (project_id, item_type, legacy_key, title, edition, seed_status, seed_submitted_on, related_item_id) values
  ('22222222-2222-2222-2222-222222222222', 'zgloszenie', 'APP-9001', 'Zgłoszenie z 2026', '2026', 'odrzucone',
   '2026-03-01', '55555555-5555-5555-5555-555555555551'),
  ('22222222-2222-2222-2222-222222222222', 'zgloszenie', 'APP-9002', 'Zgłoszenie z 2025', '2025', 'nie',
   '2025-03-01', '55555555-5555-5555-5555-555555555551'),
  ('33333333-3333-3333-3333-333333333333', 'zadanie', 'ACT-9001', 'Cudze zadanie', null, 'otwarte', null, null);

-- nobody signed in
select throws_ok($$ select * from api.people('alfa') $$, '42501', 'not_a_member', 'people needs an account');
select throws_ok($$ select api.add_opinion('alfa','OPP-9001-A','tekst') $$, '42501', 'not_a_member',
                 'add_opinion needs an account');

-- a member who was granted one project
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999992","email":"ola@example.test"}';

select is((select projects from api.me()), array['alfa'], 'a member sees only the projects granted');
select throws_ok($$ select * from api.items('beta') $$,            'P0001', 'unknown_project', 'items hides the rest');
select throws_ok($$ select * from api.resources('beta') $$,        'P0001', 'unknown_project', 'resources too');
select throws_ok($$ select * from api.people('beta') $$,           'P0001', 'unknown_project', 'people too');
select throws_ok($$ select * from api.history('beta','ACT-9001') $$, 'P0001', 'unknown_project', 'history too');
select throws_ok($$ select api.remove_item('beta','ACT-9001') $$,  'P0001', 'unknown_project', 'remove_item too');
select throws_ok($$ select api.add_opinion('beta','ACT-9001','tekst') $$, 'P0001', 'unknown_project', 'add_opinion too');
select throws_ok($$ select * from api.items('nie-ma') $$,          'P0001', 'unknown_project',
                 'a project that does not exist answers the same');
select results_eq($$ select name from api.people('alfa') $$, $$ values ('Jan Testowy'), ('Ola Testowa') $$,
                  'people lists the owner and the members with access, nobody else');

-- what a card needs
select is((select count(*)::int from api.items('alfa')), 4, 'items returns the whole project');
select is((select state from api.items('alfa') where key = 'OPP-9001-A'), 'ocena', 'the state comes with the row');
select is((select start_by from api.items('alfa') where key = 'OPP-9001-A'), private.today() + 6,
          'and the last day to start');
select is((select effort_days from api.items('alfa') where key = 'OPP-9001-A'), 10.0, 'the effort');
select is((select value_score from api.items('alfa') where key = 'OPP-9001-A'), 4::smallint, 'the value');
select is((select previous_deadline_on from api.items('alfa') where key = 'OPP-9001-A'), private.today() + 5,
          'and the deadline before the change');
select is((select start_by from api.items('alfa') where key = 'OPP-9002-A'), null::date,
          'without effort there is no start date');
select is((select owner from api.items('alfa') where key = 'OPP-9001-A'), 'Osoba z importu',
          'the imported name shows while nobody leads');
select is((select owner from api.items('alfa') where key = 'OPP-9002-A'), 'Ola Testowa',
          'the person who leads wins over the imported name');
select is((select owner_id from api.items('alfa') where key = 'OPP-9002-A'),
          '11111111-1111-1111-1111-111111111112'::uuid, 'and comes with an id');
select is((select question from api.items('alfa') where key = 'OPP-9002-A'), 'Czy możemy?', 'the question');
select is((select decided_by_name from api.items('alfa') where key = 'OPP-9002-A'), 'Jan Testowy', 'who decided');
select is((select decided_at from api.items('alfa') where key = 'OPP-9002-A'), now() - interval '30 days', 'and when');
select ok((select new_edition from api.items('alfa') where key = 'OPP-9002-A'),
          'a finished programme with a later, future deadline has a new edition');
select ok(not (select new_edition from api.items('alfa') where key = 'OPP-9001-A'),
          'one still waiting does not');
select is((select submitted_on from api.items('alfa') where key = 'APP-9001'), date '2026-03-01',
          'an imported submission date shows');
select is((select past_applications from api.items('alfa') where key = 'OPP-9001-A'),
          '[{"key":"APP-9001","title":"Zgłoszenie z 2026","edition":"2026","submitted_on":"2026-03-01","status":"odrzucone"},
            {"key":"APP-9002","title":"Zgłoszenie z 2025","edition":"2025","submitted_on":"2025-03-01","status":"nie"}]'::jsonb,
          'the card can show earlier applications, newest first');
select is((select past_applications from api.items('alfa') where key = 'OPP-9002-A'), '[]'::jsonb,
          'and an empty list when there are none');

-- opinions and history
select api.add_opinion('alfa', 'OPP-9001-A', '  Warto spróbować ');
select results_eq($$ select kind, author, body from api.history('alfa','OPP-9001-A') $$,
                  $$ values ('opinia','Ola Testowa','Warto spróbować') $$, 'an opinion is in the history');
select throws_ok($$ select api.add_opinion('alfa','OPP-9001-A','   ') $$, 'P0001', 'bad_value', 'an empty opinion is refused');
select throws_ok($$ select api.add_opinion('alfa','OPP-9001-A',repeat('a',2001)) $$, 'P0001', 'bad_value',
                 'and one longer than 2000 characters');
select throws_ok($$ select api.add_opinion('alfa','nie-ma','tekst') $$, 'P0001', 'unknown_item', 'an unknown key is refused');

insert into grants.opinion (item_id, kind, body, asked_at, created_at) values
  ('55555555-5555-5555-5555-555555555552', 'odpowiedz', 'Tak, możemy.', now(), now() - interval '1 hour');
insert into grants.status_change (item_id, from_status, to_status, detail, changed_by, changed_at) values
  ('55555555-5555-5555-5555-555555555552', 'decyzja', 'wyjasnic', 'Czy możemy?',
   '11111111-1111-1111-1111-111111111111', now() - interval '2 hours');
select results_eq(
  $$ select kind, author, from_status, to_status, body from api.history('alfa','OPP-9002-A') $$,
  $$ values ('odpowiedz', 'Claude',      null::text, null::text, 'Tak, możemy.'),
            ('decyzja',   'Jan Testowy', 'decyzja',  'wyjasnic', 'Czy możemy?') $$,
  'decisions, opinions and answers form one list, newest first');

-- the owner
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999991","email":"jan@example.test"}';
select is((select count(*)::int from api.items('beta')), 1, 'the owner sees every project without a grant');
select ok((select projects @> array['alfa','beta'] from api.me()), 'and gets every code');

-- a member nobody granted anything
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999993","email":"ewa@example.test"}';
select is((select projects from api.me()), array[]::text[], 'a member without a grant sees no project');
select throws_ok($$ select * from api.items('alfa') $$, 'P0001', 'unknown_project', 'and cannot read one');

select * from finish();
rollback;
