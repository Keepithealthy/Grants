-- Writing: only person-owned fields, the history of status changes, and what a bad value does.
begin;
select plan(15);

insert into grants.member (id, email, name, role, auth_id) values
  ('11111111-1111-1111-1111-111111111111', 'tester@example.test', 'Tester', 'owner',
   '99999999-9999-9999-9999-999999999999');

insert into grants.project (id, code, name) values
  ('22222222-2222-2222-2222-222222222222', 'alfa', 'Projekt Alfa');

insert into grants.opportunity (id, opp_no, name) values
  ('44444444-4444-4444-4444-444444444444', 'OPP-9001', 'Nabór testowy'),
  ('55555555-5555-5555-5555-555555555555', 'OPP-9002', 'Drugi nabór');

insert into grants.item (project_id, item_type, legacy_key, opportunity_id, title,
                         seed_status, seed_priority, fit, why)
values ('22222222-2222-2222-2222-222222222222', 'program', 'OPP-9001-A',
        '44444444-4444-4444-4444-444444444444', 'Nabór testowy', 'nie', 'P4', 3, 'powód z importu'),
       ('22222222-2222-2222-2222-222222222222', 'program', 'OPP-9002-B',
        '55555555-5555-5555-5555-555555555555', 'Drugi nabór', 'nie', 'P4', 3, 'powód z importu');

select throws_ok($$ select api.save('alfa', array['OPP-9001-A'], '{"status":"obserwuje"}'::jsonb) $$,
                 '42501', 'not_a_member', 'without a signed-in account api.save refuses');

set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","email":"tester@example.test"}';

select is(api.save('alfa', array['OPP-9001-A'], '{"status":"obserwuje","note":"notatka"}'::jsonb), 1,
          'api.save reports the one row it changed');
select is((select status from grants.item where legacy_key = 'OPP-9001-A'), 'obserwuje',
          'the status is written');
select is((select note from grants.item where legacy_key = 'OPP-9001-A'), 'notatka',
          'the note is written');

-- the import's columns are untouched
select is((select seed_status from grants.item where legacy_key = 'OPP-9001-A'), 'nie',
          'the import status is left alone');
select is((select why from grants.item where legacy_key = 'OPP-9001-A'), 'powód z importu',
          'an import-owned text column is left alone');

select throws_ok($$ select api.save('alfa', array['OPP-9001-A'], '{"fit":5}'::jsonb) $$,
                 'P0001', 'unknown_field: fit',
                 'an import-owned column cannot be written through api.save');
select throws_ok($$ select api.save('alfa', array['OPP-9001-A'], '{"wymyslone":1}'::jsonb) $$,
                 'P0001', 'unknown_field: wymyslone',
                 'an unknown field is refused');
select throws_ok($$ select api.save('alfa', array['OPP-9001-A'], '{"status":"wymyslony"}'::jsonb) $$,
                 'P0001', 'bad_value',
                 'a status outside the vocabulary is refused');
select throws_ok($$ select api.save('alfa', array['nie-ma'], '{"status":"obserwuje"}'::jsonb) $$,
                 'P0001', 'unknown_item',
                 'an unknown key is refused');

-- history
select is((select count(*)::int from grants.status_change), 1,
          'the status change is in the history');
select is((select to_status from grants.status_change), 'obserwuje',
          'the history holds the new status');

-- the same status again writes no new history row
select is(api.save('alfa', array['OPP-9001-A'], '{"status":"obserwuje"}'::jsonb), 1,
          'writing the same status still touches the row');
select is((select count(*)::int from grants.status_change), 1,
          'writing the same status adds no history row');

-- several rows at once, the way the dashboard saves
select is(api.save('alfa', array['OPP-9001-A','OPP-9002-B'], '{"priority":"P1"}'::jsonb), 2,
          'one call can patch several rows');

select * from finish();
rollback;
