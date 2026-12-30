-- Reading a workspace: the coalesce of person over import, the project filter, soft deletes, membership.
begin;
select plan(12);

-- fixtures (synthetic; no real programme data in the repository)
insert into grants.member (id, email, name, role, auth_id) values
  ('11111111-1111-1111-1111-111111111111', 'tester@example.test', 'Tester', 'owner',
   '99999999-9999-9999-9999-999999999999');

insert into grants.project (id, code, name) values
  ('22222222-2222-2222-2222-222222222222', 'alfa', 'Projekt Alfa'),
  ('33333333-3333-3333-3333-333333333333', 'beta', 'Projekt Beta');

insert into grants.opportunity (id, opp_no, name, operator, kind, deadline_on, value_text) values
  ('44444444-4444-4444-4444-444444444444', 'OPP-9001', 'Nabór testowy', 'Operator X', 'grant',
   date '2027-03-01', 'do 100 000 zł');

insert into grants.item (project_id, item_type, legacy_key, opportunity_id, title,
                         seed_status, seed_priority, fit)
values ('22222222-2222-2222-2222-222222222222', 'program', 'OPP-9001-A',
        '44444444-4444-4444-4444-444444444444', 'Nabór testowy', 'nie', 'P4', 3);

insert into grants.item (project_id, item_type, legacy_key, title, seed_status, seed_due_on)
values ('22222222-2222-2222-2222-222222222222', 'zadanie', 'ACT-9001', 'Zadanie testowe',
        'otwarte', date '2027-01-15');

insert into grants.item (project_id, item_type, legacy_key, title, seed_status, deleted_at)
values ('22222222-2222-2222-2222-222222222222', 'zadanie', 'ACT-9002', 'Skasowane', 'otwarte', now());

insert into grants.item (project_id, item_type, legacy_key, title, seed_status)
values ('33333333-3333-3333-3333-333333333333', 'zadanie', 'ACT-9003', 'Cudze', 'otwarte');

-- nobody signed in
select throws_ok($$ select * from api.items('alfa') $$, '42501', 'not_a_member',
                 'without a signed-in account api.items refuses');

set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","email":"tester@example.test"}';

select is((select count(*)::int from api.items('alfa')), 2,
          'api.items returns the workspace rows and leaves the soft-deleted one out');

select is((select count(*)::int from api.items('beta')), 1,
          'api.items does not leak another workspace');

select throws_ok($$ select * from api.items('nie-ma') $$, 'P0001', 'unknown_project',
                 'an unknown workspace raises unknown_project');

-- the import's value shows while nobody has set one
select is((select status from api.items('alfa') where key = 'OPP-9001-A'), 'nie',
          'status falls back to the import value');
select is((select priority from api.items('alfa') where key = 'OPP-9001-A'), 'P4',
          'priority falls back to the import value');
select is((select deadline_on from api.items('alfa') where key = 'OPP-9001-A'), date '2027-03-01',
          'a programme takes its deadline from the shared opportunity');
select is((select deadline_on from api.items('alfa') where key = 'ACT-9001'), date '2027-01-15',
          'a task takes its own date');
select is((select operator from api.items('alfa') where key = 'OPP-9001-A'), 'Operator X',
          'programme facts come from the shared opportunity');

-- a person's value wins
update grants.item set status = 'obserwuje', priority = 'P1', due_on = date '2027-02-02'
 where legacy_key = 'OPP-9001-A';

select is((select status from api.items('alfa') where key = 'OPP-9001-A'), 'obserwuje',
          'a person''s status wins over the import');
select is((select priority from api.items('alfa') where key = 'OPP-9001-A'), 'P1',
          'a person''s priority wins over the import');
select is((select deadline_on from api.items('alfa') where key = 'OPP-9001-A'), date '2027-02-02',
          'a person''s own date wins over the call deadline');

select * from finish();
rollback;
