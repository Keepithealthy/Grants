-- The states a decision goes through, the facts they are worked out from, and the team's opinions.
--
-- The database stores a status; the screen shows a state. private.item_state is the only place that turns one
-- into the other, and the list, the decision RPC and Slack all use it (docs/SPEC.md, "States").

alter table grants.opportunity
  -- null while nobody but the person who typed the programme in has looked at it
  alter column opp_no drop not null,
  drop constraint opportunity_call_state_check,
  add constraint opportunity_call_state_check check (
    call_state in ('aktywny','zapowiedziany','cykliczny','niepotwierdzony','stały','zakończony')),
  add column effort_days          numeric(5,1) check (effort_days >= 0),
  add column previous_deadline_on date,
  add column deadline_changed_at  timestamptz,
  add column opened_at            timestamptz,
  -- written once, by whoever typed the programme in
  add column typed_url            text,
  add column typed_deadline_on    date;
comment on column grants.opportunity.effort_days is
  'Claude''s estimate of working days for one application. Always shown as an estimate.';
comment on column grants.opportunity.opened_at is
  'When an import last saw this call open (aktywny or stały) after it was not. Null when it was open on its first load.';
comment on column grants.opportunity.typed_deadline_on is
  'The deadline a person typed. The import keeps it in deadline_on until the export knows one.';

alter table grants.item
  drop constraint item_status_vocabulary,
  add constraint item_status_vocabulary check (
    status is null
    or (item_type = 'zadanie'  and status in ('otwarte','zrobione'))
    or (item_type <> 'zadanie' and status in ('decyzja','zgoda','przygotowanie','zlozone','przyznane','odrzucone',
                                              'obserwuje','wyjasnic','odpuszczone','nie'))
  ),
  drop constraint item_chance_check,
  add constraint item_chance_check check (chance between 0 and 5),
  -- written by the import only
  add column value_score       smallint check (value_score between 0 and 5),
  add column seed_submitted_on date,
  -- the key a programme had while a person's row stood for it; links sent then still open it
  add column former_key        text,
  -- written by a person only
  add column question          text check (length(question) <= 1000),
  add column owner_id          uuid references grants.member(id),
  add column decided_at        timestamptz,
  add column decided_by        uuid references grants.member(id);
create index item_by_owner on grants.item (owner_id) where owner_id is not null;

alter table grants.status_change
  add column kind   text not null default 'decyzja' check (kind in ('decyzja','cofniecie')),
  add column detail text,
  -- the person-owned columns as they were, so the change can be undone
  add column before jsonb;

create table grants.opinion (
  id          bigint generated always as identity primary key,
  item_id     uuid not null references grants.item(id) on delete cascade,
  kind        text not null default 'opinia' check (kind in ('opinia','odpowiedz')),
  author_id   uuid references grants.member(id),      -- null: written by Claude through the import
  body        text not null check (length(btrim(body)) between 1 and 4000),
  asked_at    timestamptz,                            -- an answer: decided_at of the question it answers
  import_ref  text unique,                            -- an answer: keeps a repeated load from adding it twice
  created_at  timestamptz not null default now()
);
alter table grants.opinion enable row level security;
create index opinion_by_item on grants.opinion (item_id, created_at desc);
comment on table grants.opinion is 'What the team thinks of a programme, and Claude''s answers to questions.';

create function private.warsaw_day(p_at timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$ select (p_at at time zone 'Europe/Warsaw')::date $$;

create function private.today()
returns date
language sql
stable
set search_path = ''
as $$ select private.warsaw_day(now()) $$;

-- The last day work can start: working days turned into calendar days, any part of a day counting as a whole one.
create function private.start_by(p_deadline date, p_effort_days numeric)
returns date
language sql
immutable
set search_path = ''
as $$ select p_deadline - ceil(p_effort_days * 7 / 5)::integer $$;

-- When an application was filed. The imported date holds only while nobody has moved the row back before filing.
create function private.submitted_on(i grants.item)
returns date
language sql
immutable
set search_path = ''
as $$
  select coalesce(i.submitted_on,
                  case when i.status is null or i.status in ('zlozone', 'przyznane', 'odrzucone') then i.seed_submitted_on end)
$$;

-- Whether a call has something new to offer since a decision: another deadline that is still ahead, or it opened.
create function private.reopened(o grants.opportunity, p_since timestamptz, p_today date)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(o.deadline_changed_at > p_since and o.deadline_on >= p_today, false)
      or coalesce(o.opened_at > p_since and o.call_state in ('aktywny', 'stały')
                  and coalesce(o.deadline_on >= p_today, true), false)
$$;

-- The moment reopened() compares with: the last decision or, before any, the first load. A finished programme counts
-- from when it was filed: its result is typed in months later, when the next edition may be known already.
create function private.decided_since(i grants.item)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    case when coalesce(i.status, i.seed_status) in ('przyznane', 'odrzucone') then (
      select max(c.changed_at)
      from (select h.*, lead(h.kind) over (order by h.id) as next_kind
            from grants.status_change h where h.item_id = i.id) c
      where c.kind = 'decyzja' and c.to_status in ('przygotowanie', 'zlozone')
        and c.next_kind is distinct from 'cofniecie') end,
    i.decided_at, i.imported_at)
$$;

-- The first rule that matches wins. The table in docs/DATA_MODEL.md lists them in the same order.
create function private.item_state(i grants.item, o grants.opportunity, p_today date)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_status   text := coalesce(i.status, i.seed_status);
  v_deadline date := coalesce(i.due_on, o.deadline_on, i.seed_due_on);
begin
  if i.item_type = 'zadanie' then
    return null;
  end if;
  if v_status in ('przygotowanie', 'zlozone') then
    return 'w_toku';
  end if;
  if v_status in ('przyznane', 'odrzucone') or i.item_type = 'zgloszenie' then
    return 'zakonczone';
  end if;
  if v_status in ('zgoda', 'odpuszczone') then
    return v_status;
  end if;
  if v_status = 'nie' then
    return case when i.status is null then 'odrzucone_claude' else 'nie_dla_nas' end;
  end if;
  if v_status = 'wyjasnic' and not exists (
    select 1 from grants.opinion a
    -- JavaScript keeps milliseconds only, so the time of the question may come back cut short
    where a.item_id = i.id and a.kind = 'odpowiedz' and a.asked_at >= date_trunc('milliseconds', i.decided_at)
  ) then
    return 'pytanie';
  end if;
  if v_status = 'obserwuje' and not private.reopened(o, private.decided_since(i), p_today) then
    return 'obserwujemy';
  end if;
  if v_deadline < p_today or o.call_state = 'zakończony' then
    return 'minal';
  end if;
  return 'ocena';
end;
$$;

revoke all on function
  private.warsaw_day(timestamptz),
  private.today(),
  private.start_by(date, numeric),
  private.submitted_on(grants.item),
  private.reopened(grants.opportunity, timestamptz, date),
  private.decided_since(grants.item),
  private.item_state(grants.item, grants.opportunity, date)
from public;
