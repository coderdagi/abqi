-- Single immutable owner.
-- Rule (owner, 2026-12-27): "Owner is one account not changeable."
-- Exactly one profile may have role='owner'. That account cannot be
-- demoted, disabled, deleted, or have its Telegram identity changed by
-- anyone through the app, API, RLS, or Edge Functions (service role
-- included). No second owner can be created or promoted.
-- Emergency recovery only: a database superuser must deliberately drop
-- trigger protect_single_owner / index profiles_single_owner in the SQL
-- editor first. There is no app-level way around this, by design.
-- Idempotent.

-- Hard guarantee: at most one owner row, even under concurrent writes.
create unique index if not exists profiles_single_owner
  on public.profiles ((true)) where role = 'owner';

create or replace function public.protect_single_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.role = 'owner' and exists (
      select 1 from public.profiles where role = 'owner'
    ) then
      raise exception 'Abqi already has its one owner; a second owner cannot be created'
        using errcode = '42501';
    end if;
    if new.role = 'owner' and coalesce(new.is_disabled, false) then
      raise exception 'The owner account cannot be disabled'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.role = 'owner' then
      raise exception 'The owner account cannot be deleted'
        using errcode = '42501';
    end if;
    return old;
  end if;

  -- UPDATE
  if old.role = 'owner' then
    if new.role is distinct from old.role then
      raise exception 'The owner role cannot be changed'
        using errcode = '42501';
    end if;
    if coalesce(new.is_disabled, false) then
      raise exception 'The owner account cannot be disabled'
        using errcode = '42501';
    end if;
    if new.telegram_id is distinct from old.telegram_id then
      raise exception 'The owner Telegram identity cannot be changed'
        using errcode = '42501';
    end if;
    if new.id is distinct from old.id then
      raise exception 'The owner account cannot be changed'
        using errcode = '42501';
    end if;
  elsif new.role = 'owner' then
    -- Promotion to owner is allowed only as one-time bootstrap when no
    -- owner exists yet; once the owner exists this always blocks.
    if exists (select 1 from public.profiles where role = 'owner') then
      raise exception 'Abqi already has its one owner; nobody can be promoted to owner'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_single_owner on public.profiles;
create trigger protect_single_owner
  before insert or update or delete on public.profiles
  for each row
  execute function public.protect_single_owner();

-- Tighten the escalation guard: admins may manage learner/parent/teacher
-- roles, but only the owner may grant or remove the 'admin' role.
-- (Owner rows themselves are fully locked by protect_single_owner above,
-- which has no staff/service-role bypass.)
create or replace function public.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_role text;
begin
  if auth.uid() is null or auth.role() = 'service_role' then
    return new;
  end if;

  select role into caller_role from public.profiles where id = auth.uid();

  if caller_role in ('admin', 'owner') then
    if tg_op = 'INSERT' and new.role = 'admin' and caller_role <> 'owner' then
      raise exception 'Only the owner can create an admin'
        using errcode = '42501';
    end if;
    if tg_op = 'UPDATE'
       and new.role is distinct from old.role
       and (new.role = 'admin' or old.role = 'admin')
       and caller_role <> 'owner' then
      raise exception 'Only the owner can grant or remove the admin role'
        using errcode = '42501';
    end if;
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
    if new.is_disabled is distinct from old.is_disabled then
      raise exception 'Only staff can disable or enable an account'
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
