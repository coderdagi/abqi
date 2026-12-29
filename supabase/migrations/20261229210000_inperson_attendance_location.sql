-- In-person attendance + opt-in location sharing.
-- Teacher generates a QR + 6-digit code per confirmed in-person booking.
-- Student/parent scans or enters the code -> attendance PENDING with time.
-- Teacher confirms/rejects. Parent sees the result. Admin sees the list.
-- Exact meeting address lives on the booking (participants/staff via RLS),
-- never on the public teacher directory, and is cleared if not confirmed.
-- Live location is opt-in, participant-only, expires (max 2h), no history:
-- one row per booking+sharer, coordinates cleared on stop.

alter table public.bookings add column if not exists meeting_address text;
alter table public.checkin_sessions add column if not exists booking_id uuid references public.bookings(id) on delete cascade;
alter table public.checkin_sessions add column if not exists code_hash text;
alter table public.checkin_sessions add column if not exists expires_at timestamptz;
alter table public.attendance_checkins add column if not exists booking_id uuid references public.bookings(id) on delete cascade;
alter table public.attendance_checkins add column if not exists status text not null default 'pending'
  check (status in ('pending','confirmed','rejected'));
alter table public.attendance_checkins add column if not exists confirmed_by uuid;
alter table public.attendance_checkins add column if not exists confirmed_at timestamptz;
create unique index if not exists attendance_checkins_session_student_uidx
  on public.attendance_checkins(session_id, student_id);
create index if not exists checkin_sessions_booking_idx on public.checkin_sessions(booking_id);
create index if not exists attendance_checkins_booking_idx on public.attendance_checkins(booking_id);

create table if not exists public.location_shares (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  sharer_id uuid not null,
  latitude double precision,
  longitude double precision,
  accuracy_m double precision,
  expires_at timestamptz not null,
  stopped_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (booking_id, sharer_id)
);
alter table public.location_shares enable row level security;
revoke all on public.location_shares from anon;
grant select on public.location_shares to authenticated;
drop policy if exists "location_shares: participants read live share" on public.location_shares;
create policy "location_shares: participants read live share" on public.location_shares
  for select using (
    stopped_at is null and expires_at > now()
    and exists (select 1 from public.bookings b where b.id = booking_id
      and b.format = 'In person' and b.status in ('confirmed','completed')
      and auth.uid() in (b.parent_id, b.teacher_id))
  );
-- No direct insert/update/delete policies: writes only via RPCs below.

-- Meeting address guard: only booking teacher/staff, only while confirmed.
create or replace function public.guard_meeting_address()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null and auth.role() <> 'service_role' then
      new.meeting_address := null;
    end if;
    return new;
  end if;
  if new.status not in ('confirmed','completed') then
    new.meeting_address := null;
    return new;
  end if;
  if new.meeting_address is distinct from old.meeting_address
     and auth.uid() is not null and auth.role() <> 'service_role'
     and not (auth.uid() = old.teacher_id or public.is_staff()) then
    raise exception 'Only the teacher can set the meeting address.';
  end if;
  return new;
end $$;
drop trigger if exists guard_meeting_address on public.bookings;
create trigger guard_meeting_address before insert or update on public.bookings
  for each row execute function public.guard_meeting_address();

-- Tighten session reads: teacher, staff, or the booking's student/parent.
-- (Code is stored hashed, so reading the row never reveals the code.)
drop policy if exists "checkin_sessions: signed-in users can read a session" on public.checkin_sessions;
drop policy if exists "checkin_sessions: participants read session" on public.checkin_sessions;
create policy "checkin_sessions: participants read session" on public.checkin_sessions
  for select using (
    auth.uid() = teacher_id or public.is_staff()
    or exists (select 1 from public.bookings b where b.id = booking_id
      and auth.uid() in (b.parent_id, b.teacher_id))
  );
drop policy if exists "attendance_checkins: parent reads booking checkins" on public.attendance_checkins;
create policy "attendance_checkins: parent reads booking checkins" on public.attendance_checkins
  for select using (
    public.is_staff()
    or exists (select 1 from public.bookings b where b.id = booking_id
      and auth.uid() in (b.parent_id, b.teacher_id))
  );
-- Direct check-in inserts only for legacy generic sessions; booking
-- attendance must go through the code-checking RPC.
drop policy if exists "attendance_checkins: student checks self in" on public.attendance_checkins;
create policy "attendance_checkins: student checks self in" on public.attendance_checkins
  for insert with check (
    auth.uid() = student_id and booking_id is null
    and exists (select 1 from public.checkin_sessions s
      where s.id = session_id and s.is_open and s.booking_id is null)
  );

create or replace function public.create_lesson_checkin(p_booking_id uuid)
returns table (session_id uuid, code text, expires_at timestamptz)
language plpgsql security definer set search_path to 'public' as $$
declare v_b public.bookings; v_code text; v_id uuid; v_exp timestamptz := now() + interval '3 hours';
begin
  select * into v_b from public.bookings where id = p_booking_id;
  if not found then raise exception 'Booking not found.'; end if;
  if not (auth.uid() = v_b.teacher_id or public.is_staff()) then
    raise exception 'Only the lesson teacher can open check-in.';
  end if;
  if v_b.format <> 'In person' or v_b.status <> 'confirmed' then
    raise exception 'Check-in is for confirmed in-person lessons.';
  end if;
  v_code := lpad((floor(random() * 1000000))::int::text, 6, '0');
  select id into v_id from public.checkin_sessions
   where booking_id = p_booking_id and is_open order by created_at desc limit 1;
  if v_id is null then
    insert into public.checkin_sessions (teacher_id, title, session_date, booking_id, code_hash, expires_at)
    values (v_b.teacher_id, v_b.subject || ' with ' || v_b.child_name, v_b.booking_date,
            p_booking_id, encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), v_exp)
    returning id into v_id;
  else
    -- Rotating the code invalidates any old QR/photo of it.
    update public.checkin_sessions
       set code_hash = encode(sha256(convert_to(v_code, 'UTF8')), 'hex'),
           expires_at = v_exp, is_open = true
     where id = v_id;
  end if;
  return query select v_id, v_code, v_exp;
end $$;

create or replace function public.check_in_with_code(p_code text, p_session_id uuid default null)
returns public.attendance_checkins
language plpgsql security definer set search_path to 'public' as $$
declare v_s public.checkin_sessions; v_b public.bookings; v_row public.attendance_checkins;
begin
  if auth.uid() is null or public.caller_role() is null then
    raise exception 'Sign in to check in.';
  end if;
  select s.* into v_s from public.checkin_sessions s
    join public.bookings b on b.id = s.booking_id
   where s.is_open and s.booking_id is not null
     and (s.expires_at is null or s.expires_at > now())
     and (p_session_id is null or s.id = p_session_id)
     and s.code_hash = encode(sha256(convert_to(trim(p_code), 'UTF8')), 'hex')
     and b.parent_id = auth.uid() and b.status = 'confirmed' and b.format = 'In person'
   order by s.created_at desc limit 1;
  if not found then
    raise exception 'Code not found. Check the 6-digit code with your teacher.';
  end if;
  select * into v_b from public.bookings where id = v_s.booking_id;
  insert into public.attendance_checkins (session_id, student_id, booking_id, status)
  values (v_s.id, auth.uid(), v_s.booking_id, 'pending')
  on conflict (session_id, student_id) do update
    set status = case when public.attendance_checkins.status = 'rejected'
                      then 'pending' else public.attendance_checkins.status end,
        checked_in_at = case when public.attendance_checkins.status = 'rejected'
                      then now() else public.attendance_checkins.checked_in_at end
  returning * into v_row;
  perform public.notify_user(v_b.teacher_id, 'lesson',
    'Check-in waiting for you',
    v_b.child_name || ' checked in for ' || v_b.subject || '. Please confirm attendance.',
    '/attendance', v_b.id);
  return v_row;
end $$;

create or replace function public.confirm_attendance(p_checkin_id uuid, p_confirm boolean)
returns public.attendance_checkins
language plpgsql security definer set search_path to 'public' as $$
declare v_row public.attendance_checkins; v_b public.bookings;
begin
  select * into v_row from public.attendance_checkins where id = p_checkin_id for update;
  if not found then raise exception 'Check-in not found.'; end if;
  select * into v_b from public.bookings where id = v_row.booking_id;
  if not (public.is_staff() or auth.uid() = v_b.teacher_id
          or exists (select 1 from public.checkin_sessions s
                      where s.id = v_row.session_id and s.teacher_id = auth.uid())) then
    raise exception 'Only the lesson teacher can confirm attendance.';
  end if;
  update public.attendance_checkins
     set status = case when p_confirm then 'confirmed' else 'rejected' end,
         confirmed_by = auth.uid(), confirmed_at = now()
   where id = p_checkin_id returning * into v_row;
  if v_row.booking_id is not null then
    update public.bookings set attended = p_confirm where id = v_row.booking_id;
    perform public.notify_user(v_b.parent_id, 'lesson',
      case when p_confirm then 'Attendance confirmed' else 'Attendance not confirmed' end,
      v_b.child_name || ' — ' || v_b.subject || ' attendance was '
        || case when p_confirm then 'confirmed by the teacher.' else 'not confirmed. Please talk to the teacher.' end,
      '/attendance', v_b.id);
  end if;
  return v_row;
end $$;

create or replace function public.list_attendance()
returns table (checkin_id uuid, booking_id uuid, subject text, child_name text,
  teacher_name text, booking_date date, checked_in_at timestamptz,
  status text, confirmed_at timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select a.id, a.booking_id, b.subject, b.child_name, b.teacher_name,
         b.booking_date, a.checked_in_at, a.status, a.confirmed_at
    from public.attendance_checkins a
    join public.bookings b on b.id = a.booking_id
   where public.is_staff() or auth.uid() in (b.parent_id, b.teacher_id)
   order by a.checked_in_at desc limit 200;
$$;

create or replace function public.set_meeting_address(p_booking_id uuid, p_address text)
returns public.bookings language plpgsql security definer set search_path to 'public' as $$
declare v_row public.bookings;
begin
  select * into v_row from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'Booking not found.'; end if;
  if not (auth.uid() = v_row.teacher_id or public.is_staff()) then
    raise exception 'Only the teacher can set the meeting address.';
  end if;
  if v_row.format <> 'In person' or v_row.status not in ('confirmed','completed') then
    raise exception 'Meeting address is shown only after an in-person booking is confirmed.';
  end if;
  update public.bookings
     set meeting_address = nullif(trim(coalesce(p_address, '')), '')
   where id = p_booking_id returning * into v_row;
  return v_row;
end $$;

create or replace function public.share_location(
  p_booking_id uuid, p_lat double precision, p_lng double precision,
  p_accuracy double precision default null, p_minutes int default 60)
returns public.location_shares language plpgsql security definer set search_path to 'public' as $$
declare v_b public.bookings; v_row public.location_shares;
begin
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Invalid location.';
  end if;
  select * into v_b from public.bookings where id = p_booking_id;
  if not found or v_b.format <> 'In person' or v_b.status <> 'confirmed'
     or auth.uid() not in (v_b.parent_id, v_b.teacher_id) then
    raise exception 'Location sharing is only for the people in a confirmed in-person lesson.';
  end if;
  insert into public.location_shares (booking_id, sharer_id, latitude, longitude, accuracy_m, expires_at, stopped_at, updated_at)
  values (p_booking_id, auth.uid(), p_lat, p_lng, p_accuracy,
          now() + make_interval(mins => least(greatest(coalesce(p_minutes, 60), 5), 120)), null, now())
  on conflict (booking_id, sharer_id) do update
    set latitude = excluded.latitude, longitude = excluded.longitude,
        accuracy_m = excluded.accuracy_m, expires_at = excluded.expires_at,
        stopped_at = null, updated_at = now()
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.stop_location_share(p_booking_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  update public.location_shares
     set latitude = null, longitude = null, accuracy_m = null,
         stopped_at = now(), expires_at = now(), updated_at = now()
   where booking_id = p_booking_id and sharer_id = auth.uid();
end $$;

revoke all on function public.create_lesson_checkin(uuid) from anon;
revoke all on function public.check_in_with_code(text, uuid) from anon;
revoke all on function public.confirm_attendance(uuid, boolean) from anon;
revoke all on function public.list_attendance() from anon;
revoke all on function public.set_meeting_address(uuid, text) from anon;
revoke all on function public.share_location(uuid, double precision, double precision, double precision, int) from anon;
revoke all on function public.stop_location_share(uuid) from anon;
grant execute on function public.create_lesson_checkin(uuid) to authenticated;
grant execute on function public.check_in_with_code(text, uuid) to authenticated;
grant execute on function public.confirm_attendance(uuid, boolean) to authenticated;
grant execute on function public.list_attendance() to authenticated;
grant execute on function public.set_meeting_address(uuid, text) to authenticated;
grant execute on function public.share_location(uuid, double precision, double precision, double precision, int) to authenticated;
grant execute on function public.stop_location_share(uuid) to authenticated;
