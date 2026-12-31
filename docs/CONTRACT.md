# CONTRACT — Grants

The agreement between the database and whatever calls it. Schema `api` is the only schema the Data API
exposes; it holds nothing but functions. Every function is `security definer`, runs with `set search_path = ''`
and starts with `private.require_member()`, so an account that is not on the allowlist can do nothing at all. A
function that takes a project starts with `private.require_project()` instead, which also checks that the caller
may see it: the owner sees every project, anyone else those in `grants.member_project`. A project without access
raises `unknown_project`, the same as one that does not exist. The four functions that run the list of people start
with `private.require_owner()`.
`execute` is granted to `authenticated` only — never to `anon`.

## 1. Directory ownership

| directory | owned by | rule |
|---|---|---|
| `supabase/migrations/` | database work | append-only; never edit a migration the cloud database has run |
| `supabase/tests/` | database work | one pgTAP file per section of this contract |
| `supabase/functions/` | the Edge Function `start` | section 7; the only code that holds the secret key; goes live with `main` |
| `scripts/import/` | the import | writes import-owned columns only |
| `docs/` | specification | this file and the app's typed contract change in the same commit |
| `app/` | the SPA | talks to the database only through the functions below, and to `start` before anyone has signed in |

## 2. Who writes what

Columns on `grants.item` fall in two groups and nothing crosses between them:

- **Import-owned**: everything prefixed `seed_`, plus `sort_score`, `fit`, `effort`, `chance`, `value_score`,
  `assessment`, `why`, `blocker`, `application_note`, `applies_to`. Written by `scripts/import/`, never by an RPC.
- **Person-owned**: the fields written by `api.save` and `api.decide` below. Written by RPCs, never by the import.

The reading RPCs return `coalesce(person, seed)` so the application never has to know which is which.

## 3. Functions

### `api.me() → member`
The caller's row from the allowlist: `id, email, name, role`, and `projects`, the codes the caller may see. On the
first call for an allowlisted e-mail it binds that row to the signed-in account, also when the owner deleted the
person's earlier account and set up a new one. It also notes the day (`member.seen_on`). Raises `not_a_member` if the
e-mail is not on the list, or if the person has a link nobody has used yet: until then an account under their address
proves nothing.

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
previous_deadline_on, new_edition, question, owner_id, decided_at, decided_by_name, past_applications (jsonb),
former_key`

- `state`: what the screen shows, see `docs/DATA_MODEL.md` section 3. Null only for a task.
- `start_by`: the last day work can start; null without a deadline or an effort. It counts back from the deadline, or
  from `opens_on` while that is still ahead and `deadline_note` starts with *Decyduje kolejność zgłoszeń*.
- `former_key`: the `OWN-` key a programme had before the import took it over. A link with it still opens the programme.
- `owner`: the name of the person who leads (`owner_id`), or the name from the import while nobody does.
- `new_edition`: a finished programme whose call has reopened since.
- `past_applications`: applications filed in this programme, newest first:
  `[{"key","title","edition","submitted_on","status"}]`. Besides the rows of type `zgloszenie` these are the programme's
  own earlier results, from before it was assessed or taken again; those carry the programme's own `key`.
- `submitted_on`: the date a person gave, or the imported one while the row is not back in preparation.

`deadline_on` is `coalesce(person's own date, the call's deadline, the task's date)`.

### `api.resources(p_project text) → setof resource_row`
`key, resource_group, name, type_text, country, description, state_note, url, verification, checked_on,
purpose, usefulness, opportunity_keys (text[])`.

### `api.decide(p_project, p_keys text[], p_to text, p_seen jsonb, p_reason text, p_question text, p_person uuid) → integer`
The only way a status changes. Moves every row in `p_keys` to `p_to` and returns how many there were; if one of them
cannot move, none does. `p_seen` maps each key to what the person had on screen,
`{"KEY": {"state": "w_toku", "decided_at": "…", "deadline_on": "2027-03-01"}}`, all three as `api.items` returned them:
when a row has been decided on or has moved since, or its deadline has, the call raises `changed_meanwhile: KEY, KEY`
and writes nothing. `decided_at` matters because two decisions can share a state (*w przygotowaniu* and *złożone* are
both `w_toku`); it is compared to the millisecond. `deadline_on` matters because a programme parked just after its
deadline moved would never wake for it. Two calls at once, or a call during an import, run one after the other.

*Open* means the states `ocena`, `zgoda`, `pytanie`, `obserwujemy`, `odpuszczone`, `nie_dla_nas`, `odrzucone_claude`
and `minal`.

| `p_to` | from | who | also |
|---|---|---|---|
| `nie` | open | anyone | `p_reason`, 1–300 characters |
| `wyjasnic` | open | anyone | `p_question`, 1–1000 characters |
| `zgoda`, `obserwuje`, `odpuszczone` | open | anyone | |
| `odpuszczone` | `w_toku`, a programme | owner | who led it stays on the row |
| `decyzja` | open | anyone | clears who leads and the submission date |
| `decyzja` | `w_toku` | owner | the same |
| `decyzja` | `zakonczone` | owner; anyone when `new_edition` | the same |
| `przygotowanie` | any state | owner | `p_person` with access to the project, unless somebody leads already or the row is an application; clears the submission date |
| `zlozone` | `w_toku`; `zakonczone` unless `new_edition` | anyone | fills `submitted_on` with today when nothing is known |
| `przyznane`, `odrzucone` | `w_toku`, `zakonczone` | anyone | |
| `cofnij` | the caller's own last decision, at most 15 minutes old | whoever made it | restores the row as it was, except a lead or a submission date somebody has changed since; `p_seen` is ignored |

An application takes only the four stages and `cofnij`; a task takes nothing. The reason and the question live as long
as the decision they belong to; the history keeps them. Raises `unknown_project`, `unknown_item`, `bad_value`,
`not_an_owner` or `changed_meanwhile`.

### `api.save(p_project text, p_keys text[], p_patch jsonb) → integer`
Applies one patch to one or more rows of a workspace and returns how many rows changed. Only these keys are
accepted; any other key raises `unknown_field`:

`owner, priority, working_deadline, note, folder_url, submitted_on, pinned, reviewed_at, handed_over_at, handover_text`

`owner` is the id of a person who can see the project; anything else raises `bad_value`. While a programme is in
`w_toku` only the owner may change it (`not_an_owner`), and nobody may clear it (`bad_value`). `folder_url` is an http
or https address. A JSON `null` or an empty string clears the field. `changed_at` is set automatically. The last save
wins: there is no `p_seen` here. Raises `unknown_project`, `unknown_item`, `unknown_field`, `not_an_owner` or
`bad_value` (also for a value the column's check constraint refuses).

### `api.add_item(p_project, p_title text, p_item_type text, p_related_key text, p_url text, p_deadline date, p_anyway boolean) → text`
Adds a row a person typed in — a programme, a task or an application — and returns its key (`OWN-0001`; one sequence
for all workspaces, a number is never used twice). Everything after `p_item_type` is optional; `p_url` (http or https)
and `p_deadline` belong to a programme only. A programme goes to the queue; an application starts as `przygotowanie`,
whoever adds it, and says nothing about the programme it was filed in. When the workspace already has a programme with
the same link or the same name, even one that was turned down, the call raises `already_exists: KEY`, unless `p_anyway`
is true. Links are the same regardless of http or https, `www.`, case, a slash at the end, the part after `#` and tracking parameters
(`utm_…`, `fbclid`, `gclid`); names regardless of case and spacing. Raises `unknown_project`, `bad_value` or
`unknown_item`.

### `api.remove_item(p_project text, p_key text) → integer`
Soft-deletes a row by setting `deleted_at`. Only rows added by hand can be removed — an imported row is never
deleted, because the next import would bring it back. A programme somebody has decided on only the owner may remove.
Raises `unknown_item`, `not_your_row` or `not_an_owner`.

### `api.history(p_project text, p_key text) → setof history_row`
`at, kind, author, from_status, to_status, body`, newest first. Decisions, undos, opinions and answers in one list:
`kind` is `decyzja`, `cofniecie`, `opinia` or `odpowiedz`. An answer written by the import has the author `Claude`.
`body` is the opinion or the answer; for a decision, the reason, the question or who leads. Raises `unknown_item`.

### `api.add_opinion(p_project text, p_key text, p_body text) → void`
Adds the caller's opinion, 1–2000 characters after trimming. Raises `unknown_item` or `bad_value`.

The rest is for the owner; anyone else gets `not_an_owner`.

### `api.access() → setof access_row`
Everyone on the list, the owner first: `id, name, email, role, projects (text[]), seen_on, link_until, leads_unseen`.
`seen_on` is the day the person last opened the app; `link_until` is the last day of a link that still works.
`leads_unseen` counts the programmes in progress they lead in a project they do not see: their name stays on these after
they lose access, until the owner picks somebody else.

### `api.set_access(p_member uuid, p_project text, p_on boolean) → setof access_row`
Gives a person a project or takes it away, from their next call on. Returns their row of the list as it is now. Raises
`unknown_project`, or `bad_value` for the owner's own row.

### `api.add_person(p_name text, p_email text, p_projects text[]) → text`
Puts a person on the list and returns the secret part of their link (section 7). It is shown this once: the database
keeps only its SHA-256. The name has 1–80 characters, the address at most 254, of the kind the account service takes.
Raises `bad_value`, `unknown_project`, or `already_exists` when the address is on the list.

### `api.new_link(p_member uuid) → text`
Another link for somebody on the list, who lost theirs or forgot the password; the earlier one stops working. There is
none for the owner (`bad_value`): whoever got hold of it would become the owner.

## 4. Errors

Every error above arrives as its exact code in the message, so the application can switch on it without
parsing Polish or Postgres text: `not_a_member`, `not_an_owner`, `unknown_project`, `unknown_item`,
`unknown_field`, `bad_value`, `not_your_row`, `changed_meanwhile`,
`already_exists`. Nothing else is raised deliberately. `bad_link` comes from the Edge Function only.

## 5. The import

`private.import_facts(p_rows jsonb, p_force boolean default false) → jsonb` is not part of `api` and nobody but the
database owner may run it yet. It takes a whole load in one call and writes all of it or nothing.

`p_rows` is an array of `{"project": "kih", "src": "items" | "resources" | "answers", "row": {…}}`. `row` is the
dashboard export's record: every row has a `key`, an item also a `typ` (`program`, `zgłoszenie` or `zadanie`), and a
key that is absent means *not known*, so it empties the column. Dates are `YYYY-MM-DD`, except `data_na_stronie`. Two
things are not emptied: a link or deadline somebody typed with a programme stays until the export first gives one, and
`powiazany` left out keeps the old connection. `status0` is Claude's verdict: on a programme already loaded it cannot
start or end `w_toku` or `zakonczone`. `nabor` describes the same edition as `termin0`: the date of a new edition comes
with `zapowiedziany` or `cykliczny`, never with `zakończony`. On top of the dashboard's own keys:

| key | on | goes to |
|---|---|---|
| `naklad_dni` | programme | `opportunity.effort_days`, working days |
| `termin_opis` starting with *Decyduje kolejność zgłoszeń* | programme | `opportunity.deadline_note`; `start_by` then counts from `otwarcie` |
| `wartosc_pkt` | programme | `item.value_score`, 0–5 |
| `zlozono0` | application | `item.seed_submitted_on` |
| `powiazany` | task, application | `item.related_item_id`: the programme it belongs to or was filed in |
| `zastepuje`: `OWN-0007` | programme | this row takes over the programme added by hand, which keeps its decisions and opinions |
| `ref`, `pytanie_z`, `odpowiedz` | answer | `opinion`: `import_ref`, `asked_at`, `body`; `key` says which programme, by its `OWN-` key too when the same load has it under `zastepuje` |

**One rule for whoever exports: an export always lists every programme and application already loaded, closed calls
included, for both projects at once.** What is left out counts as removed, a whole project too. `answers` can travel
alone; the same `ref` sent again corrects the answer. `pytanie_z` is `decided_at` as `api.items` returned it, to the millisecond at least; cut shorter, the answer
would look older than its question and the programme would keep waiting. When the projects disagree on a shared fact,
`kih` wins.

It returns `{"opportunities":{"added","updated"},"items":{"added","updated"},"answers","deadlines_changed"}` and raises
the errors below. The first two arrive together, joined with `; `, so consent covers everything that was named:

| error | meaning | `p_force` lets it through |
|---|---|---|
| `would_remove: 3` | programmes and applications the load leaves out | yes, they stay as they were |
| `too_many_changes: deadlines 5 of 20`, `… scores …` | more than 20% of the programmes in the load would change | yes |
| `adopt_conflict: OWN-0007` | the project already has the programme that is to take this row over | no |
| `unknown_project: x`, `unknown_item: KEY` | a project or a programme we do not have | no |
| `bad_value: KEY` | a row that cannot be read: a name, a date or a number is wrong, a row is keyed `OWN-…`, or a `ref` is used for two answers | no |
| `bad_value: opportunity_call_state_check` | a word outside its vocabulary; the name says which | no |

## 6. The backup

`private.backup() → jsonb` returns what people did: members and their access, decisions, opinions, notes, programmes
typed in, and the moments that wake an observed programme. Facts the import brings back are left out, and so are accounts
and links: in a new Supabase project the owner's account is made by hand, and everybody else gets a new link.
`private.restore(jsonb)` puts such a copy into a database with the migrations and nothing else (`not_empty` otherwise).
Then load the exports in order, starting with the one that was current when the copy was made: the first brings the list
back exactly as it was, and the later ones wake what they woke before. If one of them takes over a programme typed in
after the copy, leave out its `zastepuje`. Only the database owner may run either function.

## 7. The Edge Function `start`

What an invitation link opens: `<app>/#/start/<32 hex digits>`. What stands behind `#` never reaches the server that hosts
the app. The person has not signed in yet, so `verify_jwt` is off and the link is all there is to go by: 128 random bits,
one use, to the end of the seventh day after it was made, one link a person.

`POST {"token"}` says whom the link is for: `{"name", "email", "projects"}`. `POST {"token", "password"}` sets the password
on the person's account, or makes the account, uses the link up and answers `{}`. An account that somebody set up earlier
under this address lets nobody in before that (`api.me`), and then has its password replaced and its sessions ended, so
nobody can wait inside for the invitation. Whoever was signed in to an account keeps what they had for as long as their
last access token lives, an hour at most; taking a project away works at once. A password has at least 12 characters and
at most 72 bytes, which is all the account service keeps.

| answer | code | meaning |
|---|---|---|
| `{"error": "bad_link"}` | 404 | used, replaced, out of date, or there never was one |
| `{"error": "bad_value"}` | 400 | the password is too short or too long; the link still works |
| `{"error": "unknown"}` | 500 | anything else; the link still works |

It finds the person with `private.invited(text)`, which only the database owner may run.
