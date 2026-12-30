# SPEC — Grants

What the tool does, split into what the migrated dashboard already settled and what is still open. Nothing in
section 3 is decided.

## 1. Purpose

A decision queue for Keep It Healthy's grant pipeline: which funding calls exist, which ones are worth pursuing,
what stage each application is at, and what closes when. Two workspaces — Keep It Healthy and Senior — share the
same list of calls but keep their own assessment of each.

## 2. Settled by the dashboard this replaces

The owner used "Programy finansowania 2027" daily; its behaviour is the agreed behaviour, and `app/` mirrors it.

- **What a row is.** A call (`program`), an application we are filing (`zgloszenie`), or a task (`zadanie`).
  Calls and applications come from the import; tasks and extra applications can be typed in by hand.
- **Statuses.** A call or application moves through *do decyzji, w przygotowaniu, złożone, przyznane,
  odrzucone, obserwuję, do wyjaśnienia, odpuszczone*. A task is only *otwarte* or *zrobione*. The database
  refuses any other value, per type.
- **Priorities.** P0 to P4, set by a person.
- **Seven steps** of putting an application together: regulamin, warunki, budżet, dokumenty, wniosek, kontrola,
  wysyłka. Shown as a 0/7 bar on the row.
- **One writer per field.** The import owns its columns, people own theirs, and the screen shows the person's
  value when there is one. A re-import never overwrites anyone's work.
- **The deadline is the organising idea.** The list groups rows by the month the call closes, earliest first,
  with undated rows last. Colour marks only how close a date is.
- **Who is on it.** A free-text person per row, plus the previous one, so a handover is visible.
- **Amounts stay as text.** The source has no numeric amounts — eight currencies and prose like "do 150 tys.
  EUR"; 127 values carry no digits at all. Parsing them would invent precision. See `docs/DATA_MODEL.md`.
- **Access.** No sign-up. The owner puts an e-mail on the allowlist and that account can then sign in.

## 3. Still open

1. **Where new calls come from after the migration.** Typed in by hand, imported again from a new export, or
   fetched from programme sites? Automatic fetching is a much larger build and needs its own decision. The
   schema is built so this can be answered later: the import writes only its own columns.
2. **Reminders.** Nothing notifies anyone today. If a deadline should produce a reminder, where does it go —
   e-mail, Slack, a daily digest?
3. **Documents.** A row holds a link to a folder. Should files live anywhere the tool knows about, or stay in
   Drive with the link as the only connection? The repository never holds them either way.
4. **Reporting.** Is the sentence of counts at the top of the list enough, or does the owner want hit rate per
   operator, totals requested against awarded, a monthly view?
5. **Deployment.** Which Supabase project and plan, which region, and whether the Vercel deployment stays behind
   SSO. A Free project pauses after a week of inactivity.
6. **Senior workspace.** Who works in it, and does it need its own allowlist, or is one list for both enough?

## 4. Out of scope

- Writing the applications themselves. The tool tracks them; the texts live elsewhere.
- Accounting and settlement of awarded grants.

## 5. Non-functional

- Polish UI, a handful of users, no public access.
- Supabase Free plan: 500 MB database, project pauses after a week of inactivity.
- Every check runs locally through `scripts/check.sh`; there is no CI.
