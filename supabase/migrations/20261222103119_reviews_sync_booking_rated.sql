-- Keeps the existing bookings.rated / rated_at cache (used by the Lessons
-- page to know which lessons still need a rating) in sync with the real
-- reviews table, so a real review row is now the only way that cache can
-- change — no more direct, comment-less writes to bookings.rated.
create or replace function public.sync_booking_rated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    update public.bookings set rated = 0, rated_at = null where id = old.booking_id;
    return old;
  end if;

  update public.bookings set rated = new.stars, rated_at = new.updated_at where id = new.booking_id;
  return new;
end;
$$;

drop trigger if exists reviews_sync_booking_rated on public.reviews;
create trigger reviews_sync_booking_rated
  after insert or update of stars or delete on public.reviews
  for each row execute function public.sync_booking_rated();
