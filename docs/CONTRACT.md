# CONTRACT — Grants

The agreement between the database and whatever calls it. Schema `api` is the only schema the Data API
exposes; it holds nothing but functions. Every function is `security definer`, runs with `set search_path = ''`
and starts with `private.require_member()`, so an account that is not on the allowlist can do nothing at all. A
function that takes a project starts with `private.require_project()` instead, which also checks that the caller
may see it: the owner sees every project, anyone else those in `grants.member_project`. A project without access
raises `unknown_project`, the same as one that does not exist.
`execute` is granted to `authenticated` only — never to `anon`.

## 1. Directory ownership

| directory | owned by | rule |
|---|---|---|
| `supabase/migrations/` | database work | append-only; never edit a migration that has been pushed |
| `supabase/tests/` | database work | one pgTAP file per section of this contract |
| `scripts/import/` | the import | writes import-owned columns only |
| `docs/` | specification | this file and the app's typed contract change in the same commit |
| `app/` | the SPA | talks to the database only through the functions below |

## 2. Who writes what

Columns on `grants.item` fall in two groups and nothing crosses between them:

- **Import-owned**: everything prefixed `seed_`, plus `sort_score`, `fit`, `effort`, `chance`, `value_score`,
  `assessment`, `why`, `blocker`, `application_note`, `applies_to`. Written by `scripts/import/`, never by an RPC.
- **Person-owned**: the fields listed in `api.save` below. Written by RPCs, never by the import.

The reading RPCs return `coalesce(person, seed)` so the application never has to know which is which.

## 3. Functions

### `api.me() → member`
The caller's row from the allowlist: `id, email, name, role`, and `projects`, the codes the caller may see. On the first call for an allowlisted e-mail it
binds that row to the signed-in account. Raises `not_a_member` if the e-mail is not on the list.

### `api.people(p_project text) → setof person_row`
`id, name` of everyone who can see the project, by name: the people who can lead work in it.

### `api.items(p_project text) → setof item_row`
Everything one workspace tracks, soft-deleted rows excluded. A programme's facts come from the shared
`grants.opportunity`; a task's or application's from the row itself. Returns, per row:

`key, item_type, title, operator, kind, scope, country, call_state, opens_on, deadline_on, deadline_note,
value_text, contribution_text, state_aid_text, eligibility, trl_text, consortium_text, obligations_text,
missing_info, url, doc_url, verification, checked_on, applies_to, sort_score, fit, effort, chance, assessment,
why, blocker, application_note, status, priority, working_deadline, next_step, next_step_due, owner,
owner_before, note, folder_url, reason, submitted_on, pinned, reviewed_at, handed_over_at, handover_text,
added_by_hand, changed_at, related_key, steps (jsonb), links (jsonb), state, start_by, effort_days, value_score,
previous_deadline_on, new_edition, question, owner_id, decided_at, decided_by_name, past_applications (jsonb)`

- `state`: what the screen shows, see `docs/DATA_MODEL.md` section 3. Null only for a task.
- `start_by`: the last day work can start; null without a deadline or an effort.
- `owner`: the name of the person who leads (`owner_id`), or the name from the import while nobody does.
- `new_edition`: a finished programme whose call has reopened since.
- `past_applications`: applications filed in this programme, newest first:
  `[{"key","title","edition","submitted_on","status"}]`.

`deadline_on` is `coalesce(person's own date, the call's deadline, the task's date)`.

### `api.resources(p_project text) → setof resource_row`
`key, resource_group, name, type_text, country, description, state_note, url, verification, checked_on,
purpose, usefulness, opportunity_keys (text[])`.

### `api.save(p_project text, p_keys text[], p_patch jsonb) → integer`
Applies one patch to one or more rows of a workspace and returns how many rows changed. Only these keys are
accepted; any other key raises `unknown_field`:

`status, priority, due_on, working_deadline, next_step, next_step_due, owner, owner_before, note, folder_url,
reason, submitted_on, pinned, reviewed_at, handed_over_at, handover_text,
step_regulamin, step_warunki, step_budzet, step_dokumenty, step_wniosek, step_kontrola, step_wyslany`

A JSON `null` or an empty string clears the field. `changed_at` is set automatically, and every status change
is written to `grants.status_change`. Raises `unknown_project`, `unknown_item`, `unknown_field` or
`bad_value` (a value the column's check constraint refuses).

### `api.add_item(p_project text, p_title text, p_item_type text, p_related_key text) → text`
Adds a row a person typed in — a task, or a programme the import does not know — and returns its key
(`OWN-0001`, numbered per workspace). `p_item_type` is `zadanie` or `zgloszenie`; a programme cannot be added
by hand, because programme facts belong to the import. `p_related_key` is optional. Raises `unknown_project`,
`bad_value` or `unknown_item`.

### `api.remove_item(p_project text, p_key text) → integer`
Soft-deletes a row by setting `deleted_at`. Only rows added by hand can be removed — an imported row is never
deleted, because the next import would bring it back. Raises `unknown_item` or `not_your_row`.

### `api.history(p_project text, p_key text) → setof history_row`
`at, kind, author, from_status, to_status, body`, newest first. Decisions, undos, opinions and answers in one list:
`kind` is `decyzja`, `cofniecie`, `opinia` or `odpowiedz`. An answer written by the import has the author `Claude`.
`body` is the opinion or the answer; for a decision, the reason, the question or who leads. Raises `unknown_item`.

### `api.add_opinion(p_project text, p_key text, p_body text) → void`
Adds the caller's opinion, 1–2000 characters after trimming. Raises `unknown_item` or `bad_value`.

## 4. Errors

Every error above arrives as its exact code in the message, so the application can switch on it without
parsing Polish or Postgres text: `not_a_member`, `not_an_owner`, `unknown_project`, `unknown_item`,
`unknown_field`, `bad_value`, `not_your_row`. Nothing else is raised deliberately.
