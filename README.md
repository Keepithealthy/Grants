# Grants

Grant pipeline tracker for Keep It Healthy: funding opportunities (calls), the applications we file against them,
deadlines, required documents and who owns what. Polish UI, Supabase backend.

**Status: skeleton.** The repository layout, conventions and local Supabase stack are in place; the product
specification is not written yet and there is no application code. See `docs/SPEC.md` for the open questions.

| path | content |
|---|---|
| `docs/SPEC.md` | product and functional specification (what we are building, for whom) |
| `docs/DATA_MODEL.md` | tables, indexes, security, size budget |
| `docs/CONTRACT.md` | RPCs, payloads, directory ownership |
| `docs/OPERATIONS.md` | owner manual (Polish): users, backup, paused project |
| `supabase/` | Supabase CLI project: `config.toml`, `migrations/`, `tests/` (pgTAP), `seed.sql` (synthetic) |
| `scripts/check.sh` | runs every automated check against the local stack |
| `app/` | not created yet — the SPA, once the spec is agreed |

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
scripts/check.sh                # SQL lint, db reset, pgTAP (+ app checks once app/ exists)
```

Ports are deliberately 5433x, not the Supabase default 5432x, so this stack can run next to
[RPWZL-CRM](https://github.com/Keepithealthy/RPWZL-CRM) on the same machine.

There is no CI: this project does not use GitHub Actions, so `scripts/check.sh` on a developer machine is
the only gate.

Real grant paperwork, budgets and institution correspondence never go into this repository (see `CLAUDE.md`).
