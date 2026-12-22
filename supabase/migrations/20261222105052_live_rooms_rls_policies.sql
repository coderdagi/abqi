alter table public.live_rooms enable row level security;

-- Broadcast classes are discoverable by everyone (same as the old public
-- "Live classes" board); lesson rooms are only visible to the two people
-- on that booking, or staff.
create policy "live_rooms: read access"
  on public.live_rooms for select
  using (
    kind = 'broadcast'
    or host_id = auth.uid()
    or is_staff()
    or exists (
      select 1 from public.bookings b
      where b.id = live_rooms.booking_id and b.parent_id = auth.uid()
    )
  );

-- A teacher can open their own broadcast room. A lesson room can only be
-- created for a real booking, by one of the two people actually on it, and
-- the host must be that booking's assigned teacher.
create policy "live_rooms: create own room"
  on public.live_rooms for insert
  with check (
    (kind = 'broadcast' and host_id = auth.uid())
    or (
      kind = 'lesson'
      and exists (
        select 1 from public.bookings b
        where b.id = booking_id
          and b.teacher_id = host_id
          and (b.teacher_id = auth.uid() or b.parent_id = auth.uid())
      )
    )
  );

create policy "live_rooms: host manages own room"
  on public.live_rooms for update
  using (host_id = auth.uid() or is_staff())
  with check (host_id = auth.uid() or is_staff());

create policy "live_rooms: host deletes own room"
  on public.live_rooms for delete
  using (host_id = auth.uid() or is_staff());
