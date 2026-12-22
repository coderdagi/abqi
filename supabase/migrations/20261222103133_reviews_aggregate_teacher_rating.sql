-- Recomputes public.teachers.rating / reviews straight from the real
-- reviews table — no more manually-set, fabricated numbers.
create or replace function public.recalc_teacher_rating(p_teacher_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.teachers
  set rating = coalesce(
        (select round(avg(stars)::numeric, 2) from public.reviews where teacher_id = p_teacher_id),
        0
      ),
      reviews = (select count(*) from public.reviews where teacher_id = p_teacher_id)
  where id = p_teacher_id::text;
end;
$$;

create or replace function public.reviews_recalc_teacher_rating_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recalc_teacher_rating(old.teacher_id);
    return old;
  end if;

  perform public.recalc_teacher_rating(new.teacher_id);
  if tg_op = 'UPDATE' and old.teacher_id is distinct from new.teacher_id then
    perform public.recalc_teacher_rating(old.teacher_id);
  end if;
  return new;
end;
$$;

drop trigger if exists reviews_recalc_teacher_rating on public.reviews;
create trigger reviews_recalc_teacher_rating
  after insert or update of stars, teacher_id or delete on public.reviews
  for each row execute function public.reviews_recalc_teacher_rating_trigger();
