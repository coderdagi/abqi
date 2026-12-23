-- ============================================================================
-- Abqi Phase 2 (PR A) — trust loop tables + private storage.
--
-- STATUS: NOT APPLIED TO PRODUCTION. See supabase/README.md for apply
-- order and verification. Until this runs, the frontend feature-detects
-- the missing tables/buckets and keeps the PR #2 honest fallbacks
-- (pre-filled email to help@abqi.et, reference-only payments, explicit
-- "verification not open yet" states) — it never fakes a submission.
--
-- New tables: safety_reports, teacher_verifications, payment_receipts,
-- user_blocks. New PRIVATE storage buckets: payment-receipts,
-- verification-documents (path convention: <auth uid>/<file>, owner
-- upload/read, staff read for review).
-- Depends on 20261223120000 (profiles/bookings/teachers, is_staff()).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- safety_reports
-- ---------------------------------------------------------------------------

create table if not exists public.safety_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_user_id uuid references public.profiles (id) on delete set null,
  booking_id uuid references public.bookings (id) on delete set null,
  kind text not null default 'safety'
    check (kind in ('safety', 'problem', 'feedback')),
  message text not null
    check (char_length(btrim(message)) between 10 and 4000),
  status text not null default 'new'
    check (status in ('new', 'triaging', 'resolved', 'dismissed')),
  assigned_to uuid references public.profiles (id) on delete set null,
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists safety_reports_status_created_idx
  on public.safety_reports (status, created_at desc);
create index if not exists safety_reports_reporter_idx
  on public.safety_reports (reporter_id);
create index if not exists safety_reports_reported_user_idx
  on public.safety_reports (reported_user_id);

-- ---------------------------------------------------------------------------
-- teacher_verifications
-- ---------------------------------------------------------------------------

create table if not exists public.teacher_verifications (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  document_path text,
  credential_path text,
  -- Self-reported practice-exam score; staff verify documents before the
  -- Verified badge is granted. Never treat this number as proof alone.
  exam_score integer check (exam_score is null or exam_score between 0 and 100),
  subjects text[] not null default '{}',
  availability text[] not null default '{}',
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewer_id uuid references public.profiles (id) on delete set null,
  review_note text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists teacher_verifications_status_idx
  on public.teacher_verifications (status, submitted_at);
create index if not exists teacher_verifications_teacher_idx
  on public.teacher_verifications (teacher_id);
-- One open application per teacher; re-apply after a decision.
create unique index if not exists teacher_verifications_one_pending_idx
  on public.teacher_verifications (teacher_id) where status = 'pending';

-- ---------------------------------------------------------------------------
-- payment_receipts
-- ---------------------------------------------------------------------------

create table if not exists public.payment_receipts (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  payer_id uuid not null references public.profiles (id) on delete cascade,
  method text not null check (method in ('telebirr', 'cbe', 'other')),
  amount_etb integer not null check (amount_etb >= 0),
  txn_reference text not null
    check (char_length(btrim(txn_reference)) between 4 and 128),
  storage_path text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewer_id uuid references public.profiles (id) on delete set null,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payment_receipts_status_idx
  on public.payment_receipts (status, created_at);
create index if not exists payment_receipts_booking_idx
  on public.payment_receipts (booking_id);
create index if not exists payment_receipts_payer_idx
  on public.payment_receipts (payer_id);
-- A transaction reference can only ever pay once. Rejected rows are exempt
-- so a payer can correct and resubmit the same real transaction.
create unique index if not exists payment_receipts_txn_reference_key
  on public.payment_receipts (lower(btrim(txn_reference)))
  where status in ('pending', 'approved');

-- ---------------------------------------------------------------------------
-- user_blocks
-- ---------------------------------------------------------------------------

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  reason text,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);

-- ---------------------------------------------------------------------------
-- updated_at + decision side-effects
-- ---------------------------------------------------------------------------

drop trigger if exists safety_reports_set_updated_at on public.safety_reports;
create trigger safety_reports_set_updated_at before update on public.safety_reports
  for each row execute function public.set_updated_at();
drop trigger if exists teacher_verifications_set_updated_at on public.teacher_verifications;
create trigger teacher_verifications_set_updated_at before update on public.teacher_verifications
  for each row execute function public.set_updated_at();
drop trigger if exists payment_receipts_set_updated_at on public.payment_receipts;
create trigger payment_receipts_set_updated_at before update on public.payment_receipts
  for each row execute function public.set_updated_at();

-- Staff decision on a verification is the only path that flips
-- teachers.verified (the guard trigger in migration 1 freezes it for
-- everyone else). Rejecting a new application does not un-verify a
-- previously approved teacher.
create or replace function public.apply_verification_decision()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status and new.status in ('approved', 'rejected') then
    new.reviewed_at := coalesce(new.reviewed_at, now());
    if auth.uid() is not null then
      new.reviewer_id := coalesce(new.reviewer_id, auth.uid());
    end if;
    if new.status = 'approved' then
      update public.teachers set verified = true where user_id = new.teacher_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists teacher_verifications_apply_decision on public.teacher_verifications;
create trigger teacher_verifications_apply_decision
  before update on public.teacher_verifications
  for each row execute function public.apply_verification_decision();

-- Staff decision on a receipt moves the booking: approve confirms it,
-- reject sends it back to payable. Only from awaiting_verification, so a
-- stale receipt can never resurrect a cancelled/completed booking.
create or replace function public.apply_payment_receipt_decision()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status and new.status in ('approved', 'rejected') then
    if auth.uid() is not null then
      new.reviewer_id := coalesce(new.reviewer_id, auth.uid());
    end if;
    update public.bookings
       set status = case when new.status = 'approved' then 'confirmed' else 'accepted' end,
           reject_reason = case when new.status = 'rejected'
                                then coalesce(new.review_note, 'Receipt rejected — please resubmit')
                                else reject_reason end
     where id = new.booking_id and status = 'awaiting_verification';
  end if;
  return new;
end;
$$;

drop trigger if exists payment_receipts_apply_decision on public.payment_receipts;
create trigger payment_receipts_apply_decision
  before update on public.payment_receipts
  for each row execute function public.apply_payment_receipt_decision();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.safety_reports enable row level security;
alter table public.teacher_verifications enable row level security;
alter table public.payment_receipts enable row level security;
alter table public.user_blocks enable row level security;

-- safety_reports: reporter + staff can read; the reported user cannot.
-- Only staff triage. Reporters cannot edit/delete after submission.
drop policy if exists "safety_reports: insert own" on public.safety_reports;
create policy "safety_reports: insert own" on public.safety_reports for insert
  with check (reporter_id = auth.uid());
drop policy if exists "safety_reports: read own or staff" on public.safety_reports;
create policy "safety_reports: read own or staff" on public.safety_reports for select
  using (reporter_id = auth.uid() or public.is_staff());
drop policy if exists "safety_reports: staff triage" on public.safety_reports;
create policy "safety_reports: staff triage" on public.safety_reports for update
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists "safety_reports: staff delete" on public.safety_reports;
create policy "safety_reports: staff delete" on public.safety_reports for delete
  using (public.is_staff());

-- teacher_verifications: teacher submits/reads own; staff decide.
drop policy if exists "teacher_verifications: insert own" on public.teacher_verifications;
create policy "teacher_verifications: insert own" on public.teacher_verifications for insert
  with check (
    teacher_id = auth.uid()
    and status = 'pending'
    and public.current_app_role() = 'teacher'
  );
drop policy if exists "teacher_verifications: read own or staff" on public.teacher_verifications;
create policy "teacher_verifications: read own or staff" on public.teacher_verifications for select
  using (teacher_id = auth.uid() or public.is_staff());
drop policy if exists "teacher_verifications: staff decide" on public.teacher_verifications;
create policy "teacher_verifications: staff decide" on public.teacher_verifications for update
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists "teacher_verifications: withdraw own pending" on public.teacher_verifications;
create policy "teacher_verifications: withdraw own pending" on public.teacher_verifications for delete
  using ((teacher_id = auth.uid() and status = 'pending') or public.is_staff());

-- payment_receipts: payer submits for own booking; staff match/decide.
-- The teacher never sees receipt files or references.
drop policy if exists "payment_receipts: insert own booking" on public.payment_receipts;
create policy "payment_receipts: insert own booking" on public.payment_receipts for insert
  with check (
    payer_id = auth.uid()
    and status = 'pending'
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id and b.parent_id = auth.uid()
    )
  );
drop policy if exists "payment_receipts: read own or staff" on public.payment_receipts;
create policy "payment_receipts: read own or staff" on public.payment_receipts for select
  using (payer_id = auth.uid() or public.is_staff());
drop policy if exists "payment_receipts: staff decide" on public.payment_receipts;
create policy "payment_receipts: staff decide" on public.payment_receipts for update
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists "payment_receipts: staff delete" on public.payment_receipts;
create policy "payment_receipts: staff delete" on public.payment_receipts for delete
  using (public.is_staff());

-- user_blocks: strictly private to the blocker.
drop policy if exists "user_blocks: manage own" on public.user_blocks;
create policy "user_blocks: manage own" on public.user_blocks for all
  using (blocker_id = auth.uid())
  with check (blocker_id = auth.uid());

revoke all on public.safety_reports from anon;
revoke all on public.teacher_verifications from anon;
revoke all on public.payment_receipts from anon;
revoke all on public.user_blocks from anon;
grant select, insert, update, delete on public.safety_reports to authenticated;
grant select, insert, update, delete on public.teacher_verifications to authenticated;
grant select, insert, update, delete on public.payment_receipts to authenticated;
grant select, insert, update, delete on public.user_blocks to authenticated;

-- ---------------------------------------------------------------------------
-- Private storage buckets + object policies.
-- Guarded: storage schema only exists on Supabase. If it is absent this
-- block is a no-op and the README tells the operator to create the
-- buckets in the dashboard instead — the frontend handles both.
-- Path convention: <auth uid>/<timestamp>-<filename>
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'storage.buckets not found — create payment-receipts and verification-documents buckets manually (see supabase/README.md)';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values
    ('payment-receipts', 'payment-receipts', false, 5242880,
     array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
    ('verification-documents', 'verification-documents', false, 5242880,
     array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
  on conflict (id) do update
    set public = false,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

  if to_regclass('storage.objects') is null then
    return;
  end if;

  execute 'drop policy if exists "trust buckets: owner or staff read" on storage.objects';
  execute $pol$
    create policy "trust buckets: owner or staff read" on storage.objects for select
      to authenticated
      using (
        bucket_id in ('payment-receipts', 'verification-documents')
        and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff())
      )
  $pol$;

  execute 'drop policy if exists "trust buckets: owner upload" on storage.objects';
  execute $pol$
    create policy "trust buckets: owner upload" on storage.objects for insert
      to authenticated
      with check (
        bucket_id in ('payment-receipts', 'verification-documents')
        and (storage.foldername(name))[1] = auth.uid()::text
      )
  $pol$;

  execute 'drop policy if exists "trust buckets: owner or staff delete" on storage.objects';
  execute $pol$
    create policy "trust buckets: owner or staff delete" on storage.objects for delete
      to authenticated
      using (
        bucket_id in ('payment-receipts', 'verification-documents')
        and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff())
      )
  $pol$;
end $$;
