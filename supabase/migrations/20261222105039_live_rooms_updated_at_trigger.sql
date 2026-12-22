drop trigger if exists live_rooms_set_updated_at on public.live_rooms;
create trigger live_rooms_set_updated_at
  before update on public.live_rooms
  for each row execute function public.set_updated_at();
