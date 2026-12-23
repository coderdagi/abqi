-- ============================================================================
-- Abqi Phase 2 (PR A) — live-room / reviews RLS holes from the review (P2).
--
-- STATUS: NOT APPLIED TO PRODUCTION. See supabase/README.md.
--
-- Fixed here:
--   * Any authenticated user could create a broadcast live room (impersonating
--     a teacher class). Broadcast creation now requires the teacher role
--     (or staff), host = self.
--   * Lesson rooms could be created for any booking state; now the booking
--     must be accepted/awaiting_verification/confirmed/completed.
--   * live_rooms UPDATE did not re-validate kind/booking_id/host_id (room
--     squatting). A freeze trigger now pins them (staff excepted) and
--     enforces status transitions scheduled -> live -> ended.
--   * reviews.reviewer_name was free text (impersonation) and body was
--     unbounded. A trigger now stamps reviewer_name from the reviewer's
--     profile, pins booking/teacher/reviewer on update, and a length
--     check bounds the body.
--
-- DEFERRED (documented, not silently skipped):
--   * Realtime signaling write policy still allows any authenticated user
--     who can read a broadcast room to insert signaling messages, because
--     broadcast viewers legitimately send WebRTC answers/ICE candidates
--     (recv-only mode still signals). Binding inserts to the payload's
--     `from` field requires verifying the exact realtime.messages payload
--     shape against the live project first; guessing it here could break
--     every broadcast class. Follow-up: inspect payloads on staging, then
--     add a payload check (from = auth.uid(), kind restrictions per role).
-- ============================================================================

-- Broadcast creation: teachers/staff only. Lesson creation: parties to a
-- real, live booking only, hosted by the assigned teacher.
drop policy if exists "live_rooms: create own room" on public.live_rooms;
create policy "live_rooms: create own room"
  on public.live_rooms for insert
  with check (
    (
      kind = 'broadcast'
      and host_id = auth.uid()
      and (public.current_app_role() = 'teacher' or public.is_staff())
    )
    or (
      kind = 'lesson'
      and exists (
        select 1 from public.bookings b
        where b.id = booking_id
          and b.teacher_id = host_id
          and (b.teacher_id = auth.uid() or b.parent_id = auth.uid())
          and b.status in ('accepted', 'awaiting_verification', 'confirmed', 'completed')
      )
    )
  );

create or replace function public.guard_live_room_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_staff() then
    if new.kind is distinct from old.kind
       or new.booking_id is distinct from old.booking_id
       or new.host_id is distinct from old.host_id then
      raise exception 'live_rooms: kind/booking_id/host_id cannot be changed';
    end if;
    if new.status is distinct from old.status and not (
      (old.status = 'scheduled' and new.status in ('live', 'ended'))
      or (old.status = 'live' and new.status = 'ended')
    ) then
      raise exception 'live_rooms: status transition % -> % is not allowed',
        old.status, new.status;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists live_rooms_guard_row on public.live_rooms;
create trigger live_rooms_guard_row before update on public.live_rooms
  for each row execute function public.guard_live_room_row();

-- Reviews: reviewer_name always comes from the profile, never the client.
create or replace function public.guard_review_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and not public.is_staff() then
    if new.booking_id is distinct from old.booking_id
       or new.teacher_id is distinct from old.teacher_id
       or new.reviewer_id is distinct from old.reviewer_id then
      raise exception 'reviews: booking/teacher/reviewer cannot be changed';
    end if;
  end if;
  select name into v_name from public.profiles where id = new.reviewer_id;
  if v_name is not null and btrim(v_name) <> '' then
    new.reviewer_name := v_name;
  end if;
  return new;
end;
$$;

drop trigger if exists reviews_guard_row on public.reviews;
create trigger reviews_guard_row before insert or update on public.reviews
  for each row execute function public.guard_review_row();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'reviews_body_length_check'
      and conrelid = 'public.reviews'::regclass
  ) then
    alter table public.reviews
      add constraint reviews_body_length_check
      check (char_length(body) <= 2000) not valid;
  end if;
end $$;
