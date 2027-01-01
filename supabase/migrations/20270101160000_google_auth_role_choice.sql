-- Google sign-in (Supabase Auth OAuth provider) alongside Telegram/manual.
--
-- Safety contract:
--   * A brand-new Google (or email) user has NO chosen role yet. The
--     profile is created with role_choice_pending = true and a placeholder
--     primary role; profile_roles() returns '{}' while pending, so no
--     role-gated RLS treats them as a learner/teacher/parent until they
--     pick Teacher / Student / Parent (multi-select) via
--     complete_role_choice(). Nothing is silently defaulted.
--   * Same verified email: Supabase Auth automatic linking attaches the
--     Google identity to the existing auth user, so no new profile row is
--     created and roles/telegram_id/owner status are untouched.
--   * Existing Telegram/manual account: the signed-in user links Google
--     with linkIdentity() (manual linking must be enabled in Auth
--     settings) -- same user id, same profile, no duplicate account.
--   * The owner stays one fixed account: complete_role_choice() refuses
--     owner/admin profiles and can never grant admin/owner.
--   * Telegram/admin-created accounts carry role metadata, so they are
--     never pending (unchanged behaviour).
--
-- Dashboard steps (docs/google-auth.md): enable the Google provider with
-- the Google Cloud OAuth Client ID/Secret (Supabase only, never chat),
-- turn ON "Allow new users to sign up" + manual linking, and allow the
-- redirect URLs https://abqi.org.et/sign-in and abqi://auth-callback.
-- Until then the frontend keeps Google hidden (VITE_GOOGLE_ENABLED).

begin;

-- ---------- 1. pending flag ----------
alter table public.profiles
  add column if not exists role_choice_pending boolean not null default false;

comment on column public.profiles.role_choice_pending is
  'True for a brand-new Google/email account that has not chosen Teacher/Student/Parent yet. Cleared only by complete_role_choice().';

-- Only complete_role_choice() (abqi.role_rpc flag), the service role
-- (telegram-auth linking) or a system insert may change the flag.
create or replace function public.guard_role_choice_pending()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role_choice_pending is distinct from old.role_choice_pending
     and coalesce(current_setting('abqi.role_rpc', true), '') <> 'on'
     and auth.uid() is not null
     and auth.role() <> 'service_role' then
    raise exception 'Role choice is completed through sign-in only'
      using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard_role_choice_pending on public.profiles;
create trigger profiles_guard_role_choice_pending
  before update of role_choice_pending on public.profiles
  for each row execute function public.guard_role_choice_pending();

-- ---------- 2. handle_new_user: Google name/avatar + pending ----------
-- Based on the 20261231100000 version; adds provider-aware pending,
-- full_name/picture metadata (Google) and avatar_url.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role;
  v_additional text[] := '{}';
  v_has_role boolean;
  v_pending boolean;
  v_attempt int := 0;
begin
  v_has_role := coalesce(
    new.raw_user_meta_data ->> 'role' in ('learner', 'parent', 'teacher'),
    false);
  v_role := case when v_has_role
                 then (new.raw_user_meta_data ->> 'role')::public.app_role
                 else 'learner'::public.app_role end;
  -- Self-service sign-up without a chosen role (Google OAuth, or email
  -- if it is ever re-enabled) must choose before using the app.
  -- Telegram/manual creation always passes role metadata.
  v_pending := not v_has_role
    and coalesce(new.raw_app_meta_data ->> 'provider', '')
        in ('google', 'email');
  if jsonb_typeof(new.raw_user_meta_data -> 'roles') = 'array' then
    select coalesce(array_agg(x order by ord), '{}'::text[])
      into v_additional
      from (select x, min(ord) as ord
              from jsonb_array_elements_text(new.raw_user_meta_data -> 'roles')
                   with ordinality as t(x, ord)
             where x in ('learner', 'parent', 'teacher')
               and x <> v_role::text
             group by x) s;
  end if;
  loop
    begin
      insert into public.profiles
        (id, email, name, role, additional_roles, teacher_slug,
         avatar_url, role_choice_pending)
      values (new.id, new.email,
        left(coalesce(nullif(new.raw_user_meta_data ->> 'name', ''),
                      nullif(new.raw_user_meta_data ->> 'full_name', ''),
                      split_part(new.email, '@', 1)), 100),
        v_role,
        v_additional,
        case when v_role = 'teacher' or 'teacher' = any (v_additional) then
          case when v_attempt = 0 then substr(replace(new.id::text, '-', ''), 1, 10)
               else substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) end
        else null end,
        nullif(coalesce(new.raw_user_meta_data ->> 'avatar_url',
                        new.raw_user_meta_data ->> 'picture'), ''),
        v_pending);
      exit;
    exception when unique_violation then
      v_attempt := v_attempt + 1;
      if v_attempt > 5 then raise; end if;
    end;
  end loop;
  return new;
end $$;

-- ---------- 3. pending accounts hold no roles yet ----------
create or replace function public.profile_roles(p_user uuid)
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when coalesce(p.is_disabled, false)
                  or coalesce(p.role_choice_pending, false)
                then '{}'::text[]
      else array[p.role::text] || coalesce(
        (select array_agg(x order by ord)
           from unnest(p.additional_roles) with ordinality as t(x, ord)
          where x <> p.role::text), '{}'::text[])
      end
    from public.profiles p where p.id = p_user
  ), '{}'::text[])
$$;

-- ---------- 4. complete the role choice (multi-select) ----------
create or replace function public.complete_role_choice(p_roles text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_roles text[];
begin
  if v_uid is null then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  select coalesce(array_agg(x order by ord), '{}'::text[])
    into v_roles
    from (select x, min(ord) as ord
            from unnest(coalesce(p_roles, '{}'::text[]))
                 with ordinality as t(x, ord)
           where x in ('learner', 'parent', 'teacher')
           group by x) s;
  if cardinality(v_roles) = 0 then
    raise exception 'Choose Teacher, Student or Parent to continue.'
      using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if not found or coalesce(v_profile.is_disabled, false) then
    raise exception 'Account not found or disabled.' using errcode = '42501';
  end if;
  if v_profile.role in ('owner', 'admin') then
    raise exception 'Staff accounts do not choose a sign-up role.'
      using errcode = '42501';
  end if;
  if not coalesce(v_profile.role_choice_pending, false) then
    raise exception 'Roles already chosen for this account.'
      using errcode = '22023';
  end if;

  perform set_config('abqi.role_rpc', 'on', true);
  update public.profiles
     set role = v_roles[1]::public.app_role,
         additional_roles = v_roles[2:],
         role_choice_pending = false
   where id = v_uid
   returning * into v_profile;
  if 'teacher' = any (v_roles) then
    perform public.ensure_teacher_directory(v_uid);
  end if;
  perform set_config('abqi.role_rpc', 'off', true);

  insert into public.admin_audit_log (actor_id, action, target_id, detail)
  values (v_uid, 'role_choice_completed', v_uid,
          jsonb_build_object('roles', to_jsonb(v_roles)));

  return jsonb_build_object(
    'role', v_profile.role::text,
    'roles', to_jsonb(public.profile_roles(v_uid)));
end $$;
revoke all on function public.complete_role_choice(text[]) from public, anon;
grant execute on function public.complete_role_choice(text[]) to authenticated;

commit;
