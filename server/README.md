# Abqi API server — QUARANTINED, DO NOT DEPLOY

> **⛔ DO NOT DEPLOY THIS SERVER.** Production Abqi is the Vercel SPA +
> Supabase (Auth/Postgres/RLS/storage), canonical https://abqi.org.et.
> This Express API duplicates that backend with its own auth and schema
> and is kept only for local development/reference. Deploying it publicly
> (Plesk, AletCloud, a VPS, anywhere) is explicitly out of scope until a
> future decision fully hardens or deletes it. See `docs/runbook.md`
> ("Express quarantine") for the justification and remaining gaps.

Production mode refuses to start unless all of these hold:

- `EXPRESS_QUARANTINE_ACK=i-understand-express-is-not-production`
- `JWT_SECRET` is a strong random value (32+ characters)
- `REQUIRE_AUTH` is on (it cannot be disabled in production)

## Local development only

```bash
pnpm install          # root install covers SPA + server (shared lockfile)
pnpm server           # API on :4000, embedded PGlite, demo seed (non-prod only)
pnpm dev              # frontend on :5173, proxies /api → :4000
pnpm server:typecheck # tsc --noEmit
pnpm --dir server test  # security helper unit tests
```

Local preview mode (`REQUIRE_AUTH` unset/false outside production) exists
so the demo UI works without signing in. **Never expose preview mode
publicly**: guards are no-ops there by design.

## What Phase 4 hardened (and what it did not)

Fixed cheaply: CORS allowlist (`CORS_ORIGINS`, no origin reflection),
login rate limiting + generic errors + suspended/invited rejection +
dummy bcrypt compare, ownership scoping on booking status/payment,
children edit/delete and document edit/delete, actor-scoped booking
transitions, staff-only progress/lesson teaching fields, self/last-owner
protection, upload magic-byte sniffing with canonical MIME and random
ids, download `nosniff` + sandboxed CSP + attachment for unsafe kinds,
no demo seed in production mode, health endpoint without DB disclosure,
1 MB JSON limit outside document uploads.

Still not production-grade: lessons/progress have no ownership columns,
several routes lack pagination/validation caps, no CSRF token
(SameSite=Lax cookies only), in-memory rate limiting, dual Postgres/MySQL
schemas, no compiled build. That is why the quarantine stays.

## Environment (local)

Copy `server/.env.example` to `server/.env` for local runs. Relevant
names: `PORT`, `DATABASE_URL` (empty = embedded PGlite), `JWT_SECRET`,
`REQUIRE_AUTH`, `CORS_ORIGINS`, `EXPRESS_QUARANTINE_ACK`. Never commit
real values, and never point this server at the production Supabase
database.
