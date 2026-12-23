-- ============================================================================
-- Phase 4 (PR C): real in-app notifications
-- File: 20261223140100_notifications.sql
--
-- STATUS: NOT applied to production. Apply after 20261223140000 (and the
-- Phase 2/3 migrations it depends on: bookings, safety_reports,
-- payment_receipts), staging first, with a backup. Until applied, the
-- client shows an honest "notifications are not available yet" state and
-- no seeded notifications are shown outside explicit demo mode.
--
-- Rows are created ONLY by the security-definer triggers below (booking
-- request/accept/decline/cancel/confirm, payment receipt submitted /
-- approved / rejected, safety report received + staff alert). Clients can
-- read their own rows and mark them read; they cannot insert, edit text,
-- or read anyone else's. Email/SMS/push are NOT sent by this migration:
-- they are env-gated server-side hooks documented in docs/runbook.md and
-- must never be claimed as sent until a provider is configured.
-- ============================================================================

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'system'
    check (kind in ('booking', 'payment', 'lesson', 'payout', 'need',
                    'support', 'system', 'safety')),
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 1000),
  link text check (link is null or link like '/%'),
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);
create index if not exists notifications_user_unread_idx
  on public.notifications (user_id) where not is_read;

alter table public.notifications enable row level security;

drop policy if exists "notifications: read own or staff" on public.notifications;
create policy "notifications: read own or staff"
  on public.notifications for select
  using (user_id = auth.uid() or public.is_staff());

drop policy if exists "notifications: mark own read" on public.notifications;
create policy "notifications: mark own read"
  on public.notifications for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- No client INSERT/DELETE policy: rows come from triggers only, and
-- retention is an operator job (see docs/runbook.md).
revoke all on public.notifications from anon;
grant select, update on public.notifications to authenticated;

-- Clients may only flip is_read/read_at on their own rows.
create or replace function public.guard_notification_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_staff() then
    if new.user_id is distinct from old.user_id
       or new.kind is distinct from old.kind
       or new.title is distinct from old.title
       or new.body is distinct from old.body
       or new.link is distinct from old.link
       or new.created_at is distinct from old.created_at then
      raise exception 'notifications: only read state can be changed';
    end if;
    if new.is_read and new.read_at is null then
      new.read_at := now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists notifications_guard_update on public.notifications;
create trigger notifications_guard_update
  before update on public.notifications
  for each row execute function public.guard_notification_update();

-- Insert helper (security definer; not callable by clients directly).
create or replace function public.notify_user(
  p_user_id uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_link text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user_id is null then
    return;
  end if;
  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user_id, p_kind, left(p_title, 200), left(coalesce(p_body, ''), 1000), p_link);
end;
$$;

revoke all on function public.notify_user(uuid, text, text, text, text)
  from public, anon, authenticated;

-- Booking events --------------------------------------------------------------
create or replace function public.notify_booking_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify_user(
      new.teacher_id, 'booking', 'New lesson request',
      format('%s requested %s on %s (%s).', coalesce(new.child_name, 'A learner'),
             new.subject, new.booking_date, new.booking_time),
      '/requests');
    return new;
  end if;

  if new.status is distinct from old.status then
    perform public.notify_user(
      new.parent_id, 'booking',
      case new.status
        when 'accepted' then 'Lesson request accepted'
        when 'declined' then 'Lesson request declined'
        when 'awaiting_verification' then 'Payment receipt being checked'
        when 'confirmed' then 'Lesson confirmed'
        when 'cancelled' then 'Booking cancelled'
        when 'completed' then 'Lesson completed'
        else 'Booking updated'
      end,
      format('%s with %s on %s is now %s.', new.subject,
             coalesce(new.teacher_name, 'your teacher'),
             new.booking_date, replace(new.status, '_', ' ')),
      '/bookings');
    -- Tell the teacher about payer-side moves they did not make.
    if new.status in ('awaiting_verification', 'cancelled') then
      perform public.notify_user(
        new.teacher_id, 'booking', 'Booking updated',
        format('%s on %s is now %s.', new.subject, new.booking_date,
               replace(new.status, '_', ' ')),
        '/requests');
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists bookings_notify_event on public.bookings;
create trigger bookings_notify_event
  after insert or update of status on public.bookings
  for each row execute function public.notify_booking_event();

-- Payment receipt events --------------------------------------------------------
create or replace function public.notify_payment_receipt_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_staff record;
begin
  if tg_op = 'INSERT' then
    for v_staff in
      select id from public.profiles where role in ('admin', 'owner')
    loop
      perform public.notify_user(
        v_staff.id, 'payment', 'Payment receipt to verify',
        format('A receipt of ETB %s was submitted for admin matching.',
               new.amount_etb),
        '/admin/payments');
    end loop;
    return new;
  end if;

  if new.status is distinct from old.status
     and new.status in ('approved', 'rejected') then
    perform public.notify_user(
      new.payer_id, 'payment',
      case when new.status = 'approved'
        then 'Payment verified' else 'Payment receipt not verified' end,
      case when new.status = 'approved'
        then 'Your payment was matched against the account statement.'
        else 'Your receipt could not be matched. Please check the reference and resubmit, or contact help@abqi.et.' end,
      '/bookings');
  end if;
  return new;
end;
$$;

drop trigger if exists payment_receipts_notify_event on public.payment_receipts;
create trigger payment_receipts_notify_event
  after insert or update of status on public.payment_receipts
  for each row execute function public.notify_payment_receipt_event();

-- Safety report events ----------------------------------------------------------
create or replace function public.notify_safety_report_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_staff record;
begin
  perform public.notify_user(
    new.reporter_id, 'safety', 'Safety report received',
    'The Abqi safety team will review your report. If a child is in immediate danger, contact local emergency services first.',
    '/help');
  for v_staff in
    select id from public.profiles where role in ('admin', 'owner')
  loop
    perform public.notify_user(
      v_staff.id, 'safety', 'New safety report',
      format('A %s report needs triage.', new.kind),
      '/admin/reports');
  end loop;
  return new;
end;
$$;

drop trigger if exists safety_reports_notify_event on public.safety_reports;
create trigger safety_reports_notify_event
  after insert on public.safety_reports
  for each row execute function public.notify_safety_report_event();
