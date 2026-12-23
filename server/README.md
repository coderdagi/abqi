# Abqi API server

REST backend for the Abqi SPA — Express 5 + PostgreSQL 17 or MySQL 8.

> **Deployment warning:** do not expose this server publicly until it has
> been hardened and reviewed end to end (ownership/IDOR checks, rate
> limiting, upload isolation and CORS are still in progress). If you run it
> anywhere reachable, set `NODE_ENV=production`, a strong random
> `JWT_SECRET` (32+ characters), and serve it over HTTPS — production mode
> refuses to start without a strong secret, forces `REQUIRE_AUTH` on, and
> marks session cookies Secure. `REQUIRE_AUTH=false` is local preview mode
> only. The production SPA (Vercel) talks to Supabase directly and does not
> need this server.

```
browser SPA  ──►  Express API (server/)  ──►  PostgreSQL (AletCloud / PGlite) or MySQL 8 (Plesk)
```

The frontend never holds database credentials. It calls `/api/*` (Vite proxies
`/api` → `http://localhost:4000` in dev) and falls back to the seed data in
`src/lib/db.ts` when the API is offline, so the UI works either way.

## Quick start

```bash
pnpm install          # root install covers both the SPA and server/ (shared lockfile)
pnpm server           # boot API on :4000 (embedded PGlite — zero setup)
```

First boot runs `schema.sql` (idempotent) and seeds demo data from
`src/lib/db.ts` + `src/lib/demo-accounts.ts` (bcrypt-hashed).

```bash
pnpm dev              # frontend on :5173 (proxies /api → :4000)
```

## Using your AletCloud PostgreSQL 17

1. Reveal the connection string / password in the AletCloud panel and download
   the **Managed Database CA** certificate (`.pem`).
2. Enable **Public internet access** for the instance (the internal host
   `abqi-rw.db-1098.svc.cluster.local` only resolves inside the cluster), or
   connect over VPN.
3. Copy `server/.env.example` → `server/.env` and fill in:

```env
DATABASE_URL=postgres://admin_abqi:PASSWORD@db.aletcloud.com:5432/abqi
PGSSLROOTCERT=./ca.pem
JWT_SECRET=some-long-random-string
```

4. Prepare the schema + seed once, then start:

```bash
pnpm server:setup     # CREATE TABLE IF NOT EXISTS + seed (safe to re-run)
pnpm server
```

`GET /api/health` reports which engine answered: `"db":"postgres"`,
`"db":"mysql"` or `"db":"pglite"`.

## Teacher directory and Supabase

The React SPA reads the teacher directory straight from Supabase
(`public.teachers`, via `src/lib/teachers.ts` + the Supabase JS client and
its anon-key RLS policies) — it no longer has any hardcoded teacher data
baked into the bundle. `GET /api/teachers` / `GET /api/teachers/:id` in this
server (`server/src/routes/teachers.ts`) read from a plain `teachers` table
over a normal Postgres connection, using the exact same column layout
(`id, name, subjects, grades, rating, reviews, price_etb, area, online,
in_person, verified, bio, free_times, recent_reviews`, plus `user_id`), so
you have two ways to run this server against real data:

1. **Shared live data** — point `DATABASE_URL` at the *same* Supabase
   Postgres instance the frontend uses (Project Settings → Database →
   Connection string in the Supabase dashboard, e.g.
   `postgres://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres`
   for the pooled connection, or `db.<project-ref>.supabase.co:5432` for a
   direct one), with `PG_SSL=require`. `/api/teachers` then returns exactly
   what the UI shows, because both read the one real table.
2. **Standalone sample data** — leave `DATABASE_URL` unset (or point it at
   AletCloud/MySQL/PGlite as below) and this server seeds its own decoupled
   copy of the sample teacher rows from `server/src/teachers-seed.ts` on
   first boot. Handy for developing the Express API without a Supabase
   connection, but it is a separate dataset from what signed-in users see
   in the SPA.

This sandbox's outbound network does not reach Supabase's database host, so
option 1 could not be exercised live here — the schema match above was
verified directly against the Supabase project instead (`information_schema`
query), and option 2 was run end-to-end locally (`pnpm server:setup` +
`GET /api/teachers` returning the 11 seeded rows).

## Using MySQL 8 (Plesk / Ethio Telecom)

The engine is picked from `DATABASE_URL` — anything starting with `mysql://`
uses MySQL, `postgres://` uses PostgreSQL, empty uses embedded PGlite. The
dialect differences (`$n` → `?`, `RETURNING` → write + `SELECT`,
`ON CONFLICT` → `INSERT IGNORE` / `ON DUPLICATE KEY UPDATE`, booleans → `1/0`)
are translated in `server/src/db.ts`, so routes stay engine-agnostic.

1. Create the database in **Plesk → Databases** (MySQL 8) and note
   *database name*, *user*, *password*, *host* (`localhost` or `127.0.0.1`).
2. Copy `server/.env.example` → `server/.env` and fill in:

```env
DATABASE_URL=mysql://abqi_user:PASSWORD@127.0.0.1:3306/abqi
JWT_SECRET=some-long-random-string
REQUIRE_AUTH=true
```

3. Start — `schema.mysql.sql` (25 statements) is applied automatically on
   first boot, then the demo seed runs once:

```bash
pnpm server:setup     # optional: schema + seed only
pnpm server
```

`GET /api/health` must report `"db":"mysql"`. Tables created: users,
teachers, children, bookings, lessons, payments, progress, notifications,
lesson_requests, rides, payouts, materials, documents, live_sessions,
user_prefs, audit_log.

Uploaded files are stored under `server/uploads/` (git-ignored). Make sure that
directory is writable by the Node app user on Plesk.

## Documents, live classes & settings

- **Documents** (`server/uploads/`): `POST /api/documents` accepts JSON
  `{ title, category?, fileName, mimeType, dataBase64 }` (max 15 MB; `subject`
  is accepted as an alias for `category`) and writes the real file to disk.
  Supported kinds include PDF, PNG/JPG/WEBP/GIF images, Word, PowerPoint, Excel,
  text and zip. `PATCH /api/documents/:id` renames or recategorises a file.
  `GET /api/documents?q=&category=&kind=&sort=` is the search engine (multi-word
  AND match over title/category/type/uploader, category and kind facets, sort by
  `newest|oldest|downloads|title|largest`); `GET /api/documents/categories`
  returns category counts. `GET /api/documents/:id/file` streams files inline
  for the in-browser preview dialog (PDF, images, text); append `?download=1`
  for an attachment download (and increments `download_count`). On boot the
  server seeds four real sample PDFs with categories when the table is empty.
  Upload/edit/delete require a teacher, admin or owner session when
  `REQUIRE_AUTH=true`.
- **Live classes**: teachers/admins/owners schedule sessions (`streamUrl` can be
  a YouTube/Vimeo/Jitsi/Twitch link or a direct mp4/webm URL); students and
  parents watch them embedded inside `/live`. `PATCH /api/live/:id` updates the
  status (`scheduled` → `live` → `ended`) or details.
- **Settings**: `GET/PATCH /api/me` returns/updates the signed-in user's
  profile, and `GET/PUT/PATCH /api/me/prefs` persists notification, appearance,
  display, account, role-specific profile (`profile`, `teacher`, `learner`,
  `parent`, `admin`, `owner`) preferences in `user_prefs` (restored on login by
  `PrefsSync`). Saving `prefs.teacher` also mirrors subjects, grades, price,
  area, mode and bio onto the teacher's linked `teachers` row.

## Endpoints

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/health` | engine + timestamp |
| POST | `/api/auth/login` | bcrypt check, sets `abqi_session` cookie (JWT, 7d) |
| GET | `/api/auth/me` | current session or `null` |
| POST | `/api/auth/logout` | clears cookie |
| GET/PATCH | `/api/me` | current user profile + saved preferences |
| GET/PUT/PATCH | `/api/me/prefs` | per-user settings (notifications, appearance, display…) |
| GET | `/api/documents?q=&category=&kind=&sort=` | search engine + facets + sort |
| GET | `/api/documents/categories` | category counts |
| GET/POST/PATCH/DELETE | `/api/documents` `/api/documents/:id` | real file list, upload (base64 JSON, ≤15 MB), rename/recategorise, delete |
| GET | `/api/documents/:id/file` | inline file stream (`?download=1` = attachment + count) |
| GET/POST/PATCH/DELETE | `/api/live` `/api/live/:id` | embedded live classes (schedule, go live, end) |
| GET | `/api/teachers?q=&subject=&area=&format=&sort=` | SQL-side search |
| GET | `/api/teachers/:id` | single teacher |
| GET | `/api/bookings` `/api/lessons` `/api/payments` `/api/children` `/api/progress` | learner/parent reads |
| GET/POST | `/api/requests` | lesson requests (learner asks teacher) |
| PATCH | `/api/requests/:id` | `{status: pending\|accepted\|declined}` |
| GET | `/api/notifications?email=` + `/:id/read` + `/read-all` | bell + page |
| GET/POST/PATCH/DELETE | `/api/users` | admin directory (owner/admin roles) |
| GET | `/api/admin/overview` `/rides` `/payouts` `/audit` `/materials` | admin section data |
| PATCH | `/api/bookings/:id/status` | `{status}` lifecycle (cancel, decline, …) + audit + notify |
| POST | `/api/bookings/:id/payment` | "I have paid" → receipt row + `awaiting_verification` |
| PATCH | `/api/lessons/:id` | `{rated\|dispute\|attended\|notes\|homework}` |
| PATCH | `/api/payments/:id` | admin `{action: verify\|reject}` → confirms / reopens booking |
| GET | `/api/admin/payments/queue` | receipts waiting for verification (joined learner name) |
| POST/PATCH/DELETE | `/api/children` `/api/children/:id` | parent CRUD (delete blocked while bookings exist) |
| PATCH | `/api/progress/:subject` | upsert mastery `{percent: 0-100}` |
| PATCH | `/api/admin/rides/:id` | `{action: approve\|reject\|paid}` |
| POST/PATCH | `/api/admin/payouts` `/api/admin/payouts/:id` | create + `{status: pending\|processing\|sent\|failed}` |
| PATCH | `/api/admin/teachers/:id` | `{verified: bool}` teacher verification |

Every mutation appends to `audit_log` (append-only) and, when an email can be
resolved, creates a notification for the affected user.

Auth is opt-in: set `REQUIRE_AUTH=true` to require the session cookie on all
`/api` routes (admin/owner enforced on `/api/users`, `/api/admin` and the admin
writes above). Default `false` so the preview UI works without signing in.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm server` / `pnpm server:dev` | start / watch-start the API |
| `pnpm server:setup` | schema + seed only (for a fresh AletCloud DB) |
| `pnpm server:typecheck` | `tsc --noEmit` for `server/` |
