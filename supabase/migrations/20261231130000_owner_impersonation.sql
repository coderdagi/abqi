-- Owner impersonation safety: while JWT app_metadata.impersonated_by is active,
-- is_staff() is false -> decide_payment + decide_teacher_verification blocked.
create or replace function public.is_impersonating() returns boolean
language sql stable as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'impersonated_by') is not null
    and (auth.jwt() -> 'app_metadata' ->> 'impersonation_expires')::timestamptz > now(), false)
$$;
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select not public.is_impersonating() and exists (select 1 from public.profiles
    where id = auth.uid() and coalesce(is_disabled,false)=false
      and (role in ('admin','owner') or 'admin' = any(additional_roles)))
$$;
