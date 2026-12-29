# CONTRACT — Grants

**Status: not written.** This file is the agreement between the database and whatever calls it: every RPC in
schema `api`, its payload, its errors, and which part of the repository owns which directory.

## 1. Directory ownership

| directory | owned by | rule |
|---|---|---|
| `supabase/migrations/` | database work | append-only; never edit a migration that has been pushed |
| `supabase/tests/` | database work | one pgTAP file per contract section |
| `docs/` | specification | `CONTRACT.md` and the typed contract in the app change in the same commit |
| `app/` | the SPA (does not exist yet) | — |

## 2. RPCs

None yet. Every RPC added here is `security definer`, `set search_path = ''`, starts with the membership check,
and is listed in this file with its arguments, its return shape and the errors it can raise before it is
written.

## 3. Errors

Convention to be fixed when the first RPC is written: a stable error code the UI can switch on, never a raw
Postgres message shown to the user.
