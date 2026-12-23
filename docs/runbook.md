# Abqi operator runbook

Production topology: **Vercel (SPA) + Supabase (Auth/Postgres/RLS/storage)**,
canonical domain **https://abqi.org.et**. The Express app in `server/` is
quarantined (see "Express quarantine" below) and is not part of production.

## 1. Merge + deploy order (stacked PRs)

Merge in this order, waiting for each production deployment to go READY and
smoke-testing before the next:

1. PR #2 `fix/p0-trust-safety-gate` → `abqi` (P0 trust/safety gate)
2. PR #3 `feat/phase2-trust-loop` (trust loop + core RLS migrations)
3. PR #4 `feat/phase3-product-topology` (public discovery, self-booking, consent, legal)
4. PR #5 `feat/phase4-hardening-growth` (availability, notifications, category, i18n/a11y, SEO/perf, Express quarantine, docs)

Never merge a later PR before its base. Do not deploy production from a
preview branch.

## 2. Supabase migrations

Apply on a **staging** Supabase project first, run the full
sign-up → discover → book → accept → pay → verify → review → safety-report
flow, then repeat on production in a quiet window **after a backup**
(Supabase dashboard → Database → Backups; confirm a restore point exists
and note its timestamp before applying anything).

Apply order (all files in `supabase/migrations/`, details in
`supabase/README.md`):

1. `20261223120000_core_schema_rls.sql`
2. `20261223120100_trust_loop_tables_storage.sql`
3. `20261223120200_live_rooms_reviews_hardening.sql`
4. `20261223130000_self_booking_consent.sql`
5. `20261223140000_availability_category_duration.sql` (Phase 4)
6. `20261223140100_notifications.sql` (Phase 4)

Notes:

- Files are guarded/idempotent where feasible; re-running should be a no-op.
- Phase 4 double-booking protection uses an exclusion constraint
  (`bookings_no_overlap`, needs `btree_gist`). If the extension cannot be
  created, the guard trigger still checks overlaps on accept/confirm —
  verify which path is active after applying:
  `select conname from pg_constraint where conname = 'bookings_no_overlap';`
- Validate `not valid` constraints once existing rows are clean:
  `alter table public.bookings validate constraint bookings_no_overlap;`
  (and the other `*_check` constraints) during a quiet window.
- Until each migration is applied, the client degrades honestly
  (email fallback, free-text time request, "not available yet" states).
  Never claim a feature is live before its migration is applied.

### Backup / restore / retention

- Backups: enable Supabase scheduled backups (paid tier) or take a manual
  `pg_dump` before every migration/deploy window. Test a restore into a
  staging project at least once per quarter; an untested backup is a hope.
- Retention: safety reports, payment receipts and audit-relevant rows are
  kept for dispute/legal reasons — do not hard-delete them in routine
  cleanup. Notifications may be pruned after 180 days
  (`delete from public.notifications where created_at < now() - interval '180 days'`),
  run manually or as a scheduled job owned by an operator.
- Child data: delete a child profile only at the parent's request and only
  when no bookings reference it; record the request.

## 3. Vercel environment checklist

Project `abqi`. Set in Vercel → Project → Settings → Environment Variables
(Production + Preview as appropriate). Names only here — never commit values.

| Variable | Required | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Yes | Anon key (RLS-bound) |
| `VITE_PAYMENT_TELEBIRR_ACCOUNT` / `VITE_PAYMENT_TELEBIRR_NAME` | For payments | Verify account ownership and that the name matches exactly what the Telebirr app shows payers before setting |
| `VITE_PAYMENT_CBE_ACCOUNT` / `VITE_PAYMENT_CBE_NAME` | For payments | Same verification for CBE |
| `VITE_SENTRY_DSN` | No | Client error reporting |
| `VITE_API_BASE_URL` | No | Leave unset in production (Express is quarantined) |
| `VITE_DEMO_MODE` | Never in prod | Labeled demo data only |

Before activating payments: confirm the Telebirr/CBE accounts are real
Abqi-owned accounts, confirm `help@abqi.et` is monitored by a named person,
and do one small real end-to-end payment + admin verification.

## 4. Domain abqi.org.et (DNS + mail + SSL)

The domains `abqi.org.et` and `www.abqi.org.et` are attached to the Vercel
project (www 308-redirects to the apex). Registration/DNS/SSL still need
operator verification:

1. **Registration:** confirm `abqi.org.et` is registered to Abqi with the
   .et registrar, auto-renewal on, and the registrant contact monitored.
2. **DNS values:** copy the exact record values from the Vercel domain card
   (Vercel → Project `abqi` → Settings → Domains → `abqi.org.et`). Vercel
   shows the required apex record and the `www` CNAME target there. **Do
   not invent or reuse values from docs/chat** — they are project-specific
   and can rotate. Enter them at the DNS host that is authoritative for
   the zone.
3. **Preserve mail:** changing web records must not touch mail. Before and
   after the change, verify MX, SPF (TXT), DKIM (TXT) and DMARC (TXT)
   records for `abqi.org.et` still exist, and that `help@abqi.et` can send
   and receive. If mail is not set up yet, create the mailbox first, then
   add MX/SPF/DKIM/DMARC per the mail provider's instructions; DMARC should
   start at `p=none` for monitoring and tighten once SPF/DKIM pass.
4. **Do not switch nameservers** to Vercel DNS unless mail records are
   recreated there first — keeping the existing DNS host and adding only
   the web records is the safer path.
5. **SSL:** after DNS propagates, Vercel issues certificates automatically.
   Verify https://abqi.org.et and https://www.abqi.org.et load with a valid
   certificate, www redirects to the apex, and the canonical/OG URLs in
   the page source point at https://abqi.org.et.

## 5. CI / automation (manual apply)

The GitHub App used by automation cannot write `.github/workflows/*`
(403). An operator with repo write access must add these files manually
(full contents are in the Phase 4 PR description):

- `.github/workflows/ci.yml` — triggers on pushes to `abqi` and on pull
  requests; frozen pnpm install; lint, test, build, `server:typecheck`,
  server tests.
- `.github/dependabot.yml` — weekly npm + GitHub Actions updates.
- `.github/workflows/codeql.yml` — CodeQL for JavaScript/TypeScript.

Until CI is applied, every PR relies on the Vercel preview build plus
manual checks. Record that limitation in release notes.

## 6. Notification providers (email/SMS/push hooks)

In-app notifications are real once `20261223140100_notifications.sql` is
applied (database triggers on booking/payment/safety events). Email, SMS
and push are **not configured** and must not be claimed as sent. To enable
them later, add a server-side worker (Supabase Edge Function or similar)
reading `public.notifications`, with provider keys in server-side env only
(never `VITE_*`):

- `NOTIFICATION_EMAIL_PROVIDER` / `NOTIFICATION_EMAIL_API_KEY`
- `NOTIFICATION_SMS_PROVIDER` / `NOTIFICATION_SMS_API_KEY`
- `NOTIFICATION_PUSH_VAPID_PUBLIC_KEY` / `NOTIFICATION_PUSH_VAPID_PRIVATE_KEY`

The worker must record delivery status per notification and only then may
the UI say a message was sent.

## 7. Express quarantine

`server/` is **do-not-deploy** for production. Justification: production is
Vercel + Supabase; the Express API duplicates that backend with its own
auth/schema, and fully hardening it (ownership everywhere, validation,
pagination, upload isolation, compiled build) is disproportionate for a
non-production codebase. Phase 4 therefore quarantines it and fixes the
cheapest holes:

- Production mode refuses to start without
  `EXPRESS_QUARANTINE_ACK=i-understand-express-is-not-production`, a strong
  `JWT_SECRET`, and `REQUIRE_AUTH` on.
- CORS is an explicit allowlist (`CORS_ORIGINS`), never origin reflection.
- Login: rate-limited, generic errors, suspended/invited rejected,
  dummy bcrypt compare for unknown accounts.
- Ownership scoping on booking status/payment, children edit/delete,
  document edit/delete; staff-only progress/lesson teaching fields;
  actor-scoped booking transitions; self/last-owner protection.
- Uploads: magic-byte sniffing, canonical MIME, random ids; downloads:
  `nosniff`, sandboxed CSP, attachment for non-inline-safe kinds.
- No demo seed/sample data in production mode; health endpoint does not
  disclose the DB engine.

Remaining known gaps (why it stays quarantined): lessons/progress have no
ownership columns, no pagination/validation caps on several routes, no
CSRF token (SameSite=Lax cookies only), in-memory rate limiting, dual
SQL schemas. Revisit only if a real need for this API appears; then harden
fully or delete it.

## 8. SEO / prerender

Now: canonical/OG/Twitter to https://abqi.org.et, per-page meta for
landing/discover/terms/privacy, static `public/sitemap.xml` +
`public/robots.txt`, Organization/WebSite JSON-LD (no invented ratings).
Limitation: this is a Vite SPA, so crawlers that do not run JavaScript see
the shell meta only, and teacher profile URLs (`/t/<slug>`) are not in the
static sitemap. Follow-up options, in order of effort: (1) generate the
sitemap from the public teachers table in a scheduled job; (2) prerender
landing/discover/legal at build time; (3) SSR/SSG migration. Do not add a
heavy prerender dependency without measuring crawler traffic first.

## 9. Pilot metrics (replace social proof with measurement)

Do not publish ratings, family counts or testimonials that are not real.
Measure instead, weekly, from Supabase + Vercel analytics:

- Discovery: /discover visits → profile views → sign-ups.
- Booking funnel: requests sent, acceptance rate, median time to accept,
  payment submission rate, verification time, completion rate.
- Trust: verification applications approved/pending, safety reports by
  status and time-to-triage, disputes opened.
- Retention: repeat bookings per family/trainee, teacher/trainer active
  weeks, no-show rate.
- Quality: completed-lesson review rate and rating distribution (only
  publish aggregates once n is meaningful and say what n is).

## 10. Rollback

- Frontend: Vercel → Deployments → promote the previous READY deployment.
- Database: migrations are additive; rollback is restore-from-backup, not
  down-migrations. Take the backup in §2 before applying.
- Env: removing `VITE_PAYMENT_*` returns payments to the honest
  "not configured" state without a deploy of new code (redeploy required
  for env changes to take effect).
- Domain: revert web DNS records to the previous values; mail records are
  untouched by web rollback.

## 11. Still pending outside this stack

- SSH server audit (host/user/path to be provided by the owner; public-key
  access only, no passwords in chat).
- Legal review of /terms + /privacy (pilot drafts, version 2026-12-23-pilot-1).
- Native-speaker review of Amharic, Afaan Oromo and Arabic strings
  (Phase 4 additions especially).
- Payment account ownership confirmation + `help@abqi.et` monitoring (§3).
