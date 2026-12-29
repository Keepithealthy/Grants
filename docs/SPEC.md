# SPEC — Grants

**Status: not written.** This file lists what has to be decided with the owner before any table or screen is
built. Nothing below is an agreed decision; the headings are the shape the spec will take once answered.

## 1. Purpose

A tracker for Keep It Healthy's grant pipeline: which funding calls exist, which ones we apply to, what stage
each application is at, what is due when, and what is still missing.

## 2. Open questions

1. **Sources.** Which funding programmes do we track — NCBR, PARP, Fundusze Europejskie (FENG, FERS), regional
   programmes, NFZ, Horizon Europe, EIC Accelerator, private/corporate funds, something else?
2. **How calls get in.** Manually entered by the owner, imported from a list, or fetched automatically from
   programme websites? Automatic fetching is a much bigger build — it needs its own decision.
3. **Users.** Who uses it and how many: owner only, or the owner plus an external grant consultant? Does the
   consultant need their own login and restricted access?
4. **Application lifecycle.** What stages does an application pass through (e.g. *spotted → qualified → in
   preparation → submitted → evaluated → funded / rejected → settled*) and who moves it between them?
5. **Dates.** Which dates matter per call: submission window open/close, decision date, project start, reporting
   deadlines? Which of them should produce a reminder, and where — e-mail, Slack, nothing?
6. **Documents.** Where do application files live: Supabase Storage, Google Drive, local disk? The repository
   itself never holds them. A link plus a checklist may be enough.
7. **Money.** Do we track requested amount, own contribution, awarded amount, settled amount, and in what
   currency? Is a budget breakdown needed, or one figure per application?
8. **Eligibility.** Should the tracker record *why* a call fits or does not fit Keep It Healthy / DrKiwi, so a
   rejected call is not re-evaluated every quarter?
9. **Reporting.** What does the owner want to see at a glance — what is due in the next 30 days, total requested
   vs. awarded, hit rate per programme?
10. **Relationship to DrKiwi.** Is this tracker only for Keep It Healthy as a company, or also for grants tied
    to the DrKiwi product specifically?

## 3. Out of scope (proposed)

- Writing the applications themselves. The repository tracks them; the texts live elsewhere.
- Accounting and settlement of awarded grants, unless question 7 says otherwise.

## 4. Non-functional (proposed)

- Supabase Free plan: 500 MB database, project pauses after a week of inactivity (see `docs/OPERATIONS.md`).
- Polish UI; a handful of users; no public access.
