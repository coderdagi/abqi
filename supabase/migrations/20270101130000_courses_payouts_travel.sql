-- Courses/enrolments + teacher payouts + in-person travel (rides).
--
-- Rules kept: manual payment approval only (a Telebirr/CBE reference stays
-- pending until admin/owner approves; no auto-approval, no self-approval),
-- one fixed owner, no demo data. Money-moving state changes happen only
-- inside the security-definer RPCs below, each staff decision is written
-- to admin_audit_log, and every step notifies the people involved in-app
-- + Telegram DM via notify_user/notify_staff (no references, account
-- numbers or exact addresses in notification text).
--
-- Earnings: a teacher earns the full approved payment amount (bookings +
-- course enrolments). No commission is deducted in the app — none has
-- been set by the owner — so available = approved - paid out - pending
-- payout requests. Travel fares are reimbursed separately by admin and
-- are not part of payout earnings.

begin;

-- ---------- notification kinds ----------
alter table public.notifications
  drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (kind in (
    'booking','payment','lesson','payout','need','support','system',
    'verification','message','course','travel'
  ));

-- ---------- courses ----------
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 3 and 120),
  subject text not null check (char_length(trim(subject)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 2000),
  level text not null default '' check (char_length(level) <= 80),
  format text not null default 'online'
    check (format in ('online','in-person','both')),
  area text not null default '' check (char_length(area) <= 120),
  price_etb integer not null default 0 check (price_etb between 0 and 10000000),
  lessons_count integer check (lessons_count is null or lessons_count between 1 and 500),
  starts_on date,
  capacity integer check (capacity is null or capacity between 1 and 10000),
  status text not null default 'draft'
    check (status in ('draft','active','paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists courses_teacher_idx
  on public.courses (teacher_id, created_at desc);
create index if not exists courses_active_idx
  on public.courses (status, created_at desc) where status = 'active';

-- ---------- course enrolments ----------
create table if not exists public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete restrict,
  learner_id uuid not null references public.profiles (id) on delete cascade,
  child_id uuid references public.children (id) on delete set null,
  student_name text not null check (char_length(trim(student_name)) between 1 and 120),
  status text not null default 'awaiting_payment' check (status in (
    'awaiting_payment','pending_verification','enrolled','rejected','cancelled'
  )),
  price_etb integer not null check (price_etb between 0 and 10000000),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid','pending','approved','rejected')),
  payment_reference text,
  payment_method text check (payment_method is null or payment_method in ('telebirr','cbe')),
  payment_submitted_at timestamptz,
  payment_decided_at timestamptz,
  payment_decided_by uuid references public.profiles (id) on delete set null,
  payment_reject_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists course_enrollments_course_idx
  on public.course_enrollments (course_id, created_at desc);
create index if not exists course_enrollments_learner_idx
  on public.course_enrollments (learner_id, created_at desc);
-- One live enrolment per student per course (parent enrolling two
-- different children is two enrolments).
create unique index if not exists course_enrollments_live_unique
  on public.course_enrollments (
    course_id, learner_id,
    coalesce(child_id, '00000000-0000-0000-0000-000000000000'::uuid)
  ) where status in ('awaiting_payment','pending_verification','enrolled');
-- A transaction reference can be used once while pending/approved.
create unique index if not exists course_enrollments_reference_unique
  on public.course_enrollments (lower(payment_reference))
  where payment_reference is not null
    and payment_status in ('pending','approved');

-- ---------- teacher payouts ----------
create table if not exists public.teacher_payouts (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  amount_etb integer not null check (amount_etb between 1 and 100000000),
  method text not null check (method in ('telebirr','cbe')),
  account_name text not null check (char_length(trim(account_name)) between 1 and 120),
  account_number text not null check (char_length(trim(account_number)) between 4 and 40),
  status text not null default 'requested'
    check (status in ('requested','paid','rejected','cancelled')),
  reject_reason text,
  paid_reference text,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists teacher_payouts_teacher_idx
  on public.teacher_payouts (teacher_id, created_at desc);
create index if not exists teacher_payouts_status_idx
  on public.teacher_payouts (status, created_at desc);

-- ---------- travel requests (rides) ----------
create table if not exists public.travel_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  learner_id uuid not null references public.profiles (id) on delete cascade,
  requested_by uuid not null references public.profiles (id) on delete cascade,
  from_area text not null check (char_length(trim(from_area)) between 1 and 160),
  to_area text not null check (char_length(trim(to_area)) between 1 and 160),
  estimated_fare_etb integer not null check (estimated_fare_etb between 1 and 1000000),
  approved_fare_etb integer check (approved_fare_etb is null or approved_fare_etb between 1 and 1000000),
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'pending_admin' check (status in (
    'pending_teacher','pending_admin','approved','rejected','declined','paid','cancelled'
  )),
  reject_reason text,
  paid_reference text,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists travel_requests_booking_idx
  on public.travel_requests (booking_id, created_at desc);
create index if not exists travel_requests_status_idx
  on public.travel_requests (status, created_at desc);
-- One open travel request per lesson, so a fare cannot be claimed twice.
create unique index if not exists travel_requests_open_unique
  on public.travel_requests (booking_id)
  where status in ('pending_teacher','pending_admin','approved');

-- ---------- RLS ----------
alter table public.courses enable row level security;
alter table public.course_enrollments enable row level security;
alter table public.teacher_payouts enable row level security;
alter table public.travel_requests enable row level security;
revoke all on public.courses, public.course_enrollments,
  public.teacher_payouts, public.travel_requests from public, anon;
grant select, insert, update, delete on public.courses to authenticated;
-- Enrolments, payouts and travel requests are written only via RPCs.
grant select on public.course_enrollments, public.teacher_payouts,
  public.travel_requests to authenticated;

-- Courses: public (signed-in) sees active courses of verified, enabled
-- teachers — same rule as teacher ads. Owner and staff see everything.
drop policy if exists "courses: read" on public.courses;
create policy "courses: read" on public.courses
  for select to authenticated
  using (
    teacher_id = auth.uid()
    or public.is_staff()
    or (status = 'active' and public.teacher_ad_is_public(teacher_id))
  );
drop policy if exists "courses: teacher creates own" on public.courses;
create policy "courses: teacher creates own" on public.courses
  for insert to authenticated
  with check (teacher_id = auth.uid() and public.has_role('teacher'));
drop policy if exists "courses: owner or staff updates" on public.courses;
create policy "courses: owner or staff updates" on public.courses
  for update to authenticated
  using (teacher_id = auth.uid() or public.is_staff())
  with check (teacher_id = auth.uid() or public.is_staff());
drop policy if exists "courses: owner or staff deletes" on public.courses;
create policy "courses: owner or staff deletes" on public.courses
  for delete to authenticated
  using (teacher_id = auth.uid() or public.is_staff());

-- Guard: a course can never be reassigned to another teacher by its owner.
create or replace function public.guard_course()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.title := trim(new.title);
  new.subject := trim(new.subject);
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.teacher_id is distinct from old.teacher_id
     and not public.is_staff() then
    raise exception 'A course cannot be moved to another teacher.';
  end if;
  return new;
end $$;
revoke all on function public.guard_course() from public, anon, authenticated;
drop trigger if exists guard_course on public.courses;
create trigger guard_course before insert or update on public.courses
  for each row execute function public.guard_course();

-- Enrolments: learner, the course teacher and staff can read.
drop policy if exists "enrollments: party or staff read" on public.course_enrollments;
create policy "enrollments: party or staff read" on public.course_enrollments
  for select to authenticated
  using (
    learner_id = auth.uid()
    or public.is_staff()
    or exists (
      select 1 from public.courses c
      where c.id = course_id and c.teacher_id = auth.uid()
    )
  );

-- Payouts: the teacher (account number included) and staff only.
drop policy if exists "payouts: teacher or staff read" on public.teacher_payouts;
create policy "payouts: teacher or staff read" on public.teacher_payouts
  for select to authenticated
  using (teacher_id = auth.uid() or public.is_staff());

-- Travel: both lesson parties and staff can read.
drop policy if exists "travel: party or staff read" on public.travel_requests;
create policy "travel: party or staff read" on public.travel_requests
  for select to authenticated
  using (auth.uid() in (teacher_id, learner_id) or public.is_staff());

-- ---------- enrolment RPCs ----------
create or replace function public.enrol_in_course(
  p_course_id uuid,
  p_child_id uuid default null,
  p_student_name text default null
) returns public.course_enrollments
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_course public.courses;
  v_name text;
  v_row public.course_enrollments;
  v_taken integer;
begin
  if v_uid is null or public.caller_role() is null then
    raise exception 'Sign in first.';
  end if;
  select * into v_course from public.courses where id = p_course_id for update;
  if not found then raise exception 'Course not found.'; end if;
  if v_course.status <> 'active' then
    raise exception 'This course is not open for enrolment.';
  end if;
  if v_course.teacher_id = v_uid then
    raise exception 'You cannot enrol in your own course.';
  end if;
  if not exists (
    select 1 from public.teachers t
    join public.profiles p on p.id = t.user_id
    where t.user_id = v_course.teacher_id and t.verified = true
      and coalesce(p.is_disabled, false) = false
  ) then
    raise exception 'This teacher is not verified yet, so the course is not open.';
  end if;

  if p_child_id is not null then
    if not public.has_role('parent') then
      raise exception 'Only a parent account can enrol a child.';
    end if;
    select name into v_name from public.children
     where id = p_child_id and parent_id = v_uid;
    if v_name is null then
      raise exception 'Choose one of your own children.';
    end if;
  else
    if not (public.has_role('learner') or public.has_role('parent')) then
      raise exception 'Add the Student role to enrol in a course.';
    end if;
    select coalesce(nullif(trim(p_student_name), ''), name) into v_name
      from public.profiles where id = v_uid;
    v_name := coalesce(nullif(trim(v_name), ''), 'Student');
  end if;

  if v_course.capacity is not null then
    select count(*) into v_taken from public.course_enrollments
     where course_id = p_course_id
       and status in ('pending_verification','enrolled');
    if v_taken >= v_course.capacity then
      raise exception 'This course is full.';
    end if;
  end if;

  insert into public.course_enrollments (
    course_id, learner_id, child_id, student_name, status, price_etb
  ) values (
    p_course_id, v_uid, p_child_id, v_name,
    case when v_course.price_etb = 0 then 'enrolled' else 'awaiting_payment' end,
    v_course.price_etb
  )
  returning * into v_row;
  return v_row;
exception
  when unique_violation then
    raise exception 'Already enrolled (or payment already started) for this course.';
end $$;
revoke all on function public.enrol_in_course(uuid, uuid, text) from public, anon;
grant execute on function public.enrol_in_course(uuid, uuid, text) to authenticated;

create or replace function public.submit_course_payment(
  p_enrollment_id uuid,
  p_reference text,
  p_method text
) returns public.course_enrollments
language plpgsql security definer set search_path = public as $$
declare
  v_row public.course_enrollments;
  v_course public.courses;
  v_taken integer;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if p_method not in ('telebirr','cbe') then
    raise exception 'Choose Telebirr or CBE.';
  end if;
  if p_reference is null or length(trim(p_reference)) < 4 then
    raise exception 'Enter the transaction reference from your Telebirr/CBE confirmation.';
  end if;
  select * into v_row from public.course_enrollments
   where id = p_enrollment_id for update;
  if not found then raise exception 'Enrolment not found.'; end if;
  if v_row.learner_id <> auth.uid() then
    raise exception 'Only the student/parent who enrolled can send the payment reference.';
  end if;
  if v_row.status not in ('awaiting_payment','rejected') then
    raise exception 'This enrolment is not waiting for payment.';
  end if;
  select * into v_course from public.courses where id = v_row.course_id;
  if v_course.capacity is not null then
    select count(*) into v_taken from public.course_enrollments
     where course_id = v_row.course_id and id <> v_row.id
       and status in ('pending_verification','enrolled');
    if v_taken >= v_course.capacity then
      raise exception 'This course is now full. Do not pay — contact Abqi if you already paid.';
    end if;
  end if;
  if exists (
    select 1 from public.bookings b
     where lower(b.payment_reference) = lower(trim(p_reference))
       and b.payment_status in ('pending','approved')
  ) then
    raise exception 'This reference was already used for a booking payment.';
  end if;

  update public.course_enrollments set
    status = 'pending_verification',
    payment_status = 'pending',
    payment_reference = trim(p_reference),
    payment_method = p_method,
    payment_submitted_at = now(),
    payment_decided_at = null,
    payment_decided_by = null,
    payment_reject_reason = null,
    updated_at = now()
  where id = p_enrollment_id
  returning * into v_row;
  return v_row;
exception
  when unique_violation then
    raise exception 'This reference was already used. Check the code and try again.';
end $$;
revoke all on function public.submit_course_payment(uuid, text, text) from public, anon;
grant execute on function public.submit_course_payment(uuid, text, text) to authenticated;

-- The ONLY course-payment approve/reject path: admin/owner, manual,
-- reason required on reject, self-approval blocked, audit-logged.
create or replace function public.decide_course_payment(
  p_enrollment_id uuid,
  p_approve boolean,
  p_reason text default null
) returns public.course_enrollments
language plpgsql security definer set search_path = public as $$
declare
  v_row public.course_enrollments;
  v_course public.courses;
begin
  if auth.uid() is null or not public.is_staff() then
    raise exception 'Only admin/owner can approve or reject payments.';
  end if;
  if not p_approve and (p_reason is null or length(trim(p_reason)) < 3) then
    raise exception 'Give a reason when rejecting a payment.';
  end if;
  select * into v_row from public.course_enrollments
   where id = p_enrollment_id for update;
  if not found then raise exception 'Enrolment not found.'; end if;
  select * into v_course from public.courses where id = v_row.course_id;
  if auth.uid() in (v_row.learner_id, v_course.teacher_id) then
    raise exception 'You cannot approve your own course payment. Another admin must decide.';
  end if;
  if v_row.status <> 'pending_verification' or v_row.payment_status <> 'pending' then
    raise exception 'This payment is not pending verification.';
  end if;

  update public.course_enrollments set
    status = case when p_approve then 'enrolled' else 'rejected' end,
    payment_status = case when p_approve then 'approved' else 'rejected' end,
    payment_decided_at = now(),
    payment_decided_by = auth.uid(),
    payment_reject_reason = case when p_approve then null else trim(p_reason) end,
    updated_at = now()
  where id = p_enrollment_id
  returning * into v_row;

  insert into public.admin_audit_log (actor_id, action, target_id, detail)
  values (auth.uid(),
    case when p_approve then 'course_payment_approved' else 'course_payment_rejected' end,
    p_enrollment_id,
    jsonb_build_object(
      'reference', v_row.payment_reference,
      'method', v_row.payment_method,
      'amount_etb', v_row.price_etb,
      'course_title', v_course.title,
      'student_name', v_row.student_name,
      'reason', case when p_approve then null else trim(p_reason) end));
  return v_row;
end $$;
revoke all on function public.decide_course_payment(uuid, boolean, text) from public, anon;
grant execute on function public.decide_course_payment(uuid, boolean, text) to authenticated;

create or replace function public.cancel_course_enrollment(p_enrollment_id uuid)
returns public.course_enrollments
language plpgsql security definer set search_path = public as $$
declare v_row public.course_enrollments;
begin
  select * into v_row from public.course_enrollments
   where id = p_enrollment_id for update;
  if not found then raise exception 'Enrolment not found.'; end if;
  if v_row.learner_id <> auth.uid() and not public.is_staff() then
    raise exception 'Only the student/parent who enrolled can cancel it.';
  end if;
  if v_row.status = 'enrolled' and v_row.payment_status = 'approved' then
    raise exception 'This enrolment is already paid and confirmed. Contact Abqi about cancelling.';
  end if;
  if v_row.status = 'cancelled' then return v_row; end if;
  update public.course_enrollments set
    status = 'cancelled',
    payment_status = case when payment_status = 'pending' then 'rejected' else payment_status end,
    updated_at = now()
  where id = p_enrollment_id
  returning * into v_row;
  return v_row;
end $$;
revoke all on function public.cancel_course_enrollment(uuid) from public, anon;
grant execute on function public.cancel_course_enrollment(uuid) to authenticated;

-- ---------- earnings + payout RPCs ----------
create or replace function public.teacher_earnings(p_teacher_id uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_teacher uuid := coalesce(p_teacher_id, auth.uid());
  v_bookings integer;
  v_courses integer;
  v_paid integer;
  v_pending integer;
begin
  if v_teacher is null then raise exception 'Sign in first.'; end if;
  if v_teacher <> auth.uid() and not public.is_staff() then
    raise exception 'You can only see your own earnings.';
  end if;
  select coalesce(sum(price_etb), 0) into v_bookings
    from public.bookings
   where teacher_id = v_teacher
     and payment_status = 'approved'
     and status in ('confirmed','completed');
  select coalesce(sum(e.price_etb), 0) into v_courses
    from public.course_enrollments e
    join public.courses c on c.id = e.course_id
   where c.teacher_id = v_teacher
     and e.payment_status = 'approved'
     and e.status = 'enrolled';
  select coalesce(sum(amount_etb), 0) into v_paid
    from public.teacher_payouts
   where teacher_id = v_teacher and status = 'paid';
  select coalesce(sum(amount_etb), 0) into v_pending
    from public.teacher_payouts
   where teacher_id = v_teacher and status = 'requested';
  return jsonb_build_object(
    'approved_bookings_etb', v_bookings,
    'approved_courses_etb', v_courses,
    'total_earned_etb', v_bookings + v_courses,
    'paid_out_etb', v_paid,
    'pending_requests_etb', v_pending,
    'available_etb', greatest(v_bookings + v_courses - v_paid - v_pending, 0)
  );
end $$;
revoke all on function public.teacher_earnings(uuid) from public, anon;
grant execute on function public.teacher_earnings(uuid) to authenticated;

create or replace function public.request_payout(
  p_amount_etb integer,
  p_method text,
  p_account_name text,
  p_account_number text
) returns public.teacher_payouts
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_available integer;
  v_row public.teacher_payouts;
begin
  if v_uid is null or not public.has_role('teacher') then
    raise exception 'Only a teacher account can request a payout.';
  end if;
  if p_method not in ('telebirr','cbe') then
    raise exception 'Choose Telebirr or CBE.';
  end if;
  if p_amount_etb is null or p_amount_etb < 1 then
    raise exception 'Enter an amount of at least ETB 1.';
  end if;
  if length(trim(coalesce(p_account_name, ''))) < 1
     or length(trim(coalesce(p_account_number, ''))) < 4 then
    raise exception 'Enter the account name and number Abqi should pay.';
  end if;
  -- Serialize payout requests per teacher so two requests cannot both
  -- pass the available-balance check.
  perform pg_advisory_xact_lock(hashtext('abqi-payout-' || v_uid::text));
  v_available := (public.teacher_earnings(v_uid) ->> 'available_etb')::integer;
  if p_amount_etb > v_available then
    raise exception 'Amount is more than your available earnings (ETB %).', v_available;
  end if;
  insert into public.teacher_payouts (
    teacher_id, amount_etb, method, account_name, account_number
  ) values (
    v_uid, p_amount_etb, p_method, trim(p_account_name), trim(p_account_number)
  ) returning * into v_row;
  return v_row;
end $$;
revoke all on function public.request_payout(integer, text, text, text) from public, anon;
grant execute on function public.request_payout(integer, text, text, text) to authenticated;

-- Admin/owner marks a requested payout paid (after really sending the
-- money, with the transfer reference) or rejects it with a reason.
-- Nobody can decide their own payout. Audit-logged; the audit detail
-- masks the account number.
create or replace function public.decide_payout(
  p_payout_id uuid,
  p_paid boolean,
  p_reference_or_reason text default null
) returns public.teacher_payouts
language plpgsql security definer set search_path = public as $$
declare v_row public.teacher_payouts;
begin
  if auth.uid() is null or not public.is_staff() then
    raise exception 'Only admin/owner can decide payouts.';
  end if;
  if p_reference_or_reason is null or length(trim(p_reference_or_reason)) < 3 then
    raise exception 'Enter the transfer reference (when paying) or the reason (when rejecting).';
  end if;
  select * into v_row from public.teacher_payouts
   where id = p_payout_id for update;
  if not found then raise exception 'Payout not found.'; end if;
  if v_row.teacher_id = auth.uid() then
    raise exception 'You cannot decide your own payout. Another admin must decide.';
  end if;
  if v_row.status <> 'requested' then
    raise exception 'This payout is not waiting for a decision.';
  end if;
  update public.teacher_payouts set
    status = case when p_paid then 'paid' else 'rejected' end,
    paid_reference = case when p_paid then trim(p_reference_or_reason) else null end,
    reject_reason = case when p_paid then null else trim(p_reference_or_reason) end,
    decided_by = auth.uid(),
    decided_at = now(),
    updated_at = now()
  where id = p_payout_id
  returning * into v_row;
  insert into public.admin_audit_log (actor_id, action, target_id, detail)
  values (auth.uid(),
    case when p_paid then 'payout_paid' else 'payout_rejected' end,
    p_payout_id,
    jsonb_build_object(
      'amount_etb', v_row.amount_etb,
      'method', v_row.method,
      'account_last4', right(v_row.account_number, 4),
      'reference', case when p_paid then trim(p_reference_or_reason) else null end,
      'reason', case when p_paid then null else trim(p_reference_or_reason) end));
  return v_row;
end $$;
revoke all on function public.decide_payout(uuid, boolean, text) from public, anon;
grant execute on function public.decide_payout(uuid, boolean, text) to authenticated;

create or replace function public.cancel_payout(p_payout_id uuid)
returns public.teacher_payouts
language plpgsql security definer set search_path = public as $$
declare v_row public.teacher_payouts;
begin
  select * into v_row from public.teacher_payouts
   where id = p_payout_id for update;
  if not found then raise exception 'Payout not found.'; end if;
  if v_row.teacher_id <> auth.uid() then
    raise exception 'Only the teacher who requested it can cancel this payout.';
  end if;
  if v_row.status <> 'requested' then
    raise exception 'Only a waiting payout request can be cancelled.';
  end if;
  update public.teacher_payouts set status = 'cancelled', updated_at = now()
   where id = p_payout_id returning * into v_row;
  return v_row;
end $$;
revoke all on function public.cancel_payout(uuid) from public, anon;
grant execute on function public.cancel_payout(uuid) to authenticated;

-- ---------- travel RPCs ----------
create or replace function public.request_travel(
  p_booking_id uuid,
  p_from_area text,
  p_to_area text,
  p_estimated_fare_etb integer,
  p_note text default ''
) returns public.travel_requests
language plpgsql security definer set search_path = public as $$
declare
  v_booking public.bookings;
  v_row public.travel_requests;
begin
  if auth.uid() is null or public.caller_role() is null then
    raise exception 'Sign in first.';
  end if;
  select * into v_booking from public.bookings where id = p_booking_id;
  if not found then raise exception 'Lesson not found.'; end if;
  if auth.uid() not in (v_booking.teacher_id, v_booking.parent_id) then
    raise exception 'Only the teacher or the student/parent of this lesson can request travel support.';
  end if;
  if v_booking.format <> 'In person' then
    raise exception 'Travel support is only for in-person lessons.';
  end if;
  if v_booking.status not in ('confirmed','completed') then
    raise exception 'Travel can be requested after the lesson is confirmed (payment approved).';
  end if;
  if v_booking.teacher_id is null then
    raise exception 'This lesson has no teacher yet.';
  end if;
  if p_estimated_fare_etb is null or p_estimated_fare_etb < 1 then
    raise exception 'Enter the estimated fare in ETB.';
  end if;
  insert into public.travel_requests (
    booking_id, teacher_id, learner_id, requested_by,
    from_area, to_area, estimated_fare_etb, note, status
  ) values (
    p_booking_id, v_booking.teacher_id, v_booking.parent_id, auth.uid(),
    trim(p_from_area), trim(p_to_area), p_estimated_fare_etb,
    coalesce(trim(p_note), ''),
    -- Teacher asking for their own travel goes straight to admin; a
    -- student/parent asking the teacher to travel needs the teacher
    -- to accept first.
    case when auth.uid() = v_booking.teacher_id
      then 'pending_admin' else 'pending_teacher' end
  ) returning * into v_row;
  return v_row;
exception
  when unique_violation then
    raise exception 'There is already an open travel request for this lesson.';
end $$;
revoke all on function public.request_travel(uuid, text, text, integer, text) from public, anon;
grant execute on function public.request_travel(uuid, text, text, integer, text) to authenticated;

create or replace function public.respond_travel(
  p_travel_id uuid,
  p_accept boolean,
  p_reason text default null
) returns public.travel_requests
language plpgsql security definer set search_path = public as $$
declare v_row public.travel_requests;
begin
  select * into v_row from public.travel_requests
   where id = p_travel_id for update;
  if not found then raise exception 'Travel request not found.'; end if;
  if v_row.teacher_id <> auth.uid() then
    raise exception 'Only the teacher of this lesson can answer this travel request.';
  end if;
  if v_row.status <> 'pending_teacher' then
    raise exception 'This travel request is not waiting for the teacher.';
  end if;
  if not p_accept and (p_reason is null or length(trim(p_reason)) < 3) then
    raise exception 'Give a short reason when declining.';
  end if;
  update public.travel_requests set
    status = case when p_accept then 'pending_admin' else 'declined' end,
    reject_reason = case when p_accept then null else trim(p_reason) end,
    updated_at = now()
  where id = p_travel_id returning * into v_row;
  return v_row;
end $$;
revoke all on function public.respond_travel(uuid, boolean, text) from public, anon;
grant execute on function public.respond_travel(uuid, boolean, text) to authenticated;

create or replace function public.decide_travel(
  p_travel_id uuid,
  p_approve boolean,
  p_approved_fare_etb integer default null,
  p_reason text default null
) returns public.travel_requests
language plpgsql security definer set search_path = public as $$
declare v_row public.travel_requests;
begin
  if auth.uid() is null or not public.is_staff() then
    raise exception 'Only admin/owner can approve travel support.';
  end if;
  select * into v_row from public.travel_requests
   where id = p_travel_id for update;
  if not found then raise exception 'Travel request not found.'; end if;
  if v_row.requested_by = auth.uid() then
    raise exception 'You cannot approve your own travel request. Another admin must decide.';
  end if;
  if v_row.status <> 'pending_admin' then
    raise exception 'This travel request is not waiting for admin.';
  end if;
  if p_approve then
    if p_approved_fare_etb is null or p_approved_fare_etb < 1 then
      raise exception 'Enter the approved fare in ETB.';
    end if;
    if p_approved_fare_etb > v_row.estimated_fare_etb then
      raise exception 'Approved fare cannot be more than the estimated fare (ETB %).',
        v_row.estimated_fare_etb;
    end if;
  elsif p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'Give a reason when rejecting.';
  end if;
  update public.travel_requests set
    status = case when p_approve then 'approved' else 'rejected' end,
    approved_fare_etb = case when p_approve then p_approved_fare_etb else null end,
    reject_reason = case when p_approve then null else trim(p_reason) end,
    decided_by = auth.uid(),
    decided_at = now(),
    updated_at = now()
  where id = p_travel_id returning * into v_row;
  insert into public.admin_audit_log (actor_id, action, target_id, detail)
  values (auth.uid(),
    case when p_approve then 'travel_approved' else 'travel_rejected' end,
    p_travel_id,
    jsonb_build_object(
      'estimated_fare_etb', v_row.estimated_fare_etb,
      'approved_fare_etb', v_row.approved_fare_etb,
      'from_area', v_row.from_area,
      'to_area', v_row.to_area,
      'reason', case when p_approve then null else trim(p_reason) end));
  return v_row;
end $$;
revoke all on function public.decide_travel(uuid, boolean, integer, text) from public, anon;
grant execute on function public.decide_travel(uuid, boolean, integer, text) to authenticated;

create or replace function public.mark_travel_paid(
  p_travel_id uuid,
  p_reference text
) returns public.travel_requests
language plpgsql security definer set search_path = public as $$
declare v_row public.travel_requests;
begin
  if auth.uid() is null or not public.is_staff() then
    raise exception 'Only admin/owner can mark travel support paid.';
  end if;
  if p_reference is null or length(trim(p_reference)) < 3 then
    raise exception 'Enter the transfer reference.';
  end if;
  select * into v_row from public.travel_requests
   where id = p_travel_id for update;
  if not found then raise exception 'Travel request not found.'; end if;
  if v_row.requested_by = auth.uid() then
    raise exception 'You cannot pay your own travel request. Another admin must do it.';
  end if;
  if v_row.status <> 'approved' then
    raise exception 'Only an approved travel request can be marked paid.';
  end if;
  update public.travel_requests set
    status = 'paid',
    paid_reference = trim(p_reference),
    decided_by = auth.uid(),
    decided_at = now(),
    updated_at = now()
  where id = p_travel_id returning * into v_row;
  insert into public.admin_audit_log (actor_id, action, target_id, detail)
  values (auth.uid(), 'travel_paid', p_travel_id,
    jsonb_build_object(
      'approved_fare_etb', v_row.approved_fare_etb,
      'reference', trim(p_reference)));
  return v_row;
end $$;
revoke all on function public.mark_travel_paid(uuid, text) from public, anon;
grant execute on function public.mark_travel_paid(uuid, text) to authenticated;

create or replace function public.cancel_travel(p_travel_id uuid)
returns public.travel_requests
language plpgsql security definer set search_path = public as $$
declare v_row public.travel_requests;
begin
  select * into v_row from public.travel_requests
   where id = p_travel_id for update;
  if not found then raise exception 'Travel request not found.'; end if;
  if v_row.requested_by <> auth.uid() and not public.is_staff() then
    raise exception 'Only the person who requested it can cancel this travel request.';
  end if;
  if v_row.status not in ('pending_teacher','pending_admin') then
    raise exception 'Only a waiting travel request can be cancelled.';
  end if;
  update public.travel_requests set status = 'cancelled', updated_at = now()
   where id = p_travel_id returning * into v_row;
  return v_row;
end $$;
revoke all on function public.cancel_travel(uuid) from public, anon;
grant execute on function public.cancel_travel(uuid) to authenticated;

-- ---------- notifications ----------
create or replace function public.notify_enrollment_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_title text;
  v_teacher uuid;
begin
  select title, teacher_id into v_title, v_teacher
    from public.courses where id = new.course_id;
  if tg_op = 'INSERT' then
    if new.status = 'enrolled' then
      perform public.notify_user(new.learner_id, 'course',
        'You are enrolled',
        'You are enrolled in "' || v_title || '".',
        '/courses', null, 'course_enrolled',
        'ምዝገባዎ ተጠናቋል',
        '"' || v_title || '" ውስጥ ተመዝግበዋል።');
      perform public.notify_user(v_teacher, 'course',
        'New course student',
        new.student_name || ' enrolled in "' || v_title || '".',
        '/courses', null, 'course_new_student',
        'አዲስ የኮርስ ተማሪ',
        new.student_name || ' "' || v_title || '" ውስጥ ተመዝግቧል/ተመዝግባለች።');
    else
      perform public.notify_user(v_teacher, 'course',
        'New course enrolment started',
        new.student_name || ' started enrolling in "' || v_title
          || '". They are enrolled after admin approves the payment.',
        '/courses', null, 'course_enrolment_started',
        'አዲስ የኮርስ ምዝገባ ጀምሯል',
        new.student_name || ' "' || v_title || '" መመዝገብ ጀምሯል/ጀምራለች።');
    end if;
    return new;
  end if;
  if new.status = 'pending_verification'
     and old.status is distinct from 'pending_verification' then
    perform public.notify_staff('payment',
      'Course payment to check',
      'A course payment for "' || v_title || '" (ETB ' || new.price_etb
        || ') is waiting for manual approval.',
      '/admin/payments', null, 'course_payment_pending',
      'የኮርስ ክፍያ ይጠብቃል',
      'የ"' || v_title || '" ክፍያ (ETB ' || new.price_etb || ') ማረጋገጫ ይጠብቃል።');
    perform public.notify_user(new.learner_id, 'payment',
      'Admin is checking your payment',
      'Your payment for "' || v_title
        || '" was sent. We will tell you here when admin decides.',
      '/courses', null, 'course_payment_sent',
      'ክፍያዎ እየተረጋገጠ ነው',
      'የ"' || v_title || '" ክፍያዎ ተልኳል። አድሚኑ ሲወስን እዚህ እንነግርዎታለን።');
  elsif new.status = 'enrolled' and old.status is distinct from 'enrolled' then
    perform public.notify_user(new.learner_id, 'course',
      'Payment approved — you are enrolled',
      'You are enrolled in "' || v_title || '".',
      '/courses', null, 'course_enrolled',
      'ክፍያው ጸድቋል — ተመዝግበዋል',
      '"' || v_title || '" ውስጥ ተመዝግበዋል።');
    perform public.notify_user(v_teacher, 'course',
      'New course student',
      new.student_name || ' is now enrolled in "' || v_title || '".',
      '/courses', null, 'course_new_student',
      'አዲስ የኮርስ ተማሪ',
      new.student_name || ' አሁን "' || v_title || '" ውስጥ ተመዝግቧል/ተመዝግባለች።');
  elsif new.status = 'rejected' and old.status is distinct from 'rejected' then
    perform public.notify_user(new.learner_id, 'payment',
      'Course payment not approved',
      'Your payment for "' || v_title || '" was not approved'
        || coalesce(': ' || new.payment_reject_reason, '')
        || '. Open Courses to send a new reference.',
      '/courses', null, 'course_payment_rejected',
      'የኮርስ ክፍያው አልጸደቀም',
      'የ"' || v_title || '" ክፍያዎ አልጸደቀም። አዲስ ማጣቀሻ ለመላክ ኮርሶችን ይክፈቱ።');
  end if;
  return new;
end $$;
revoke all on function public.notify_enrollment_change() from public, anon, authenticated;
drop trigger if exists notify_enrollment_change on public.course_enrollments;
create trigger notify_enrollment_change
  after insert or update on public.course_enrollments
  for each row execute function public.notify_enrollment_change();

create or replace function public.notify_payout_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify_staff('payout',
      'Payout requested',
      'A teacher requested a payout of ETB ' || new.amount_etb
        || '. Open Admin → Payouts to pay or reject it.',
      '/admin/payouts', null, 'payout_requested',
      'የክፍያ ጥያቄ ቀርቧል',
      'መምህር ETB ' || new.amount_etb || ' ክፍያ ጠይቋል/ጠይቃለች።');
    return new;
  end if;
  if new.status = 'paid' and old.status is distinct from 'paid' then
    perform public.notify_user(new.teacher_id, 'payout',
      'Payout sent',
      'Abqi sent your payout of ETB ' || new.amount_etb
        || '. Open Earnings to see it.',
      '/earnings', null, 'payout_paid',
      'ክፍያዎ ተልኳል',
      'አብቂ ETB ' || new.amount_etb || ' ክፍያዎን ልኳል።');
  elsif new.status = 'rejected' and old.status is distinct from 'rejected' then
    perform public.notify_user(new.teacher_id, 'payout',
      'Payout not approved',
      'Your payout request of ETB ' || new.amount_etb || ' was not approved'
        || coalesce(': ' || new.reject_reason, '')
        || '. The amount is back in your available earnings.',
      '/earnings', null, 'payout_rejected',
      'የክፍያ ጥያቄዎ አልጸደቀም',
      'የETB ' || new.amount_etb || ' ጥያቄዎ አልጸደቀም። መጠኑ ወደ የሚገኝ ገቢዎ ተመልሷል።');
  end if;
  return new;
end $$;
revoke all on function public.notify_payout_change() from public, anon, authenticated;
drop trigger if exists notify_payout_change on public.teacher_payouts;
create trigger notify_payout_change
  after insert or update on public.teacher_payouts
  for each row execute function public.notify_payout_change();

create or replace function public.notify_travel_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'pending_teacher' then
      perform public.notify_user(new.teacher_id, 'travel',
        'Travel request for your lesson',
        'The student/parent asked for travel support for your in-person lesson ('
          || new.from_area || ' → ' || new.to_area || ', est. ETB '
          || new.estimated_fare_etb || '). Open In-person to accept or decline.',
        '/in-person', new.booking_id, 'travel_requested_teacher',
        'ለትምህርትዎ የጉዞ ጥያቄ',
        'ተማሪው/ወላጁ ለአካል ትምህርትዎ የጉዞ ድጋፍ ጠይቋል/ጠይቃለች።');
    else
      perform public.notify_staff('travel',
        'Travel support to approve',
        'A teacher requested travel support (' || new.from_area || ' → '
          || new.to_area || ', est. ETB ' || new.estimated_fare_etb
          || '). Open Admin → Rides to decide.',
        '/admin/rides', new.booking_id, 'travel_requested_admin',
        'የጉዞ ድጋፍ ማጽደቅ ይጠብቃል',
        'መምህር የጉዞ ድጋፍ ጠይቋል/ጠይቃለች።');
      perform public.notify_user(new.learner_id, 'travel',
        'Travel support requested',
        'Your teacher requested travel support for your in-person lesson. '
          || 'Admin decides the fare — you do not pay the teacher directly.',
        '/in-person', new.booking_id, 'travel_requested_learner',
        'የጉዞ ድጋፍ ተጠይቋል',
        'መምህርዎ ለአካል ትምህርትዎ የጉዞ ድጋፍ ጠይቋል/ጠይቃለች።');
    end if;
    return new;
  end if;
  if new.status = 'pending_admin' and old.status = 'pending_teacher' then
    perform public.notify_staff('travel',
      'Travel support to approve',
      'The teacher accepted travelling (' || new.from_area || ' → '
        || new.to_area || ', est. ETB ' || new.estimated_fare_etb
        || '). Open Admin → Rides to approve the fare.',
      '/admin/rides', new.booking_id, 'travel_teacher_accepted',
      'የጉዞ ድጋፍ ማጽደቅ ይጠብቃል',
      'መምህሩ መጓዝ ተቀብሏል/ተቀብላለች።');
    perform public.notify_user(new.learner_id, 'travel',
      'Teacher accepted the travel',
      'Your teacher accepted. Admin now decides the fare.',
      '/in-person', new.booking_id, 'travel_teacher_accepted_learner',
      'መምህሩ ጉዞውን ተቀብሏል',
      'መምህርዎ ተቀብሏል/ተቀብላለች። አሁን አድሚኑ የጉዞ ዋጋውን ይወስናል።');
  elsif new.status = 'declined' and old.status is distinct from 'declined' then
    perform public.notify_user(new.learner_id, 'travel',
      'Teacher cannot travel',
      'Your teacher declined the travel request'
        || coalesce(': ' || new.reject_reason, '') || '.',
      '/in-person', new.booking_id, 'travel_declined',
      'መምህሩ መጓዝ አይችልም',
      'መምህርዎ የጉዞ ጥያቄውን አልተቀበለም/አልተቀበለችም።');
  elsif new.status = 'approved' and old.status is distinct from 'approved' then
    perform public.notify_user(new.teacher_id, 'travel',
      'Travel fare approved',
      'Admin approved ETB ' || new.approved_fare_etb
        || ' for your lesson travel. It is paid after admin sends it.',
      '/in-person', new.booking_id, 'travel_approved',
      'የጉዞ ዋጋው ጸድቋል',
      'አድሚኑ ለጉዞዎ ETB ' || new.approved_fare_etb || ' አጽድቋል።');
    perform public.notify_user(new.learner_id, 'travel',
      'Travel fare approved',
      'Admin approved the travel fare for your in-person lesson.',
      '/in-person', new.booking_id, 'travel_approved_learner',
      'የጉዞ ዋጋው ጸድቋል',
      'አድሚኑ ለአካል ትምህርትዎ የጉዞ ዋጋ አጽድቋል።');
  elsif new.status = 'rejected' and old.status is distinct from 'rejected' then
    perform public.notify_user(new.requested_by, 'travel',
      'Travel support not approved',
      'Admin did not approve the travel support'
        || coalesce(': ' || new.reject_reason, '') || '.',
      '/in-person', new.booking_id, 'travel_rejected',
      'የጉዞ ድጋፉ አልጸደቀም',
      'አድሚኑ የጉዞ ድጋፉን አላጸደቀም።');
  elsif new.status = 'paid' and old.status is distinct from 'paid' then
    perform public.notify_user(new.teacher_id, 'travel',
      'Travel fare paid',
      'Abqi sent the travel fare of ETB ' || new.approved_fare_etb || '.',
      '/in-person', new.booking_id, 'travel_paid',
      'የጉዞ ዋጋው ተከፍሏል',
      'አብቂ የETB ' || new.approved_fare_etb || ' የጉዞ ዋጋ ልኳል።');
  end if;
  return new;
end $$;
revoke all on function public.notify_travel_change() from public, anon, authenticated;
drop trigger if exists notify_travel_change on public.travel_requests;
create trigger notify_travel_change
  after insert or update on public.travel_requests
  for each row execute function public.notify_travel_change();

commit;
