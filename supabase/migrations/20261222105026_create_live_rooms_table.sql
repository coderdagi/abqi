-- Real, native, in-platform live video rooms — replaces the old
-- "paste a YouTube/Zoom/Jitsi link" live-classes feature. No external
-- service, no external account: the room is just a row here plus a
-- Supabase Realtime channel used for WebRTC signaling (see
-- live_rooms_realtime_authorization.sql).
--
-- kind = 'lesson'    — one room per real booking, both sides send+receive
--                       video (a real 1:1/small-group tutoring call).
-- kind = 'broadcast' — a teacher-hosted class any learner/parent can watch;
--                       the host sends video, viewers receive only.
create table if not exists public.live_rooms (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('lesson', 'broadcast')),
  booking_id uuid references public.bookings(id) on delete cascade,
  host_id uuid not null references public.profiles(id) on delete cascade,
  host_name text not null,
  title text not null,
  subject text,
  description text,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended')),
  scheduled_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint live_rooms_booking_id_key unique (booking_id),
  constraint live_rooms_lesson_requires_booking check (kind <> 'lesson' or booking_id is not null)
);

comment on table public.live_rooms is
  'Native Abqi video rooms. Signaling happens over a private Supabase Realtime channel named live-room:<id> — see the realtime.messages RLS policies.';

create index if not exists live_rooms_host_id_idx on public.live_rooms (host_id);
create index if not exists live_rooms_status_idx on public.live_rooms (status);
