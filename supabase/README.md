# Supabase migrations — Abqi

## Status: Phase 2, 3 and 4 migrations are NOT applied to production

The `20261222*` migrations (reviews, live rooms) were applied live when
they were written. The `20261223120000`–`20261223120200` migrations
(Phase 2 / PR A: core schema + RLS, trust-loop tables + storage,
live-room/reviews hardening) exist **only in this repo**. No production
database has been touched by that PR, and the frontend is written to
degrade honestly until they are applied (missing table/bucket →
email/unconfigured fallback, never a fake success).

## Apply order (manual, deliberate)

Apply on a staging Supabase project first, run the verification queries
below plus the app's sign-up → book → pay → verify → review flow, then
repeat on production during a quiet window:

1. `20261223120000_core_schema_rls.sql` — profiles/teachers/children/
   bookings/check-in tables (reconstructed from client usage), `is_staff()`,
   sign-up role whitelist, freeze/price/status-transition triggers, RLS,
   public views.
2. `20261223120100_trust_loop_tables_storage.sql` — `safety_reports`,
   `teacher_verifications`, `payment_receipts`, `user_blocks`, private
   `payment-receipts` + `verification-documents` buckets and policies.
3. `20261223120200_live_rooms_reviews_hardening.sql` — broadcast creation
   restricted to teachers/staff, live-room freeze trigger, reviewer-name
   stamping.
4. `20261223130000_self_booking_consent.sql` (Phase 3 / PR B) — nullable
   `bookings.child_id` for adult self-booking, `booking_for` + consent
   columns, profile consent/age columns populated at sign-up. Until
   applied, the client uses the pre-Phase-3 insert shape and self-bookings
   are rejected by the database (surfaced honestly in the UI).

5. `20261223140000_availability_category_duration.sql` (Phase 4 / PR C) —
   `teachers.category` (tutoring/training), `teacher_availability` +
   exceptions (public read, owner write), booking start/end/duration,
   server-side duration pricing, `bookings_no_overlap` exclusion
   constraint (btree_gist) with guard-trigger overlap backstop. Until
   applied, the client shows no slots (free-text request), category
   defaults to tutoring, and price is the flat 60-minute rate.
6. `20261223140100_notifications.sql` (Phase 4 / PR C) — `notifications`
   table + RLS (read own, mark read; no client inserts) and triggers on
   booking/payment-receipt/safety-report events. Until applied, the UI
   shows an honest "notifications are not available yet" state.

Each file is idempotent/guarded where feasible (`create table if not
exists`, `add column if not exists`, `drop policy if exists` before
create, constraints added `not valid`). Re-running a file should be a
no-op. Existing definitions are never silently overwritten.

## Pre-flight checks (production, before applying)

These exist because the production schema was applied live and never
committed — the migrations reconstruct it from the client, so verify the
reconstruction matches reality before relying on it:

```sql
-- 1. Existing sign-up triggers: if another trigger on auth.users trusts
--    raw_user_meta_data.role and runs before handle_new_user, the role
--    whitelist is bypassed. Drop/replace it so only the whitelisted
--    trigger creates profiles.
select tgname, pg_get_triggerdef(oid) from pg_trigger
where tgrelid = 'auth.users'::regclass and not tgisinternal;

-- 2. Existing permissive policies on core tables: Postgres ORs permissive
--    policies, so any policy not named in migration 1 silently widens
--    access. Review and drop extras.
select tablename, policyname, cmd, qual, with_check from pg_policies
where schemaname = 'public'
  and tablename in ('profiles','teachers','children','bookings',
                    'checkin_sessions','attendance_checkins')
order by tablename, policyname;

-- 3. Column shapes the client assumes (teachers.id is text holding the
--    auth uuid; bookings.teacher_id is uuid). Confirm types match.
select table_name, column_name, data_type from information_schema.columns
where table_schema = 'public'
  and table_name in ('profiles','teachers','children','bookings')
order by table_name, ordinal_position;

-- 4. Duplicate teacher slugs would block the unique index in migration 1.
select teacher_slug, count(*) from public.profiles
where teacher_slug is not null group by 1 having count(*) > 1;

-- 5. Rows that would violate the new checks (constraints land NOT VALID,
--    so they will not block the migration — but clean these up so the
--    constraints can be validated).
select count(*) from public.profiles
where role not in ('learner','parent','teacher','admin','owner');
select count(*) from public.bookings where price_etb < 0
  or status not in ('requested','accepted','awaiting_verification',
                    'confirmed','completed','declined','cancelled','refunded');
select count(*) from public.teachers where price_etb < 0 or rating < 0 or rating > 5;
```

Also confirm at least one `admin`/`owner` profile exists **before**
applying — after migration 1, roles can only be changed via SQL /
service role, and the admin queues need a staff account:

```sql
select id, email, role from public.profiles where role in ('admin','owner');
-- Grant staff if needed (replace the email; this is the only supported path):
-- update public.profiles set role = 'owner' where email = '<owner email>';
```

## After applying

```sql
-- Validate the NOT VALID constraints once violating rows are cleaned:
alter table public.profiles validate constraint profiles_role_check;
alter table public.teachers validate constraint teachers_price_nonneg_check;
alter table public.bookings validate constraint bookings_status_check;
-- (repeat for the other *_check / *_fk constraints listed in pg_constraint
--  where not convalidated)

select conrelid::regclass, conname from pg_constraint
where not convalidated and connamespace = 'public'::regnamespace;

-- Buckets exist and are private:
select id, public, file_size_limit from storage.buckets
where id in ('payment-receipts','verification-documents');

-- RLS is on everywhere:
select relname, relrowsecurity from pg_class
where relnamespace = 'public'::regnamespace and relkind = 'r'
order by relname;
```

If the storage block no-oped (no `storage` schema — non-Supabase
Postgres), create both buckets manually in the Supabase dashboard:
private, 5 MB limit, mime types `image/jpeg`, `image/png`,
`image/webp`, `application/pdf`, then re-run migration 2 to add the
object policies. Object paths are `<auth uid>/<file>`; policies allow
owner upload/read and staff read.

## Manual smoke tests after applying (staging, then prod)

1. Sign up with role `teacher`; confirm profile role is `teacher` and a
   metadata role of `owner` still creates a `learner`.
2. As that teacher, list a profile; confirm `verified=false`, and that
   updating `verified`/`rating` directly is rejected.
3. Submit verification documents (onboarding); as staff, approve in
   `/admin/teachers`; confirm the Verified badge appears.
4. Book a lesson; confirm `price_etb` equals the teacher's listed rate
   even if the client sends a different price, and that illegal status
   jumps (e.g. parent `requested -> confirmed`) are rejected.
5. Pay with a receipt upload + reference; as staff, approve in
   `/admin/payments`; confirm the booking becomes `confirmed` and the
   same transaction reference cannot be reused.
6. File a safety report; confirm it lands in `/admin/reports` and the
   reported user cannot read it.
7. Confirm a learner cannot create a broadcast live room.

## Rollback notes

There is no automatic down-migration. The frontend tolerates the tables
being absent, so rollback is: drop the new triggers/policies first
(names are in the migration files), then — only if no real reports,
verifications or receipts need keeping — drop the four trust tables and
the two buckets. Do **not** drop core tables; to roll back migration 1,
drop its triggers (`profiles_freeze_columns`, `teachers_guard_row`,
`bookings_guard_row`, `on_auth_user_created_abqi`) and policies, and
restore the previous policy set from the pre-flight dump. Take a
database backup / point-in-time snapshot before applying anything.

## Assumptions recorded

- `teachers.id` is text (auth uuid as text), `teachers.user_id` is the
  unique owner uuid; `bookings.teacher_id` references `profiles(id)`.
- Booking price is per lesson; no duration column exists, so the
  server-side price is the teacher's listed `price_etb` at insert time.
- `exam_score` on a verification is self-reported practice-exam data;
  staff document review is what grants the badge.
- Realtime signaling payload binding is deferred (see migration 3
  header) until the payload shape is verified on staging.
