# Grants

Grant pipeline tracker for Keep It Healthy: funding opportunities (calls), the applications we file against them,
deadlines, required documents and who owns what. Polish UI, Supabase backend.

**Status: in progress, not published.** The database described in `docs/SPEC.md` (approved on 2026-12-30) is built:
decisions, access per project, opinions, adding a programme and the import. The app signs people in and counts the
programmes in each state; its screens are the next stage of `docs/superpowers/plans/`.

| path | content |
|---|---|
| `docs/SPEC.md` | product and functional specification (what we are building, for whom) |
| `docs/mockup/` | the accepted clickable mock-up, invented data; open `index.html` in a browser |
| `docs/superpowers/plans/` | the work plan, stage by stage; start with the roadmap |
| `docs/DATA_MODEL.md` | tables, indexes, security, size budget |
| `docs/CONTRACT.md` | RPCs, payloads, directory ownership |
| `docs/OPERATIONS.md` | owner manual (Polish): users, backup, paused project |
| `supabase/` | Supabase CLI project: `config.toml`, `migrations/`, `tests/` (pgTAP), `seed.sql` and `seed_demo.sql` (synthetic) |
| `scripts/check.sh` | runs every automated check against the local stack |
| `app/` | the SPA: Vite + React + TypeScript, `src/lib/contract.ts` as the typed contract |
| `scripts/import/` | loads the dashboard's JSON exports; writes import-owned columns only |

## Quick start (developers)

Local database, from the repo root (Docker required):

```bash
npx supabase@2.122.0 start      # API 54331, DB 54332, Studio 54333
```

```bash
npx supabase@2.122.0 db reset   # applies migrations + the synthetic seed
```

```bash
npx supabase@2.122.0 test db    # runs supabase/tests (pgTAP)
```

```bash
scripts/check.sh                # everything: SQL lint, db reset, pgTAP, typecheck, lint, vitest, build, e2e
```

The app, from `app/` (copy `.env.example` to `.env.local` and paste what `supabase status` prints):

```bash
npm install && npm run dev      # http://127.0.0.1:5174
```

`supabase/seed.sql` creates three synthetic sign-ins for local work, all with the password `grants-local-dev`:
`wlascicielka@local.test` (owner), `czlonkini@local.test` (member) and `obcy@local.test`, which is deliberately
absent from the allowlist so the refusal path can be tested. They exist only in a local container. The member sees
Keep It Healthy only. `supabase/seed_demo.sql` adds 54 invented programmes, at least one in every state; their dates
move with today.

Ports are deliberately 5433x, not the Supabase default 5432x, so this stack can run next to
[RPWZL-CRM](https://github.com/Keepithealthy/RPWZL-CRM) on the same machine.

There is no CI: this project does not use GitHub Actions, so `scripts/check.sh` on a developer machine is
the only gate.

Real grant paperwork, budgets and institution correspondence never go into this repository (see `CLAUDE.md`).
