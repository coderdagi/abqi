-- Multi-role accounts.
--
-- Contract:
--   profiles.role            = primary / ACTIVE role (app_role:
--                              learner/parent/teacher/admin/owner).
--   profiles.additional_roles = extra HELD roles, subset of
--                              learner/parent/teacher/admin, never owner,
--                              never duplicating the primary role.
--   Held roles = primary + additional_roles.
--   The owner is primary-only: additional_roles stays '{}' for the owner,
--   nobody can be promoted to owner, and the single-immutable-owner
--   protections (protect_single_owner) are unchanged.
--   Self-service roles are learner/parent/teacher only. 'admin' in
--   additional_roles is granted/revoked by the owner only
--   (owner_set_admin). Payment approval stays manual via decide_payment,
--   which already gates on is_staff() -- now held-admin aware.
--
-- Existing rows need no backfill: additional_roles defaults to '{}', so
-- every current account simply holds its primary role.
-- Idempotent where practical (safe to re-run).

begin;

-- ---------- 1. column + constraint ----------
alter table public.profiles
  add column if not exists additional_roles text[] not null default '{}';

alter table public.profiles
  drop constraint if exists profiles_additional_roles_check;
alter table public.profiles
  add constraint profiles_additional_roles_check check (
    additional_roles <@ array['learner','parent','teacher','admin']::text[]
    and not (role::text = any (additional_roles))
    and (role <> 'owner' or cardinality(additional_roles) = 0)
    and cardinality(additional_roles) <= 4
  );

-- Own/staff profile reads (RLS still scopes rows); anon gets no direct
-- column grant -- public teacher roles surface via the view in section 8.
grant select (additional_roles) on public.profiles to authenticated;

-- ---------- 2. held-role helpers ----------
-- Effective held roles (primary first). Disabled / missing profile: '{}'.
create or replace function public.profile_roles(p_user uuid)
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when coalesce(p.is_disabled, false) then '{}'::text[]
      else array[p.role::text] || coalesce(
        (select array_agg(x order by ord)
           from unnest(p.additional_roles) with ordinality as t(x, ord)
          where x <> p.role::text), '{}'::text[])
      end
    from public.profiles p where p.id = p_user
  ), '{}'::text[])
$$;

create or replace function public.profile_has_role(p_user uuid, p_role text)
returns boolean language sql stable security definer set search_path = public as $$
  select p_role = any (public.profile_roles(p_user))
$$;

create or replace function public.has_role(p_role text)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.profile_has_role(auth.uid(), p_role)
$$;

revoke all on function public.profile_roles(uuid) from public, anon;
revoke all on function public.profile_has_role(uuid, text) from public, anon;
revoke all on function public.has_role(text) from public, anon;
grant execute on function public.profile_roles(uuid) to authenticated;
grant execute on function public.profile_has_role(uuid, text) to authenticated;
grant execute on function public.has_role(text) to authenticated;

-- Staff = enabled and (primary admin/owner OR held 'admin').
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
    where id = auth.uid() and coalesce(is_disabled, false) = false
      and (role in ('admin','owner') or 'admin' = any (additional_roles)))
$$;

-- ---------- 3. teacher directory row for newly-held teacher role ----------
-- Minimal unverified row (same shape admin-create-user creates:
-- id = user id as text, user_id, name, verified=false; every other
-- teachers column has a default, verification_status defaults 'missing'
-- which satisfies teachers_verified_matches_status). Also fills
-- teacher_slug when missing (handle_new_user only sets it for a primary
-- teacher). Internal: only the role RPCs (security definer) and the
-- service role may call it.
create or replace function public.ensure_teacher_directory(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_name text;
  v_slug text;
  v_attempt int := 0;
begin
  select name, teacher_slug into v_name, v_slug
    from public.profiles where id = p_user;
  if not found then return; end if;

  insert into public.teachers (id, user_id, name, verified)
  values (p_user::text, p_user,
          coalesce(nullif(trim(coalesce(v_name, '')), ''), 'Teacher'), false)
  on conflict do nothing;

  if v_slug is null then
    loop
      begin
        update public.profiles
           set teacher_slug = case when v_attempt = 0
                 then substr(replace(p_user::text, '-', ''), 1, 10)
                 else substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) end
         where id = p_user and teacher_slug is null;
        exit;
      exception when unique_violation then
        v_attempt := v_attempt + 1;
        if v_attempt > 5 then raise; end if;
      end;
    end loop;
  end if;
end $$;
revoke all on function public.ensure_teacher_directory(uuid)
  from public, anon, authenticated;
grant execute on function public.ensure_teacher_directory(uuid) to service_role;

-- ---------- 4. escalation guard (extends 20261229090000 latest) ----------
-- Non-staff cannot change role/additional_roles directly. The role RPCs
-- below set transaction-local abqi.role_rpc='on'; the flag only relaxes
-- the direct-write ban -- admin-membership changes still require the
-- owner as caller, owner promotion is still impossible, and immutable
-- fields stay immutable (teacher_slug excepted, for
-- ensure_teacher_directory). set_config is not reachable through
-- PostgREST, so clients cannot forge the flag.
create or replace function public.prevent_profile_privilege_escalation()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  caller text;              -- caller's PRIMARY role (null if disabled/none)
  v_staff boolean;
  v_role_rpc boolean := coalesce(current_setting('abqi.role_rpc', true), '') = 'on';
  v_raw_additional_changed boolean;
  v_held_admin_old boolean;
  v_held_admin_new boolean;
begin
  if tg_op = 'UPDATE' then
    v_raw_additional_changed :=
      new.additional_roles is distinct from old.additional_roles;
    v_held_admin_old := old.role = 'admin'
      or 'admin' = any (coalesce(old.additional_roles, '{}'));
  else
    v_raw_additional_changed := coalesce(cardinality(new.additional_roles), 0) > 0;
    v_held_admin_old := false;
  end if;

  -- The owner never holds additional roles (constraint also enforces).
  if new.role = 'owner'
     and coalesce(cardinality(new.additional_roles), 0) > 0
     and auth.uid() is not null and auth.role() <> 'service_role' then
    raise exception 'The owner account cannot hold additional roles'
      using errcode = '42501';
  end if;

  -- Normalize: dedupe (order preserved), drop a duplicate of the primary
  -- role, owner stays primary-only. Permission checks below use the raw
  -- change flag for non-staff and normalized held sets for staff/RPCs.
  select coalesce(array_agg(x order by ord), '{}'::text[])
    into new.additional_roles
    from (select x, min(ord) as ord
            from unnest(coalesce(new.additional_roles, '{}'::text[]))
                 with ordinality as t(x, ord)
           where x <> new.role::text
           group by x) s;
  if new.role = 'owner' then new.additional_roles := '{}'; end if;
  v_held_admin_new := new.role = 'admin'
    or 'admin' = any (new.additional_roles);

  if auth.uid() is null or auth.role() = 'service_role' then
    if tg_op = 'UPDATE' and new.must_change_password
       and not coalesce(old.must_change_password, false) then
      new.must_change_set_at := now();
    end if;
    return new;
  end if;
  if coalesce(current_setting('abqi.password_change', true), '') = '1' then
    return new;
  end if;

  caller := public.caller_role();
  v_staff := public.is_staff();

  if tg_op = 'INSERT' then
    raise exception 'Profiles are created by sign-in/admin only'
      using errcode = '42501';
  end if;

  -- UPDATE
  if old.role = 'owner' and auth.uid() <> old.id then
    raise exception 'The owner account cannot be changed by anyone else'
      using errcode = '42501';
  end if;
  if new.id is distinct from old.id
     or new.email is distinct from old.email
     or new.username is distinct from old.username
     or (new.teacher_slug is distinct from old.teacher_slug and not v_role_rpc)
     or new.telegram_id is distinct from old.telegram_id
     or new.telegram_username is distinct from old.telegram_username
     or new.must_change_password is distinct from old.must_change_password
     or new.must_change_set_at is distinct from old.must_change_set_at
     or new.created_at is distinct from old.created_at then
    raise exception 'This profile field cannot be changed directly'
      using errcode = '42501';
  end if;

  -- Nobody is promoted to owner, through any path here.
  if new.role = 'owner' and old.role <> 'owner' then
    raise exception 'Nobody can be promoted to owner' using errcode = '42501';
  end if;
  -- Held-admin membership changes only when the caller IS the owner
  -- (primary role 'owner'). A held/primary admin can never add or
  -- remove 'admin' for anyone, themselves included.
  if v_held_admin_new is distinct from v_held_admin_old
     and caller is distinct from 'owner' then
    raise exception 'Only the owner can grant or remove admin'
      using errcode = '42501';
  end if;

  if v_role_rpc then
    -- RPCs enforce who may do what; the checks above are the backstop.
    return new;
  end if;

  if v_staff then
    if new.role is distinct from old.role
       and (new.role in ('admin','owner') or old.role in ('admin','owner'))
       and caller <> 'owner' then
      raise exception 'Only the owner can grant or remove admin/owner'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if auth.uid() <> old.id then
    raise exception 'You can only update your own profile' using errcode = '42501';
  end if;
  if new.role is distinct from old.role
     or v_raw_additional_changed
     or new.is_disabled is distinct from old.is_disabled then
    raise exception 'Only staff can change role or disabled state'
      using errcode = '42501';
  end if;
  return new;
end $$;

-- ---------- 5. handle_new_user: clamp role + roles[] metadata ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role;
  v_additional text[] := '{}';
  v_attempt int := 0;
begin
  v_role := case when new.raw_user_meta_data ->> 'role' in ('learner','parent','teacher')
                 then (new.raw_user_meta_data ->> 'role')::public.app_role
                 else 'learner'::public.app_role end;
  -- metadata roles[]: self roles only, deduped, primary excluded.
  -- admin/owner in metadata are silently dropped, never granted.
  if jsonb_typeof(new.raw_user_meta_data -> 'roles') = 'array' then
    select coalesce(array_agg(x order by ord), '{}'::text[])
      into v_additional
      from (select x, min(ord) as ord
              from jsonb_array_elements_text(new.raw_user_meta_data -> 'roles')
                   with ordinality as t(x, ord)
             where x in ('learner','parent','teacher')
               and x <> v_role::text
             group by x) s;
  end if;
  loop
    begin
      insert into public.profiles
        (id, email, name, role, additional_roles, teacher_slug)
      values (new.id, new.email,
        left(coalesce(nullif(new.raw_user_meta_data ->> 'name', ''),
                      split_part(new.email, '@', 1)), 100),
        v_role,
        v_additional,
        case when v_role = 'teacher' or 'teacher' = any (v_additional) then
          case when v_attempt = 0 then substr(replace(new.id::text, '-', ''), 1, 10)
               else substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) end
        else null end);
      exit;
    exception when unique_violation then
      v_attempt := v_attempt + 1;
      if v_attempt > 5 then raise; end if;
    end;
  end loop;
  return new;
end $$;

-- ---------- 6. role RPCs ----------
-- Self-add a self role (learner/parent/teacher). Never admin/owner.
-- Active role does not change; call set_active_role to switch.
-- Returns {role: active primary, roles: held roles}.
create or replace function public.add_my_role(p_role text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_added boolean := false;
begin
  if v_uid is null then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  if p_role not in ('learner','parent','teacher') then
    raise exception 'You can only add learner, parent or teacher. Admin is granted by the owner only.'
      using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_uid for update;
  if not found or coalesce(v_profile.is_disabled, false) then
    raise exception 'Account not found or disabled.' using errcode = '42501';
  end if;
  if v_profile.role = 'owner' then
    raise exception 'The owner account cannot hold additional roles.'
      using errcode = '42501';
  end if;

  perform set_config('abqi.role_rpc', 'on', true);
  if v_profile.role::text <> p_role
     and not (p_role = any (v_profile.additional_roles)) then
    update public.profiles
       set additional_roles = additional_roles || p_role
     where id = v_uid
     returning * into v_profile;
    v_added := true;
  end if;
  if p_role = 'teacher' then
    perform public.ensure_teacher_directory(v_uid);
  end if;
  perform set_config('abqi.role_rpc', 'off', true);

  if v_added then
    insert into public.admin_audit_log (actor_id, action, target_id, detail)
    values (v_uid, 'role_added', v_uid,
            jsonb_build_object('added_role', p_role,
                               'active_role', v_profile.role::text,
                               'roles', to_jsonb(public.profile_roles(v_uid))));
  end if;
  return jsonb_build_object(
    'role', v_profile.role::text,
    'roles', to_jsonb(public.profile_roles(v_uid)));
end $$;
revoke all on function public.add_my_role(text) from public, anon;
grant execute on function public.add_my_role(text) to authenticated;

-- Switch the active (primary) role to a held role. The previous primary
-- moves into additional_roles, so no held role is ever lost by switching.
-- The owner cannot switch away from owner. 'admin' can be active only
-- when held (primary or owner-granted additional).
create or replace function public.set_active_role(p_role text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_additional text[];
begin
  if v_uid is null then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  if p_role not in ('learner','parent','teacher','admin','owner') then
    raise exception 'Unknown role.' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_uid for update;
  if not found or coalesce(v_profile.is_disabled, false) then
    raise exception 'Account not found or disabled.' using errcode = '42501';
  end if;
  if v_profile.role = 'owner' then
    if p_role <> 'owner' then
      raise exception 'The owner account cannot switch away from owner.'
        using errcode = '42501';
    end if;
    return jsonb_build_object('role', 'owner', 'roles', jsonb_build_array('owner'));
  end if;
  if p_role = 'owner' then
    raise exception 'Nobody can be promoted to owner.' using errcode = '42501';
  end if;
  if not public.profile_has_role(v_uid, p_role) then
    raise exception 'You do not hold the % role. Add it first.', p_role
      using errcode = '42501';
  end if;
  if v_profile.role::text = p_role then
    return jsonb_build_object(
      'role', p_role, 'roles', to_jsonb(public.profile_roles(v_uid)));
  end if;

  v_additional := array_remove(v_profile.additional_roles, p_role)
                  || v_profile.role::text;
  perform set_config('abqi.role_rpc', 'on', true);
  update public.profiles
     set role = p_role::public.app_role,
         additional_roles = v_additional
   where id = v_uid
   returning * into v_profile;
  if p_role = 'teacher' then
    perform public.ensure_teacher_directory(v_uid);
  end if;
  perform set_config('abqi.role_rpc', 'off', true);

  return jsonb_build_object(
    'role', v_profile.role::text,
    'roles', to_jsonb(public.profile_roles(v_uid)));
end $$;
revoke all on function public.set_active_role(text) from public, anon;
grant execute on function public.set_active_role(text) to authenticated;

-- Owner-only admin grant/revoke. Grant adds 'admin' to additional_roles
-- (active role unchanged). Revoke removes held admin wherever it sits:
-- from additional_roles, or -- when admin is the active primary -- the
-- active role falls back to the first held self role, else 'learner'
-- (remaining additional roles are kept). Target can never be the owner.
create or replace function public.owner_set_admin(p_user uuid, p_grant boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_target public.profiles;
  v_changed boolean := false;
  v_fallback text;
  v_additional text[];
begin
  if v_uid is null or public.caller_role() is distinct from 'owner' then
    raise exception 'Only the owner can grant or remove admin.'
      using errcode = '42501';
  end if;
  select * into v_target from public.profiles where id = p_user for update;
  if not found then
    raise exception 'User not found.';
  end if;
  if v_target.role = 'owner' then
    raise exception 'The owner account cannot be changed.' using errcode = '42501';
  end if;

  perform set_config('abqi.role_rpc', 'on', true);
  if p_grant then
    if v_target.role <> 'admin'
       and not ('admin' = any (v_target.additional_roles)) then
      update public.profiles
         set additional_roles = additional_roles || 'admin'::text
       where id = p_user
       returning * into v_target;
      v_changed := true;
    end if;
  else
    if 'admin' = any (v_target.additional_roles) then
      update public.profiles
         set additional_roles = array_remove(additional_roles, 'admin')
       where id = p_user
       returning * into v_target;
      v_changed := true;
    elsif v_target.role = 'admin' then
      select x into v_fallback
        from unnest(v_target.additional_roles) with ordinality as t(x, ord)
       where x in ('learner','parent','teacher')
       order by ord limit 1;
      v_fallback := coalesce(v_fallback, 'learner');
      v_additional := array_remove(v_target.additional_roles, v_fallback);
      update public.profiles
         set role = v_fallback::public.app_role,
             additional_roles = v_additional
       where id = p_user
       returning * into v_target;
      v_changed := true;
    end if;
  end if;
  perform set_config('abqi.role_rpc', 'off', true);

  if v_changed then
    insert into public.admin_audit_log (actor_id, action, target_id, detail)
    values (v_uid,
            case when p_grant then 'admin_granted' else 'admin_revoked' end,
            p_user,
            jsonb_build_object('active_role', v_target.role::text,
                               'roles', to_jsonb(public.profile_roles(p_user))));
  end if;
  return jsonb_build_object(
    'user_id', p_user,
    'role', v_target.role::text,
    'roles', to_jsonb(public.profile_roles(p_user)),
    'is_admin', public.profile_has_role(p_user, 'admin'));
end $$;
revoke all on function public.owner_set_admin(uuid, boolean) from public, anon;
grant execute on function public.owner_set_admin(uuid, boolean) to authenticated;

-- ---------- 7. group gate: held-admin bypass ----------
create or replace function public.group_gate_blocks(p_user uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select s.gate_enabled
       and p.role not in ('admin','owner')
       and not ('admin' = any (p.additional_roles))
       and p.telegram_group_member = false
       and p.telegram_group_checked_at is not null
    from public.telegram_group_settings s
    join public.profiles p on p.id = p_user
    where s.id = 1
  ), false)
$$;
revoke all on function public.group_gate_blocks(uuid) from public, anon;
grant execute on function public.group_gate_blocks(uuid) to authenticated;

-- Staff notifications reach held admins too (and skip disabled staff).
-- Both live overloads are redefined explicitly.
create or replace function public.notify_staff(
  p_kind text, p_title text, p_body text, p_link text, p_booking_id uuid
) returns void language plpgsql security definer set search_path to 'public' as $$
declare v_staff record;
begin
  for v_staff in
    select id from public.profiles
     where coalesce(is_disabled, false) = false
       and (role in ('admin','owner') or 'admin' = any (additional_roles))
  loop
    perform public.notify_user(v_staff.id, p_kind, p_title, p_body, p_link, p_booking_id);
  end loop;
end;
$$;

create or replace function public.notify_staff(
  p_kind text, p_title text, p_body text, p_link text, p_booking_id uuid,
  p_event_type text default null, p_title_am text default null,
  p_body_am text default null
) returns void language plpgsql security definer set search_path to 'public' as $$
declare v_staff record;
begin
  for v_staff in
    select id from public.profiles
     where coalesce(is_disabled, false) = false
       and (role in ('admin','owner') or 'admin' = any (additional_roles))
  loop
    perform public.notify_user(v_staff.id, p_kind, p_title, p_body, p_link,
      p_booking_id, p_event_type, p_title_am, p_body_am);
  end loop;
end;
$$;

-- ---------- 8. public teacher visibility: teacher held ----------
create or replace view public.public_teacher_profiles
  with (security_invoker = false) as
  select p.id, p.name, p.role, p.teacher_slug, p.avatar_url, p.additional_roles
  from public.profiles p
  where (p.role = 'teacher' or 'teacher' = any (p.additional_roles))
    and coalesce(p.is_disabled, false) = false
    and exists (select 1 from public.teachers t
                where t.user_id = p.id and t.verified);
revoke all on public.public_teacher_profiles from public;
grant select on public.public_teacher_profiles to anon, authenticated;

create or replace function public.teacher_ad_is_public(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.teachers t
                 where t.user_id = p_user and t.verified)
     and public.profile_has_role(p_user, 'teacher')
$$;
revoke all on function public.teacher_ad_is_public(uuid) from public;
grant execute on function public.teacher_ad_is_public(uuid) to anon, authenticated;

-- ---------- 9. policies: held-role checks ----------
-- Bookings: learner or parent held may insert; the guard below decides
-- self-booking (learner) vs booking for a child (parent) by child_id.
drop policy if exists "bookings: parent inserts own" on public.bookings;
create policy "bookings: parent inserts own" on public.bookings
  for insert with check (auth.uid() = parent_id
    and (public.has_role('learner') or public.has_role('parent')));

-- Teachers directory: own row when teacher held; staff policies from
-- 20261227100000 (staff update/delete) and 20261229090000 (staff
-- insert) already cover staff via is_staff().
drop policy if exists "teachers: teacher inserts own row" on public.teachers;
create policy "teachers: teacher inserts own row" on public.teachers
  for insert with check (auth.uid() = user_id and id = auth.uid()::text
                         and public.has_role('teacher'));
drop policy if exists "teachers: teacher updates own row" on public.teachers;
create policy "teachers: teacher updates own row" on public.teachers
  for update using (auth.uid() = user_id and public.has_role('teacher'))
  with check (auth.uid() = user_id and public.has_role('teacher'));
drop policy if exists "teachers: teacher deletes own row" on public.teachers;
create policy "teachers: teacher deletes own row" on public.teachers
  for delete using (auth.uid() = user_id and public.has_role('teacher'));

-- Teacher ads: teacher held to create/manage own ads.
drop policy if exists "teacher_ads own insert" on public.teacher_ads;
create policy "teacher_ads own insert" on public.teacher_ads
  for insert to authenticated
  with check (user_id = auth.uid() and status in ('active','paused')
              and public.has_role('teacher'));
drop policy if exists "teacher_ads own update" on public.teacher_ads;
create policy "teacher_ads own update" on public.teacher_ads
  for update to authenticated
  using (user_id = auth.uid() or public.is_staff())
  with check (public.is_staff()
    or (user_id = auth.uid() and status in ('active','paused')
        and public.has_role('teacher')));

-- Children: base-schema policy names are not in this repo, so AND a
-- restrictive policy on top: writes need parent held (or staff).
-- Service role bypasses RLS; bot_add_child checks held parent itself.
drop policy if exists "children: parent held insert" on public.children;
create policy "children: parent held insert" on public.children
  as restrictive for insert to authenticated
  with check (public.has_role('parent') or public.is_staff());
drop policy if exists "children: parent held update" on public.children;
create policy "children: parent held update" on public.children
  as restrictive for update to authenticated
  using (public.has_role('parent') or public.is_staff())
  with check (public.has_role('parent') or public.is_staff());
drop policy if exists "children: parent held delete" on public.children;
create policy "children: parent held delete" on public.children
  as restrictive for delete to authenticated
  using (public.has_role('parent') or public.is_staff());

-- Teacher verification documents: teacher held to upload/submit.
drop policy if exists "teacher documents own insert" on storage.objects;
create policy "teacher documents own insert" on storage.objects for insert
  to authenticated
  with check (bucket_id = 'teacher-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.has_role('teacher'));
drop policy if exists "teacher_documents own insert" on public.teacher_documents;
create policy "teacher_documents own insert" on public.teacher_documents
  for insert to authenticated
  with check (teacher_id = auth.uid() and public.has_role('teacher')
    and status = 'uploaded');
drop policy if exists "teacher_documents own update" on public.teacher_documents;
create policy "teacher_documents own update" on public.teacher_documents
  for update to authenticated
  using (teacher_id = auth.uid() or public.is_staff())
  with check (public.is_staff()
    or (teacher_id = auth.uid() and status = 'uploaded'
        and public.has_role('teacher')));

-- Reviews / live rooms / check-in: teacher held or staff.
drop policy if exists "review_replies: teacher can reply to their own review"
  on public.review_replies;
create policy "review_replies: teacher can reply to their own review"
  on public.review_replies
  for insert with check (auth.uid() = teacher_id and public.has_role('teacher')
    and exists (select 1 from public.reviews r
                 where r.id = review_replies.review_id
                   and r.teacher_id = review_replies.teacher_id));
drop policy if exists "live_rooms: create own room" on public.live_rooms;
create policy "live_rooms: create own room" on public.live_rooms
  for insert with check (
    (kind = 'broadcast' and host_id = auth.uid()
       and (public.has_role('teacher') or public.is_staff()))
    or (kind = 'lesson' and exists (
      select 1 from public.bookings b where b.id = live_rooms.booking_id
        and b.teacher_id = live_rooms.host_id
        and b.status in ('confirmed','completed')
        and (b.teacher_id = auth.uid() or b.parent_id = auth.uid()))));
drop policy if exists "checkin_sessions: teacher manages own sessions"
  on public.checkin_sessions;
create policy "checkin_sessions: teacher manages own sessions"
  on public.checkin_sessions
  for all using (auth.uid() = teacher_id
                 and (public.has_role('teacher') or public.is_staff()))
  with check (auth.uid() = teacher_id
              and (public.has_role('teacher') or public.is_staff()));

-- ---------- 10. booking guard: held roles, parent rule by child_id ----
-- Latest guard_booking_payment = 20261229090000 body patched by
-- 20261229200000 (self-booking) and 20261230160000 (price types).
-- Patch exact fragments, like those migrations did:
--   * child_id set  -> booking AS PARENT: parent must be held and the
--     child must be theirs.
--   * child_id null -> booking FOR SELF: learner must be held.
--   * booked teacher must HOLD teacher (not only primary) and be
--     verified + enabled.
do $$
declare def text;
begin
  select pg_get_functiondef(oid) into def from pg_proc
   where proname = 'guard_booking_payment'
     and pronamespace = 'public'::regnamespace;
  if def is null then raise exception 'guard_booking_payment missing'; end if;
  if def like '%v_additional%' then return; end if; -- already applied

  def := replace(def,
    'v_child_name text; v_teacher_name text; v_teacher_price int; v_role text; v_self_name text; v_price_type text; v_ad_price int; v_ad_type text; v_ad_teacher uuid;',
    'v_child_name text; v_teacher_name text; v_teacher_price int; v_role text; v_self_name text; v_price_type text; v_ad_price int; v_ad_type text; v_ad_teacher uuid; v_additional text[];');

  def := replace(def, $old$
      select role, name into v_role, v_self_name from public.profiles
       where id = new.parent_id;
      if v_role = 'parent' then
        select name into v_child_name from public.children
         where id = new.child_id and parent_id = new.parent_id;
        if v_child_name is null then
          raise exception 'Parent must choose one of their own children.';
        end if;
      elsif v_role = 'learner' then
        new.child_id := null;
        v_child_name := coalesce(nullif(trim(v_self_name), ''), 'Student');
      else
        raise exception 'Only a student or parent can request a lesson.';
      end if;$old$, $new$
      select role::text, name, additional_roles
        into v_role, v_self_name, v_additional from public.profiles
       where id = new.parent_id;
      if new.child_id is not null then
        -- Booking for a child = booking as parent: parent role held.
        if not (v_role = 'parent' or 'parent' = any (v_additional)) then
          raise exception 'Only a parent can book for a child.';
        end if;
        select name into v_child_name from public.children
         where id = new.child_id and parent_id = new.parent_id;
        if v_child_name is null then
          raise exception 'Parent must choose one of their own children.';
        end if;
      elsif v_role = 'learner' or 'learner' = any (v_additional) then
        -- Booking for self = booking as student: learner role held.
        v_child_name := coalesce(nullif(trim(v_self_name), ''), 'Student');
      else
        raise exception 'Only a student or parent can request a lesson. Add the student role to book for yourself.';
      end if;$new$);

  def := replace(def,
    $old$and p.role='teacher' and coalesce(p.is_disabled,false)=false;$old$,
    $new$and (p.role='teacher' or 'teacher' = any (p.additional_roles))
         and coalesce(p.is_disabled,false)=false;$new$);

  if def not like '%v_additional%'
     or def not like '%Booking for a child%'
     or def not like '%teacher'' = any (p.additional_roles)%' then
    raise exception 'guard_booking_payment multi-role patch did not apply';
  end if;
  execute def;
end $$;

-- ---------- 11. verification submit: teacher held ----------
do $$
declare def text;
begin
  select pg_get_functiondef(oid) into def from pg_proc
   where proname = 'submit_teacher_verification'
     and pronamespace = 'public'::regnamespace;
  if def is null then raise exception 'submit_teacher_verification missing'; end if;
  if def like '%has_role%' then return; end if;
  def := replace(def,
    $old$if v_uid is null or public.caller_role() <> 'teacher' then$old$,
    $new$if v_uid is null or not public.has_role('teacher') then$new$);
  if def not like '%has_role%' then
    raise exception 'submit_teacher_verification patch did not apply';
  end if;
  execute def;
end $$;

do $$
declare def text;
begin
  select pg_get_functiondef(oid) into def from pg_proc
   where proname = 'submit_teacher_verification_bot'
     and pronamespace = 'public'::regnamespace;
  if def is null then return; end if;
  if def like '%profile_has_role%' then return; end if;
  def := replace(def,
    $old$where id = p_teacher_id and role = 'teacher'$old$,
    $new$where id = p_teacher_id and public.profile_has_role(p_teacher_id, 'teacher')$new$);
  if def not like '%profile_has_role%' then
    raise exception 'submit_teacher_verification_bot patch did not apply';
  end if;
  execute def;
end $$;

-- ---------- 12. bot RPCs (20261231080000): held-role checks ----------
-- bot_decide_payment / bot_decide_teacher already flow through
-- decide_payment / decide_teacher_verification -> is_staff() (now
-- held-admin aware), so they need no change.
do $$
declare def text;
begin
  -- bot_create_booking: learner/parent held; child present = as parent,
  -- child absent = as student (learner held). Guard re-checks both.
  select pg_get_functiondef(oid) into def from pg_proc
   where proname = 'bot_create_booking'
     and pronamespace = 'public'::regnamespace;
  if def is null then raise exception 'bot_create_booking missing'; end if;
  if def not like '%v_additional%' then
    def := replace(def,
      'declare v_t public.teachers; v_ad public.teacher_ads; v_role text; v_name text;',
      'declare v_t public.teachers; v_ad public.teacher_ads; v_role text; v_name text; v_additional text[];');
    def := replace(def, $old$
  select role,name into v_role,v_name from public.profiles where id=p_actor;
  if v_role not in ('learner','parent') then raise exception 'Only a student or parent can book.'; end if;$old$, $new$
  select role::text,name,additional_roles into v_role,v_name,v_additional
    from public.profiles where id=p_actor;
  if p_child is not null then
    if not (v_role='parent' or 'parent' = any (v_additional)) then
      raise exception 'Only a parent can book for a child.';
    end if;
  elsif not (v_role='learner' or 'learner' = any (v_additional)) then
    raise exception 'Only a student can book for themselves. Parents choose a child.';
  end if;$new$);
    def := replace(def,
      $old$values(p_actor,case when v_role='parent' then p_child else null end,$old$,
      $new$values(p_actor,p_child,$new$);
    if def not like '%v_additional%' then
      raise exception 'bot_create_booking patch did not apply';
    end if;
    execute def;
  end if;

  -- bot_create_ad: teacher held.
  select pg_get_functiondef(oid) into def from pg_proc
   where proname = 'bot_create_ad' and pronamespace = 'public'::regnamespace;
  if def is not null and def not like '%profile_has_role%' then
    def := replace(def,
      $old$if not exists(select 1 from public.profiles where id=p_actor and role='teacher') then$old$,
      $new$if not public.profile_has_role(p_actor,'teacher') then$new$);
    if def not like '%profile_has_role%' then
      raise exception 'bot_create_ad patch did not apply';
    end if;
    execute def;
  end if;

  -- bot_add_child: parent held.
  select pg_get_functiondef(oid) into def from pg_proc
   where proname = 'bot_add_child' and pronamespace = 'public'::regnamespace;
  if def is not null and def not like '%profile_has_role%' then
    def := replace(def,
      $old$if not exists(select 1 from public.profiles where id=p_actor and role='parent') then$old$,
      $new$if not public.profile_has_role(p_actor,'parent') then$new$);
    if def not like '%profile_has_role%' then
      raise exception 'bot_add_child patch did not apply';
    end if;
    execute def;
  end if;
end $$;

commit;
