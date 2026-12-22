-- Secures the WebRTC signaling channel itself, not just the room row.
-- Each live room's browser clients open a *private* Supabase Realtime
-- channel named 'live-room:<room id>' to exchange SDP offers/answers and
-- ICE candidates. Realtime Authorization checks these policies against
-- realtime.messages for every subscribe/send on a private channel, so
-- only someone who could already read that live_rooms row can join the
-- signaling — a stranger can never listen in or inject fake signals.
create policy "live_rooms: realtime read access"
  on realtime.messages for select
  to authenticated
  using (
    exists (
      select 1 from public.live_rooms r
      where realtime.topic() = 'live-room:' || r.id::text
        and (
          r.kind = 'broadcast'
          or r.host_id = auth.uid()
          or is_staff()
          or exists (
            select 1 from public.bookings b
            where b.id = r.booking_id and b.parent_id = auth.uid()
          )
        )
    )
  );

create policy "live_rooms: realtime write access"
  on realtime.messages for insert
  to authenticated
  with check (
    exists (
      select 1 from public.live_rooms r
      where realtime.topic() = 'live-room:' || r.id::text
        and (
          r.kind = 'broadcast'
          or r.host_id = auth.uid()
          or is_staff()
          or exists (
            select 1 from public.bookings b
            where b.id = r.booking_id and b.parent_id = auth.uid()
          )
        )
    )
  );
