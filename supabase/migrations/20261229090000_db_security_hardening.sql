-- Abqi DB security hardening (critical audit 2026-12-29).
-- Owner stays one fixed account; payment approval stays manual
-- (decide_payment, admin/owner only, never a party to the booking).
-- Also required outside SQL: Auth disable_signup=true (public email
-- signup closed; admin API / Telegram / username-password unaffected)
-- and deletion of the orphan send-email Edge Function (hook disabled).

begin;

-- ---------- helpers ----------
create or replace function public.caller_role()
returns text language sql stable security definer set search_path to 'public' as $$
  select role::text from public.profiles
  where id = auth.uid() and coalesce(is_disabled,false) = false;
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.profiles
    where id = auth.uid() and role in ('admin','owner')
      and coalesce(is_disabled,false) = false);
$$;

-- ---------- 1. handle_new_user: clamp role, never admin/owner ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  v_role public.app_role;
  v_attempt int := 0;
begin
  v_role := case when new.raw_user_meta_data ->> 'role' in ('learner','parent','teacher')
                 then (new.raw_user_meta_data ->> 'role')::public.app_role
                 else 'learner'::public.app_role end;
  loop
    begin
      insert into public.profiles (id, email, name, role, teacher_slug)
      values (new.id, new.email,
        left(coalesce(nullif(new.raw_user_meta_data ->> 'name',''),
                      split_part(new.email,'@',1)), 100),
        v_role,
        case when v_role='teacher' then
          case when v_attempt=0 then substr(replace(new.id::text,'-',''),1,10)
               else substr(replace(gen_random_uuid()::text,'-',''),1,10) end
        else null end);
      exit;
    exception when unique_violation then
      v_attempt := v_attempt + 1;
      if v_attempt > 5 then raise; end if;
    end;
  end loop;
  return new;
end $$;

-- ---------- 6. profile guards ----------
alter table public.profiles
  add column if not exists must_change_set_at timestamptz;
update public.profiles set must_change_set_at = now()
  where must_change_password and must_change_set_at is null;

drop trigger if exists profiles_prevent_privilege_escalation on public.profiles;

create or replace function public.prevent_profile_privilege_escalation()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare caller text;
begin
  if auth.uid() is null or auth.role() = 'service_role' then
    if tg_op='UPDATE' and new.must_change_password
       and not coalesce(old.must_change_password,false) then
      new.must_change_set_at := now();
    end if;
    return new;
  end if;
  if coalesce(current_setting('abqi.password_change',true),'')='1' then return new; end if;
  caller := public.caller_role();
  if tg_op = 'INSERT' then
    raise exception 'Profiles are created by sign-in/admin only' using errcode='42501';
  end if;
  -- UPDATE
  if old.role = 'owner' and auth.uid() <> old.id then
    raise exception 'The owner account cannot be changed by anyone else' using errcode='42501';
  end if;
  if new.id is distinct from old.id
     or new.email is distinct from old.email
     or new.username is distinct from old.username
     or new.teacher_slug is distinct from old.teacher_slug
     or new.telegram_id is distinct from old.telegram_id
     or new.telegram_username is distinct from old.telegram_username
     or new.must_change_password is distinct from old.must_change_password
     or new.must_change_set_at is distinct from old.must_change_set_at
     or new.created_at is distinct from old.created_at then
    raise exception 'This profile field cannot be changed directly' using errcode='42501';
  end if;
  if caller in ('admin','owner') then
    if new.role is distinct from old.role
       and (new.role in ('admin','owner') or old.role in ('admin','owner'))
       and caller <> 'owner' then
      raise exception 'Only the owner can grant or remove admin/owner' using errcode='42501';
    end if;
    if new.role = 'owner' and old.role <> 'owner' then
      raise exception 'Nobody can be promoted to owner' using errcode='42501';
    end if;
    return new;
  end if;
  if auth.uid() <> old.id then
    raise exception 'You can only update your own profile' using errcode='42501';
  end if;
  if new.role is distinct from old.role
     or new.is_disabled is distinct from old.is_disabled then
    raise exception 'Only staff can change role or disabled state' using errcode='42501';
  end if;
  return new;
end $$;

-- Clear must_change_password only after the auth password actually
-- changed since the flag was set (frontend calls this after updateUser).
create or replace function public.complete_password_change()
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare v_set timestamptz; v_auth_updated timestamptz;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select must_change_set_at into v_set from public.profiles where id = auth.uid();
  select updated_at into v_auth_updated from auth.users where id = auth.uid();
  if v_set is not null and (v_auth_updated is null or v_auth_updated <= v_set) then
    raise exception 'Change your password first' using errcode='42501';
  end if;
  perform set_config('abqi.password_change','1',true);
  update public.profiles set must_change_password=false, must_change_set_at=null
   where id = auth.uid();
  return true;
end $$;
revoke all on function public.complete_password_change() from public, anon;
grant execute on function public.complete_password_change() to authenticated;

-- ---------- 3. teacher PII: no public profile rows ----------
drop policy if exists "profiles: anyone can read teacher profiles" on public.profiles;
create or replace view public.public_teacher_profiles
  with (security_invoker = false) as
  select p.id, p.name, p.role, p.teacher_slug, p.avatar_url
  from public.profiles p
  where p.role='teacher' and coalesce(p.is_disabled,false)=false
    and exists (select 1 from public.teachers t
                where t.user_id=p.id and t.verified);
revoke all on public.public_teacher_profiles from public;
grant select on public.public_teacher_profiles to anon, authenticated;
revoke all on public.profiles from anon;
grant select (id,name,role,teacher_slug,avatar_url) on public.profiles to anon;

-- Teachers directory: verified only publicly; self/staff see own/all.
drop policy if exists "teachers: anyone can read the directory" on public.teachers;
create policy "teachers: public reads verified only" on public.teachers
  for select using (verified or auth.uid()=user_id or public.is_staff());
drop policy if exists "teachers: owner can insert own directory row" on public.teachers;
create policy "teachers: teacher inserts own row" on public.teachers
  for insert with check (auth.uid()=user_id and id=auth.uid()::text
                         and public.caller_role()='teacher');
drop policy if exists "teachers: owner can update own directory row" on public.teachers;
create policy "teachers: teacher updates own row" on public.teachers
  for update using (auth.uid()=user_id and public.caller_role()='teacher')
  with check (auth.uid()=user_id and public.caller_role()='teacher');
drop policy if exists "teachers: owner can delete own directory row" on public.teachers;
create policy "teachers: teacher deletes own row" on public.teachers
  for delete using (auth.uid()=user_id and public.caller_role()='teacher');
-- staff insert (admin-created listing is service-role, but allow staff too)
drop policy if exists "teachers: staff can insert" on public.teachers;
create policy "teachers: staff can insert" on public.teachers
  for insert with check (public.is_staff());

-- Verified teacher material edit by non-staff unverifies.
create or replace function public.guard_teacher_verification()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or auth.role()='service_role' or public.is_staff() then
    return new;
  end if;
  if tg_op='INSERT' then
    if coalesce(new.verified,false) then
      raise exception 'Only admin/owner can verify a teacher.' using errcode='42501';
    end if;
    new.rating := 0; new.reviews := 0;
    return new;
  end if;
  if new.id is distinct from old.id or new.user_id is distinct from old.user_id then
    raise exception 'Teacher listing owner cannot be changed.' using errcode='42501';
  end if;
  if new.verified is distinct from old.verified then
    raise exception 'Only admin/owner can verify a teacher.' using errcode='42501';
  end if;
  if (new.rating is distinct from old.rating or new.reviews is distinct from old.reviews)
     and pg_trigger_depth() <= 1 then
    raise exception 'Teacher rating comes from real reviews only.' using errcode='42501';
  end if;
  if old.verified and (
       new.name is distinct from old.name or new.subjects is distinct from old.subjects
    or new.grades is distinct from old.grades or new.price_etb is distinct from old.price_etb
    or new.qualifications is distinct from old.qualifications
    or new.certifications is distinct from old.certifications
    or new.experience_years is distinct from old.experience_years
    or new.headline is distinct from old.headline or new.bio is distinct from old.bio
    or new.languages is distinct from old.languages
    or new.cv_url is distinct from old.cv_url
    or new.intro_video_url is distinct from old.intro_video_url) then
    new.verified := false;
  end if;
  return new;
end $$;

-- ---------- 4. reviews tautology ----------
drop policy if exists "reviews: reviewer can insert for their own completed booking" on public.reviews;
create policy "reviews: reviewer can insert for their own completed booking" on public.reviews
  for insert with check (auth.uid()=reviewer_id and reviewer_id <> teacher_id and exists (
    select 1 from public.bookings b where b.id=reviews.booking_id
      and b.parent_id=auth.uid() and b.status='completed'
      and b.teacher_id=reviews.teacher_id));
drop policy if exists "reviews: reviewer can update own review" on public.reviews;
create policy "reviews: reviewer can update own review" on public.reviews
  for update using (auth.uid()=reviewer_id)
  with check (auth.uid()=reviewer_id and reviewer_id <> teacher_id and exists (
    select 1 from public.bookings b where b.id=reviews.booking_id
      and b.parent_id=auth.uid() and b.status='completed'
      and b.teacher_id=reviews.teacher_id));
drop policy if exists "review_replies: teacher can reply to their own review" on public.review_replies;
create policy "review_replies: teacher can reply to their own review" on public.review_replies
  for insert with check (auth.uid()=teacher_id and public.caller_role()='teacher' and exists (
    select 1 from public.reviews r where r.id=review_replies.review_id
      and r.teacher_id=review_replies.teacher_id));
drop policy if exists "review_replies: teacher can edit own reply" on public.review_replies;
create policy "review_replies: teacher can edit own reply" on public.review_replies
  for update using (auth.uid()=teacher_id)
  with check (auth.uid()=teacher_id and exists (
    select 1 from public.reviews r where r.id=review_replies.review_id
      and r.teacher_id=review_replies.teacher_id));

-- ---------- 5. live rooms / checkin role checks ----------
drop policy if exists "live_rooms: create own room" on public.live_rooms;
create policy "live_rooms: create own room" on public.live_rooms
  for insert with check (
    (kind='broadcast' and host_id=auth.uid()
       and public.caller_role() in ('teacher','admin','owner'))
    or (kind='lesson' and exists (
      select 1 from public.bookings b where b.id=live_rooms.booking_id
        and b.teacher_id=live_rooms.host_id
        and b.status in ('confirmed','completed')
        and (b.teacher_id=auth.uid() or b.parent_id=auth.uid()))));
drop policy if exists "checkin_sessions: teacher manages own sessions" on public.checkin_sessions;
create policy "checkin_sessions: teacher manages own sessions" on public.checkin_sessions
  for all using (auth.uid()=teacher_id and public.caller_role() in ('teacher','admin','owner'))
  with check (auth.uid()=teacher_id and public.caller_role() in ('teacher','admin','owner'));

-- ---------- 2+7. bookings ----------
drop policy if exists "bookings: parent manages own" on public.bookings;
create policy "bookings: parent reads own" on public.bookings
  for select using (auth.uid()=parent_id and public.caller_role() is not null);
create policy "bookings: parent inserts own" on public.bookings
  for insert with check (auth.uid()=parent_id
    and public.caller_role() in ('learner','parent'));
create policy "bookings: parent updates own" on public.bookings
  for update using (auth.uid()=parent_id and public.caller_role() is not null)
  with check (auth.uid()=parent_id);
create policy "bookings: parent deletes early only" on public.bookings
  for delete using (auth.uid()=parent_id
    and status in ('requested','cancelled','declined')
    and payment_status in ('unpaid','rejected'));

create or replace function public.decide_payment(
  p_booking_id uuid, p_approve boolean, p_reason text default null)
returns public.bookings language plpgsql security definer set search_path to 'public' as $$
declare v_row public.bookings;
begin
  if auth.uid() is null or not public.is_staff() then
    raise exception 'Only admin/owner can approve or reject payments.';
  end if;
  if not p_approve and (p_reason is null or length(trim(p_reason)) < 3) then
    raise exception 'Give a reason when rejecting a payment.';
  end if;
  select * into v_row from public.bookings where id=p_booking_id for update;
  if not found then raise exception 'Booking not found.'; end if;
  if auth.uid() in (v_row.parent_id, v_row.teacher_id) then
    raise exception 'You cannot decide payment for your own booking.';
  end if;
  if v_row.status <> 'awaiting_verification' or v_row.payment_status <> 'pending' then
    raise exception 'This payment is not pending verification.';
  end if;
  perform set_config('abqi.payment_decision','1',true);
  update public.bookings set
    status = case when p_approve then 'confirmed' else 'accepted' end,
    payment_status = case when p_approve then 'approved' else 'rejected' end,
    payment_decided_at = now(), payment_decided_by = auth.uid(),
    payment_reject_reason = case when p_approve then null else trim(p_reason) end,
    reject_reason = case when p_approve then null else trim(p_reason) end,
    updated_at = now()
  where id=p_booking_id returning * into v_row;
  insert into public.admin_audit_log (actor_id, action, target_id, detail)
  values (auth.uid(), case when p_approve then 'payment_approved' else 'payment_rejected' end,
    p_booking_id, jsonb_build_object('reference',v_row.payment_reference,
      'method',v_row.payment_method,'amount_etb',v_row.price_etb,
      'child_name',v_row.child_name,'teacher_name',v_row.teacher_name,
      'reason', case when p_approve then null else trim(p_reason) end));
  return v_row;
end $$;

create or replace function public.guard_booking_payment()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_staff boolean := public.is_staff();
  v_decision boolean := coalesce(current_setting('abqi.payment_decision',true),'')='1';
  v_child_name text; v_teacher_name text; v_teacher_price int;
begin
  if tg_op='INSERT' then
    if v_uid is not null and auth.role() <> 'service_role' then
      if new.status <> 'requested' or new.payment_status <> 'unpaid'
         or new.payment_decided_by is not null or new.payment_decided_at is not null
         or new.payment_reference is not null or new.payment_method is not null
         or coalesce(new.rated,0) <> 0 or new.rated_at is not null
         or new.attended is not null or coalesce(new.dispute_opened,false)
         or nullif(trim(coalesce(new.homework,'')),'') is not null
         or nullif(trim(coalesce(new.notes,'')),'') is not null then
        raise exception 'New bookings start requested/unpaid with no rating or attendance.';
      end if;
      if new.teacher_id is null or new.teacher_id = new.parent_id then
        raise exception 'Choose a teacher other than yourself.';
      end if;
      select name into v_child_name from public.children
       where id=new.child_id and parent_id=new.parent_id;
      if v_child_name is null then
        raise exception 'Child must belong to the booking parent/student.';
      end if;
      select t.name, t.price_etb into v_teacher_name, v_teacher_price
        from public.teachers t join public.profiles p on p.id=t.user_id
       where t.user_id=new.teacher_id and t.verified
         and p.role='teacher' and coalesce(p.is_disabled,false)=false;
      if v_teacher_name is null then
        raise exception 'Teacher must be a verified teacher.';
      end if;
      if new.price_etb is null or new.price_etb <= 0 or new.price_etb > 100000
         or (v_teacher_price > 0 and new.price_etb <> v_teacher_price) then
        raise exception 'Booking price must match the teacher price.';
      end if;
      new.child_name := v_child_name;
      new.teacher_name := v_teacher_name;
    end if;
    return new;
  end if;

  -- UPDATE: rated cache only from reviews trigger
  if (new.rated is distinct from old.rated or new.rated_at is distinct from old.rated_at)
     and pg_trigger_depth() <= 1 and auth.role() <> 'service_role' then
    raise exception 'Rating comes from a real review only.';
  end if;
  if (new.payment_status in ('approved','rejected') and new.payment_status is distinct from old.payment_status)
     or (new.status='confirmed' and old.status is distinct from 'confirmed') then
    if not (v_staff and v_decision) then
      raise exception 'Payment approval is manual: only admin/owner can approve or reject in /admin/payments.';
    end if;
    if v_uid in (old.parent_id, old.teacher_id) then
      raise exception 'You cannot decide payment for your own booking.';
    end if;
  end if;
  if auth.role() = 'service_role' or v_uid is null then return new; end if;

  -- Nobody (staff included) edits price/reference/parties directly.
  if not v_decision and (
       new.price_etb is distinct from old.price_etb
    or new.parent_id is distinct from old.parent_id
    or new.teacher_id is distinct from old.teacher_id
    or new.child_id is distinct from old.child_id
    or new.child_name is distinct from old.child_name
    or new.teacher_name is distinct from old.teacher_name) then
    raise exception 'Price and booking parties cannot be edited directly.';
  end if;
  if v_staff and not v_decision and (
       new.payment_reference is distinct from old.payment_reference
    or new.payment_method is distinct from old.payment_method
    or new.payment_submitted_at is distinct from old.payment_submitted_at
    or new.payment_decided_by is distinct from old.payment_decided_by
    or new.payment_decided_at is distinct from old.payment_decided_at
    or new.payment_reject_reason is distinct from old.payment_reject_reason) then
    raise exception 'Payment reference/decision cannot be edited directly; use manual approval.';
  end if;
  -- attended/notes/homework/class_link: booking teacher, confirmed/completed
  if new.attended is distinct from old.attended
     or new.notes is distinct from old.notes
     or new.homework is distinct from old.homework
     or new.class_link is distinct from old.class_link then
    if not (v_uid = old.teacher_id and old.status in ('confirmed','completed')) then
      raise exception 'Only the booking teacher can set attendance, notes, homework or class link after confirmation.';
    end if;
  end if;
  if new.dispute_opened is distinct from old.dispute_opened then
    if not (v_uid=old.parent_id and old.dispute_opened=false and new.dispute_opened=true) then
      raise exception 'Only the parent/student can open a dispute.';
    end if;
  end if;
  if v_staff then return new; end if;

  if new.payment_decided_by is distinct from old.payment_decided_by
     or new.payment_decided_at is distinct from old.payment_decided_at
     or new.payment_reject_reason is distinct from old.payment_reject_reason then
    raise exception 'Only admin/owner can change payment decision.';
  end if;
  if new.status is distinct from old.status then
    if not (
      (old.status='requested' and new.status in ('accepted','declined') and v_uid=old.teacher_id)
      or (old.status in ('requested','accepted','awaiting_verification') and new.status='cancelled' and v_uid=old.parent_id)
      or (old.status='accepted' and new.status='awaiting_verification' and v_uid=old.parent_id)
      or (old.status='confirmed' and new.status='completed' and v_uid=old.teacher_id and old.payment_status='approved')
    ) then
      raise exception 'This booking status change is not allowed. Payment confirmation is manual by admin/owner only.';
    end if;
  end if;
  if new.payment_status is distinct from old.payment_status then
    if not (old.status='accepted' and new.status='awaiting_verification'
            and new.payment_status='pending' and v_uid=old.parent_id) then
      raise exception 'Only admin/owner can change payment status; submitting a reference sets it to pending.';
    end if;
  end if;
  if old.status='accepted' and new.status='awaiting_verification' then
    if new.payment_reference is null or length(trim(new.payment_reference)) < 4 then
      raise exception 'Enter the transaction reference from your Telebirr/CBE confirmation.';
    end if;
    new.payment_reference := trim(new.payment_reference);
    new.payment_status := 'pending';
    new.payment_submitted_at := now();
    new.payment_decided_at := null; new.payment_decided_by := null;
    new.payment_reject_reason := null; new.reject_reason := null;
  elsif new.payment_reference is distinct from old.payment_reference
     or new.payment_method is distinct from old.payment_method
     or new.payment_submitted_at is distinct from old.payment_submitted_at then
    raise exception 'Payment reference can only be submitted on an accepted booking awaiting payment.';
  end if;
  return new;
end $$;

-- ---------- grants: TRUNCATE bypasses RLS, remove dangerous defaults ----------
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke insert, update, delete on public.admin_audit_log, public.funnel_daily from anon, authenticated;
revoke all on public.admin_audit_log, public.funnel_daily from anon;
revoke insert, delete on public.profiles from authenticated;
revoke all on public.children, public.bookings, public.notifications,
  public.attendance_checkins, public.checkin_sessions from anon;

commit;
