-- ============================================================================
-- Abqi Phase 2 (PR A) — core schema + RLS, versioned in-repo.
--
-- STATUS: NOT APPLIED TO PRODUCTION. This file is reviewed code only.
-- Applying it is a deliberate, manual production action — see
-- supabase/README.md for apply order, pre-flight checks, verification
-- queries and rollback notes. Nothing in the frontend assumes this has run:
-- every new surface feature-detects missing tables/buckets and falls back
-- to the honest email/unconfigured states from PR #2.
--
-- WHY: profiles / teachers / bookings / children / checkin_sessions /
-- attendance_checkins and the is_staff() helper exist in production (the
-- client uses them and the 20261222* migrations reference them) but their
-- DDL/RLS was never committed, so production authorization could not be
-- reviewed or reproduced. This migration reconstructs them from client
-- usage (src/lib/supabase.ts, teachers.ts, bookings.ts, children.ts, me.ts)
-- and the existing migrations.
--
-- ASSUMPTIONS / CONFLICTS TO CHECK BEFORE APPLYING (see README):
--   * teachers.id is TEXT holding the teacher's auth uuid as text
--     (recalc_teacher_rating compares id = p_teacher_id::text; the client
--     upserts id = auth.user.id). bookings.teacher_id / reviews.teacher_id
--     are UUIDs referencing profiles(id).
--   * An unknown sign-up trigger may already exist on auth.users. This file
--     adds handle_new_user() with a role whitelist and ON CONFLICT DO
--     NOTHING, so it cannot break sign-up — but if the old trigger runs
--     first and trusts raw_user_meta_data.role, the whitelist is bypassed
--     until that trigger is dropped/replaced. Inspect pg_trigger first.
--   * Unknown permissive RLS policies may already exist under other names.
--     Postgres ORs permissive policies together, so extra policies silently
--     widen access. List pg_policies for these tables and drop anything
--     not named in this file before relying on it.
--   * CHECK/FK constraints are added NOT VALID so existing rows cannot make
--     the migration fail halfway; they still enforce all new/updated rows.
--     Validate them after cleaning any violating rows (README query).
--   * Idempotent/guarded where feasible: CREATE TABLE IF NOT EXISTS,
--     ADD COLUMN IF NOT EXISTS, DROP POLICY IF EXISTS before CREATE.
--     Existing table/column definitions are never silently overwritten.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Tables (inferred columns; see header)
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text not null default '',
  role text not null default 'learner',
  phone text,
  teacher_slug text,
  prefs jsonb not null default '{}'::jsonb,
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists teacher_slug text;
alter table public.profiles add column if not exists prefs jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists onboarding_completed boolean not null default false;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

create table if not exists public.teachers (
  id text primary key,
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  name text not null,
  subjects text[] not null default '{}',
  grades text,
  rating numeric(3, 2) not null default 0,
  reviews integer not null default 0,
  price_etb integer not null default 0,
  area text,
  online boolean not null default false,
  in_person boolean not null default false,
  verified boolean not null default false,
  bio text,
  free_times text[] not null default '{}',
  headline text,
  languages text[] not null default '{}',
  experience_years integer,
  qualifications text,
  certifications text,
  cv_url text,
  intro_video_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.teachers add column if not exists user_id uuid;
alter table public.teachers add column if not exists subjects text[] not null default '{}';
alter table public.teachers add column if not exists grades text;
alter table public.teachers add column if not exists rating numeric(3, 2) not null default 0;
alter table public.teachers add column if not exists reviews integer not null default 0;
alter table public.teachers add column if not exists price_etb integer not null default 0;
alter table public.teachers add column if not exists area text;
alter table public.teachers add column if not exists online boolean not null default false;
alter table public.teachers add column if not exists in_person boolean not null default false;
alter table public.teachers add column if not exists verified boolean not null default false;
alter table public.teachers add column if not exists bio text;
alter table public.teachers add column if not exists free_times text[] not null default '{}';
alter table public.teachers add column if not exists headline text;
alter table public.teachers add column if not exists languages text[] not null default '{}';
alter table public.teachers add column if not exists experience_years integer;
alter table public.teachers add column if not exists qualifications text;
alter table public.teachers add column if not exists certifications text;
alter table public.teachers add column if not exists cv_url text;
alter table public.teachers add column if not exists intro_video_url text;
alter table public.teachers add column if not exists created_at timestamptz not null default now();
alter table public.teachers add column if not exists updated_at timestamptz not null default now();

create table if not exists public.children (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  grade text,
  birth_year integer,
  subjects text[] not null default '{}',
  consent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.children add column if not exists grade text;
alter table public.children add column if not exists birth_year integer;
alter table public.children add column if not exists subjects text[] not null default '{}';
alter table public.children add column if not exists consent text;
alter table public.children add column if not exists created_at timestamptz not null default now();
alter table public.children add column if not exists updated_at timestamptz not null default now();

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles (id) on delete cascade,
  child_id uuid not null references public.children (id),
  child_name text not null,
  teacher_id uuid references public.profiles (id) on delete set null,
  teacher_name text not null,
  subject text not null,
  booking_date date not null,
  booking_time text not null,
  format text not null default 'Online',
  area text,
  price_etb integer not null default 0,
  status text not null default 'requested',
  note text,
  reject_reason text,
  class_link text,
  attended boolean,
  notes text,
  homework text,
  rated integer not null default 0,
  rated_at timestamptz,
  dispute_opened boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.bookings add column if not exists child_name text;
alter table public.bookings add column if not exists teacher_name text;
alter table public.bookings add column if not exists area text;
alter table public.bookings add column if not exists note text;
alter table public.bookings add column if not exists reject_reason text;
alter table public.bookings add column if not exists class_link text;
alter table public.bookings add column if not exists attended boolean;
alter table public.bookings add column if not exists notes text;
alter table public.bookings add column if not exists homework text;
alter table public.bookings add column if not exists rated integer not null default 0;
alter table public.bookings add column if not exists rated_at timestamptz;
alter table public.bookings add column if not exists dispute_opened boolean not null default false;
alter table public.bookings add column if not exists created_at timestamptz not null default now();
alter table public.bookings add column if not exists updated_at timestamptz not null default now();

create table if not exists public.checkin_sessions (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  session_date date not null,
  is_open boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.checkin_sessions add column if not exists is_open boolean not null default true;
alter table public.checkin_sessions add column if not exists created_at timestamptz not null default now();
alter table public.checkin_sessions add column if not exists updated_at timestamptz not null default now();

create table if not exists public.attendance_checkins (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.checkin_sessions (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  checked_in_at timestamptz not null default now(),
  constraint attendance_checkins_session_student_key unique (session_id, student_id)
);

alter table public.attendance_checkins add column if not exists checked_in_at timestamptz not null default now();

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index if not exists profiles_role_idx on public.profiles (role);
-- May fail if duplicate slugs already exist — that is intentional (see
-- README pre-flight query); fix duplicates, then re-run.
create unique index if not exists profiles_teacher_slug_key
  on public.profiles (teacher_slug) where teacher_slug is not null;
create unique index if not exists teachers_user_id_key on public.teachers (user_id);
create index if not exists teachers_verified_rating_idx on public.teachers (verified, rating desc);
create index if not exists children_parent_id_idx on public.children (parent_id);
create index if not exists bookings_parent_id_idx on public.bookings (parent_id);
create index if not exists bookings_teacher_id_idx on public.bookings (teacher_id);
create index if not exists bookings_status_idx on public.bookings (status);
create index if not exists bookings_child_id_idx on public.bookings (child_id);
create index if not exists checkin_sessions_teacher_id_idx on public.checkin_sessions (teacher_id);
create index if not exists attendance_checkins_session_id_idx on public.attendance_checkins (session_id);
create index if not exists attendance_checkins_student_id_idx on public.attendance_checkins (student_id);
create unique index if not exists attendance_checkins_session_student_uidx
  on public.attendance_checkins (session_id, student_id);

-- ---------------------------------------------------------------------------
-- Constraints (NOT VALID: enforce new rows now, validate after cleanup)
-- ---------------------------------------------------------------------------

do $$
declare
  c record;
begin
  for c in
    select * from (values
      ('profiles', 'profiles_role_check',
       'check (role in (''learner'', ''parent'', ''teacher'', ''admin'', ''owner''))'),
      ('teachers', 'teachers_price_nonneg_check', 'check (price_etb >= 0)'),
      ('teachers', 'teachers_rating_range_check', 'check (rating >= 0 and rating <= 5)'),
      ('teachers', 'teachers_reviews_nonneg_check', 'check (reviews >= 0)'),
      ('teachers', 'teachers_experience_nonneg_check',
       'check (experience_years is null or experience_years >= 0)'),
      ('children', 'children_birth_year_check',
       'check (birth_year is null or (birth_year >= 1990 and birth_year <= extract(year from now())::int))'),
      ('bookings', 'bookings_status_check',
       'check (status in (''requested'', ''accepted'', ''awaiting_verification'', ''confirmed'', ''completed'', ''declined'', ''cancelled'', ''refunded''))'),
      ('bookings', 'bookings_format_check', 'check (format in (''Online'', ''In person''))'),
      ('bookings', 'bookings_price_nonneg_check', 'check (price_etb >= 0)'),
      ('bookings', 'bookings_rated_range_check', 'check (rated >= 0 and rated <= 5)')
    ) as v(tbl, con, def)
  loop
    if not exists (
      select 1 from pg_constraint
      where conname = c.con and conrelid = ('public.' || c.tbl)::regclass
    ) then
      execute format('alter table public.%I add constraint %I %s not valid', c.tbl, c.con, c.def);
    end if;
  end loop;

  -- Foreign keys, guarded the same way (skip if any FK already covers the
  -- column, whatever its name).
  for c in
    select * from (values
      ('teachers', 'user_id', 'profiles', 'id', 'cascade'),
      ('children', 'parent_id', 'profiles', 'id', 'cascade'),
      ('bookings', 'parent_id', 'profiles', 'id', 'cascade'),
      ('bookings', 'child_id', 'children', 'id', 'restrict'),
      ('bookings', 'teacher_id', 'profiles', 'id', 'set null'),
      ('checkin_sessions', 'teacher_id', 'profiles', 'id', 'cascade'),
      ('attendance_checkins', 'session_id', 'checkin_sessions', 'id', 'cascade'),
      ('attendance_checkins', 'student_id', 'profiles', 'id', 'cascade')
    ) as v(tbl, col, ref_tbl, ref_col, on_delete)
  loop
    if not exists (
      select 1
      from pg_constraint con
      join pg_attribute att
        on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
      where con.contype = 'f'
        and con.conrelid = ('public.' || c.tbl)::regclass
        and att.attname = c.col
    ) then
      execute format(
        'alter table public.%I add constraint %I foreign key (%I) references public.%I (%I) on delete %s not valid',
        c.tbl, c.tbl || '_' || c.col || '_fk', c.col, c.ref_tbl, c.ref_col, c.on_delete
      );
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'owner')
  );
$$;

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

revoke all on function public.is_staff() from public;
revoke all on function public.current_app_role() from public;
grant execute on function public.is_staff() to anon, authenticated;
grant execute on function public.current_app_role() to anon, authenticated;

-- updated_at stamping (function already exists from the reviews migration;
-- re-created identically so this file is self-contained on a fresh DB).
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
drop trigger if exists teachers_set_updated_at on public.teachers;
create trigger teachers_set_updated_at before update on public.teachers
  for each row execute function public.set_updated_at();
drop trigger if exists children_set_updated_at on public.children;
create trigger children_set_updated_at before update on public.children
  for each row execute function public.set_updated_at();
drop trigger if exists bookings_set_updated_at on public.bookings;
create trigger bookings_set_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();
drop trigger if exists checkin_sessions_set_updated_at on public.checkin_sessions;
create trigger checkin_sessions_set_updated_at before update on public.checkin_sessions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Sign-up trigger: role whitelist. Metadata can only ever create a
-- learner/parent/teacher — admin/owner are granted by staff in SQL only.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := new.raw_user_meta_data ->> 'role';
  v_name text := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );
begin
  if v_role is null or v_role not in ('learner', 'parent', 'teacher') then
    v_role := 'learner';
  end if;

  insert into public.profiles (id, email, name, role, teacher_slug)
  values (
    new.id,
    coalesce(new.email, ''),
    v_name,
    v_role,
    case when v_role = 'teacher'
      then regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g')
           || '-' || substr(new.id::text, 1, 8)
    end
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_abqi on auth.users;
create trigger on_auth_user_created_abqi
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Freeze triggers: columns a client must never set for itself.
-- auth.uid() is null for service-role/SQL access, which stays unrestricted.
-- ---------------------------------------------------------------------------

create or replace function public.freeze_profile_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_staff() then
    if new.id is distinct from old.id
       or new.role is distinct from old.role
       or new.email is distinct from old.email
       or new.teacher_slug is distinct from old.teacher_slug then
      raise exception 'profiles: id/role/email/teacher_slug cannot be changed by the client';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_freeze_columns on public.profiles;
create trigger profiles_freeze_columns before update on public.profiles
  for each row execute function public.freeze_profile_columns();

create or replace function public.guard_teacher_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rating numeric;
  v_reviews integer;
begin
  if auth.uid() is null or public.is_staff() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- A self-listed teacher starts unverified and unrated, always.
    new.verified := false;
    new.rating := 0;
    new.reviews := 0;
    return new;
  end if;

  if new.id is distinct from old.id or new.user_id is distinct from old.user_id then
    raise exception 'teachers: id/user_id cannot be changed by the client';
  end if;
  if new.verified is distinct from old.verified then
    raise exception 'teachers: verified is set by staff after document review';
  end if;
  if new.rating is distinct from old.rating or new.reviews is distinct from old.reviews then
    -- The reviews aggregate trigger (security definer, but auth.uid() is
    -- still the reviewer) is the only legitimate writer of these columns:
    -- allow exactly the recomputed aggregate, nothing else.
    select coalesce(round(avg(stars)::numeric, 2), 0), count(*)
      into v_rating, v_reviews
      from public.reviews
     where teacher_id::text = new.id;
    if new.rating is distinct from v_rating or new.reviews is distinct from v_reviews then
      raise exception 'teachers: rating/reviews are computed from real reviews';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists teachers_guard_row on public.teachers;
create trigger teachers_guard_row before insert or update on public.teachers
  for each row execute function public.guard_teacher_row();

-- ---------------------------------------------------------------------------
-- Booking guard: server-side price + status state machine.
-- Price is per lesson (the client stores no separate duration), so it is
-- derived from the teacher's listed rate at insert time and then frozen.
-- ---------------------------------------------------------------------------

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
  if tg_op = 'INSERT' then
    if auth.uid() is not null and not v_staff then
      if new.parent_id is distinct from auth.uid() then
        raise exception 'bookings: parent_id must be the signed-in user';
      end if;
      if new.status is distinct from 'requested' then
        raise exception 'bookings: new bookings start as requested';
      end if;
      select name into v_child_name from public.children
       where id = new.child_id and parent_id = auth.uid();
      if v_child_name is null then
        raise exception 'bookings: child does not belong to the signed-in user';
      end if;
      new.child_name := v_child_name;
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
      -- Server-side price: the client's price_etb is ignored.
      new.price_etb := v_teacher_price;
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
       or new.created_at is distinct from old.created_at then
      raise exception 'bookings: parties/price cannot be changed by the client';
    end if;
    if new.rated is distinct from old.rated or new.rated_at is distinct from old.rated_at then
      -- Only the reviews sync trigger may move this cache: allow exactly
      -- the value a real review row implies (or 0/null with no review).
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
  return new;
end;
$$;

drop trigger if exists bookings_guard_row on public.bookings;
create trigger bookings_guard_row before insert or update on public.bookings
  for each row execute function public.guard_booking_row();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.teachers enable row level security;
alter table public.children enable row level security;
alter table public.bookings enable row level security;
alter table public.checkin_sessions enable row level security;
alter table public.attendance_checkins enable row level security;

-- profiles: own row + staff. Public teacher identity goes through the
-- public_teacher_profiles view below so email/phone/prefs never leak.
drop policy if exists "profiles: read own or staff" on public.profiles;
create policy "profiles: read own or staff" on public.profiles for select
  using (id = auth.uid() or public.is_staff());
drop policy if exists "profiles: staff insert" on public.profiles;
create policy "profiles: staff insert" on public.profiles for insert
  with check (public.is_staff());
drop policy if exists "profiles: update own or staff" on public.profiles;
create policy "profiles: update own or staff" on public.profiles for update
  using (id = auth.uid() or public.is_staff())
  with check (id = auth.uid() or public.is_staff());
drop policy if exists "profiles: staff delete" on public.profiles;
create policy "profiles: staff delete" on public.profiles for delete
  using (public.is_staff());

-- Column grants: even the owner can only write profile fields the settings
-- UI legitimately edits. Role changes are SQL/service-role only.
revoke all on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (name, phone, prefs, onboarding_completed, updated_at)
  on public.profiles to authenticated;

-- teachers: public directory read (explicit client columns), own-row write.
drop policy if exists "teachers: anyone can read" on public.teachers;
create policy "teachers: anyone can read" on public.teachers for select
  using (true);
drop policy if exists "teachers: insert own listing" on public.teachers;
create policy "teachers: insert own listing" on public.teachers for insert
  with check (
    public.is_staff()
    or (user_id = auth.uid() and public.current_app_role() = 'teacher')
  );
drop policy if exists "teachers: update own or staff" on public.teachers;
create policy "teachers: update own or staff" on public.teachers for update
  using (user_id = auth.uid() or public.is_staff())
  with check (user_id = auth.uid() or public.is_staff());
drop policy if exists "teachers: delete own or staff" on public.teachers;
create policy "teachers: delete own or staff" on public.teachers for delete
  using (user_id = auth.uid() or public.is_staff());

grant select on public.teachers to anon, authenticated;
grant insert, update, delete on public.teachers to authenticated;

-- children: parent-owned.
drop policy if exists "children: read own or staff" on public.children;
create policy "children: read own or staff" on public.children for select
  using (parent_id = auth.uid() or public.is_staff());
drop policy if exists "children: insert own" on public.children;
create policy "children: insert own" on public.children for insert
  with check (parent_id = auth.uid() or public.is_staff());
drop policy if exists "children: update own or staff" on public.children;
create policy "children: update own or staff" on public.children for update
  using (parent_id = auth.uid() or public.is_staff())
  with check (parent_id = auth.uid() or public.is_staff());
drop policy if exists "children: delete own or staff" on public.children;
create policy "children: delete own or staff" on public.children for delete
  using (parent_id = auth.uid() or public.is_staff());

revoke all on public.children from anon;
grant select, insert, update, delete on public.children to authenticated;

-- bookings: the two parties + staff. Transitions enforced by trigger above.
drop policy if exists "bookings: read party or staff" on public.bookings;
create policy "bookings: read party or staff" on public.bookings for select
  using (parent_id = auth.uid() or teacher_id = auth.uid() or public.is_staff());
drop policy if exists "bookings: insert own" on public.bookings;
create policy "bookings: insert own" on public.bookings for insert
  with check (parent_id = auth.uid() or public.is_staff());
drop policy if exists "bookings: update party or staff" on public.bookings;
create policy "bookings: update party or staff" on public.bookings for update
  using (parent_id = auth.uid() or teacher_id = auth.uid() or public.is_staff())
  with check (parent_id = auth.uid() or teacher_id = auth.uid() or public.is_staff());
drop policy if exists "bookings: staff delete" on public.bookings;
create policy "bookings: staff delete" on public.bookings for delete
  using (public.is_staff());

revoke all on public.bookings from anon;
grant select, insert, update, delete on public.bookings to authenticated;

-- check-in sessions: teacher-owned; any signed-in user may read an open
-- session (that is what the QR scan loads).
drop policy if exists "checkin_sessions: read open, own or staff" on public.checkin_sessions;
create policy "checkin_sessions: read open, own or staff" on public.checkin_sessions for select
  using (is_open or teacher_id = auth.uid() or public.is_staff());
drop policy if exists "checkin_sessions: teacher insert" on public.checkin_sessions;
create policy "checkin_sessions: teacher insert" on public.checkin_sessions for insert
  with check (
    public.is_staff()
    or (teacher_id = auth.uid() and public.current_app_role() = 'teacher')
  );
drop policy if exists "checkin_sessions: update own or staff" on public.checkin_sessions;
create policy "checkin_sessions: update own or staff" on public.checkin_sessions for update
  using (teacher_id = auth.uid() or public.is_staff())
  with check (teacher_id = auth.uid() or public.is_staff());
drop policy if exists "checkin_sessions: delete own or staff" on public.checkin_sessions;
create policy "checkin_sessions: delete own or staff" on public.checkin_sessions for delete
  using (teacher_id = auth.uid() or public.is_staff());

revoke all on public.checkin_sessions from anon;
grant select, insert, update, delete on public.checkin_sessions to authenticated;

-- attendance: student marks self present in an open session; the session's
-- teacher and staff can see the list.
drop policy if exists "attendance_checkins: read own, session teacher or staff" on public.attendance_checkins;
create policy "attendance_checkins: read own, session teacher or staff" on public.attendance_checkins for select
  using (
    student_id = auth.uid()
    or public.is_staff()
    or exists (
      select 1 from public.checkin_sessions s
      where s.id = session_id and s.teacher_id = auth.uid()
    )
  );
drop policy if exists "attendance_checkins: check in self to open session" on public.attendance_checkins;
create policy "attendance_checkins: check in self to open session" on public.attendance_checkins for insert
  with check (
    student_id = auth.uid()
    and exists (
      select 1 from public.checkin_sessions s
      where s.id = session_id and s.is_open
    )
  );
drop policy if exists "attendance_checkins: staff delete" on public.attendance_checkins;
create policy "attendance_checkins: staff delete" on public.attendance_checkins for delete
  using (public.is_staff());

revoke all on public.attendance_checkins from anon;
grant select, insert, delete on public.attendance_checkins to authenticated;

-- ---------------------------------------------------------------------------
-- Explicit public views (only these columns are world-readable)
-- ---------------------------------------------------------------------------

create or replace view public.public_teachers as
  select id, user_id, name, subjects, grades, rating, reviews, price_etb,
         area, online, in_person, verified, bio, free_times, headline,
         languages, experience_years, qualifications, certifications,
         cv_url, intro_video_url
    from public.teachers;

create or replace view public.public_teacher_profiles as
  select id, name, teacher_slug, created_at
    from public.profiles
   where role = 'teacher' and teacher_slug is not null;

grant select on public.public_teachers to anon, authenticated;
grant select on public.public_teacher_profiles to anon, authenticated;
