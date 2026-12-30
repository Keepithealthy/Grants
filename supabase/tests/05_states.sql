-- One function turns a row into the state shown on screen. Every rule is checked on a fixed day.
begin;
select plan(39);

insert into grants.project (id, code, name) values
  ('22222222-2222-2222-2222-222222222222', 'alfa', 'Projekt Alfa');

create sequence pg_temp.opp start 9001;

-- One programme with everything the rules look at. It was loaded on 2027-01-02 unless said otherwise.
create function pg_temp.prog(
  p_key text, p_seed text default 'decyzja', p_status text default null, p_deadline date default null,
  p_call text default null, p_decided timestamptz default null,
  p_deadline_changed timestamptz default null, p_opened timestamptz default null)
returns void language plpgsql as $$
declare v_opp uuid;
begin
  insert into grants.opportunity (opp_no, name, deadline_on, call_state, deadline_changed_at, opened_at)
  values ('OPP-' || nextval('pg_temp.opp'), p_key, p_deadline, p_call, p_deadline_changed, p_opened)
  returning id into v_opp;
  insert into grants.item (project_id, item_type, legacy_key, title, opportunity_id, seed_status, status,
                           decided_at, imported_at)
  values ('22222222-2222-2222-2222-222222222222', 'program', p_key, p_key, v_opp, p_seed, p_status,
          p_decided, '2027-01-02 08:00+00');
end $$;

create function pg_temp.st(p_key text) returns text language sql as $$
  select private.item_state(i, o, date '2027-01-10')
  from grants.item i left join grants.opportunity o on o.id = i.opportunity_id
  where i.legacy_key = p_key $$;

create function pg_temp.answer(p_key text, p_asked timestamptz) returns void language sql as $$
  insert into grants.opinion (item_id, kind, body, asked_at)
  select id, 'odpowiedz', 'Odpowiedź', p_asked from grants.item where legacy_key = p_key $$;

-- the calendar
select is(private.warsaw_day('2026-12-30 23:30+00'), date '2026-12-31', 'the day turns at midnight in Warsaw');
select is(private.warsaw_day('2027-07-01 21:30+00'), date '2027-07-01', 'also in summer time');
select is(private.today(), private.warsaw_day(now()), 'today is the day in Warsaw');
select is(private.start_by('2027-01-20', 10),  date '2027-01-06', '10 working days take two weeks');
select is(private.start_by('2027-01-20', 3),   date '2027-01-15', 'a part of a day rounds up');
select is(private.start_by('2027-01-20', 0.5), date '2027-01-19', 'half a day of work still needs a day');
select is(private.start_by('2027-01-20', null), null::date,       'no effort, no start date');
select is(private.start_by(null, 5),            null::date,       'no deadline, no start date');

-- not decided yet
select pg_temp.prog('a1', p_deadline => '2027-01-20');
select is(pg_temp.st('a1'), 'ocena', 'an open call waits for assessment');
select pg_temp.prog('a2', p_deadline => '2027-01-10');
select is(pg_temp.st('a2'), 'ocena', 'also on the day of the deadline');
select pg_temp.prog('a3', p_deadline => '2027-01-09');
select is(pg_temp.st('a3'), 'minal', 'the day after it has passed');
select pg_temp.prog('a4', p_call => 'zakończony');
select is(pg_temp.st('a4'), 'minal', 'a closed call has passed even without a date');
select pg_temp.prog('a5', p_seed => null);
select is(pg_temp.st('a5'), 'ocena', 'a programme without any status waits for assessment');

-- turned down
select pg_temp.prog('b1', p_seed => 'nie');
select is(pg_temp.st('b1'), 'odrzucone_claude', 'the import turned it down');
select pg_temp.prog('b2', p_seed => 'nie', p_status => 'nie', p_decided => '2027-01-05 10:00+00');
select is(pg_temp.st('b2'), 'nie_dla_nas', 'a person turned it down');
select pg_temp.prog('b3', p_status => 'nie', p_deadline => '2027-02-01', p_decided => '2027-01-05 10:00+00',
                    p_deadline_changed => '2027-01-08 10:00+00');
select is(pg_temp.st('b3'), 'nie_dla_nas', 'and a new deadline does not bring it back');

-- decided
select pg_temp.prog('c1', p_status => 'zgoda', p_decided => '2027-01-05 10:00+00');
select is(pg_temp.st('c1'), 'zgoda', 'proposed to the owner');
select pg_temp.prog('c2', p_status => 'odpuszczone', p_decided => '2027-01-05 10:00+00');
select is(pg_temp.st('c2'), 'odpuszczone', 'let go');
select pg_temp.prog('c3', p_seed => 'przygotowanie', p_deadline => '2027-01-02');
select is(pg_temp.st('c3'), 'w_toku', 'in preparation, whatever the deadline says');
select pg_temp.prog('c4', p_status => 'zlozone', p_decided => '2027-01-05 10:00+00');
select is(pg_temp.st('c4'), 'w_toku', 'submitted is still in progress');
select pg_temp.prog('c5', p_status => 'przyznane', p_decided => '2027-01-05 10:00+00');
select is(pg_temp.st('c5'), 'zakonczone', 'granted is finished');
select pg_temp.prog('c6', p_status => 'odrzucone', p_decided => '2027-01-05 10:00+00');
select is(pg_temp.st('c6'), 'zakonczone', 'refused is finished');

-- applications and tasks
insert into grants.item (project_id, item_type, legacy_key, title, seed_status) values
  ('22222222-2222-2222-2222-222222222222', 'zgloszenie', 'd1', 'Zgłoszenie 1', 'nie'),
  ('22222222-2222-2222-2222-222222222222', 'zgloszenie', 'd2', 'Zgłoszenie 2', 'wyjasnic'),
  ('22222222-2222-2222-2222-222222222222', 'zgloszenie', 'd3', 'Zgłoszenie 3', 'zlozone'),
  ('22222222-2222-2222-2222-222222222222', 'zadanie',    'd4', 'Zadanie',      'otwarte');
select is(pg_temp.st('d1'), 'zakonczone', 'a past application is finished');
select is(pg_temp.st('d2'), 'zakonczone', 'also when its result is not known');
select is(pg_temp.st('d3'), 'w_toku',     'a submitted application is in progress');
select is(pg_temp.st('d4'), null,         'a task has no state');

-- observed, and what wakes it
select pg_temp.prog('e1', p_seed => 'obserwuje', p_call => 'aktywny', p_deadline => '2027-02-01');
select is(pg_temp.st('e1'), 'obserwujemy', 'parked by the import and nothing changed since');
select pg_temp.prog('e2', p_seed => 'obserwuje', p_deadline => '2027-02-01',
                    p_deadline_changed => '2027-01-08 10:00+00');
select is(pg_temp.st('e2'), 'ocena', 'a new future deadline wakes it');
select pg_temp.prog('e3', p_seed => 'obserwuje', p_deadline => '2027-01-05',
                    p_deadline_changed => '2027-01-08 10:00+00');
select is(pg_temp.st('e3'), 'obserwujemy', 'a new deadline that has passed does not');
select pg_temp.prog('e4', p_status => 'obserwuje', p_call => 'aktywny', p_decided => '2027-01-05 10:00+00',
                    p_opened => '2027-01-08 10:00+00');
select is(pg_temp.st('e4'), 'ocena', 'a call that opened after the decision wakes it');
select pg_temp.prog('e5', p_status => 'obserwuje', p_call => 'aktywny', p_decided => '2027-01-09 10:00+00',
                    p_opened => '2027-01-08 10:00+00');
select is(pg_temp.st('e5'), 'obserwujemy', 'one that opened before it does not');
select pg_temp.prog('e6', p_status => 'obserwuje', p_call => 'aktywny', p_deadline => '2027-01-09',
                    p_decided => '2027-01-05 10:00+00', p_opened => '2027-01-08 10:00+00');
select is(pg_temp.st('e6'), 'obserwujemy', 'nor one that opened and closed again');

-- a question to Claude
select pg_temp.prog('f1', p_status => 'wyjasnic', p_decided => '2027-01-05 10:00+00');
select is(pg_temp.st('f1'), 'pytanie', 'a question waits for its answer');
select pg_temp.answer('f1', '2027-01-05 09:59+00');
select is(pg_temp.st('f1'), 'pytanie', 'an answer to an older question does not count');
select pg_temp.answer('f1', '2027-01-05 10:00+00');
select is(pg_temp.st('f1'), 'ocena', 'an answer to this one brings the programme back');

-- the tables themselves
select ok((select relrowsecurity from pg_class where oid = 'grants.opinion'::regclass), 'opinions have row level security on');
select throws_ok($$ insert into grants.opinion (item_id, body) select id, '  ' from grants.item where legacy_key = 'a1' $$,
                 '23514', null, 'an empty opinion is refused');
select lives_ok($$ insert into grants.opportunity (name) values ('Bez numeru') $$,
                'a programme added by hand has no number yet');
select lives_ok($$ update grants.item set chance = 5, value_score = 5 where legacy_key = 'a1' $$,
                'chance and value go up to 5');

select * from finish();
rollback;
