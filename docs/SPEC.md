# SPEC — Grants

Approved by the owner on 2026-12-30, the window *Dostęp* on 2026-12-31. This is the agreed product; anything not
written here is not agreed. The accepted look is the clickable mock-up in `docs/mockup/` (invented data). Work is split
into stages in `docs/superpowers/plans/`.

## 1. Purpose

The owner and the team decide, for hundreds of funding programmes, whether each one is for us and whether it is
worth the work. On 2026-12-30, 97 programmes wait for a decision: 67 in Keep It Healthy / Dr Kiwi, 48 in the senior
project, some in both.

It works when:

- a decision can be made from the programme card, without opening the spreadsheet;
- it is obvious which programmes to start with;
- nobody assesses again a programme we already turned down;
- no programme we take passes its deadline without a warning.

It fails if people have to retype into it what is already in Plane, or if it is a list of hundreds of rows with no
hint where to start.

## 2. Settled decisions

- **New programmes**: Claude reviews the calls once a month; single programmes can also be added by hand.
- **Roles**: only the owner takes a programme (*Bierzemy*). Everything else, anyone on the team can do.
- **Plane** runs the work on an application; this app is for choosing. **Slack**, one shared channel, reminds.
- **No paid plans.** Whatever can be automated, is.
- **Parking**: an observed programme comes back; *Nie dla nas* and *Odpuszczamy* never do, not even with a new
  edition.
- **Gaps in the data**: deadlines come only from the operator. Effort is estimated by Claude and marked as such.

## 3. How a decision is made

Two questions: *Dla nas?*, then *Warto?*. The second unlocks after *Tak*, which on its own saves nothing.

| button | who | what happens |
|---|---|---|
| Nie | anyone | A reason is required. Leaves the queue for good. |
| Nie wiem | anyone | A question is required. Waits under *Pytania*; returns to the queue once Claude has answered. |
| Zaproponuj | anyone | Goes to the owner, under *Twoja zgoda*. |
| Bierzemy | owner | The owner picks who leads. Moves to *W toku*. |
| Obserwujemy | anyone | Leaves the queue. Returns when the call opens or a new deadline appears. |
| Odpuszczamy | anyone | It fits, but is not worth the time. Leaves the queue for good. |

- *Cofnij* works right after a decision, *Zmień decyzję* always. Only the owner changes *Bierzemy*: back to the queue, or
  straight to *Odpuszczamy*.
- Every decision records who and when. The team's opinions sit below it.
- If someone else decided in the meantime, their decision is shown instead of being overwritten.
- Programmes Claude turned down on import sit under a separate filter, where they can be restored or confirmed in
  bulk.
- An unassessed programme whose deadline passes leaves the queue by itself, stays on the full list as *minął*, and
  returns if a new deadline appears.

### States

The database stores a status; the screen shows a state worked out from it by one function in `private`, used by the
list, by the decision RPC and by Slack. The effective status is `coalesce(status, seed_status)`. The queue and the
tabs cover only rows with `item_type = 'program'`.

| on screen | in the database |
|---|---|
| Do oceny | effective `decyzja`, deadline not passed; also a woken *Obserwujemy* and an answered question |
| Twoja zgoda | `zgoda` |
| Pytania | `wyjasnic`, with `question` |
| W toku | `przygotowanie`, `zlozone` |
| Zakończone | `przyznane`, `odrzucone`; for past applications also `nie` and `wyjasnic`, shown as *wynik nieznany* |
| Obserwujemy | `obserwuje`; straight from the import marked *wstępnie, Claude* |
| Odpuszczone | `odpuszczone` |
| Nie dla nas | a person's `nie`, with `reason` |
| Odrzucone przez Claude | `nie` from the import, no person's status |
| Minął | effective `decyzja`, deadline passed or the call closed |

**Waking**: an observed programme counts as *Do oceny* when, after the decision, its deadline changed to another,
future date, or the call became active. For programmes parked by the import the reference point is their first load.

**New edition**: one programme is one row and one `OPP` number; a new edition updates the same row and the decision
stays. Under the same condition as waking, a finished programme gets the note *nowa edycja* and *Oceń ponownie*.

## 4. Screens

Four screens in the layout of the mock-up, all of them usable on a phone.

| screen | what it is for |
|---|---|
| Decyzje | the queue ordered by when work must start, next to the card with the link and Claude's assessment |
| Terminy | the next 90 days: how long preparation takes and when the deadline is |
| W toku | the programmes we take: who leads, stage, next step, link to Plane |
| Programy | the full list with search, filters and deciding many at once |

The owner also has the window *Dostęp*, in the menu under their name (section 6).

Differences from the mock-up: a group *Termin nieznany*; progress and the next step come from Plane; the *Wnioski*
tab stays hidden until the information matrix exists.

From the old dashboard: the seven steps become subtasks of the Plane card and the app shows "3 z 7"; its 27 tasks
move to Plane automatically; P0–P4 stay internal to Claude; institutions stay in the database without a screen; past
applications appear in *W toku* or *Zakończone*, and a programme's card shows an earlier application and its result.
An old refusal does not rule a programme out.

### Ordering

- Start date = deadline − effort in working days × 7/5, rounded up. Time zone `Europe/Warsaw`.
- Groups: start within 7 days, within 30 days, later, continuous call (`stały`), unknown deadline. Without effort,
  the deadline alone picks the group and the row says *nakład nieznany*.
- Every group, like the parts of *Terminy* and *W toku*, stands under a heading that sets it apart and folds it away. The
  browser remembers that, and going from programme to programme passes over what is folded away.
- Red when there is too little time, amber when at most 7 days are left to start, otherwise no colour.
- Data refreshes after every save and when the window regains focus.
- Missing facts show as *nie podano* and are listed under *Czego nie wiemy*. A changed deadline shows the new and
  the previous date.

### Look

`DESIGN.md` describes it and `app/src/styles/tokens.css` holds the values: 13 px text, 28 px controls, 44 px rows; 14,
38 and 54 px on a phone. Breakpoints 1024 and 700 px. Colours and fonts come from the Dr Kiwi App Design System.
Everything works from the keyboard.

## 5. Data

- **Source of truth**: facts live in the owner's `w9` research database on Drive; decisions, opinions and everything
  people type live in Supabase. Facts always travel w9 → export → import. A new w9 is saved beside the old one.
- **The import** adds new programmes and updates changed facts. It never writes a column a person writes.
- **Safeguard**: if a load would remove a programme, or change the deadline or the score of more than 20% of them,
  it stops, writes nothing, and Slack asks the owner. The database checks this.
- **Added by hand**: a name, a link and a deadline. Claude fills in the rest by the next working day; the row then
  gets its `OPP` number and keeps its decisions and opinions.
- **Questions to Claude**: the answer appears on the card by the next working day.
- **Amounts stay text.** The source has eight currencies and prose; sums would be made up.
- **Before launch** Claude fills in operator deadlines and effort for the 97 programmes and re-checks the 35 it
  parked although their call is already open.

## 6. Access and confidentiality

- The owner sees both projects and grants each one to other people separately, in the window *Dostęp*. Without access a
  project looks exactly like one that does not exist. Whoever sees a project may do everything in it except *Bierzemy*.
- There is no sign-up. The owner adds a person by name and address and sends them a link, which works once, for 7 days;
  the person sets a password with it. A new link, also for a forgotten password, ends the earlier one. Sign-in is by
  e-mail and password.
- The app holds no contacts, no amounts of public aid received and no data on the company's capital.
- The code is public, the data is not: the repository holds invented examples only.

## 7. Automation

| what happens by itself | when | who |
|---|---|---|
| new calls and a full review of the facts | monthly | Claude |
| deadline check: queue, observed, in progress | Monday, before the summary | Claude |
| answers, programmes added by hand, backup | working-day mornings | Claude |
| Plane card with seven steps, deadline, person, link | right after *Bierzemy* | app |
| progress and next step from Plane | every 15 minutes | app |
| stage *złożone* | when the Plane step *wysłany* is closed | app |
| Slack summary, and warnings 14 and 3 days before a deadline | Mondays; daily | app |

People still assess programmes, approve, write the application and enter the result.

**Standing consent** (owner, 2026-12-30): Claude may write to production, without asking each time, facts about
programmes and answers to questions — nothing else. It goes through one entry point, the Edge Function `sync`, whose
database role can only run the import, append an answer and read a backup. It can never change decisions, opinions,
stages or access. New versions of the app and schema changes still need separate consent.

**Slack**: one Monday message (waiting for assessment, waiting for the owner, to start this week, deadlines within
14 days) and warnings for programmes in preparation. Name, deadline, person, link; no amounts. Only Keep It Healthy /
Dr Kiwi programmes, until the owner names a separate channel for the senior project.

**Plane**: the app creates the card, the team ticks the steps there. Steps, the next step and their dates are owned
by Plane. Until Plane runs, cards queue up and are created once its address is known. The result (*przyznane* or
*odrzucone*) is entered in the app.

**When Slack or Plane fails**, decisions still work. Failed sends are retried, and after 24 hours the app shows a
warning. A log of sent messages and cards keeps anything from going out twice.

## 8. Free plans only

- **Hosting**: Cloudflare Pages instead of Vercel, whose free plan is for personal or non-commercial use.
- **Backups**: free Supabase makes none. Claude saves one to Drive every working day, keeps the last 30, and a
  restore is tested once before launch.
- **Pausing**: Supabase pauses a free project after a week of little traffic. The app touches the database every 15
  minutes; if it is paused anyway, the data stays and the owner resumes it with one button.

## 9. Not now

- **The information matrix** (company data, de minimis aid, project descriptions, documents). The next project;
  designed while this one is being built.
- Writing applications in the app: texts and documents stay on Drive and in Plane.
- Sums of amounts and success rates.
- The app crawling programme sites by itself: Claude finds new calls during the review.
