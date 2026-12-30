-- Custom address input ("Other / custom address" next to the preset areas).
--
-- Privacy split:
-- * Public listings keep showing only the `area` column. For a custom
--   address the client stores just "Sub-city, City" there, so teacher/ad
--   cards and area filters never expose the exact address.
-- * The exact structured address (city, sub-city, kebele, landmark) for a
--   teacher profile / course ad lives in private tables below, readable
--   only by the owner, staff, or a student/parent with a confirmed (or
--   completed) booking with that teacher (for an ad: that ad's booking).
-- * A booking's own custom address lives on the booking row, which RLS
--   already scopes to the booking parties + staff.
-- Existing preset area values are untouched (no backfill needed).

-- ---------- booking custom address ----------
alter table public.bookings
  add column if not exists custom_city text
    check (custom_city is null or char_length(trim(custom_city)) between 2 and 60),
  add column if not exists custom_sub_city text
    check (custom_sub_city is null or char_length(trim(custom_sub_city)) between 2 and 60),
  add column if not exists custom_kebele text
    check (custom_kebele is null or char_length(trim(custom_kebele)) between 1 and 40),
  add column if not exists custom_landmark text
    check (custom_landmark is null or char_length(trim(custom_landmark)) between 1 and 120);

-- Trim, require city+sub-city together, derive the public area label from
-- sub-city+city only (exact parts can never leak into `area`), and make the
-- exact address immutable after the booking is created (staff excepted).
create or replace function public.guard_booking_custom_address()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.custom_city := nullif(trim(coalesce(new.custom_city, '')), '');
  new.custom_sub_city := nullif(trim(coalesce(new.custom_sub_city, '')), '');
  new.custom_kebele := nullif(trim(coalesce(new.custom_kebele, '')), '');
  new.custom_landmark := nullif(trim(coalesce(new.custom_landmark, '')), '');

  if tg_op = 'UPDATE'
     and auth.role() <> 'service_role'
     and not public.is_staff()
     and (new.custom_city is distinct from old.custom_city
       or new.custom_sub_city is distinct from old.custom_sub_city
       or new.custom_kebele is distinct from old.custom_kebele
       or new.custom_landmark is distinct from old.custom_landmark) then
    raise exception 'The booking address cannot be changed after booking.';
  end if;

  if new.custom_city is not null or new.custom_sub_city is not null
     or new.custom_kebele is not null or new.custom_landmark is not null then
    if new.custom_city is null or new.custom_sub_city is null then
      raise exception 'Enter your city and sub-city for the custom address.';
    end if;
    if tg_op = 'INSERT' then
      new.area := new.custom_sub_city || ', ' || new.custom_city;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists guard_booking_custom_address on public.bookings;
create trigger guard_booking_custom_address
  before insert or update on public.bookings
  for each row execute function public.guard_booking_custom_address();

-- ---------- teacher profile exact address (private) ----------
create table if not exists public.teacher_private_addresses (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  city text not null check (char_length(trim(city)) between 2 and 60),
  sub_city text not null check (char_length(trim(sub_city)) between 2 and 60),
  kebele text check (kebele is null or char_length(trim(kebele)) between 1 and 40),
  landmark text check (landmark is null or char_length(trim(landmark)) between 1 and 120),
  updated_at timestamptz not null default now()
);

alter table public.teacher_private_addresses enable row level security;
revoke all on public.teacher_private_addresses from anon;
grant select, insert, update, delete
  on public.teacher_private_addresses to authenticated;

drop policy if exists "teacher_private_addresses read" on public.teacher_private_addresses;
create policy "teacher_private_addresses read"
  on public.teacher_private_addresses for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_staff()
    or exists (
      select 1 from public.bookings b
       where b.parent_id = auth.uid()
         and b.teacher_id = teacher_private_addresses.user_id
         and b.status in ('confirmed', 'completed')
    )
  );

drop policy if exists "teacher_private_addresses own write" on public.teacher_private_addresses;
create policy "teacher_private_addresses own write"
  on public.teacher_private_addresses for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists "teacher_private_addresses own update" on public.teacher_private_addresses;
create policy "teacher_private_addresses own update"
  on public.teacher_private_addresses for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
drop policy if exists "teacher_private_addresses own delete" on public.teacher_private_addresses;
create policy "teacher_private_addresses own delete"
  on public.teacher_private_addresses for delete to authenticated
  using (user_id = auth.uid());

-- ---------- course ad exact address (private) ----------
create table if not exists public.ad_private_addresses (
  ad_id uuid primary key references public.teacher_ads(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  city text not null check (char_length(trim(city)) between 2 and 60),
  sub_city text not null check (char_length(trim(sub_city)) between 2 and 60),
  kebele text check (kebele is null or char_length(trim(kebele)) between 1 and 40),
  landmark text check (landmark is null or char_length(trim(landmark)) between 1 and 120),
  updated_at timestamptz not null default now()
);
create index if not exists ad_private_addresses_user_idx
  on public.ad_private_addresses (user_id);

alter table public.ad_private_addresses enable row level security;
revoke all on public.ad_private_addresses from anon;
grant select, insert, update, delete
  on public.ad_private_addresses to authenticated;

drop policy if exists "ad_private_addresses read" on public.ad_private_addresses;
create policy "ad_private_addresses read"
  on public.ad_private_addresses for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_staff()
    or exists (
      select 1 from public.bookings b
       where b.parent_id = auth.uid()
         and b.ad_id = ad_private_addresses.ad_id
         and b.status in ('confirmed', 'completed')
    )
  );

-- Writes only by the ad's owner, and user_id must match the ad owner.
drop policy if exists "ad_private_addresses own write" on public.ad_private_addresses;
create policy "ad_private_addresses own write"
  on public.ad_private_addresses for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.teacher_ads a
                 where a.id = ad_id and a.user_id = auth.uid())
  );
drop policy if exists "ad_private_addresses own update" on public.ad_private_addresses;
create policy "ad_private_addresses own update"
  on public.ad_private_addresses for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.teacher_ads a
                 where a.id = ad_id and a.user_id = auth.uid())
  );
drop policy if exists "ad_private_addresses own delete" on public.ad_private_addresses;
create policy "ad_private_addresses own delete"
  on public.ad_private_addresses for delete to authenticated
  using (user_id = auth.uid());
