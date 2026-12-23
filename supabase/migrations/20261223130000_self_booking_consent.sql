-- ============================================================================
-- Phase 3 (PR B): adult self-booking + recorded consent
-- File: 20261223130000_self_booking_consent.sql
--
-- STATUS: NOT applied to production. Apply after the Phase 2 migrations
-- (20261223120000-20261223120200), staging first. Until applied, the client
-- falls back to the pre-Phase-3 booking insert shape (consent recorded as a
-- note line) and self-bookings are rejected by the child_id NOT NULL
-- constraint — surfaced honestly in the UI, never by inventing a child.
--
-- Changes (all guarded/idempotent):
--   * bookings.child_id becomes nullable (adult learner/trainee self-booking)
--   * bookings.booking_for ('self' | 'child'), consent_version,
--     consent_accepted_at; guard trigger stamps booking_for from child_id
--     presence and freezes consent columns against client updates
--   * profiles.terms_version / privacy_version / terms_accepted_at /
--     age_declared_18_plus, populated by handle_new_user from sign-up
--     metadata (versioned consent, 18+ age declaration)
-- ============================================================================

alter table public.bookings alter column child_id drop not null;
alter table public.bookings add column if not exists booking_for text;
alter table public.bookings add column if not exists consent_version text;
alter table public.bookings add column if not exists consent_accepted_at timestamptz;

update public.bookings
   set booking_for = case when child_id is null then 'self' else 'child' end
 where booking_for is null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'bookings_booking_for_check'
  ) then
    alter table public.bookings
      add constraint bookings_booking_for_check
      check (booking_for in ('self', 'child')) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'bookings_child_presence_check'
  ) then
    alter table public.bookings
      add constraint bookings_child_presence_check
      check (
        (booking_for = 'self' and child_id is null)
        or (booking_for = 'child' and child_id is not null)
      ) not valid;
  end if;
end $$;

alter table public.profiles add column if not exists terms_version text;
alter table public.profiles add column if not exists privacy_version text;
alter table public.profiles add column if not exists terms_accepted_at timestamptz;
alter table public.profiles add column if not exists age_declared_18_plus boolean;

-- Sign-up trigger: same role whitelist as Phase 2, plus consent recording.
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

  insert into public.profiles (
    id, email, name, role, teacher_slug,
    terms_version, privacy_version, terms_accepted_at, age_declared_18_plus
  )
  values (
    new.id,
    coalesce(new.email, ''),
    v_name,
    v_role,
    case when v_role = 'teacher'
      then regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g')
           || '-' || substr(new.id::text, 1, 8)
    end,
    nullif(new.raw_user_meta_data ->> 'terms_version', ''),
    nullif(new.raw_user_meta_data ->> 'privacy_version', ''),
    case
      when new.raw_user_meta_data ->> 'terms_accepted_at' is not null
      then (new.raw_user_meta_data ->> 'terms_accepted_at')::timestamptz
    end,
    case
      when new.raw_user_meta_data ->> 'age_declared_18_plus' is not null
      then (new.raw_user_meta_data ->> 'age_declared_18_plus')::boolean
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

-- Booking guard: Phase 2 function extended for self-booking + consent.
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
      -- Phase 3: adult self-booking (child_id null) vs book-for-child.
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
       or new.booking_for is distinct from old.booking_for
       or new.consent_version is distinct from old.consent_version
       or new.consent_accepted_at is distinct from old.consent_accepted_at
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
