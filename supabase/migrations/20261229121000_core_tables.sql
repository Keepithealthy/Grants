-- Core tables. Two ideas run through this file:
--
-- 1. A programme's facts are stored once (grants.opportunity) and shared by both workspaces, because 246 of
--    the 597 programmes appear in both. What each workspace thinks of a programme is its own row in
--    grants.item.
-- 2. One writer per field (CLAUDE.md). Columns prefixed `seed_` are written by the import and never by a
--    person; the matching unprefixed column is written by a person and never by the import. The application
--    shows coalesce(person, seed). This mirrors the status0/status split the dashboard already used.

create table grants.project (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[a-z][a-z0-9_-]{1,30}$'),
  name        text not null,
  position    int  not null default 0,
  created_at  timestamptz not null default now()
);
alter table grants.project enable row level security;
comment on table grants.project is 'A workspace: Keep It Healthy / Dr Kiwi, the senior project, and any later one.';

-- Facts about a funding programme, as read at its operator. Shared by every workspace.
create table grants.opportunity (
  id                 uuid primary key default gen_random_uuid(),
  opp_no             text not null unique check (opp_no ~ '^OPP-[0-9]{4}$'),
  name               text not null,
  operator           text,
  edition            text,
  kind               text,
  scope              text,
  country_text       text,
  call_state         text check (call_state in ('aktywny','zapowiedziany','cykliczny','niepotwierdzony','stały')),
  opens_on           date,
  deadline_on        date,
  deadline_note      text,
  value_text         text,
  contribution_text  text,
  state_aid_text     text,
  eligibility        text,
  trl_text           text,
  consortium_text    text,
  obligations_text   text,
  missing_info       text,
  url                text,
  doc_url            text,
  page_date          date,
  verification       text check (verification in ('odczytane u operatora','sprawdzone u operatora','źródło wtórne','historia zgłoszeń','niezweryfikowane')),
  checked_on         date,
  imported_at        timestamptz not null default now()
);
alter table grants.opportunity enable row level security;
comment on column grants.opportunity.value_text is
  'Amounts stay as prose: the source has no numeric field, uses 8 currencies and 127 values hold no digits.';

-- One row per thing a workspace tracks: a programme it has assessed, an application it has filed, or a task.
create table grants.item (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid not null references grants.project(id) on delete cascade,
  item_type          text not null check (item_type in ('program','zgloszenie','zadanie')),
  legacy_key         text not null,
  opportunity_id     uuid references grants.opportunity(id) on delete restrict,
  related_item_id    uuid references grants.item(id) on delete set null,
  title              text not null,

  -- own facts, used when the row has no opportunity (an application or a task)
  kind               text,
  scope              text,
  edition            text,
  url                text,
  verification       text,
  checked_on         date,

  -- written by the import only
  seed_status        text,
  seed_priority      text check (seed_priority ~ '^P[0-4]$'),
  seed_due_on        date,
  seed_next_step     text,
  seed_next_step_due date,
  seed_owner         text,
  applies_to         text,
  sort_score         numeric,
  fit                smallint check (fit between 0 and 5),
  effort             smallint check (effort between 1 and 5),
  chance             smallint check (chance between 0 and 4),
  assessment         text check (assessment in ('tak','warunkowo','nie','do sprawdzenia')),
  why                text,
  blocker            text,
  missing_info       text,
  application_note   text,
  imported_at        timestamptz not null default now(),

  -- written by a person only
  status             text,
  priority           text check (priority ~ '^P[0-4]$'),
  due_on             date,
  working_deadline   date,
  next_step          text,
  next_step_due      date,
  owner              text,
  owner_before       text,
  note               text check (note is null or length(note) <= 4000),
  folder_url         text,
  reason             text check (reason is null or length(reason) <= 300),
  submitted_on       date,
  pinned             boolean not null default false,
  reviewed_at        timestamptz,
  handed_over_at     timestamptz,
  handover_text      text,
  added_by_hand      boolean not null default false,
  replaces_item_id   uuid references grants.item(id) on delete set null,
  changed_at         timestamptz,
  deleted_at         timestamptz,

  -- the seven preparation steps the dashboard ticks off
  step_regulamin     boolean not null default false,
  step_warunki       boolean not null default false,
  step_budzet        boolean not null default false,
  step_dokumenty     boolean not null default false,
  step_wniosek       boolean not null default false,
  step_kontrola      boolean not null default false,
  step_wyslany       boolean not null default false,

  constraint item_legacy_key_per_project unique (project_id, legacy_key),
  constraint item_programme_has_opportunity
    check ((item_type = 'program') = (opportunity_id is not null)),
  constraint item_status_vocabulary check (
    status is null
    or (item_type = 'zadanie'  and status in ('otwarte','zrobione'))
    or (item_type <> 'zadanie' and status in ('decyzja','przygotowanie','zlozone','przyznane','odrzucone','obserwuje','wyjasnic','nie'))
  ),
  constraint item_seed_status_vocabulary check (
    seed_status is null
    or (item_type = 'zadanie'  and seed_status in ('otwarte','zrobione'))
    or (item_type <> 'zadanie' and seed_status in ('decyzja','przygotowanie','zlozone','przyznane','odrzucone','obserwuje','wyjasnic','nie'))
  )
);
alter table grants.item enable row level security;

create unique index item_one_programme_per_project
  on grants.item (project_id, opportunity_id) where opportunity_id is not null;
create index item_by_project_type on grants.item (project_id, item_type) where deleted_at is null;
create index item_by_opportunity  on grants.item (opportunity_id);
create index item_by_related      on grants.item (related_item_id) where related_item_id is not null;

-- How two programmes relate inside one workspace (synergy, exclusion, double-funding risk).
create table grants.item_link (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references grants.project(id) on delete cascade,
  from_item_id  uuid not null references grants.item(id) on delete cascade,
  to_item_id    uuid not null references grants.item(id) on delete cascade,
  link_type     text not null check (link_type in ('synergia','wyklucza','zależność','ryzyko podwójnego finansowania')),
  note          text,
  constraint item_link_distinct check (from_item_id <> to_item_id),
  constraint item_link_once unique (from_item_id, to_item_id, link_type)
);
alter table grants.item_link enable row level security;
create index item_link_by_to on grants.item_link (to_item_id);

-- Every status change a person makes, so the dashboard's history list survives.
create table grants.status_change (
  id           bigint generated always as identity primary key,
  item_id      uuid not null references grants.item(id) on delete cascade,
  from_status  text,
  to_status    text,
  changed_by   uuid references grants.member(id),
  changed_at   timestamptz not null default now()
);
alter table grants.status_change enable row level security;
create index status_change_by_item on grants.status_change (item_id, changed_at desc);

-- Organisations, hubs, partners, call sources and known coverage gaps. Shared, like programmes.
create table grants.resource (
  id            uuid primary key default gen_random_uuid(),
  res_no        text not null unique check (res_no ~ '^RES-[0-9]{4}$'),
  resource_group text not null check (resource_group in ('organizacje','huby','wspolpraca','zrodla','luki')),
  name          text not null,
  type_text     text,
  country_text  text,
  description   text,
  state_note    text,
  url           text,
  verification  text,
  checked_on    date,
  imported_at   timestamptz not null default now()
);
alter table grants.resource enable row level security;

create table grants.project_resource (
  project_id   uuid not null references grants.project(id) on delete cascade,
  resource_id  uuid not null references grants.resource(id) on delete cascade,
  purpose      text,
  usefulness   smallint check (usefulness between 1 and 3),
  primary key (project_id, resource_id)
);
alter table grants.project_resource enable row level security;

create table grants.resource_opportunity (
  project_id      uuid not null references grants.project(id) on delete cascade,
  resource_id     uuid not null references grants.resource(id) on delete cascade,
  opportunity_id  uuid not null references grants.opportunity(id) on delete cascade,
  primary key (project_id, resource_id, opportunity_id)
);
alter table grants.resource_opportunity enable row level security;
create index resource_opportunity_by_opportunity on grants.resource_opportunity (opportunity_id);
