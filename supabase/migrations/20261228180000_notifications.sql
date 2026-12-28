-- In-app notifications (Phase 2): real rows the user reads in
-- /notifications and the bell. Rows are created ONLY by the booking
-- trigger below (security definer) or by staff/service role — a user
-- can read their own rows and mark them read, nothing else.
-- Manual payment approval is unchanged: this only *tells* people what
-- already happened (teacher answered, admin is checking, admin
-- approved/rejected). It never approves a payment or confirms a
-- booking. The single immutable owner is untouched; staff means the
-- existing public.is_staff() (admin or the one owner).
-- Idempotent: safe to re-run.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'system',
  title text not null,
  body text not null default '',
  link text,
  booking_id uuid references public.bookings (id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- If the table pre-existed with a partial shape, fill in the columns.
alter table public.notifications add column if not exists kind text not null default 'system';
alter table public.notifications add column if not exists title text not null default '';
alter table public.notifications add column if not exists body text not null default '';
alter table public.notifications add column if not exists link text;
alter table public.notifications add column if not exists booking_id uuid references public.bookings (id) on delete cascade;
alter table public.notifications add column if not exists read_at timestamptz;
alter table public.notifications add column if not exists created_at timestamptz not null default now();

do $$ begin
  alter table public.notifications add constraint notifications_kind_check
    check (kind in ('booking','payment','lesson','payout','need','support','system'));
exception when duplicate_object then null; end $$;

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);
create index if not exists notifications_user_unread_idx
  on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;

revoke all on public.notifications from public, anon;
grant select, insert, update on public.notifications to authenticated;

-- Read own only.
drop policy if exists "notifications: read own" on public.notifications;
create policy "notifications: read own"
  on public.notifications for select
  to authenticated
  using (auth.uid() = user_id);

-- Mark own read (the guard trigger below limits this to read_at).
drop policy if exists "notifications: update own" on public.notifications;
create policy "notifications: update own"
  on public.notifications for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Insert: staff only from the client. The service role bypasses RLS,
-- and the booking trigger is security definer, so both still work.
-- No delete policy: nobody deletes notifications from the client.
drop policy if exists "notifications: staff insert" on public.notifications;
create policy "notifications: staff insert"
  on public.notifications for insert
  to authenticated
  with check (public.is_staff());

-- A signed-in user may only change read_at on their own row; title,
-- body, kind, link, booking and recipient are immutable from the
-- client (staff included). Service role / direct DB stays trusted.
create or replace function public.guard_notification_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or auth.role() = 'service_role' then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.kind is distinct from old.kind
     or new.title is distinct from old.title
     or new.body is distinct from old.body
     or new.link is distinct from old.link
     or new.booking_id is distinct from old.booking_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Notifications can only be marked read.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_notification_update on public.notifications;
create trigger guard_notification_update
  before update on public.notifications
  for each row execute function public.guard_notification_update();

-- Internal insert helper. Not callable from the client: execute is
-- revoked from everyone; only security-definer triggers (running as
-- the function owner) and staff/service paths reach it.
create or replace function public.notify_user(
  p_user_id uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_link text,
  p_booking_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user_id is null then
    return;
  end if;
  -- Skip recipients with no auth account (e.g. a teacher row that is
  -- not linked to a sign-in yet) instead of failing the booking write.
  if not exists (select 1 from auth.users where id = p_user_id) then
    return;
  end if;
  insert into public.notifications (user_id, kind, title, body, link, booking_id)
  values (p_user_id, p_kind, p_title, coalesce(p_body, ''), p_link, p_booking_id);
end;
$$;

revoke all on function public.notify_user(uuid, text, text, text, text, uuid)
  from public, anon, authenticated;

-- Tell every staff account (admins + the one owner).
create or replace function public.notify_staff(
  p_kind text,
  p_title text,
  p_body text,
  p_link text,
  p_booking_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_staff record;
begin
  for v_staff in
    select id from public.profiles where role in ('admin', 'owner')
  loop
    perform public.notify_user(v_staff.id, p_kind, p_title, p_body, p_link, p_booking_id);
  end loop;
end;
$$;

revoke all on function public.notify_staff(text, text, text, text, uuid)
  from public, anon, authenticated;

-- Booking/payment events -> notifications for parent/student, teacher
-- and admin where each is affected. One branch per update, most
-- specific first, so a payment decision (status + payment_status in
-- one update) notifies exactly once. Stored text is English; the
-- page chrome around it is translated in the app.
create or replace function public.notify_booking_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_what text := coalesce(nullif(new.subject, ''), 'Lesson')
    || ' with ' || coalesce(nullif(new.teacher_name, ''), 'your teacher');
begin
  if tg_op = 'INSERT' then
    perform public.notify_user(new.teacher_id, 'booking',
      'New lesson request',
      v_what || ' — open your bookings to accept or decline.',
      '/bookings', new.id);
    perform public.notify_user(new.parent_id, 'booking',
      'Request sent',
      v_what || ' — we will tell you here when the teacher answers. You pay only after the teacher accepts.',
      '/bookings', new.id);
    return new;
  end if;

  -- UPDATE: payment decision first (manual admin approve/reject only;
  -- see decide_payment in 20261228160000_manual_payment_approval.sql).
  if new.payment_status = 'approved'
     and old.payment_status is distinct from 'approved' then
    perform public.notify_user(new.parent_id, 'payment',
      'Payment approved — booking confirmed',
      v_what || ' is confirmed. See you at the lesson.',
      '/bookings', new.id);
    perform public.notify_user(new.teacher_id, 'payment',
      'Booking confirmed',
      v_what || ' — admin approved the payment.',
      '/bookings', new.id);
  elsif new.payment_status = 'rejected'
     and old.payment_status is distinct from 'rejected' then
    perform public.notify_user(new.parent_id, 'payment',
      'Payment not approved — please check',
      v_what || '. Admin could not approve your payment'
        || case when coalesce(new.payment_reject_reason, '') <> ''
             then ': ' || new.payment_reject_reason else '.' end
        || ' Open the booking to pay again or call 0995270894.',
      '/bookings', new.id);
  elsif new.status = 'awaiting_verification'
     and old.status is distinct from 'awaiting_verification' then
    perform public.notify_staff('payment',
      'Payment to check',
      v_what || ' — a payment reference is waiting for manual checking.',
      '/admin/payments', new.id);
    perform public.notify_user(new.parent_id, 'payment',
      'Admin is checking — we will tell you here',
      v_what || '. You do not need to pay again.',
      '/bookings', new.id);
  elsif new.status is distinct from old.status then
    if new.status = 'accepted' then
      perform public.notify_user(new.parent_id, 'booking',
        'Teacher accepted — now pay',
        v_what || '. Open the booking to pay; admin checks every payment by hand.',
        '/bookings', new.id);
    elsif new.status = 'declined' then
      perform public.notify_user(new.parent_id, 'booking',
        'Teacher could not take this lesson',
        v_what || '. Please request another time or another teacher.',
        '/teachers', new.id);
    elsif new.status = 'cancelled' then
      -- Tell the other side, not the person who cancelled.
      if auth.uid() is distinct from new.teacher_id then
        perform public.notify_user(new.teacher_id, 'booking',
          'Booking cancelled', v_what || ' was cancelled.',
          '/bookings', new.id);
      end if;
      if auth.uid() is distinct from new.parent_id then
        perform public.notify_user(new.parent_id, 'booking',
          'Booking cancelled', v_what || ' was cancelled.',
          '/bookings', new.id);
      end if;
    elsif new.status = 'completed' then
      perform public.notify_user(new.parent_id, 'lesson',
        'Lesson completed',
        v_what || ' — you can rate the lesson from your bookings.',
        '/bookings', new.id);
    elsif new.status = 'refunded' then
      perform public.notify_user(new.parent_id, 'payment',
        'Payment refunded', v_what || '.',
        '/payments', new.id);
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.notify_booking_change() from public, anon, authenticated;

drop trigger if exists notify_booking_change on public.bookings;
create trigger notify_booking_change
  after insert or update of status, payment_status on public.bookings
  for each row execute function public.notify_booking_change();
