-- Writing fields: only person-owned ones, never the status, and what a bad value does.
begin;
select plan(20);

insert into grants.member (id, email, name, role, auth_id) values
  ('11111111-1111-1111-1111-111111111111', 'tester@example.test', 'Tester', 'owner',
   '99999999-9999-9999-9999-999999999999'),
  ('11111111-1111-1111-1111-111111111112', 'ola@example.test', 'Ola Testowa', 'member', null),
  ('11111111-1111-1111-1111-111111111113', 'ewa@example.test', 'Ewa Bezdostępu', 'member', null);

insert into grants.project (id, code, name) values
  ('22222222-2222-2222-2222-222222222222', 'alfa', 'Projekt Alfa');
insert into grants.member_project (member_id, project_id) values
  ('11111111-1111-1111-1111-111111111112', '22222222-2222-2222-2222-222222222222');

insert into grants.opportunity (id, opp_no, name) values
  ('44444444-4444-4444-4444-444444444444', 'OPP-9001', 'Nabór testowy'),
  ('55555555-5555-5555-5555-555555555555', 'OPP-9002', 'Drugi nabór');

insert into grants.item (project_id, item_type, legacy_key, opportunity_id, title,
                         seed_status, seed_priority, fit, why)
values ('22222222-2222-2222-2222-222222222222', 'program', 'OPP-9001-A',
        '44444444-4444-4444-4444-444444444444', 'Nabór testowy', 'nie', 'P4', 3, 'powód z importu'),
       ('22222222-2222-2222-2222-222222222222', 'program', 'OPP-9002-B',
        '55555555-5555-5555-5555-555555555555', 'Drugi nabór', 'nie', 'P4', 3, 'powód z importu');

select throws_ok($$ select api.save('alfa', array['OPP-9001-A'], '{"note":"notatka"}'::jsonb) $$,
                 '42501', 'not_a_member', 'without a signed-in account api.save refuses');

set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","email":"tester@example.test"}';

select is(api.save('alfa', array['OPP-9001-A'], '{"note":"notatka","priority":"P2"}'::jsonb), 1,
          'api.save reports the one row it changed');
select is((select note from grants.item where legacy_key = 'OPP-9001-A'), 'notatka',
          'the note is written');
select is((select priority from api.items('alfa') where key = 'OPP-9001-A'), 'P2',
          'a person''s priority wins over the import');
select api.save('alfa', array['OPP-9001-A'], '{"note":""}'::jsonb);
select is((select note from grants.item where legacy_key = 'OPP-9001-A'), null,
          'an empty string clears a field');

-- the import's columns are untouched
select is((select seed_priority from grants.item where legacy_key = 'OPP-9001-A'), 'P4',
          'the import priority is left alone');
select is((select why from grants.item where legacy_key = 'OPP-9001-A'), 'powód z importu',
          'an import-owned text column is left alone');

select throws_ok($$ select api.save('alfa', array['OPP-9001-A'], '{"fit":5}'::jsonb) $$,
                 'P0001', 'unknown_field: fit',
                 'an import-owned column cannot be written through api.save');
select throws_ok($$ select api.save('alfa', array['OPP-9001-A'], '{"wymyslone":1}'::jsonb) $$,
                 'P0001', 'unknown_field: wymyslone',
                 'an unknown field is refused');
select throws_ok($$ select api.save('alfa', array['OPP-9001-A'], '{"status":"nie"}'::jsonb) $$,
                 'P0001', 'unknown_field: status',
                 'a status changes only through api.decide');
select throws_ok($$ select api.save('alfa', array['OPP-9001-A'], '{"priority":"P9"}'::jsonb) $$,
                 'P0001', 'bad_value',
                 'a value outside the vocabulary is refused');
select throws_ok($$ select api.save('alfa', array['nie-ma'], '{"priority":"P1"}'::jsonb) $$,
                 'P0001', 'unknown_item',
                 'an unknown key is refused');

select throws_ok($$ select api.save('alfa', array['OPP-9001-A'], '{"folder_url":"javascript:alert(1)"}'::jsonb) $$,
                 'P0001', 'bad_value', 'a folder is an http or https address');
select is(api.save('alfa', array['OPP-9001-A'], '{"folder_url":"https://example.test/folder"}'::jsonb), 1, 'like this one');

-- who leads
select api.save('alfa', array['OPP-9001-A'], '{"owner":"11111111-1111-1111-1111-111111111112"}'::jsonb);
select is((select owner from api.items('alfa') where key = 'OPP-9001-A'), 'Ola Testowa',
          'someone with access can lead');
select throws_ok($$ select api.save('alfa', array['OPP-9001-A'], '{"owner":"11111111-1111-1111-1111-111111111113"}'::jsonb) $$,
                 'P0001', 'bad_value', 'someone without access cannot');
select throws_ok($$ select api.save('alfa', array['OPP-9001-A'], '{"owner":"Ola"}'::jsonb) $$,
                 'P0001', 'bad_value', 'a name is not enough');
select api.save('alfa', array['OPP-9001-A'], '{"owner":null}'::jsonb);
select is((select owner_id from grants.item where legacy_key = 'OPP-9001-A'), null, 'null clears who leads');

-- several rows at once
select is(api.save('alfa', array['OPP-9001-A','OPP-9002-B'], '{"priority":"P1"}'::jsonb), 2,
          'one call can patch several rows');
select is((select count(*)::int from grants.status_change), 0,
          'saving fields writes nothing to the history of decisions');

select * from finish();
rollback;
