-- The owner decides who sees which project, invites people, and lets them in with a link that works once.
begin;
select plan(73);

insert into grants.member (id, email, name, role, auth_id) values
  ('11111111-1111-1111-1111-111111111111', 'jan@example.test', 'Jan Testowy', 'owner', '99999999-9999-9999-9999-999999999991'),
  ('11111111-1111-1111-1111-111111111112', 'ola@example.test', 'Ola Testowa', 'member', '99999999-9999-9999-9999-999999999992');
insert into grants.project (id, code, name, position) values
  ('22222222-2222-2222-2222-222222222222', 'alfa', 'Projekt Alfa', 101),
  ('33333333-3333-3333-3333-333333333333', 'beta', 'Projekt Beta', 102);
insert into grants.member_project (member_id, project_id) values
  ('11111111-1111-1111-1111-111111111112', '22222222-2222-2222-2222-222222222222');
-- Ola leads one programme in progress and one that has ended
insert into grants.opportunity (id, opp_no, name) values ('44444444-4444-4444-4444-444444444441', 'OPP-9101', 'Nabór');
insert into grants.item (project_id, item_type, legacy_key, title, opportunity_id, seed_status, status, owner_id)
select '22222222-2222-2222-2222-222222222222', t.type, t.key, t.key, t.opportunity::uuid, 'decyzja', t.status, m.id
from (values ('program',    'OPP-9101-A', '44444444-4444-4444-4444-444444444441', 'przygotowanie', 'ola@example.test'),
             ('zgloszenie', 'APP-9101',   null,                                   'odrzucone',     'ola@example.test'),
             ('zgloszenie', 'APP-9102',   null,                                   'zlozone',       'jan@example.test')) t(type, key, opportunity, status, lead)
join grants.member m on m.email = t.lead;

create function pg_temp.act_as(p_email text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('email', p_email, 'sub', auth_id)::text, true)
  from grants.member where email = p_email $$;
-- the panel without the accounts and the projects of the seed
create function pg_temp.panel() returns table (
  name text, email text, role text, projects text[], seen_on date, link_until date, leads_unseen integer)
language sql as $$
  select a.name, a.email, a.role, array(select p from unnest(a.projects) p where p in ('alfa', 'beta')), a.seen_on, a.link_until, a.leads_unseen
  from api.access() a where a.email like '%@example.test' $$;
-- one tick for Ola, and what the panel shows of her afterwards
create function pg_temp.tick(p_project text, p_on boolean) returns table (projects text[], leads_unseen integer)
language sql as $$
  select t.projects, t.leads_unseen from api.set_access('11111111-1111-1111-1111-111111111112', p_project, p_on) t $$;
create temporary table link (n int primary key, token text);

-- ---- only the owner
select throws_ok($$ select * from api.access() $$, '42501', 'not_a_member', 'the panel needs an account');
select throws_ok($$ select * from pg_temp.tick('alfa', true) $$, '42501', 'not_a_member', 'so does changing it');
select throws_ok($$ select api.add_person('Ewa Kos', 'ewa@example.test', array['alfa']) $$, '42501', 'not_a_member', 'and inviting');
select throws_ok($$ select api.new_link('11111111-1111-1111-1111-111111111112') $$, '42501', 'not_a_member', 'and a new link');
select pg_temp.act_as('ola@example.test');
select throws_ok($$ select * from api.access() $$, '42501', 'not_an_owner', 'a member does not see who has access');
select throws_ok($$ select * from pg_temp.tick('beta', true) $$, '42501', 'not_an_owner',
                 'a member cannot give access, not even to themselves');
select throws_ok($$ select api.add_person('Ewa Kos', 'ewa@example.test', array['alfa']) $$, '42501', 'not_an_owner', 'cannot invite');
select throws_ok($$ select api.new_link('11111111-1111-1111-1111-111111111111') $$, '42501', 'not_an_owner',
                 'and cannot get a link to somebody''s account');

-- ---- when somebody was last in
select is((select m.seen_on from grants.member m where m.email = 'ola@example.test'), null, 'nobody has seen Ola yet');
select is((select name from api.me()), 'Ola Testowa', 'opening the app');
select is((select m.seen_on from grants.member m where m.email = 'ola@example.test'), private.today(), 'leaves the day');

-- ---- the panel
select pg_temp.act_as('jan@example.test');
select results_eq($$ select * from pg_temp.panel() $$,
  $$ values ('Jan Testowy', 'jan@example.test', 'owner',  array['alfa','beta'], null::date,      null::date, 0),
            ('Ola Testowa', 'ola@example.test', 'member', array['alfa'],        private.today(), null::date, 0) $$,
  'the owner comes first and sees everything, a member what they were given');
select is((select a.id from api.access() a where a.email = 'ola@example.test'), '11111111-1111-1111-1111-111111111112'::uuid,
          'every row comes with an id');

-- ---- giving and taking access
select results_eq($$ select * from pg_temp.tick('beta', true) $$, $$ values (array['alfa','beta'], 0) $$, 'a second project');
select results_eq($$ select * from pg_temp.tick('beta', true) $$, $$ values (array['alfa','beta'], 0) $$, 'given twice is given once');
select results_eq($$ select * from pg_temp.tick('alfa', false) $$, $$ values (array['beta'], 1) $$,
                  'taking one back leaves the other, and tells how many programmes in progress the person leads and does not see');
select results_eq($$ select * from pg_temp.tick('alfa', false) $$, $$ values (array['beta'], 1) $$, 'taken twice is the same');
select results_eq($$ select * from pg_temp.tick('beta', false) $$, $$ values (array[]::text[], 1) $$, 'and still so when nothing is left');
select is((select leads_unseen from pg_temp.panel() where email = 'ola@example.test'), 1, 'the list says it for as long as it is true');
select is((select owner from api.items('alfa') where key = 'OPP-9101-A'), 'Ola Testowa', 'the programme still says who led it');
select results_eq($$ select * from pg_temp.tick('beta', true) $$, $$ values (array['beta'], 1) $$, 'and another project changes nothing about that');
select throws_ok($$ select api.set_access('11111111-1111-1111-1111-111111111111', 'alfa', false) $$, 'P0001', 'bad_value',
                 'the owner cannot lose access');
select throws_ok($$ select api.set_access('11111111-1111-1111-1111-111111111119', 'alfa', true) $$, 'P0001', 'bad_value', 'nobody unknown gets it');
select throws_ok($$ select * from pg_temp.tick('nie-ma', true) $$, 'P0001', 'unknown_project',
                 'nor to a project that does not exist');
select throws_ok($$ select * from pg_temp.tick('alfa', null) $$, 'P0001', 'bad_value', 'yes or no, nothing else');
select pg_temp.act_as('ola@example.test');
select throws_ok($$ select * from api.items('alfa') $$, 'P0001', 'unknown_project', 'access taken away is gone at once');
select lives_ok($$ select * from api.items('beta') $$, 'and access given works at once');

-- ---- inviting
select pg_temp.act_as('jan@example.test');
insert into link values (1, api.add_person('  Ewa Kos ', ' Ewa@Example.test ', array['beta','alfa']));
select matches((select token from link where n = 1), '^[0-9a-f]{32}$', 'an invitation is a link nobody can guess');
select results_eq($$ select * from pg_temp.panel() where name = 'Ewa Kos' $$,
  $$ values ('Ewa Kos', 'ewa@example.test', 'member', array['alfa','beta'], null::date, private.today() + 7, 0) $$,
  'the person is on the list, tidied up, and the link works for a week');
select is((select count(*)::int from grants.invitation i where i::text like '%' || (select token from link where n = 1) || '%'), 0,
          'the link itself is not kept');
select is((select i.token_hash from grants.invitation i), sha256(convert_to((select token from link where n = 1), 'UTF8')),
          'only its fingerprint');
select throws_ok($$ select api.add_person('Ktoś inny', 'EWA@example.test', array['alfa']) $$, 'P0001', 'already_exists',
                 'one address is one person');
select is((select name from pg_temp.panel() where email = 'ewa@example.test'), 'Ewa Kos', 'who stays as they were');
select throws_ok($$ select api.add_person('  ', 'nowa@example.test', array['alfa']) $$, 'P0001', 'bad_value', 'a name is needed');
select throws_ok($$ select api.add_person(repeat('a', 81), 'nowa@example.test', array['alfa']) $$, 'P0001', 'bad_value', 'of a sensible length');
select throws_ok($$ select api.add_person('Nowa', null, array['alfa']) $$, 'P0001', 'bad_value', 'and an address');
-- the account service would refuse these only when the person comes to set a password
select throws_ok(format('select api.add_person(%L, %L, %L)', 'Nowa', a, '{alfa}'), 'P0001', 'bad_value', 'not ' || a)
from unnest(array['nowa.example.test', 'nowa kowalska@example.test', 'nowa@example.test,', 'nowa@example.test.', '<nowa@example.test>',
                  'mailto:nowa@example.test', '"nowa"@example.test', 'świeża@example.test', 'nowa@świeża.test', 'nowa@example..test',
                  'nowa@example', 'nowa@example-.test', E'nowa\u200b@example.test']) a;
select lives_ok(format('select api.add_person(%L, %L, %L)', 'Nowa', a, '{alfa}'), 'but ' || a)
from unnest(array['nowa.kowalska+granty@biuro.example-1.test', 'o''nowa_%-&@example.test']) a;
delete from grants.member where name = 'Nowa';
select throws_ok($$ select api.add_person('Nowa', 'nowa@example.test', array['alfa','nie-ma']) $$, 'P0001', 'unknown_project',
                 'and projects that exist');
select is((select count(*)::int from pg_temp.panel()), 3, 'none of this added anybody');

-- ---- what the link says
select results_eq($$ select i.name, i.email, i.projects, i.account_id from private.invited((select token from link where n = 1)) i $$,
  $$ values ('Ewa Kos', 'ewa@example.test', array['alfa','beta'], null::uuid) $$, 'the link says whom it is for and what they will see');
select is_empty($$ select * from private.invited(repeat('0', 32)) $$, 'another one says nothing');
select is_empty($$ select * from private.invited(null) $$, 'nor does none');
insert into auth.users (id, email) values ('99999999-9999-9999-9999-999999999993', 'EWA@example.test');
select is((select i.account_id from private.invited((select token from link where n = 1)) i), '99999999-9999-9999-9999-999999999993'::uuid,
          'an account with that address is found, so its password can be replaced');
update grants.invitation set last_day = private.today() where true;
select isnt_empty($$ select * from private.invited((select token from link where n = 1)) $$, 'it works until the end of its last day');
update grants.invitation set last_day = private.today() - 1 where true;
select is_empty($$ select * from private.invited((select token from link where n = 1)) $$, 'a link that has run out says nothing');
select is((select link_until from pg_temp.panel() where name = 'Ewa Kos'), null, 'and the panel does not call it valid');

-- ---- a new link
insert into link values (2, api.new_link((select id from api.access() where name = 'Ewa Kos')));
select is((select i.name from private.invited((select token from link where n = 2)) i), 'Ewa Kos', 'a new link works');
insert into link values (3, api.new_link((select id from api.access() where name = 'Ewa Kos')));
select is_empty($$ select * from private.invited((select token from link where n = 2)) $$, 'until there is a newer one');
select is((select count(*)::int from grants.invitation), 1, 'so a person has one at a time');

-- ---- nobody comes in beside the link
select set_config('request.jwt.claims', '{"sub":"99999999-9999-9999-9999-999999999993","email":"ewa@example.test"}', true);
select throws_ok($$ select * from api.me() $$, '42501', 'not_a_member', 'an account under the invited address does not let anybody in');
update grants.invitation set last_day = private.today() - 1 where true;
select throws_ok($$ select * from api.me() $$, '42501', 'not_a_member', 'not even once the link has run out');
delete from grants.invitation where true; -- what "start" does, once the password is that of whoever has the link
select is((select name from api.me()), 'Ewa Kos', 'only when the link has been used');
select pg_temp.act_as('jan@example.test');

-- ---- a link for somebody who comes in already
insert into link values (4, api.new_link('11111111-1111-1111-1111-111111111112'));
insert into auth.users (id, email) values ('99999999-9999-9999-9999-999999999992', 'ola.nowa@example.test');
select results_eq($$ select i.account_id, i.email from private.invited((select token from link where n = 4)) i $$,
  $$ values ('99999999-9999-9999-9999-999999999992'::uuid, 'ola.nowa@example.test') $$,
  'for somebody who already comes in, it is their own account, with the address they sign in with');
select throws_ok($$ select api.new_link('11111111-1111-1111-1111-111111111111') $$, 'P0001', 'bad_value', 'there is no link to the owner''s account');
select throws_ok($$ select api.new_link('11111111-1111-1111-1111-111111111119') $$, 'P0001', 'bad_value', 'or to nobody''s');
update grants.member set role = 'owner' where email = 'ola@example.test';
select is_empty($$ select * from private.invited((select token from link where n = 4)) $$,
                'a link given to a member stops working when they become an owner');

-- ---- signed out
select set_config('request.jwt.claims', '', true);
set local role authenticated;
select throws_ok($$ select * from grants.invitation $$, '42501', null, 'nobody reads the invitations directly');
select throws_ok($$ select * from private.invited('x') $$, '42501', null, 'or asks about a link outside the server');
set local role anon;
select throws_ok($$ select api.new_link('11111111-1111-1111-1111-111111111112') $$, '42501', null, 'and without an account nothing answers');
reset role;

select * from finish();
rollback;
