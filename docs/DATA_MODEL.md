# DATA MODEL — Grants

Migrated from the "Programy finansowania 2027" dashboard. Two ideas run through the schema:

1. **A programme's facts are stored once.** 260 of the 634 programmes appear in both workspaces with identical
   facts, so those live in `grants.opportunity` and each workspace keeps only its own assessment.
2. **One writer per field.** Columns prefixed `seed_` are written by the import and never by a person; the
   matching unprefixed column is written by a person and never by the import. The application shows
   `coalesce(person, seed)`. This mirrors the `status0` / `status` split the dashboard already used, and means
   re-running an import can never overwrite anyone's work.

## 1. Schemas

| schema | contents | exposed through the Data API |
|---|---|---|
| `grants` | all tables | no |
| `api` | `security definer` RPCs the client calls | yes (the only exposed schema) |
| `private` | membership checks and the rules behind the states (section 3) | no |

RLS is on for every table with no policies, so nothing is reachable except through an `api` RPC. No grants to
`anon`. `grants.member` is the allowlist: the owner adds people in the app (their own row was made by hand), there is no
sign-up, and `auth_id` is bound on the member's first sign-in, once they have used their link. `seen_on` is the day they
last opened the app.

## 2. Tables

| table | rows, 2026-12-30 | what it holds |
|---|---|---|
| `project` | 2 | a workspace: `kih`, `senior` |
| `member_project` | — | which projects a member may see; the owner sees all without a row |
| `invitation` | — | the link that lets a member set a password: one a person, only its SHA-256, gone once used |
| `opportunity` | 634 | programme facts as read at the operator, shared by both workspaces |
| `item` | 1,021 | one row per thing a workspace tracks: 894 programmes, 100 applications, 27 tasks |
| `item_link` | 28 | synergy / exclusion / dependency / double-funding risk between two programmes |
| `status_change` | 0 | history of decisions and undos, each with the values it replaced (`before`) |
| `opinion` | 0 | the team's opinions, and Claude's answers to questions (`kind = 'odpowiedz'`, no author) |
| `resource` | 56 | organisations, hubs, partners, call sources, coverage gaps |
| `project_resource` | 96 | what a resource is for in this workspace, and how useful (1–3) |
| `resource_opportunity` | 165 | which programmes a resource points at |

`item.item_type` is `program`, `zgloszenie` or `zadanie`. A programme row always has an `opportunity_id` and
takes its facts (kind, scope, url, verification, deadline) from there; an application or task has no
opportunity and carries those few fields itself. A task points at its programme or application through
`related_item_id` (17 of 27 do).

### Vocabularies

Enforced with check constraints, not Postgres enums, so they can grow with one migration.

- Status, programmes and applications: `decyzja`, `zgoda`, `przygotowanie`, `zlozone`, `przyznane`, `odrzucone`,
  `obserwuje`, `wyjasnic`, `odpuszczone`, `nie`; the import never writes `zgoda` or `odpuszczone`. Tasks:
  `otwarte`, `zrobione`.
- Priority: `P0`–`P4`. Assessment (`ocena`): `tak`, `warunkowo`, `nie`, `do sprawdzenia`.
- Call state (`nabor`): `aktywny`, `zapowiedziany`, `cykliczny`, `niepotwierdzony`, `stały`,
  `zakończony`.
- `kind` (`rodzaj`, 20 values), `operator`, `country_text` and resource `type_text` are uncontrolled text in
  the source and stay text here.

### Amounts

There is no numeric amount anywhere in the source. `value_text` and `contribution_text` hold Polish prose with
ranges, pools, percentages and conditions, in 8 currencies; 101 values contain no digit at all. They stay text.
Adding numeric columns would need a separate, reviewed extraction and is only worth it if we want to sort or
total by amount.

## 3. States

The database stores a status, the screen shows a state. `private.item_state(item, opportunity, today)` is the only
place that turns one into the other. With `s = coalesce(status, seed_status)`, the first rule that matches wins:

| # | condition | state |
|---|---|---|
| 1 | a task | none |
| 2 | `s` is `przygotowanie` or `zlozone` | `w_toku` |
| 3 | `s` is `przyznane` or `odrzucone`, or the row is an application | `zakonczone` |
| 4 | `s` is `zgoda` / `odpuszczone` | the same word |
| 5 | `s` is `nie` | `odrzucone_claude` when only the import said so, else `nie_dla_nas` |
| 6 | `s` is `wyjasnic` and no answer has `asked_at >= decided_at`, to the millisecond | `pytanie` |
| 7 | `s` is `obserwuje` and the call has not reopened since the decision (or the first load) | `obserwujemy` |
| 8 | the deadline has passed, or the call is `zakończony` | `minal` |
| 9 | anything else | `ocena` |

A call has *reopened* (`private.reopened`) when its deadline changed after that moment and still lies ahead, or when
it opened (`aktywny` or `stały`) after it. The import records both: `opportunity.deadline_changed_at` with
`previous_deadline_on`, and `opened_at`. "That moment" is `private.decided_since`: the last decision, or the first load
before any; for a finished programme the day it was marked as filed, because the result is typed in months later, when
the next edition may be known already.

`private.start_by(deadline, effort_days)` is the last day work can start: the deadline minus `effort × 7 / 5` days,
rounded up. "Today" is the day in `Europe/Warsaw` everywhere (`private.today()`).

## 4. Size budget

After the import the whole dataset is well under 10 MB, against 500 MB on the Supabase Free plan. Size is not a
constraint here; the Free plan's 7-day pausing is the real one (`docs/OPERATIONS.md`).

## 5. Import

`scripts/import/run.sh [--force] <dir> [database url]` loads the dashboard's four JSON exports: `stage_csv.py` turns
them into one CSV and `load.sql` hands it to `private.import_facts`, which holds every rule. The payload is
described in `docs/CONTRACT.md`, section 5.

- It writes import-owned columns only, and only where a value differs: a second run changes nothing.
- It adds and updates. It never deletes a programme, an application or a link between programmes.
- A changed deadline keeps the previous one in `previous_deadline_on` and the moment in `deadline_changed_at`; one that
  goes missing for a load and comes back has not changed. A call
  that opens gets `opened_at`. These two moments wake an observed programme.
- It never starts or ends *W toku* or *Zakończone*: on a programme we have, such a `status0` is ignored.
- A link and a deadline typed in with a programme are kept in `typed_url` and `typed_deadline_on` and hold until the
  export first gives its own.
- It refuses a load that leaves out a programme or an application we have (`would_remove`), or that changes the
  deadline or the score of more than 20% of the programmes it covers (`too_many_changes`). Nothing is written then.
  `--force` lets it through; a programme left out stays as it was. Filling in a score for the first time counts as a
  change, so it needs the owner's consent too.
- `imported_at` is the first load and never moves.

The export files hold real programme assessments and the names of people, so they never enter the repository;
they live in `/tmp/claude-work/grants-work/`.

Verified on the local stack on 2026-12-30 with the export of the current research database: 1,021 items (894
programmes, 100 applications, 27 tasks), 634 opportunities, 28 links, 56 resources, 165 resource links, 17 linked
tasks, no person-written column filled, 0.8 s; the second run reported nothing added and nothing updated.

## 6. Still open

- Where new calls come from after the migration, and what wins on a conflict. The `seed_` / person split is
  built so that this can be answered later without a rewrite.
- `eligibility` (`kto`) differs between the two workspaces on exactly one programme; Keep It Healthy's text was
  kept. Worth one look by hand.
