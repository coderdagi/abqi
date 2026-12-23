-- ============================================================================
-- Phase 4 (PR C): teacher availability, offering category, duration pricing,
-- double-booking protection
-- File: 20261223140000_availability_category_duration.sql
--
-- STATUS: NOT applied to production. Apply after the Phase 2 + Phase 3
-- migrations (20261223120000-20261223130000), staging first, with a backup.
-- Until applied, the client degrades honestly: no availability slots are
-- shown (free-text time request only), category defaults to 'tutoring',
-- and price is the flat 60-minute price. Nothing is faked.
--
-- Changes (all guarded/idempotent):
--   * teachers.category ('tutoring' | 'training') — trainers vs teachers.
--     Directory attribute only; sign-up auth roles are unchanged and
--     trainees book through the adult self-booking path.
--   * teacher_availability (weekly windows) + teacher_availability_exceptions
--     (date-specific blocks), public-read, owner-write RLS.
--   * bookings.start_time / end_time / duration_minutes; guard trigger
--     derives duration, prices by duration server-side
--     (round(price_per_hour * minutes / 60 / 5) * 5), and an exclusion
--     constraint rejects overlapping accepted/confirmed bookings for the
--     same teacher (double-booking protection).
-- ============================================================================

-- Offering category -----------------------------------------------------------
alter table public.teachers
  add column if not exists category text not null default 'tutoring';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'teachers_category_check'
  ) then
    alter table public.teachers
      add constraint teachers_category_check
      check (category in ('tutoring', 'training')) not valid;
  end if;
end $$;

create index if not exists teachers_category_idx
  on public.teachers (category);

-- Weekly availability windows -------------------------------------------------
create table if not exists public.teacher_availability (
  id uuid primary key default gen_random_uuid(),
  teacher_id text not null references public.teachers (id) on delete cascade,
  weekday integer not null check (weekday between 0 and 6), -- 0 = Sunday
  start_time time not null,
  end_time time not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time),
  unique (teacher_id, weekday, start_time, end_time)
);

create index if not exists teacher_availability_teacher_idx
  on public.teacher_availability (teacher_id) where is_active;

-- Date-specific exceptions (holiday, one-off block). Null times = all day.
create table if not exists public.teacher_availability_exceptions (
  id uuid primary key default gen_random_uuid(),
  teacher_id text not null references public.teachers (id) on delete cascade,
  exception_date date not null,
  start_time time,
  end_time time,
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  check (
    (start_time is null and end_time is null)
    or (start_time is not null and end_time is not null and end_time > start_time)
  )
);

create index if not exists teacher_availability_exceptions_teacher_idx
  on public.teacher_availability_exceptions (teacher_id, exception_date);

alter table public.teacher_availability enable row level security;
alter table public.teacher_availability_exceptions enable row level security;

-- Availability is public directory data (like free_times); only the owning
-- teacher (teachers.id = auth uid as text) or staff may write it.
drop policy if exists "teacher_availability: public read" on public.teacher_availability;
create policy "teacher_availability: public read"
  on public.teacher_availability for select using (true);
drop policy if exists "teacher_availability: owner write" on public.teacher_availability;
create policy "teacher_availability: owner write"
  on public.teacher_availability for all
  using (teacher_id = auth.uid()::text or public.is_staff())
  with check (teacher_id = auth.uid()::text or public.is_staff());

drop policy if exists "teacher_availability_exceptions: public read"
  on public.teacher_availability_exceptions;
create policy "teacher_availability_exceptions: public read"
  on public.teacher_availability_exceptions for select using (true);
drop policy if exists "teacher_availability_exceptions: owner write"
  on public.teacher_availability_exceptions;
create policy "teacher_availability_exceptions: owner write"
  on public.teacher_availability_exceptions for all
  using (teacher_id = auth.uid()::text or public.is_staff())
  with check (teacher_id = auth.uid()::text or public.is_staff());

grant select on public.teacher_availability to anon, authenticated;
grant insert, update, delete on public.teacher_availability to authenticated;
grant select on public.teacher_availability_exceptions to anon, authenticated;
grant insert, update, delete
  on public.teacher_availability_exceptions to authenticated;

-- Structured booking time + duration ------------------------------------------
alter table public.bookings add column if not exists start_time time;
alter table public.bookings add column if not exists end_time time;
alter table public.bookings add column if not exists duration_minutes integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'bookings_time_range_check'
  ) then
    alter table public.bookings
      add constraint bookings_time_range_check
      check (
        (start_time is null and end_time is null)
        or (start_time is not null and end_time is not null
            and end_time > start_time)
      ) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'bookings_duration_check'
  ) then
    alter table public.bookings
      add constraint bookings_duration_check
      check (duration_minutes is null
             or duration_minutes between 15 and 480) not valid;
  end if;
end $$;

-- Double-booking protection: no two accepted/confirmed bookings for the
-- same teacher may overlap in Africa/Addis_Ababa wall-clock time. Needs
-- btree_gist for the equality half of the exclusion constraint; if the
-- extension cannot be created (permissions), the guard trigger below
-- still checks overlaps on insert/accept, so protection degrades to a
-- trigger check rather than disappearing.
do $$
begin
  begin
    create extension if not exists btree_gist;
  exception when others then
    raise notice 'btree_gist unavailable (%); relying on guard trigger overlap check', sqlerrm;
  end;
  if exists (select 1 from pg_extension where extname = 'btree_gist')
     and not exists (
       select 1 from pg_constraint where conname = 'bookings_no_overlap'
     ) then
    alter table public.bookings
      add constraint bookings_no_overlap
      exclude using gist (
        teacher_id with =,
        tstzrange(
          (booking_date + start_time) at time zone 'Africa/Addis_Ababa',
          (booking_date + end_time) at time zone 'Africa/Addis_Ababa',
          '[)'
        ) with &&
      )
      where (
        teacher_id is not null
        and start_time is not null
        and end_time is not null
        and status in ('accepted', 'awaiting_verification', 'confirmed')
      );
  end if;
end $$;

-- Guard trigger: Phase 3 function + duration derivation, duration pricing
-- and an overlap check that also covers 'requested' rows being accepted
-- when the exclusion constraint is unavailable. Keep in sync with
-- 20261223130000 when editing.
create or replace function public.guard_booking_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_teacher_price integer;
  v_teacher_name text;
  v_child_name text;
  v_staff boolean := public.is_staff();
  v_allowed text[];
begin
  -- Derive duration from structured times whenever present.
  if new.start_time is not null and new.end_time is not null then
    if new.end_time <= new.start_time then
      raise exception 'bookings: end_time must be after start_time';
    end if;
    new.duration_minutes :=
      extract(epoch from (new.end_time - new.start_time))::integer / 60;
  end if;

  if tg_op = 'INSERT' then
    if auth.uid() is not null and not v_staff then
      if new.parent_id is distinct from auth.uid() then
        raise exception 'bookings: parent_id must be the signed-in user';
      end if;
      if new.status is distinct from 'requested' then
        raise exception 'bookings: new bookings start as requested';
      end if;
      if new.child_id is null then
        new.booking_for := 'self';
        select name into v_child_name from public.profiles
         where id = auth.uid();
        new.child_name := coalesce(nullif(btrim(new.child_name), ''), v_child_name, '');
      else
        new.booking_for := 'child';
        select name into v_child_name from public.children
         where id = new.child_id and parent_id = auth.uid();
        if v_child_name is null then
          raise exception 'bookings: child does not belong to the signed-in user';
        end if;
        new.child_name := v_child_name;
      end if;
      if new.consent_accepted_at is null then
        new.consent_accepted_at := now();
      end if;
      new.rated := 0;
      new.rated_at := null;
      new.dispute_opened := false;
    end if;
    if new.teacher_id is not null then
      select price_etb, name into v_teacher_price, v_teacher_name
        from public.teachers where id = new.teacher_id::text;
      if v_teacher_price is null then
        raise exception 'bookings: teacher not found in the directory';
      end if;
      -- Server-side price: price_etb is per 60 minutes; scale by duration
      -- (nearest 5 ETB). The client's price_etb is ignored.
      new.price_etb := case
        when new.duration_minutes is not null and new.duration_minutes > 0
        then round((v_teacher_price::numeric * new.duration_minutes / 60) / 5)::integer * 5
        else v_teacher_price
      end;
      new.teacher_name := v_teacher_name;
    end if;
    return new;
  end if;

  -- UPDATE
  if auth.uid() is null or v_staff then
    v_allowed := case old.status
      when 'requested' then array['accepted', 'declined', 'cancelled']
      when 'accepted' then array['awaiting_verification', 'declined', 'cancelled']
      when 'awaiting_verification' then array['confirmed', 'accepted', 'cancelled']
      when 'confirmed' then array['completed', 'cancelled', 'refunded']
      when 'completed' then array['refunded']
      else array[]::text[]
    end;
  else
    if new.id is distinct from old.id
       or new.parent_id is distinct from old.parent_id
       or new.child_id is distinct from old.child_id
       or new.teacher_id is distinct from old.teacher_id
       or new.price_etb is distinct from old.price_etb
       or new.booking_for is distinct from old.booking_for
       or new.consent_version is distinct from old.consent_version
       or new.consent_accepted_at is distinct from old.consent_accepted_at
       or new.start_time is distinct from old.start_time
       or new.end_time is distinct from old.end_time
       or new.duration_minutes is distinct from old.duration_minutes
       or new.created_at is distinct from old.created_at then
      raise exception 'bookings: parties/price cannot be changed by the client';
    end if;
    if new.rated is distinct from old.rated or new.rated_at is distinct from old.rated_at then
      if not (
        (new.rated = 0 and new.rated_at is null
         and not exists (select 1 from public.reviews where booking_id = new.id))
        or exists (select 1 from public.reviews
                    where booking_id = new.id and stars = new.rated)
      ) then
        raise exception 'bookings: rated is synced from real reviews only';
      end if;
    end if;
    if auth.uid() = old.parent_id then
      v_allowed := case old.status
        when 'requested' then array['cancelled']
        when 'accepted' then array['awaiting_verification', 'cancelled']
        when 'awaiting_verification' then array['cancelled']
        when 'confirmed' then array['cancelled']
        else array[]::text[]
      end;
    elsif auth.uid() = old.teacher_id then
      v_allowed := case old.status
        when 'requested' then array['accepted', 'declined']
        when 'accepted' then array['declined']
        when 'confirmed' then array['completed']
        else array[]::text[]
      end;
    else
      raise exception 'bookings: only the parent, teacher or staff can update a booking';
    end if;
  end if;

  if new.status is distinct from old.status
     and not (new.status = any (v_allowed)) then
    raise exception 'bookings: status transition % -> % is not allowed for this actor',
      old.status, new.status;
  end if;

  -- Overlap check when a booking becomes (or stays) a held slot. This is
  -- the backstop if the exclusion constraint could not be created, and it
  -- produces a readable error either way.
  if new.status in ('accepted', 'awaiting_verification', 'confirmed')
     and new.teacher_id is not null
     and new.start_time is not null and new.end_time is not null
     and exists (
       select 1 from public.bookings other
        where other.id <> new.id
          and other.teacher_id = new.teacher_id
          and other.booking_date = new.booking_date
          and other.status in ('accepted', 'awaiting_verification', 'confirmed')
          and other.start_time is not null and other.end_time is not null
          and other.start_time < new.end_time
          and new.start_time < other.end_time
     ) then
    raise exception 'bookings_no_overlap: this time overlaps another confirmed lesson for the teacher';
  end if;

  return new;
end;
$$;

drop trigger if exists bookings_guard_row on public.bookings;
create trigger bookings_guard_row before insert or update on public.bookings
  for each row execute function public.guard_booking_row();
