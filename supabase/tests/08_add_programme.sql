-- A programme typed in by a person: its key, where it lands, and recognising one we already have.
begin;
select plan(34);

insert into grants.member (id, email, name, role, auth_id) values
  ('11111111-1111-1111-1111-111111111112', 'ola@example.test', 'Ola Testowa', 'member',
   '99999999-9999-9999-9999-999999999992');
insert into grants.project (id, code, name) values
  ('22222222-2222-2222-2222-222222222222', 'alfa', 'Projekt Alfa'),
  ('33333333-3333-3333-3333-333333333333', 'beta', 'Projekt Beta');
insert into grants.member_project (member_id, project_id) values
  ('11111111-1111-1111-1111-111111111112', '22222222-2222-2222-2222-222222222222');
insert into grants.opportunity (id, opp_no, name, url) values
  ('44444444-4444-4444-4444-444444444441', 'OPP-9001', 'Odrzucony', 'https://example.test/odrzucony/'),
  ('44444444-4444-4444-4444-444444444442', 'OPP-9002', 'Tylko w beta', 'https://example.test/beta');
insert into grants.item (project_id, item_type, legacy_key, opportunity_id, title, seed_status) values
  ('22222222-2222-2222-2222-222222222222', 'program', 'OPP-9001-A',
   '44444444-4444-4444-4444-444444444441', 'Odrzucony', 'nie'),
  ('33333333-3333-3333-3333-333333333333', 'program', 'OPP-9002-B',
   '44444444-4444-4444-4444-444444444442', 'Tylko w beta', 'decyzja');

set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999992","email":"ola@example.test"}';

select matches(api.add_item('alfa', '  Nowy nabór ', 'program', null, ' https://example.test/nabor ', '2099-05-01'),
               '^OWN-[0-9]{4,}$', 'a programme gets its own key');
select is((select state from api.items('alfa') where title = 'Nowy nabór'), 'ocena', 'and goes to the queue');
select is((select deadline_on from api.items('alfa') where title = 'Nowy nabór'), date '2099-05-01', 'with its deadline');
select results_eq($$ select item_type, url, added_by_hand, status from api.items('alfa') where title = 'Nowy nabór' $$,
                  $$ values ('program', 'https://example.test/nabor', true, 'decyzja') $$, 'and its link');
select is((select count(*)::int from grants.opportunity where opp_no is null and name = 'Nowy nabór'), 1,
          'its facts have no programme number until the import knows it');

-- recognising
select throws_like($$ select api.add_item('alfa', 'Inna nazwa', 'program', null, 'https://EXAMPLE.test/nabor/') $$,
                   'already_exists: OWN-%', 'the same link is recognised');
select throws_like($$ select api.add_item('alfa', 'nowy NABÓR', 'program') $$,
                   'already_exists: OWN-%', 'and the same name');
select throws_ok($$ select api.add_item('alfa', 'Odrzucony', 'program') $$,
                 'P0001', 'already_exists: OPP-9001-A', 'also when we already turned it down');
select throws_ok($$ select api.add_item('alfa', 'Coś innego', 'program', null, 'https://example.test/odrzucony') $$,
                 'P0001', 'already_exists: OPP-9001-A', 'by its link too');
select lives_ok($$ select api.add_item('alfa', 'Inna nazwa', 'program', null, 'https://example.test/nabor', null, true) $$,
                'one page can announce several calls, so the person can insist');
select lives_ok($$ select api.add_item('alfa', 'Tylko w beta', 'program', null, 'https://example.test/beta') $$,
                'a programme of another project does not get in the way');
select lives_ok($$ select api.add_item('alfa', 'Nowy nabór', 'zadanie') $$,
                'a task may have the name of a programme');

select throws_ok(format($$ select api.add_item('alfa', 'Coś innego', 'program', null, %L) $$, u),
                 'P0001', 'already_exists: OPP-9001-A', 'the same page written differently: ' || u)
from unnest(array['http://example.test/odrzucony', 'https://www.example.test/odrzucony/',
                  'https://example.test/odrzucony?utm_source=newsletter&utm_medium=email',
                  'https://example.test/odrzucony/?fbclid=abc#warunki']) u;
select throws_ok($$ select api.add_item('alfa', '  ODRZUCONY' || chr(10), 'program') $$,
                 'P0001', 'already_exists: OPP-9001-A', 'and a name with other spaces');
select is(private.name_key('Nowy' || chr(160) || ' Nabór'), private.name_key('nowy nabór'), 'a space copied from a web page is a space');
select isnt(private.link_key(a), private.link_key(b), 'another page: ' || b)
from (values ('https://example.test/nabor?id=1', 'https://example.test/nabor?id=2'),
             ('https://example.test/#/nabor/1',  'https://example.test/#/nabor/2'),
             ('https://example.test/a',          'https://example.test/b')) v(a, b);
select is(private.link_key('https://example.test/nabor?id=1&utm_campaign=x'), private.link_key('http://example.test/nabor/?id=1'),
          'what selects the page is kept');

-- refusals
select throws_ok($$ select api.add_item('alfa', 'Zły link', 'program', null, 'javascript:alert(1)') $$,
                 'P0001', 'bad_value', 'only http and https links');
select throws_ok($$ select api.add_item('alfa', 'Zły link', 'program', null, 'https://') $$,
                 'P0001', 'bad_value', 'with an address behind them');
select throws_ok($$ select api.add_item('alfa', ' ', 'program') $$, 'P0001', 'bad_value', 'a name is needed');
select throws_ok($$ select api.add_item('alfa', 'Zadanie', 'zadanie', null, 'https://example.test/x') $$,
                 'P0001', 'bad_value', 'a link belongs to a programme');
select throws_ok($$ select api.add_item('alfa', 'Coś', 'wymyslone') $$, 'P0001', 'bad_value', 'an unknown type');
select throws_ok($$ select api.add_item('alfa', 'Coś', null) $$, 'P0001', 'bad_value', 'no type');
select throws_ok($$ select api.add_item('beta', 'Nowy', 'program') $$,
                 'P0001', 'unknown_project', 'nothing is added to a project the person cannot see');

-- removing and keys
select lives_ok($$ select api.remove_item('alfa', (select key from api.items('alfa') where title = 'Inna nazwa')) $$,
                'a typed-in programme can be removed');
select lives_ok($$ select api.remove_item('alfa', (select key from api.items('alfa') where title = 'Tylko w beta')) $$,
                'and so can the next one');
select lives_ok($$ select api.add_item('alfa', 'Tylko w beta', 'program', null, 'https://example.test/beta') $$,
                'after which the same programme can be added again');
create temporary table before_rename as
  select max(substring(legacy_key from 5)::bigint) as n from grants.item where legacy_key like 'OWN-%';
update grants.item set deleted_at = now(), legacy_key = 'OPP-9777-A'
 where legacy_key like 'OWN-%' and substring(legacy_key from 5)::bigint = (select n from before_rename);
select cmp_ok(substring(api.add_item('alfa', 'Po zmianie klucza', 'zadanie') from 5)::bigint, '>',
              (select n from before_rename), 'a key is never handed out twice');
select cmp_ok((select count(*) from grants.item where legacy_key like 'OWN-%'), '=',
              (select count(distinct legacy_key) from grants.item where legacy_key like 'OWN-%'),
              'and stays unique');

select * from finish();
rollback;
