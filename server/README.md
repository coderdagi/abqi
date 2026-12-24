# Abqi API server

REST backend for the Abqi SPA — Express 5 + SQLite file database (Node's
built-in `node:sqlite`, no native module, no database server), with Resend
for auth email.

> **Deployment warning:** do not expose this server publicly until it has
> been hardened and reviewed end to end (ownership/IDOR checks, rate
> limiting, upload isolation and CORS are still in progress). If you run it
> anywhere reachable, set `NODE_ENV=production`, a strong random
> `JWT_SECRET` (32+ characters), and serve it over HTTPS — production mode
> refuses to start without a strong secret and `RESEND_API_KEY`, forces
> `REQUIRE_AUTH` on, and marks session cookies Secure. `REQUIRE_AUTH=false`
> is local preview mode only.

```
browser SPA  ──►  Express API (server/)  ──►  SQLite file (abqi-data/abqi.db)
```

The frontend never holds database credentials — there are none. It calls
`/api/*` (Vite proxies `/api` → `http://localhost:4000` in dev).

## Quick start

```bash
pnpm install          # root install covers both the SPA and server/ (shared lockfile)
pnpm server           # boot API on :4000 (SQLite file created automatically)
```

First boot creates the database file and schema (idempotent) and, outside
production, seeds demo data. `GET /api/health` reports `"db":"sqlite"`.

```bash
pnpm dev              # frontend on :5173 (proxies /api → :4000)
```

## Database: SQLite file

There is **no database server, host, user or password** to configure. The
database is one file, opened with Node 22's built-in `node:sqlite` (the
Plesk startup file `server/bootstrap.cjs` passes `--experimental-sqlite`,
which Node 22 requires).

- **Location:** env `SQLITE_PATH`, or by default `../abqi-data/abqi.db`
  relative to the app root — i.e. *next to* the git deploy directory
  (on Plesk: `<domain>/abqi-data/abqi.db` while the app deploys into
  `<domain>/api-abqi`), so redeploys cannot overwrite the data. Parent
  directories are created on boot.
- **Schema:** applied automatically on every boot from
  `server/src/schema.sqlite.sql` (idempotent — creates missing
  tables/indexes/columns, never drops data). `pnpm --dir server migrate`
  does the same without starting the API.
- **Backup:** copy the `.db` file (plus `-wal`/`-shm` if present) while
  the app is stopped, or on a schedule. That file *is* the database.
- **One instance only:** run a single app process against the file.
- Legacy `DB_*` / `DATABASE_URL` variables are ignored and can be deleted.

Tables include users (with email-verification and password-reset code
fields), profiles, teachers, children, bookings, reviews, safety_reports,
payment_receipts, notifications, lessons, payments, lesson_requests and
the support/needs tables.

## Deployment (Plesk) — exact steps

1. Merge the pull request into `abqi`.
2. In Plesk → **api.abqi.org.et → Node.js**: keep application root
   `/api-abqi`, startup file `server/bootstrap.cjs`, Node 22.
3. Environment variables: keep `NODE_ENV=production`, `JWT_SECRET`,
   `RESEND_API_KEY`, `CORS_ORIGIN`, `TRUST_PROXY=true`. **Delete**
   `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` (optional —
   they are ignored now). Do **not** set `SQLITE_PATH` unless you want
   the file somewhere else.
4. Click **Redeploy** (or push to `abqi` if the Git webhook is active),
   then **Restart** the app. First boot creates
   `<domain>/abqi-data/abqi.db` and all tables.
5. Open `https://api.abqi.org.et/api/health` — it must answer
   `{"ok":true,"db":"sqlite",...}`.
6. Test sign-up on the site: a 6-digit code arrives by email (Resend),
   verify, sign out, sign back in.

Uploaded files are stored under `server/uploads/` (git-ignored). Make sure
that directory is writable by the Node app user on Plesk.

## Accounts and email codes

Signup is self-service for `learner`, `parent` and `teacher` roles only —
admin/owner can never be claimed through the API. Passwords are bcrypt
hashed. Signup emails a 6-digit verification code through Resend (sender
`admin@send.abqi.org.et`; the `send.abqi.org.et` domain must be verified in
Resend). Codes are stored only as HMAC hashes, expire after 60 minutes,
allow 5 wrong attempts, and can be resent after a 60-second cooldown.
Login requires a verified email and sets the `abqi_session` JWT cookie
(httpOnly, SameSite=Lax, Secure in production, 7 days). Password reset uses
the same code mechanism. Auth endpoints are rate-limited per IP + email
(in-memory; single-process assumption). When Resend is not configured or
rejects the send, the API returns 503/502 instead of claiming a code was
sent. Teacher accounts get an unverified directory row in `teachers` once
their email is verified; admin verification is separate
(`PATCH /api/admin/teachers/:id`).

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
| POST | `/api/auth/signup` | `{name,email,password,role: learner\|parent\|teacher,phone?}` → emails 6-digit code via Resend |
| POST | `/api/auth/verify-email` | `{email,code}` → verifies, sets session cookie |
| POST | `/api/auth/resend-code` | `{email}` → fresh verification code (60s cooldown) |
| POST | `/api/auth/login` | bcrypt check, verified email required, sets `abqi_session` cookie (JWT, 7d) |
| GET | `/api/auth/me` | current session user from DB or `null` |
| POST | `/api/auth/logout` | clears cookie |
| POST | `/api/auth/forgot-password` | `{email}` → emails reset code (generic reply) |
| POST | `/api/auth/reset-password` | `{email,code,newPassword}` → sets password + session |
| GET/PATCH | `/api/me` | current user profile + saved preferences |
| GET/PUT/PATCH | `/api/me/prefs` | per-user settings (notifications, appearance, display…) |
| GET | `/api/documents?q=&category=&kind=&sort=` | search engine + facets + sort |
| GET | `/api/documents/categories` | category counts |
| GET/POST/PATCH/DELETE | `/api/documents` `/api/documents/:id` | real file list, upload (base64 JSON, ≤15 MB), rename/recategorise, delete |
| GET | `/api/documents/:id/file` | inline file stream (`?download=1` = attachment + count) |
| GET/POST/PATCH/DELETE | `/api/live` `/api/live/:id` | embedded live classes (schedule, go live, end) |
| GET | `/api/teachers?q=&subject=&area=&format=&sort=` | SQL-side search |
| GET | `/api/teachers/:id` | single teacher |
| GET | `/api/bookings` | bookings visible to the session user (own / addressed to teacher / all for admin) |
| POST | `/api/bookings` | learner/parent creates booking `{teacherId,subject,date,time?,format,childId?,note?}`; price from teacher row |
| GET | `/api/lessons` `/api/payments` `/api/children` `/api/progress` | learner/parent reads |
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
| `pnpm server:setup` | schema + seed only (development databases) |
| `pnpm --dir server migrate` | idempotent SQLite schema apply/upgrade, no seed |
| `pnpm --dir server test` | unit tests (auth codes, role guard, rate limiter, SQLite layer) — no install needed |
| `pnpm server:typecheck` | `tsc --noEmit` for `server/` |
