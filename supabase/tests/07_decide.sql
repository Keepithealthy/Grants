-- Deciding: who may, from where, on what they saw; what is recorded; and undoing it.
begin;
select plan(103);

insert into grants.member (id, email, name, role, auth_id) values
  ('11111111-1111-1111-1111-111111111111', 'jan@example.test',  'Jan Testowy', 'owner',
   '99999999-9999-9999-9999-999999999991'),
  ('11111111-1111-1111-1111-111111111112', 'ola@example.test',  'Ola Testowa', 'member',
   '99999999-9999-9999-9999-999999999992'),
  ('11111111-1111-1111-1111-111111111113', 'ewa@example.test',  'Ewa Bezdostępu', 'member', null);
insert into grants.project (id, code, name) values
  ('22222222-2222-2222-2222-222222222222', 'alfa', 'Projekt Alfa'),
  ('33333333-3333-3333-3333-333333333333', 'beta', 'Projekt Beta');
insert into grants.member_project (member_id, project_id) values
  ('11111111-1111-1111-1111-111111111112', '22222222-2222-2222-2222-222222222222');

create function pg_temp.prog(p_key text, p_seed text default 'decyzja', p_project text default 'alfa')
returns void language plpgsql as $$
declare v_opp uuid;
begin
  insert into grants.opportunity (opp_no, name, deadline_on, call_state)
  values (left(p_key, 8), 'Nabór ' || p_key, private.today() + 30, 'aktywny') returning id into v_opp;
  insert into grants.item (project_id, item_type, legacy_key, title, opportunity_id, seed_status, imported_at)
  select id, 'program', p_key, 'Nabór ' || p_key, v_opp, p_seed, now() - interval '30 days'
  from grants.project where code = p_project;
end $$;
select pg_temp.prog('OPP-9001-A');
select pg_temp.prog('OPP-9002-A');
select pg_temp.prog('OPP-9003-B', p_project => 'beta');
select pg_temp.prog('OPP-9004-A', 'nie');
select pg_temp.prog('OPP-9005-A', 'nie');
select pg_temp.prog('OPP-9006-A', 'obserwuje');
select pg_temp.prog('OPP-9007-A');
insert into grants.item (project_id, item_type, legacy_key, title, seed_status, seed_submitted_on) values
  ('22222222-2222-2222-2222-222222222222', 'zgloszenie', 'APP-9001', 'Dawne zgłoszenie', 'wyjasnic', '2026-03-01'),
  ('22222222-2222-2222-2222-222222222222', 'zadanie',    'ACT-9001', 'Zadanie', 'otwarte', null);

create function pg_temp.st(p_key text) returns text language sql as $$
  select state from api.items('alfa') where key = p_key $$;
create function pg_temp.act_as(p_email text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('email', p_email, 'sub', auth_id)::text, true)
  from grants.member where email = p_email $$;
-- what a person has on screen: the state named in the test, when the row was last decided on, and its deadline
create function pg_temp.saw(p_states jsonb) returns jsonb language sql as $$
  select jsonb_object_agg(s.key, jsonb_build_object('state', s.value, 'decided_at', i.decided_at,
                                                    'deadline_on', coalesce(i.due_on, o.deadline_on, i.seed_due_on)))
  from jsonb_each(p_states) s
  left join grants.item i on i.legacy_key = s.key
  left join grants.opportunity o on o.id = i.opportunity_id $$;
-- now() stands still inside a transaction, so earlier decisions are moved into the past by hand
create function pg_temp.age(p_key text, p_by interval) returns void language sql as $$
  update grants.item set decided_at = decided_at - p_by where legacy_key = p_key;
  update grants.status_change set changed_at = changed_at - p_by
   where item_id = (select id from grants.item where legacy_key = p_key) $$;

select throws_ok($$ select api.decide('alfa', array['OPP-9001-A'], 'zgoda', pg_temp.saw('{"OPP-9001-A":"ocena"}')) $$,
                 '42501', 'not_a_member', 'deciding needs an account');

-- ---- a member
select pg_temp.act_as('ola@example.test');
select is(api.decide('alfa', array['OPP-9001-A'], 'zgoda', pg_temp.saw('{"OPP-9001-A":"ocena"}')), 1, 'anyone can propose');
select is(pg_temp.st('OPP-9001-A'), 'zgoda', 'and the programme waits for the owner');
select is((select decided_by_name from api.items('alfa') where key = 'OPP-9001-A'), 'Ola Testowa', 'who decided is kept');
select is((select decided_at from api.items('alfa') where key = 'OPP-9001-A'), now(), 'and when');

select throws_ok($$ select api.decide('alfa', array['OPP-9001-A'], 'nie', pg_temp.saw('{"OPP-9001-A":"ocena"}'), 'powód') $$,
                 'P0001', 'changed_meanwhile: OPP-9001-A', 'a decision made on an old view is refused');
select throws_ok($$ select api.decide('alfa', array['OPP-9001-A','OPP-9002-A'], 'obserwuje',
                    pg_temp.saw('{"OPP-9001-A":"ocena","OPP-9002-A":"ocena"}')) $$,
                 'P0001', 'changed_meanwhile: OPP-9001-A', 'one stale row stops the whole bulk change');
select is(pg_temp.st('OPP-9002-A'), 'ocena', 'and the other row is untouched');
select throws_ok($$ select api.decide('alfa', array['OPP-9001-A','OPP-9002-A'], 'obserwuje', pg_temp.saw('{"OPP-9002-A":"zgoda"}')) $$,
                 'P0001', 'changed_meanwhile: OPP-9001-A, OPP-9002-A', 'every stale row is named, also one not mentioned');

select throws_ok($$ select api.decide('alfa', array['OPP-9001-A'], 'przygotowanie', pg_temp.saw('{"OPP-9001-A":"zgoda"}'), null, null,
                    '11111111-1111-1111-1111-111111111112') $$,
                 '42501', 'not_an_owner', 'a member cannot take a programme');
select throws_ok($$ select api.decide('alfa', array['OPP-9002-A'], 'zlozone', pg_temp.saw('{"OPP-9002-A":"ocena"}')) $$,
                 'P0001', 'bad_value', 'nor reach a stage from the queue');
select throws_ok($$ select api.decide('alfa', array['OPP-9002-A'], 'przyznane', pg_temp.saw('{"OPP-9002-A":"ocena"}')) $$,
                 'P0001', 'bad_value', 'nor enter a result there');
select throws_ok($$ select api.decide('alfa', array['OPP-9002-A'], 'nie', pg_temp.saw('{"OPP-9002-A":"ocena"}'), '  ') $$,
                 'P0001', 'bad_value', 'turning down needs a reason');
select throws_ok($$ select api.decide('alfa', array['OPP-9002-A'], 'nie', pg_temp.saw('{"OPP-9002-A":"ocena"}'), repeat('a',301)) $$,
                 'P0001', 'bad_value', 'of at most 300 characters');
select throws_ok($$ select api.decide('alfa', array['OPP-9002-A'], 'wyjasnic', pg_temp.saw('{"OPP-9002-A":"ocena"}')) $$,
                 'P0001', 'bad_value', 'asking needs a question');
select throws_ok($$ select api.decide('alfa', array['OPP-9002-A'], 'wyjasnic', pg_temp.saw('{"OPP-9002-A":"ocena"}'), null, repeat('a',1001)) $$,
                 'P0001', 'bad_value', 'of at most 1000 characters');
select throws_ok($$ select api.decide('alfa', array['OPP-9002-A'], 'zrobione', pg_temp.saw('{"OPP-9002-A":"ocena"}')) $$,
                 'P0001', 'bad_value', 'a task status is not a decision');
select throws_ok($$ select api.decide('alfa', array['OPP-9002-A'], 'wymyslony', pg_temp.saw('{"OPP-9002-A":"ocena"}')) $$,
                 'P0001', 'bad_value', 'nor is an invented one');
select throws_ok($$ select api.decide('alfa', array['OPP-9002-A'], null, pg_temp.saw('{"OPP-9002-A":"ocena"}')) $$,
                 'P0001', 'bad_value', 'nor nothing');
select throws_ok($$ select api.decide('alfa', array['OPP-9002-A'], 'zgoda', null) $$,
                 'P0001', 'bad_value', 'what the person saw has to be said');
select throws_ok($$ select api.decide('beta', array['OPP-9003-B'], 'zgoda', pg_temp.saw('{"OPP-9003-B":"ocena"}')) $$,
                 'P0001', 'unknown_project', 'no access, no decision');
select throws_ok($$ select api.decide('alfa', array['OPP-9003-B'], 'zgoda', pg_temp.saw('{"OPP-9003-B":"ocena"}')) $$,
                 'P0001', 'unknown_item', 'also not through a project the person can see');
select throws_ok($$ select api.decide('alfa', array['OPP-9002-A','nie-ma'], 'zgoda',
                    pg_temp.saw('{"OPP-9002-A":"ocena","nie-ma":"ocena"}')) $$,
                 'P0001', 'unknown_item', 'one unknown key stops everything');
select throws_ok($$ select api.decide('alfa', array[]::text[], 'zgoda', '{}') $$,
                 'P0001', 'unknown_item', 'and so does no key at all');
select is(pg_temp.st('OPP-9002-A'), 'ocena', 'none of this changed the row');

select is(api.decide('alfa', array['OPP-9002-A','OPP-9002-A'], 'nie', pg_temp.saw('{"OPP-9002-A":"ocena"}'), '  Nie nasz temat '), 1,
          'the same key twice is one row');
select results_eq($$ select status, reason from api.items('alfa') where key = 'OPP-9002-A' $$,
                  $$ values ('nie', 'Nie nasz temat') $$, 'the reason is kept, trimmed');
select results_eq($$ select kind, author, from_status, to_status, body from api.history('alfa','OPP-9002-A') $$,
                  $$ values ('decyzja','Ola Testowa','decyzja','nie','Nie nasz temat') $$, 'the history says who, what and why');
select api.decide('alfa', array['OPP-9002-A'], 'wyjasnic', pg_temp.saw('{"OPP-9002-A":"nie_dla_nas"}'), null, 'Czy trzeba spółki?');
select results_eq($$ select state, question, reason from api.items('alfa') where key = 'OPP-9002-A' $$,
                  $$ values ('pytanie', 'Czy trzeba spółki?', null::text) $$, 'a changed decision replaces the reason with the question');
select api.decide('alfa', array['OPP-9002-A'], 'odpuszczone', pg_temp.saw('{"OPP-9002-A":"pytanie"}'));
select results_eq($$ select state, question from api.items('alfa') where key = 'OPP-9002-A' $$,
                  $$ values ('odpuszczone', null::text) $$, 'and the question goes with the next one');
select api.decide('alfa', array['OPP-9002-A'], 'decyzja', pg_temp.saw('{"OPP-9002-A":"odpuszczone"}'));
select is(pg_temp.st('OPP-9002-A'), 'ocena', 'anyone can bring a programme back to the queue');
select is(api.decide('alfa', array['OPP-9004-A','OPP-9005-A'], 'decyzja',
                     pg_temp.saw('{"OPP-9004-A":"odrzucone_claude","OPP-9005-A":"odrzucone_claude"}')), 2,
          'programmes Claude turned down are restored in bulk');

-- ---- the owner
select pg_temp.act_as('jan@example.test');
select throws_ok($$ select api.decide('alfa', array['OPP-9001-A'], 'przygotowanie', pg_temp.saw('{"OPP-9001-A":"zgoda"}')) $$,
                 'P0001', 'bad_value', 'taking needs a person');
select throws_ok($$ select api.decide('alfa', array['OPP-9001-A'], 'przygotowanie', pg_temp.saw('{"OPP-9001-A":"zgoda"}'), null, null,
                    '11111111-1111-1111-1111-111111111113') $$,
                 'P0001', 'bad_value', 'with access to the project');
select is(api.decide('alfa', array['OPP-9001-A'], 'przygotowanie', pg_temp.saw('{"OPP-9001-A":"zgoda"}'), null, null,
                     '11111111-1111-1111-1111-111111111112'), 1, 'the owner takes it');
select results_eq($$ select state, owner from api.items('alfa') where key = 'OPP-9001-A' $$,
                  $$ values ('w_toku','Ola Testowa') $$, 'and picks who leads');
select is((select body from api.history('alfa','OPP-9001-A') where to_status = 'przygotowanie'), 'Ola Testowa',
          'the history names the person');

-- ---- stages, as the member
select pg_temp.act_as('ola@example.test');
select throws_ok($$ select api.decide('alfa', array['OPP-9001-A'], 'decyzja', pg_temp.saw('{"OPP-9001-A":"w_toku"}')) $$,
                 '42501', 'not_an_owner', 'only the owner changes a taken programme');
select throws_ok($$ select api.decide('alfa', array['OPP-9001-A'], 'nie', pg_temp.saw('{"OPP-9001-A":"w_toku"}'), 'powód') $$,
                 'P0001', 'bad_value', 'and it cannot be turned down straight away');
select throws_ok($$ select api.decide('alfa', array['OPP-9001-A'], 'odpuszczone', pg_temp.saw('{"OPP-9001-A":"w_toku"}')) $$,
                 '42501', 'not_an_owner', 'nor let go by anyone else');
select is(api.decide('alfa', array['OPP-9001-A'], 'zlozone', pg_temp.saw('{"OPP-9001-A":"w_toku"}')), 1, 'anyone can mark it submitted');
select results_eq($$ select state, submitted_on, owner from api.items('alfa') where key = 'OPP-9001-A' $$,
                  $$ values ('w_toku', private.today(), 'Ola Testowa') $$, 'with today''s date, and the person stays');
select api.save('alfa', array['OPP-9001-A'], '{"submitted_on":"2026-12-01"}');
select api.decide('alfa', array['OPP-9001-A'], 'odrzucone', pg_temp.saw('{"OPP-9001-A":"w_toku"}'));
select results_eq($$ select state, submitted_on from api.items('alfa') where key = 'OPP-9001-A' $$,
                  $$ values ('zakonczone', date '2026-12-01') $$, 'the result keeps the date of submission');
select throws_ok($$ select api.decide('alfa', array['OPP-9001-A'], 'decyzja', pg_temp.saw('{"OPP-9001-A":"zakonczone"}')) $$,
                 '42501', 'not_an_owner', 'a finished programme is reopened by the owner');
select pg_temp.age('OPP-9001-A', interval '2 days');
update grants.opportunity set deadline_changed_at = now() - interval '1 day', deadline_on = private.today() + 90
 where opp_no = 'OPP-9001';
select is(api.decide('alfa', array['OPP-9001-A'], 'decyzja', pg_temp.saw('{"OPP-9001-A":"zakonczone"}')), 1,
          'or by anyone once there is a new edition');
select results_eq($$ select state, owner, submitted_on from api.items('alfa') where key = 'OPP-9001-A' $$,
                  $$ values ('ocena', null::text, null::date) $$, 'which starts without a person and a date');

-- ---- applications and tasks
select throws_ok($$ select api.decide('alfa', array['APP-9001'], 'obserwuje', pg_temp.saw('{"APP-9001":"zakonczone"}')) $$,
                 'P0001', 'bad_value', 'an application only takes stages');
select throws_ok($$ select api.decide('alfa', array['APP-9001'], 'decyzja', pg_temp.saw('{"APP-9001":"zakonczone"}')) $$,
                 'P0001', 'bad_value', 'and never goes to the queue');
select api.decide('alfa', array['APP-9001'], 'zlozone', pg_temp.saw('{"APP-9001":"zakonczone"}'));
select results_eq($$ select state, submitted_on from api.items('alfa') where key = 'APP-9001' $$,
                  $$ values ('w_toku', date '2026-03-01') $$, 'the imported submission date is not replaced by today''s');
select throws_ok($$ select api.decide('alfa', array['ACT-9001'], 'nie', pg_temp.saw('{"ACT-9001":null}'), 'powód') $$,
                 'P0001', 'bad_value', 'a task takes no decision');
select pg_temp.act_as('jan@example.test');
select is(api.decide('alfa', array['APP-9001'], 'przygotowanie', pg_temp.saw('{"APP-9001":"w_toku"}')), 1,
          'an application can be in preparation without a person');
select is((select submitted_on from grants.item where legacy_key = 'APP-9001'), null, 'and is no longer submitted');
select is(api.decide('alfa', array['OPP-9007-A'], 'przygotowanie', pg_temp.saw('{"OPP-9007-A":"ocena"}'), null, null,
                     '11111111-1111-1111-1111-111111111112'), 1, 'the owner can take a programme straight from the queue');
select api.decide('alfa', array['OPP-9007-A'], 'zlozone', pg_temp.saw('{"OPP-9007-A":"w_toku"}'));
select is(api.decide('alfa', array['OPP-9007-A'], 'przygotowanie', pg_temp.saw('{"OPP-9007-A":"w_toku"}')), 1,
          'going back to preparation keeps the person');
select results_eq($$ select owner, submitted_on from api.items('alfa') where key = 'OPP-9007-A' $$,
                  $$ values ('Ola Testowa', null::date) $$, 'and drops the date of submission');
select is(api.decide('alfa', array['OPP-9007-A'], 'odpuszczone', pg_temp.saw('{"OPP-9007-A":"w_toku"}')), 1,
          'the owner lets a taken programme go in one step');
select is(pg_temp.st('OPP-9007-A'), 'odpuszczone', 'and it is not in progress any more');
select api.decide('alfa', array['OPP-9007-A'], 'cofnij', '{}');
select results_eq($$ select state, owner from api.items('alfa') where key = 'OPP-9007-A' $$,
                  $$ values ('w_toku', 'Ola Testowa') $$, 'which can be undone, and the person is still there');
select throws_ok($$ select api.decide('alfa', array['APP-9001'], 'odpuszczone', pg_temp.saw('{"APP-9001":"w_toku"}')) $$,
                 'P0001', 'bad_value', 'an application filed before has a result instead');

-- ---- observing again
update grants.opportunity set opened_at = now() - interval '1 day' where opp_no = 'OPP-9006';
select is(pg_temp.st('OPP-9006-A'), 'ocena', 'an observed programme woke up');
select api.decide('alfa', array['OPP-9006-A'], 'obserwuje', pg_temp.saw('{"OPP-9006-A":"ocena"}'));
select is(pg_temp.st('OPP-9006-A'), 'obserwujemy', 'observing it again puts it back to sleep');

-- ---- undo
select pg_temp.act_as('ola@example.test');
select throws_ok($$ select api.decide('alfa', array['OPP-9006-A'], 'cofnij', '{}') $$,
                 'P0001', 'changed_meanwhile: OPP-9006-A', 'nobody undoes another person''s decision');
delete from grants.status_change where item_id = (select id from grants.item where legacy_key = 'OPP-9004-A');
update grants.item set status = null, decided_at = null, decided_by = null where legacy_key = 'OPP-9004-A';
select api.decide('alfa', array['OPP-9004-A'], 'nie', pg_temp.saw('{"OPP-9004-A":"odrzucone_claude"}'), 'Zgodnie z oceną Claude');
select is(pg_temp.st('OPP-9004-A'), 'nie_dla_nas', 'a confirmed refusal');
select is(api.decide('alfa', array['OPP-9004-A'], 'cofnij', null), 1, 'can be undone');
select is(pg_temp.st('OPP-9004-A'), 'odrzucone_claude', 'and is Claude''s refusal again');
select results_eq($$ select status, reason, decided_at, decided_by from grants.item where legacy_key = 'OPP-9004-A' $$,
                  $$ values (null::text, null::text, null::timestamptz, null::uuid) $$, 'exactly as it was');
select results_eq($$ select kind, from_status, to_status from api.history('alfa','OPP-9004-A') $$,
                  $$ values ('cofniecie','nie','nie'), ('decyzja','nie','nie') $$, 'the history keeps both');
select throws_ok($$ select api.decide('alfa', array['OPP-9004-A'], 'cofnij', '{}') $$,
                 'P0001', 'changed_meanwhile: OPP-9004-A', 'undoing twice does nothing more');
select throws_ok($$ select api.decide('alfa', array['OPP-9002-A','OPP-9004-A'], 'cofnij', '{}') $$,
                 'P0001', 'changed_meanwhile: OPP-9004-A', 'one row that cannot be undone stops them all');
select is(pg_temp.st('OPP-9002-A'), 'ocena', 'and leaves the others');
select pg_temp.age('OPP-9002-A', interval '16 minutes');
select throws_ok($$ select api.decide('alfa', array['OPP-9002-A'], 'cofnij', '{}') $$,
                 'P0001', 'changed_meanwhile: OPP-9002-A', 'after a quarter of an hour it is too late');
select throws_ok($$ select api.decide('alfa', array['nie-ma'], 'cofnij', '{}') $$,
                 'P0001', 'unknown_item', 'undoing an unknown key');
select api.decide('alfa', array['OPP-9007-A'], 'zlozone', pg_temp.saw('{"OPP-9007-A":"w_toku"}'));
select api.decide('alfa', array['OPP-9007-A'], 'cofnij', '{}');
select results_eq($$ select status, owner, submitted_on from api.items('alfa') where key = 'OPP-9007-A' $$,
                  $$ values ('przygotowanie', 'Ola Testowa', null::date) $$, 'undoing a stage restores it with its person');
select is((select status from grants.item where legacy_key = 'OPP-9003-B'), null, 'the other project was never touched');

-- ---- a decision that leaves the state as it was is still a decision
insert into grants.member (id, email, name, role, auth_id) values
  ('11111111-1111-1111-1111-111111111114', 'iga@example.test', 'Iga Testowa', 'member', '99999999-9999-9999-9999-999999999994');
insert into grants.member_project (member_id, project_id) values
  ('11111111-1111-1111-1111-111111111114', '22222222-2222-2222-2222-222222222222');
select pg_temp.prog('OPP-9010-A', 'obserwuje');
select pg_temp.prog('OPP-9011-A');
select pg_temp.prog('OPP-9012-A');
create temporary table screen as select pg_temp.saw('{"OPP-9010-A":"obserwujemy","OPP-9011-A":"pytanie"}') as old;
select pg_temp.act_as('iga@example.test');
select api.decide('alfa', array['OPP-9010-A'], 'obserwuje', pg_temp.saw('{"OPP-9010-A":"obserwujemy"}'));
select api.decide('alfa', array['OPP-9011-A'], 'wyjasnic', pg_temp.saw('{"OPP-9011-A":"ocena"}'), null, 'Pytanie Igi');
select pg_temp.act_as('ola@example.test');
select throws_ok($$ select api.decide('alfa', array['OPP-9010-A'], 'nie', (select old from screen), 'powód') $$,
                 'P0001', 'changed_meanwhile: OPP-9010-A', 'an import confirmed by somebody else is not turned down unseen');
select throws_ok($$ select api.decide('alfa', array['OPP-9011-A'], 'wyjasnic', (select old from screen), null, 'Pytanie Oli') $$,
                 'P0001', 'changed_meanwhile: OPP-9011-A', 'nor is somebody else''s question replaced');
select is((select question from api.items('alfa') where key = 'OPP-9011-A'), 'Pytanie Igi', 'which stays');
select is(api.decide('alfa', array['OPP-9011-A'], 'wyjasnic',
                     (select jsonb_build_object(key, to_jsonb(r)) from api.items('alfa') r where key = 'OPP-9011-A'),
                     null, 'Pytanie Oli'), 1,
          'having seen it, a person can');
select throws_ok($$ select api.decide('alfa', array['OPP-9012-A'], 'zgoda', '{"OPP-9012-A":"ocena"}') $$,
                 'P0001', 'bad_value', 'the state alone does not say what the person saw');
select throws_ok($$ select api.decide('alfa', array['OPP-9012-A'], 'zgoda',
                    '{"OPP-9012-A":{"state":"ocena","decided_at":"wczoraj"}}') $$,
                 'P0001', 'bad_value', 'nor does a date that is not one');

-- ---- undoing takes back the decision, not what others wrote since
select api.decide('alfa', array['OPP-9012-A'], 'zgoda', pg_temp.saw('{"OPP-9012-A":"ocena"}'));
select pg_temp.act_as('jan@example.test');
select api.save('alfa', array['OPP-9012-A'], '{"owner":"11111111-1111-1111-1111-111111111114"}');
select pg_temp.act_as('ola@example.test');
select api.decide('alfa', array['OPP-9012-A'], 'cofnij', '{}');
select results_eq($$ select state, owner from api.items('alfa') where key = 'OPP-9012-A' $$,
                  $$ values ('ocena', 'Iga Testowa') $$, 'a person named meanwhile stays');
select pg_temp.act_as('jan@example.test');
select api.decide('alfa', array['OPP-9012-A'], 'przygotowanie', pg_temp.saw('{"OPP-9012-A":"ocena"}'));
select pg_temp.act_as('ola@example.test');
select api.decide('alfa', array['OPP-9012-A'], 'zlozone', pg_temp.saw('{"OPP-9012-A":"w_toku"}'));
select pg_temp.act_as('jan@example.test');
select api.save('alfa', array['OPP-9012-A'], '{"submitted_on":"2026-12-01"}');
select pg_temp.act_as('ola@example.test');
select api.decide('alfa', array['OPP-9012-A'], 'cofnij', '{}');
select results_eq($$ select status, submitted_on from grants.item where legacy_key = 'OPP-9012-A' $$,
                  $$ values ('przygotowanie', date '2026-12-01') $$, 'and so does a date corrected meanwhile');

-- ---- a finished programme with a new edition starts from the queue, not from a stage
select pg_temp.act_as('jan@example.test');
select api.decide('alfa', array['OPP-9012-A'], 'odrzucone', pg_temp.saw('{"OPP-9012-A":"w_toku"}'));
select pg_temp.act_as('ola@example.test');
select is(api.decide('alfa', array['OPP-9012-A'], 'zlozone', pg_temp.saw('{"OPP-9012-A":"zakonczone"}')), 1,
          'a result entered by mistake can be taken back');
select api.decide('alfa', array['OPP-9012-A'], 'odrzucone', pg_temp.saw('{"OPP-9012-A":"w_toku"}'));
select pg_temp.age('OPP-9012-A', interval '2 days');
update grants.opportunity set deadline_changed_at = now() - interval '1 day', deadline_on = private.today() + 90
 where opp_no = 'OPP-9012';
select throws_ok($$ select api.decide('alfa', array['OPP-9012-A'], 'zlozone', pg_temp.saw('{"OPP-9012-A":"zakonczone"}')) $$,
                 'P0001', 'bad_value', 'but a new edition is not in progress until the owner takes it');

-- ---- a call that runs without a deadline opens like any other
select pg_temp.prog('OPP-9014-A', 'obserwuje');
update grants.opportunity set call_state = 'stały', deadline_on = null, opened_at = now() - interval '1 day' where opp_no = 'OPP-9014';
select is(pg_temp.st('OPP-9014-A'), 'ocena', 'an observed programme wakes when a continuous call starts');

-- ---- a result arrives months later, when the next edition may already be known
select pg_temp.prog('OPP-9015-A');
select pg_temp.act_as('jan@example.test');
select api.decide('alfa', array['OPP-9015-A'], 'przygotowanie', pg_temp.saw('{"OPP-9015-A":"ocena"}'), null, null,
                  '11111111-1111-1111-1111-111111111112');
select pg_temp.act_as('ola@example.test');
select api.decide('alfa', array['OPP-9015-A'], 'zlozone', pg_temp.saw('{"OPP-9015-A":"w_toku"}'));
select api.save('alfa', array['OPP-9015-A'], '{"submitted_on":"2026-08-01"}');
select pg_temp.age('OPP-9015-A', interval '100 days');
update grants.opportunity set deadline_changed_at = now() - interval '10 days', deadline_on = private.today() + 90
 where opp_no = 'OPP-9015';
select api.decide('alfa', array['OPP-9015-A'], 'odrzucone', pg_temp.saw('{"OPP-9015-A":"w_toku"}'));
select results_eq($$ select state, new_edition from api.items('alfa') where key = 'OPP-9015-A' $$,
                  $$ values ('zakonczone', true) $$, 'the new edition shows although its deadline came before the result');
select api.decide('alfa', array['OPP-9015-A'], 'przyznane', pg_temp.saw('{"OPP-9015-A":"zakonczone"}'));
select is((select new_edition from api.items('alfa') where key = 'OPP-9015-A'), true, 'and correcting the result does not hide it');
select api.decide('alfa', array['OPP-9015-A'], 'odrzucone', pg_temp.saw('{"OPP-9015-A":"zakonczone"}'));
select is(api.decide('alfa', array['OPP-9015-A'], 'decyzja', pg_temp.saw('{"OPP-9015-A":"zakonczone"}')), 1,
          'so anyone can assess it again');
select is((select past_applications from api.items('alfa') where key = 'OPP-9015-A'),
  '[{"key":"OPP-9015-A","title":"Nabór OPP-9015-A","edition":null,"submitted_on":"2026-08-01","status":"odrzucone"}]'::jsonb,
  'and the card still shows what was filed before, and how it ended');
select api.decide('alfa', array['OPP-9015-A'], 'cofnij', '{}');
select is((select past_applications from api.items('alfa') where key = 'OPP-9015-A'), '[]'::jsonb,
          'unless assessing it again was undone');
select is(pg_temp.st('OPP-9015-A'), 'zakonczone', 'which leaves it finished');
select pg_temp.act_as('jan@example.test');
select api.decide('alfa', array['OPP-9015-A'], 'przygotowanie',
  pg_temp.saw('{"OPP-9015-A":"zakonczone"}'));
select api.decide('alfa', array['OPP-9015-A'], 'cofnij', '{}');
select is((select new_edition from api.items('alfa') where key = 'OPP-9015-A'), true, 'taking it by mistake does not hide the new edition');

-- ---- a deadline moved while the list was open: observed now, the programme would never wake for it
select pg_temp.prog('OPP-9016-A');
create temporary table saw_9016 as select pg_temp.saw('{"OPP-9016-A":"ocena"}') as seen;
update grants.opportunity set deadline_on = private.today() + 90, deadline_changed_at = now() where opp_no = 'OPP-9016';
select throws_ok($$ select api.decide('alfa', array['OPP-9016-A'], 'obserwuje', (select seen from saw_9016)) $$,
                 'P0001', 'changed_meanwhile: OPP-9016-A', 'a person decides on the deadline they saw');
select is(api.decide('alfa', array['OPP-9016-A'], 'obserwuje', pg_temp.saw('{"OPP-9016-A":"ocena"}')), 1, 'and can once they see the new one');

-- ---- JavaScript keeps milliseconds only
update grants.item set status = 'wyjasnic', question = 'Pytanie', decided_at = '2026-12-01 10:00:00.123987+00' where legacy_key = 'OPP-9014-A';
insert into grants.opinion (item_id, kind, body, asked_at, import_ref)
select id, 'odpowiedz', 'Odpowiedź', '2026-12-01 10:00:00.123+00', 'odp-9014' from grants.item where legacy_key = 'OPP-9014-A';
select is(pg_temp.st('OPP-9014-A'), 'ocena', 'an answer is recognised when the time of its question lost its microseconds');
select is(api.decide('alfa', array['OPP-9014-A'], 'obserwuje',
                     '{"OPP-9014-A":{"state":"ocena","decided_at":"2026-12-01T10:00:00.123Z"}}'), 1, 'and so is what a person saw');

-- ---- who leads a taken programme is part of taking it
select pg_temp.prog('OPP-9013-A');
select api.save('alfa', array['OPP-9013-A'], '{"owner":"11111111-1111-1111-1111-111111111114"}');
select is((select owner from api.items('alfa') where key = 'OPP-9013-A'), 'Iga Testowa', 'anyone can say who should lead');
select pg_temp.act_as('jan@example.test');
select api.decide('alfa', array['OPP-9013-A'], 'przygotowanie', pg_temp.saw('{"OPP-9013-A":"ocena"}'));
select throws_ok($$ select api.save('alfa', array['OPP-9013-A'], '{"owner":null}') $$,
                 'P0001', 'bad_value', 'a taken programme always has somebody');
select pg_temp.act_as('ola@example.test');
select throws_ok($$ select api.save('alfa', array['OPP-9007-A','OPP-9013-A'], '{"owner":"11111111-1111-1111-1111-111111111112"}') $$,
                 '42501', 'not_an_owner', 'and only the owner names another person');
select is(api.save('alfa', array['OPP-9013-A'], '{"note":"notatka"}'), 1, 'the rest stays open to everyone');
select pg_temp.act_as('jan@example.test');
select is(api.save('alfa', array['OPP-9013-A'], '{"owner":"11111111-1111-1111-1111-111111111112"}'), 1, 'the owner can');

-- ---- the submission date of an earlier application
insert into grants.item (project_id, item_type, legacy_key, title, seed_status, seed_submitted_on) values
  ('22222222-2222-2222-2222-222222222222', 'zgloszenie', 'APP-9002', 'Poprawiane', 'odrzucone', '2026-03-01');
select pg_temp.act_as('jan@example.test');
select api.decide('alfa', array['APP-9002'], 'przygotowanie', pg_temp.saw('{"APP-9002":"zakonczone"}'));
select is((select submitted_on from api.items('alfa') where key = 'APP-9002'), null,
          'an application back in preparation shows no submission date, not even an imported one');
select api.decide('alfa', array['APP-9002'], 'zlozone', pg_temp.saw('{"APP-9002":"w_toku"}'));
select is((select submitted_on from api.items('alfa') where key = 'APP-9002'), private.today(),
          'and gets a new one when it is filed again');

select * from finish();
rollback;
