# DATA MODEL — Grants

**Status: not written.** No migration exists yet. This file records the tables, indexes, security rules and
measured size budget once `docs/SPEC.md` is agreed.

## 1. Schemas (proposed, follows RPWZL-CRM)

| schema | contents | exposed through the Data API |
|---|---|---|
| `grants` | all tables | no |
| `api` | `security definer` RPCs the client calls | yes (the only exposed schema) |
| `private` | helper functions, e.g. the membership check | no |

RLS is on for every table with no policies, so nothing is reachable except through an `api` RPC. No grants to
`anon`.

## 2. Tables

To be written. The shape depends on SPEC questions 1–8 — in particular whether a *call* and an *application*
are one table or two (they are two if we ever apply twice to the same call, or track calls we decide to skip).

## 3. Indexes

To be written, with the query each one serves.

## 4. Size budget

Supabase Free plan: 500 MB. This dataset is small by nature (tens to hundreds of calls, not hundreds of
thousands of rows), so the budget is unlikely to bind — unless documents are stored in the database, which
section 6 of the SPEC must rule in or out explicitly.

## 5. Audit

To be decided: does every status change need a history row, or is "last changed by/at" enough?
