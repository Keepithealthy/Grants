-- Rows a person types in, removing them, the history list, and binding an account on first sign-in.
begin;
select plan(13);

insert into grants.member (id, email, name, role) values
  ('11111111-1111-1111-1111-111111111111', 'tester@example.test', 'Tester', 'owner');

insert into grants.project (id, code, name) values
  ('22222222-2222-2222-2222-222222222222', 'alfa', 'Projekt Alfa');

insert into grants.opportunity (id, opp_no, name) values
  ('44444444-4444-4444-4444-444444444444', 'OPP-9001', 'Nabór testowy');

insert into grants.item (project_id, item_type, legacy_key, opportunity_id, title, seed_status)
values ('22222222-2222-2222-2222-222222222222', 'program', 'OPP-9001-A',
        '44444444-4444-4444-4444-444444444444', 'Nabór testowy', 'nie');

-- an allowlisted e-mail that has never signed in: the first call binds the account
select is((select auth_id from grants.member where email = 'tester@example.test'), null,
          'the allowlist row starts with no account bound');

set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","email":"tester@example.test"}';

select is((select name from api.me()), 'Tester', 'api.me names the caller');
select is((select auth_id from grants.member where email = 'tester@example.test'),
          '99999999-9999-9999-9999-999999999999'::uuid,
          'the account is bound to the allowlist row on first use');

-- an account that is not on the list gets nothing
set local request.jwt.claims = '{"sub":"88888888-8888-8888-8888-888888888888","email":"obcy@example.test"}';
select throws_ok($$ select * from api.me() $$, '42501', 'not_a_member',
                 'an e-mail outside the allowlist is refused');

set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","email":"tester@example.test"}';

select is(api.add_item('alfa', 'Moje zadanie', 'zadanie', null), 'OWN-0001',
          'the first hand-added row is OWN-0001');
select is(api.add_item('alfa', 'Drugie zadanie', 'zadanie', 'OPP-9001-A'), 'OWN-0002',
          'the next one is numbered after it and can point at a programme');
select is((select related_key from api.items('alfa') where key = 'OWN-0002'), 'OPP-9001-A',
          'the link to the programme is kept');
select is((select status from api.items('alfa') where key = 'OWN-0001'), 'otwarte',
          'a hand-added task starts open');

select throws_ok($$ select api.add_item('alfa', 'Program', 'program', null) $$,
                 'P0001', 'bad_value',
                 'a programme cannot be added by hand: its facts belong to the import');
select throws_ok($$ select api.add_item('alfa', '   ', 'zadanie', null) $$,
                 'P0001', 'bad_value',
                 'an empty title is refused');

-- removing
select is(api.remove_item('alfa', 'OWN-0001'), 1, 'a hand-added row can be removed');
select throws_ok($$ select api.remove_item('alfa', 'OPP-9001-A') $$,
                 'P0001', 'not_your_row',
                 'an imported row cannot be removed, the next import would bring it back');

-- history of a status change
select api.decide('alfa', array['OPP-9001-A'], 'decyzja', '{"OPP-9001-A":"odrzucone_claude"}');
select is((select author from api.history('alfa', 'OPP-9001-A') limit 1), 'Tester',
          'the history says who made the change');

select * from finish();
rollback;
