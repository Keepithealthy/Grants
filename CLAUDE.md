# Grants — Claude Code instructions

Grant pipeline tracker for Keep It Healthy: funding calls, our applications against them, deadlines, required
documents, owners. The owner is not a programmer: hand back decisions in plain Polish, carry the technical work
yourself, verify instead of asking the owner to verify. Conversation with the owner: Polish. UI text: Polish.
Code, comments, commit messages and docs under `docs/` (except `OPERATIONS.md`, which is Polish for the owner):
English.

## Read first

`docs/SPEC.md` (what we are building; approved by the owner on 2026-12-30), `docs/DATA_MODEL.md` (tables, security,
size budget), `docs/CONTRACT.md` (RPCs, directory ownership), `docs/superpowers/plans/` (the work, stage by stage).

The database schema is migrated from the owner's "Programy finansowania 2027" dashboard and is described in
`docs/DATA_MODEL.md`; the RPCs the app may call are in `docs/CONTRACT.md`. `docs/SPEC.md` and the accepted mock-up in
`docs/mockup/` define the screens: do not invent screens or product behaviour beyond them — agree them with the owner
first. The screens in `app/` follow them. The cloud project holds real data and real decisions.

## Layout

- `supabase/` — Supabase CLI layout: `config.toml` (exposes only schema `api`), `migrations/*.sql`,
  `tests/*.sql` (pgTAP), `seed.sql` (synthetic only), `functions/start/` (what an invitation link opens; the only code
  that holds the secret key).
- `docs/` — specification and the owner manual.
- `scripts/check.sh` — every automated check against the local stack; `scripts/lint_sql_where.py` guards
  `UPDATE`/`DELETE` without `WHERE` (pg_safeupdate).
- `scripts/import/` — loads the dashboard's JSON exports (`run.sh <dir> [database url]`). It writes only
  import-owned columns, so it can be re-run without overwriting anyone's work.
- `app/` — Vite + React + TypeScript SPA, mirroring RPWZL-CRM: supabase-js, TanStack Query, vitest, Playwright,
  `src/lib/contract.ts` as the typed contract. `npm run dev` serves it on 5174. Dependencies are installed with
  `legacy-peer-deps` (see `app/.npmrc`); npm 10.9 crashes without it.

## Commands

| where | command |
|---|---|
| repo root | `npx supabase@2.122.0 start` / `db reset` / `test db` / `stop` (Docker; ports 54330–54339) |
| repo root | `npx supabase@2.122.0 functions serve` runs the Edge Function beside `npm run dev`; Playwright starts it by itself |
| repo root | `scripts/check.sh` runs SQL lint, db reset, pgTAP and the function's build; it also runs the `app/` checks once `app/` exists |

Ports 5433x, not the Supabase default 5432x: RPWZL-CRM's local stack owns 5432x and the two must run side by
side. Never use port 5432 (another project's database runs there).

## Rules

- **No real grant paperwork in the repo**: no application texts, budgets, institution correspondence, contact
  names, e-mails, phone numbers, NIPs or contract numbers in fixtures, tests, seeds, logs, screenshots or commit
  messages. Tests use synthetic generators. Real documents and experiments stay in
  `/tmp/claude-work/grants-work/<label>/`.
- **Production is off-limits without the owner's explicit approval**: no `supabase db push`, no Supabase or
  Vercel MCP tools that change anything (`apply_migration`, `execute_sql`, `deploy`…).
  `mcp__Supabase__search_docs` is fine. Never print, create or move secrets; only the publishable key may ever
  reach the client.
- **The one standing exception** (owner, 2026-12-30): once the Edge Function `sync` is live, Claude's scheduled runs may
  load facts about programmes and answers to questions through it without asking each time. Never decisions, opinions,
  stages or access, never by any other route; schema changes and new app versions still need consent.
- **Security**: tables live in an unexposed schema (not `public`), every RPC in `api` is `security definer` with
  `set search_path = ''` and starts with a membership check; RLS on, no policies; no grants to `anon`.
- **One writer per field**: whatever imports data never writes user-edited columns, and user RPCs never write
  imported columns. Decide the split in `docs/CONTRACT.md` before the first migration.
- Minimal, task-scoped diffs: no drive-by refactors, reformatting or dependency bumps. Dependencies are pinned
  exactly — ask before adding one.
- **No GitHub Actions in this project**: no `.github/workflows/`, no CI on push, no workflow file of any
  kind. Every check runs locally through `scripts/check.sh` against the local stack.
- Commit, push or open a PR only when the owner asks. Work on the branch the session assigns, never on `main`.
- **Nothing reaches `main` (push or merge) without the owner's explicit approval of that change**: Supabase
  deploys `main` automatically, so a new migration there changes the production database at once.
- Report only results of commands actually run in the session; say "not run" otherwise.
