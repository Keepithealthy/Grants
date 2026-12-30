-- Rows a person types in, removing them, the history list, and binding an account on first sign-in.
begin;
select plan(20);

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

-- an account deleted and set up again has another id
insert into auth.users (id, email) values ('99999999-9999-9999-9999-999999999981', 'stale@example.test');
insert into grants.member (id, email, name, role, auth_id) values
  ('11111111-1111-1111-1111-111111111121', 'nowe@example.test',  'Nowe Konto',  'member', '99999999-9999-9999-9999-999999999980'),
  ('11111111-1111-1111-1111-111111111122', 'stale@example.test', 'Stałe Konto', 'member', '99999999-9999-9999-9999-999999999981');
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999982","email":"Nowe@example.test"}';
select is((select name from api.me()), 'Nowe Konto', 'a person whose account was set up again gets in');
select is((select auth_id from grants.member where email = 'nowe@example.test'),
          '99999999-9999-9999-9999-999999999982'::uuid, 'and the row follows the new account');
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999983","email":"stale@example.test"}';
select throws_ok($$ select * from api.me() $$, '42501', 'not_a_member', 'while the first account exists, no other takes its place');

select throws_ok($$ insert into grants.member (email, name, role) values ('NOWE@example.test', 'Nowe Konto', 'member') $$,
                 '23505', null, 'one address is on the list once, however it is written');

-- an account that is not on the list gets nothing
set local request.jwt.claims = '{"sub":"88888888-8888-8888-8888-888888888888","email":"obcy@example.test"}';
select throws_ok($$ select * from api.me() $$, '42501', 'not_a_member',
                 'an e-mail outside the allowlist is refused');

set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","email":"tester@example.test"}';

select matches(api.add_item('alfa', 'Moje zadanie', 'zadanie', null), '^OWN-[0-9]{4,}$',
               'a hand-added row gets a key of its own');
select matches(api.add_item('alfa', 'Drugie zadanie', 'zadanie', 'OPP-9001-A'), '^OWN-[0-9]{4,}$',
               'and can point at a programme');
select is((select related_key from api.items('alfa') where title = 'Drugie zadanie'), 'OPP-9001-A',
          'the link to the programme is kept');
select is((select status from api.items('alfa') where title = 'Moje zadanie'), 'otwarte',
          'a hand-added task starts open');

select throws_ok($$ select api.add_item('alfa', '   ', 'zadanie', null) $$,
                 'P0001', 'bad_value',
                 'an empty title is refused');

-- removing
select is(api.remove_item('alfa', (select key from api.items('alfa') where title = 'Moje zadanie')), 1,
          'a hand-added row can be removed');
select throws_ok($$ select api.remove_item('alfa', 'OPP-9001-A') $$,
                 'P0001', 'not_your_row',
                 'an imported row cannot be removed, the next import would bring it back');

-- history of a status change
select api.decide('alfa', array['OPP-9001-A'], 'decyzja', '{"OPP-9001-A":{"state":"odrzucone_claude","decided_at":null}}');
select is((select author from api.history('alfa', 'OPP-9001-A') limit 1), 'Tester',
          'the history says who made the change');

-- what somebody has decided on is not a typing mistake any more
insert into grants.member (id, email, name, role, auth_id) values
  ('11111111-1111-1111-1111-111111111112', 'ola@example.test', 'Ola Testowa', 'member', '99999999-9999-9999-9999-999999999992');
insert into grants.member_project (member_id, project_id) values
  ('11111111-1111-1111-1111-111111111112', '22222222-2222-2222-2222-222222222222');
create temporary table typed as select
  api.add_item('alfa', 'Wzięty', 'program') as taken, api.add_item('alfa', 'Pomyłka', 'program') as mistake;
select api.decide('alfa', array[(select taken from typed)], 'przygotowanie',
  (select jsonb_build_object(taken, '{"state":"ocena","decided_at":null}'::jsonb) from typed), null, null,
  '11111111-1111-1111-1111-111111111112');
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999992","email":"ola@example.test"}';
select throws_ok($$ select api.remove_item('alfa', (select taken from typed)) $$, '42501', 'not_an_owner',
                 'a member cannot make a programme the owner took disappear');
select is(api.remove_item('alfa', (select mistake from typed)), 1, 'one nobody decided on can go');
select lives_ok($$ select api.remove_item('alfa', api.add_item('alfa', 'Wniosek', 'zgloszenie')) $$,
                'and so can an application added by mistake');
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","email":"tester@example.test"}';
select is(api.remove_item('alfa', (select taken from typed)), 1, 'the owner can remove it');

select * from finish();
rollback;
