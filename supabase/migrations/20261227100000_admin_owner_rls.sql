-- Admin/owner access + privilege-escalation guard.
-- Already applied live on 2026-12-27; this file records it in the repo.
-- Idempotent: safe to re-run (drop-if-exists before every create).
-- Depends on public.is_staff() (true when the signed-in profile's role is
-- 'admin' or 'owner'), which the reviews/live-rooms policies already use.

alter table public.profiles enable row level security;
alter table public.teachers enable row level security;

-- ---------------------------------------------------------------------------
-- Privilege-escalation guard
--
-- A signed-in user may edit their own profile (name, phone, ...), but only
-- staff (admin/owner) or the service role may change `role` or
-- `telegram_id`. Without this, any user who can update their own profile
-- row could set role = 'owner'. The telegram-auth Edge Function writes
-- telegram_id with the service role, which stays allowed; direct database
-- access (SQL editor / migrations, auth.uid() is null) also stays allowed.
-- ---------------------------------------------------------------------------
create or replace function public.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service role and direct database access are trusted.
  if auth.uid() is null or auth.role() = 'service_role' then
    return new;
  end if;

  -- Staff may change roles and Telegram links.
  if public.is_staff() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.role in ('admin', 'owner') then
      raise exception 'Only staff can create an admin or owner profile'
        using errcode = '42501';
    end if;
    if new.telegram_id is not null then
      raise exception 'Only staff or the service role can set telegram_id'
        using errcode = '42501';
    end if;
  elsif tg_op = 'UPDATE' then
    if new.role is distinct from old.role then
      raise exception 'Only staff can change a profile role'
        using errcode = '42501';
    end if;
    if new.telegram_id is distinct from old.telegram_id then
      raise exception 'Only staff or the service role can change telegram_id'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_profile_privilege_escalation
  on public.profiles;
create trigger prevent_profile_privilege_escalation
  before insert or update on public.profiles
  for each row
  execute function public.prevent_profile_privilege_escalation();

-- ---------------------------------------------------------------------------
-- Profiles: staff can read and update every profile (admin dashboard).
-- The role/telegram_id trigger above still applies to non-staff writers.
-- ---------------------------------------------------------------------------
drop policy if exists "profiles: staff can read all" on public.profiles;
create policy "profiles: staff can read all"
  on public.profiles for select
  using (public.is_staff());

drop policy if exists "profiles: staff can update all" on public.profiles;
create policy "profiles: staff can update all"
  on public.profiles for update
  using (public.is_staff())
  with check (public.is_staff());

-- ---------------------------------------------------------------------------
-- Teachers: staff can update (e.g. the verified flag from the admin
-- dashboard) and delete any directory row. Teachers still manage their
-- own row through the existing own-row policies.
-- ---------------------------------------------------------------------------
drop policy if exists "teachers: staff can update all" on public.teachers;
create policy "teachers: staff can update all"
  on public.teachers for update
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists "teachers: staff can delete all" on public.teachers;
create policy "teachers: staff can delete all"
  on public.teachers for delete
  using (public.is_staff());
