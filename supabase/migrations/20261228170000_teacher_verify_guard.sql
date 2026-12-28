-- Only admin/owner can verify a teacher. Found by e2e test 2026-12-28:
-- a teacher could PATCH their own teachers row to verified=true.
-- Also protects rating/reviews cache (only the reviews trigger may change it).
create or replace function public.guard_teacher_verification()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or auth.role() = 'service_role' or public.is_staff() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if coalesce(new.verified,false) then
      raise exception 'Only admin/owner can verify a teacher.' using errcode='42501';
    end if;
    new.rating := 0; new.reviews := 0;
    return new;
  end if;
  if new.verified is distinct from old.verified then
    raise exception 'Only admin/owner can verify a teacher.' using errcode='42501';
  end if;
  if (new.rating is distinct from old.rating or new.reviews is distinct from old.reviews)
     and pg_trigger_depth() <= 1 then
    raise exception 'Teacher rating comes from real reviews only.' using errcode='42501';
  end if;
  return new;
end $$;
drop trigger if exists guard_teacher_verification on public.teachers;
create trigger guard_teacher_verification
  before insert or update on public.teachers
  for each row execute function public.guard_teacher_verification();
