-- Manual payment approval only. No auto-approve anywhere:
-- student/parent submits a Telebirr/CBE reference -> payment_status='pending',
-- booking status='awaiting_verification'. ONLY admin/owner can approve/reject,
-- via public.decide_payment(), which writes an admin_audit_log row.
-- A guard trigger blocks every other path to 'confirmed'/'approved',
-- including parent/teacher self-approval through their RLS update policies.
-- Idempotent.

alter table public.bookings add column if not exists payment_reference text;
alter table public.bookings add column if not exists payment_method text;
alter table public.bookings add column if not exists payment_status text not null default 'unpaid';
alter table public.bookings add column if not exists payment_submitted_at timestamptz;
alter table public.bookings add column if not exists payment_decided_at timestamptz;
alter table public.bookings add column if not exists payment_decided_by uuid;
alter table public.bookings add column if not exists payment_reject_reason text;

do $$ begin
  alter table public.bookings add constraint bookings_payment_status_check
    check (payment_status in ('unpaid','pending','approved','rejected'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.bookings add constraint bookings_payment_method_check
    check (payment_method is null or payment_method in ('telebirr','cbe'));
exception when duplicate_object then null; end $$;

-- Backfill from the interim note storage / status (no-op when empty).
update public.bookings set
  payment_reference = coalesce(payment_reference,
    nullif(trim(substring(note from 'Payment reference: ([^\n]+)')), '')),
  payment_status = case
    when status = 'awaiting_verification' then 'pending'
    when status in ('confirmed','completed') then 'approved'
    else payment_status end
where payment_status = 'unpaid';

-- A transaction reference can be used once while pending/approved.
create unique index if not exists bookings_payment_reference_unique
  on public.bookings (lower(payment_reference))
  where payment_reference is not null and payment_status in ('pending','approved');

create or replace function public.guard_booking_payment()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_staff boolean := public.is_staff();
  v_decision boolean := coalesce(current_setting('abqi.payment_decision', true), '') = '1';
begin
  if tg_op = 'INSERT' then
    if v_uid is not null and not v_staff then
      if new.status <> 'requested' or new.payment_status <> 'unpaid'
         or new.payment_decided_by is not null or new.payment_decided_at is not null then
        raise exception 'New bookings start as requested and unpaid; payment is approved manually by admin only.';
      end if;
    end if;
    return new;
  end if;

  -- UPDATE
  -- Approving/rejecting payment, or confirming a booking, is only possible
  -- inside decide_payment() called by admin/owner. Direct table updates,
  -- even by staff, cannot do it; service-role/direct DB (auth.uid() null)
  -- is blocked too unless it goes through the same RPC context as staff.
  if (new.payment_status in ('approved','rejected') and new.payment_status is distinct from old.payment_status)
     or (new.status = 'confirmed' and old.status is distinct from 'confirmed') then
    if not (v_staff and v_decision) then
      raise exception 'Payment approval is manual: only admin/owner can approve or reject in /admin/payments.';
    end if;
  end if;

  if v_uid is not null and not v_staff then
    -- Non-staff can never touch decision fields or price/parties.
    if new.payment_decided_by is distinct from old.payment_decided_by
       or new.payment_decided_at is distinct from old.payment_decided_at
       or new.payment_reject_reason is distinct from old.payment_reject_reason
       or new.price_etb is distinct from old.price_etb
       or new.parent_id is distinct from old.parent_id
       or new.teacher_id is distinct from old.teacher_id then
      raise exception 'Only admin/owner can change payment decision, price, or booking parties.';
    end if;

    if new.status is distinct from old.status then
      if not (
        -- teacher accepts/declines a request
        (old.status = 'requested' and new.status in ('accepted','declined') and v_uid = old.teacher_id)
        -- parent cancels before confirmation
        or (old.status in ('requested','accepted','awaiting_verification') and new.status = 'cancelled' and v_uid = old.parent_id)
        -- parent submits payment reference -> pending (never confirmed)
        or (old.status = 'accepted' and new.status = 'awaiting_verification' and v_uid = old.parent_id)
        -- teacher completes an already admin-confirmed lesson
        or (old.status = 'confirmed' and new.status = 'completed' and v_uid = old.teacher_id and old.payment_status = 'approved')
      ) then
        raise exception 'This booking status change is not allowed. Payment confirmation is manual by admin/owner only.';
      end if;
    end if;

    if new.payment_status is distinct from old.payment_status then
      if not (old.status = 'accepted' and new.status = 'awaiting_verification'
              and new.payment_status = 'pending' and v_uid = old.parent_id) then
        raise exception 'Only admin/owner can change payment status; submitting a reference sets it to pending.';
      end if;
    end if;

    -- Submitting a reference: validate and stamp it server-side.
    if old.status = 'accepted' and new.status = 'awaiting_verification' then
      if new.payment_reference is null or length(trim(new.payment_reference)) < 4 then
        raise exception 'Enter the transaction reference from your Telebirr/CBE confirmation.';
      end if;
      new.payment_reference := trim(new.payment_reference);
      new.payment_status := 'pending';
      new.payment_submitted_at := now();
      new.payment_decided_at := null;
      new.payment_decided_by := null;
      new.payment_reject_reason := null;
      new.reject_reason := null;
    elsif new.payment_reference is distinct from old.payment_reference
       or new.payment_method is distinct from old.payment_method
       or new.payment_submitted_at is distinct from old.payment_submitted_at then
      raise exception 'Payment reference can only be submitted on an accepted booking awaiting payment.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists guard_booking_payment on public.bookings;
create trigger guard_booking_payment
  before insert or update on public.bookings
  for each row execute function public.guard_booking_payment();

-- The ONLY approve/reject path. Staff check + audit log (who/when/reason).
create or replace function public.decide_payment(
  p_booking_id uuid, p_approve boolean, p_reason text default null
) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare
  v_row public.bookings;
begin
  if auth.uid() is null or not public.is_staff() then
    raise exception 'Only admin/owner can approve or reject payments.';
  end if;
  if not p_approve and (p_reason is null or length(trim(p_reason)) < 3) then
    raise exception 'Give a reason when rejecting a payment.';
  end if;
  select * into v_row from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'Booking not found.'; end if;
  if v_row.status <> 'awaiting_verification' or v_row.payment_status <> 'pending' then
    raise exception 'This payment is not pending verification.';
  end if;

  perform set_config('abqi.payment_decision', '1', true);
  update public.bookings set
    status = case when p_approve then 'confirmed' else 'accepted' end,
    payment_status = case when p_approve then 'approved' else 'rejected' end,
    payment_decided_at = now(),
    payment_decided_by = auth.uid(),
    payment_reject_reason = case when p_approve then null else trim(p_reason) end,
    reject_reason = case when p_approve then null else trim(p_reason) end,
    updated_at = now()
  where id = p_booking_id
  returning * into v_row;

  insert into public.admin_audit_log (actor_id, action, target_id, detail)
  values (auth.uid(),
          case when p_approve then 'payment_approved' else 'payment_rejected' end,
          p_booking_id,
          jsonb_build_object(
            'reference', v_row.payment_reference,
            'method', v_row.payment_method,
            'amount_etb', v_row.price_etb,
            'child_name', v_row.child_name,
            'teacher_name', v_row.teacher_name,
            'reason', case when p_approve then null else trim(p_reason) end));
  return v_row;
end $$;

revoke all on function public.decide_payment(uuid, boolean, text) from public, anon;
grant execute on function public.decide_payment(uuid, boolean, text) to authenticated;
