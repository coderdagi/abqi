-- Owner may sign in as ANY teacher/student/parent, including disabled and
-- must-change-password accounts (owner-impersonate temporarily unbans and
-- re-bans on exit). While impersonating, the disabled flag must not null the
-- target's own role, or the owner sees an empty account. is_staff() is
-- unchanged: still false while impersonating, so payment approval and
-- teacher verification decisions stay blocked.
create or replace function public.caller_role() returns text
language sql stable security definer set search_path = public as $$
  select role::text from public.profiles
  where id = auth.uid()
    and (coalesce(is_disabled,false) = false or public.is_impersonating());
$$;

create or replace function public.profile_roles(p_user uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when coalesce(p.is_disabled, false)
       and not (p_user = auth.uid() and public.is_impersonating())
      then '{}'::text[]
      else array[p.role::text] || coalesce(
        (select array_agg(x order by ord)
           from unnest(p.additional_roles) with ordinality as t(x, ord)
          where x <> p.role::text), '{}'::text[])
      end
    from public.profiles p where p.id = p_user
  ), '{}'::text[])
$$;

-- Backstop: if Exit never happens, re-ban a temporarily-unbanned disabled
-- account once the 30-minute impersonation expires and clear the claim.
create or replace function public.expire_impersonations() returns integer
language plpgsql security definer set search_path = public, auth as $$
declare n integer;
begin
  with expired as (
    select id,
      raw_app_meta_data->>'impersonated_by' as by_id,
      coalesce((raw_app_meta_data->>'impersonation_was_disabled')::boolean, false) as was_disabled
    from auth.users
    where raw_app_meta_data->>'impersonated_by' is not null
      and (raw_app_meta_data->>'impersonation_expires')::timestamptz <= now()
  ), upd as (
    update auth.users u set
      banned_until = case when e.was_disabled
        then now() + interval '100 years' else u.banned_until end,
      raw_app_meta_data = u.raw_app_meta_data
        - 'impersonated_by' - 'impersonation_expires'
        - 'impersonation_was_disabled' - 'impersonation_must_change',
      updated_at = now()
    from expired e
    where u.id = e.id
    returning u.id, e.by_id, e.was_disabled
  ), aud as (
    insert into public.admin_audit_log (actor_id, action, target_id, detail)
    select by_id::uuid, 'impersonation_expired', id,
      jsonb_build_object('was_disabled', was_disabled, 'rebanned', was_disabled)
    from upd
    returning 1
  )
  select count(*) into n from upd;
  return n;
end $$;
revoke all on function public.expire_impersonations() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'expire-impersonations') then
    perform cron.unschedule('expire-impersonations');
  end if;
  perform cron.schedule(
    'expire-impersonations', '*/5 * * * *',
    'select public.expire_impersonations()'
  );
end $$;
