-- Privacy-safe funnel counters (Phase 4A).
--
-- Aggregate daily counts ONLY: one row per (day, event) with a number.
-- No user id, no IP, no device, no session, no personal data of any
-- kind is stored, so a counter can never be traced back to a person.
--
-- Events:
--   sign_in_started            client RPC (Telegram tap / username submit)
--   sign_in_finished           client RPC (only with a real session)
--   request_sent               DB trigger: booking inserted as 'requested'
--   payment_reference_submitted DB trigger: payment_status -> 'pending'
--                               with status 'awaiting_verification'
--                               (parent submitted a reference; manual
--                               admin approval is unchanged)
--   booking_confirmed          DB trigger: status -> 'confirmed'
--                               (only reachable via decide_payment(),
--                               i.e. manual admin/owner approval)
--
-- Reading is staff-only (admin or the one fixed owner, via the
-- existing public.is_staff()). Anon and ordinary signed-in users
-- cannot read the table at all. The only client-writable path is
-- record_funnel_sign_in(), which accepts exactly the two sign-in
-- event names and nothing else.
-- Idempotent: safe to re-run.

create table if not exists public.funnel_daily (
  day date not null,
  event text not null,
  count bigint not null default 0 check (count >= 0),
  primary key (day, event),
  constraint funnel_daily_event_check check (event in (
    'sign_in_started',
    'sign_in_finished',
    'request_sent',
    'payment_reference_submitted',
    'booking_confirmed'
  ))
);

alter table public.funnel_daily enable row level security;

-- Nobody writes the table directly from the client. Staff read via
-- the policy below; increments happen only inside security-definer
-- functions (trigger + RPC), which run as the table owner.
revoke all on public.funnel_daily from public, anon, authenticated;
grant select on public.funnel_daily to authenticated;

drop policy if exists "funnel_daily: staff read" on public.funnel_daily;
create policy "funnel_daily: staff read"
  on public.funnel_daily for select
  to authenticated
  using (public.is_staff());

-- Internal increment. Day bucket is Ethiopia time so "today" in the
-- admin panel matches the local day. p_daily_cap (sign-in RPC only)
-- silently stops counting past the cap: without storing any actor
-- identifier there is no per-person rate limit to apply, so a hard
-- daily ceiling is the abuse guard — a script hammering the RPC can
-- inflate a day's sign-in count only up to the cap, and can never
-- touch the booking/payment counters, which come from real rows.
create or replace function public.funnel_bump(
  p_event text,
  p_daily_cap bigint default null
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date := (now() at time zone 'Africa/Addis_Ababa')::date;
  v_count bigint;
begin
  insert into public.funnel_daily (day, event, count)
  values (v_day, p_event, 1)
  on conflict (day, event) do update
    set count = public.funnel_daily.count + 1
    where p_daily_cap is null
       or public.funnel_daily.count < p_daily_cap
  returning count into v_count;
  -- No row returned means the cap was already reached.
  return v_count is not null;
end;
$$;

revoke all on function public.funnel_bump(text, bigint)
  from public, anon, authenticated;

-- The only client-callable increment. Strict allowlist: the two
-- sign-in events, nothing else (booking/payment events can only be
-- produced by the trigger on real booking rows). sign_in_finished
-- additionally requires a real signed-in session, so an anonymous
-- script cannot inflate completions. Returns whether it counted;
-- never raises for cap/auth, so counting can never break sign-in.
create or replace function public.record_funnel_sign_in(p_event text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_event not in ('sign_in_started', 'sign_in_finished') then
    raise exception 'Unknown funnel event.'
      using errcode = '22023';
  end if;
  if p_event = 'sign_in_finished' and auth.uid() is null then
    return false;
  end if;
  return public.funnel_bump(p_event, 5000);
end;
$$;

revoke all on function public.record_funnel_sign_in(text) from public;
grant execute on function public.record_funnel_sign_in(text)
  to anon, authenticated;

-- Booking/payment funnel steps from real transitions. Counting is a
-- side effect only: it never approves a payment, never confirms a
-- booking, and a counter failure must not block the booking write,
-- so each bump is wrapped to swallow its own errors.
create or replace function public.funnel_booking_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    if tg_op = 'INSERT' then
      if new.status = 'requested' then
        perform public.funnel_bump('request_sent');
      end if;
      return new;
    end if;

    -- Parent submitted (or re-submitted after rejection) a payment
    -- reference: payment_status moves into 'pending' while the
    -- booking waits for manual admin checking.
    if new.payment_status = 'pending'
       and old.payment_status is distinct from 'pending'
       and new.status = 'awaiting_verification' then
      perform public.funnel_bump('payment_reference_submitted');
    end if;

    -- Manual admin/owner approval confirmed the booking
    -- (decide_payment sets status + payment_status together; this
    -- counts the transition once).
    if new.status = 'confirmed'
       and old.status is distinct from 'confirmed' then
      perform public.funnel_bump('booking_confirmed');
    end if;
  exception when others then
    -- A counter must never break a booking/payment write.
    null;
  end;
  return new;
end;
$$;

revoke all on function public.funnel_booking_change()
  from public, anon, authenticated;

drop trigger if exists funnel_booking_change on public.bookings;
create trigger funnel_booking_change
  after insert or update of status, payment_status on public.bookings
  for each row execute function public.funnel_booking_change();
