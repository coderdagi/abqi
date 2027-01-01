-- In-app messaging: one private conversation per booking, between the
-- teacher and the learner/parent who booked. Staff (admin/owner) can read
-- every conversation for safety oversight but can never send as a party.
-- New messages notify the recipient in-app + Telegram DM via notify_user
-- (no message body in the DM), deduped per conversation for 15 minutes.
-- Manual payment approval, Telegram/manual login and the single fixed
-- owner are untouched.
--
-- Schema contract (web/Mini App + Expo app share this):
--   conversations(id, booking_id unique, teacher_id, learner_id,
--                 last_message_at, created_at)
--   messages(id, conversation_id, sender_id, body 1-2000, created_at, read_at)
--   message_blocks(blocker_id, blocked_id, created_at)
--   rpc get_or_create_conversation(p_booking_id uuid) -> conversations row
--   rpc list_my_conversations() / get_conversation(p_conversation_id uuid)
--   rpc mark_conversation_read(p_conversation_id uuid) -> integer
--   rpc report_conversation(p_conversation_id, p_message, p_message_id)

begin;

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique
    references public.bookings (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  learner_id uuid not null references public.profiles (id) on delete cascade,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (teacher_id <> learner_id)
);
create index if not exists conversations_teacher_idx
  on public.conversations (teacher_id, last_message_at desc);
create index if not exists conversations_learner_idx
  on public.conversations (learner_id, last_message_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null
    references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists messages_conversation_idx
  on public.messages (conversation_id, created_at desc);
create index if not exists messages_unread_idx
  on public.messages (conversation_id, sender_id) where read_at is null;

create table if not exists public.message_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- Safety reports can point at the exact conversation/message reported.
alter table public.safety_reports
  add column if not exists conversation_id uuid
    references public.conversations (id) on delete set null,
  add column if not exists message_id uuid
    references public.messages (id) on delete set null;

-- Notifications gain a dedicated kind for new messages.
alter table public.notifications
  drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (kind in (
    'booking','payment','lesson','payout','need','support','system',
    'verification','message'
  ));

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.message_blocks enable row level security;
revoke all on public.conversations, public.messages, public.message_blocks
  from public, anon;
grant select on public.conversations to authenticated;
grant select, insert, update on public.messages to authenticated;
grant select, insert, delete on public.message_blocks to authenticated;

-- Conversations: parties read their own; staff read all (oversight).
-- No client insert/update/delete: creation only via the RPC below.
drop policy if exists "conversations: party or staff read" on public.conversations;
create policy "conversations: party or staff read" on public.conversations
  for select to authenticated
  using (
    (auth.uid() in (teacher_id, learner_id) and public.caller_role() is not null)
    or public.is_staff()
  );

-- Messages: parties + staff read.
drop policy if exists "messages: party or staff read" on public.messages;
create policy "messages: party or staff read" on public.messages
  for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (
          (auth.uid() in (c.teacher_id, c.learner_id)
            and public.caller_role() is not null)
          or public.is_staff()
        )
    )
  );

-- Block lookup for policies: message_blocks RLS hides other people's
-- blocks, so a plain subquery in the send policy would never see a block
-- created by the other party. This definer helper sees it, but only
-- answers for a party to the pair (or staff).
create or replace function public.message_block_exists(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (auth.uid() in (p_a, p_b) or public.is_staff()) and exists (
    select 1 from public.message_blocks mb
    where (mb.blocker_id = p_a and mb.blocked_id = p_b)
       or (mb.blocker_id = p_b and mb.blocked_id = p_a)
  )
$$;
revoke all on function public.message_block_exists(uuid, uuid) from public, anon;
grant execute on function public.message_block_exists(uuid, uuid) to authenticated;

-- Messages: only a booking party may send, only as themselves, only while
-- the booking is not cancelled/declined, and never across a block in
-- either direction. Staff who are not a party cannot send.
drop policy if exists "messages: party sends" on public.messages;
create policy "messages: party sends" on public.messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.caller_role() is not null
    and exists (
      select 1
      from public.conversations c
      join public.bookings b on b.id = c.booking_id
      where c.id = conversation_id
        and auth.uid() in (c.teacher_id, c.learner_id)
        and b.status not in ('cancelled', 'declined')
        and not public.message_block_exists(c.teacher_id, c.learner_id)
    )
  );

-- Messages: the recipient may mark incoming messages read. The guard
-- trigger below restricts the change to read_at only.
drop policy if exists "messages: recipient marks read" on public.messages;
create policy "messages: recipient marks read" on public.messages
  for update to authenticated
  using (
    sender_id <> auth.uid()
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and auth.uid() in (c.teacher_id, c.learner_id)
    )
  )
  with check (
    sender_id <> auth.uid()
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and auth.uid() in (c.teacher_id, c.learner_id)
    )
  );

-- Blocks: you manage and see only blocks you created.
drop policy if exists "message blocks: own read" on public.message_blocks;
create policy "message blocks: own read" on public.message_blocks
  for select to authenticated using (blocker_id = auth.uid());
drop policy if exists "message blocks: own insert" on public.message_blocks;
create policy "message blocks: own insert" on public.message_blocks
  for insert to authenticated
  with check (blocker_id = auth.uid() and public.caller_role() is not null);
drop policy if exists "message blocks: own delete" on public.message_blocks;
create policy "message blocks: own delete" on public.message_blocks
  for delete to authenticated using (blocker_id = auth.uid());

-- Guard: trim body, rate-limit sends, and allow read_at-only updates.
create or replace function public.guard_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_recent integer;
begin
  if tg_op = 'INSERT' then
    new.body := trim(new.body);
    if char_length(new.body) < 1 then
      raise exception 'Write a message first.';
    end if;
    if char_length(new.body) > 2000 then
      raise exception 'Message is too long (2000 characters max).';
    end if;
    new.read_at := null;
    select count(*) into v_recent from public.messages
     where sender_id = new.sender_id
       and created_at > now() - interval '1 minute';
    if v_recent >= 30 then
      raise exception 'Too many messages. Please wait a minute.';
    end if;
    return new;
  end if;
  -- UPDATE: only read_at may change, from null to a timestamp, and only
  -- by the recipient (RLS already limits who can attempt the update).
  if new.id is distinct from old.id
     or new.conversation_id is distinct from old.conversation_id
     or new.sender_id is distinct from old.sender_id
     or new.body is distinct from old.body
     or new.created_at is distinct from old.created_at then
    raise exception 'Messages cannot be edited.';
  end if;
  if old.read_at is not null and new.read_at is distinct from old.read_at then
    raise exception 'Read time cannot be changed.';
  end if;
  return new;
end $$;
revoke all on function public.guard_message() from public, anon, authenticated;
drop trigger if exists guard_message on public.messages;
create trigger guard_message before insert or update on public.messages
  for each row execute function public.guard_message();

-- Open (or fetch) the conversation for a booking. Only the booking's
-- teacher and the learner/parent who booked, and only while the booking
-- is not cancelled/declined.
create or replace function public.get_or_create_conversation(p_booking_id uuid)
returns public.conversations
language plpgsql security definer set search_path = public as $$
declare
  v_booking public.bookings;
  v_conversation public.conversations;
begin
  if auth.uid() is null or public.caller_role() is null then
    raise exception 'Sign in to message.';
  end if;
  select * into v_booking from public.bookings where id = p_booking_id;
  if not found then
    raise exception 'Booking not found.';
  end if;
  if v_booking.teacher_id is null then
    raise exception 'This booking has no teacher yet.';
  end if;
  if auth.uid() not in (v_booking.parent_id, v_booking.teacher_id) then
    raise exception 'Only the teacher and the learner or parent on this booking can message.';
  end if;
  if v_booking.status in ('cancelled', 'declined') then
    raise exception 'This booking is % — messaging is closed.', v_booking.status;
  end if;
  insert into public.conversations (booking_id, teacher_id, learner_id)
  values (v_booking.id, v_booking.teacher_id, v_booking.parent_id)
  on conflict (booking_id) do nothing;
  select * into v_conversation from public.conversations
   where booking_id = v_booking.id;
  return v_conversation;
end $$;
revoke all on function public.get_or_create_conversation(uuid)
  from public, anon;
grant execute on function public.get_or_create_conversation(uuid)
  to authenticated;

-- Conversation summaries with the other party's name/avatar (profiles are
-- own/staff-read only, so names come through this definer function; no
-- email, phone or Telegram id is exposed). Staff see every conversation.
create or replace function public.conversation_summaries()
returns table (
  id uuid,
  booking_id uuid,
  teacher_id uuid,
  learner_id uuid,
  teacher_name text,
  learner_name text,
  other_id uuid,
  other_name text,
  other_avatar_url text,
  subject text,
  booking_status text,
  last_message_at timestamptz,
  created_at timestamptz,
  last_message_body text,
  last_message_sender_id uuid,
  unread_count integer,
  blocked_by_me boolean,
  messaging_blocked boolean
)
language sql stable security definer set search_path = public as $$
  select
    c.id, c.booking_id, c.teacher_id, c.learner_id,
    coalesce(nullif(tp.name, ''), nullif(b.teacher_name, ''), 'Teacher'),
    coalesce(nullif(lp.name, ''), nullif(b.child_name, ''), 'Learner'),
    case when auth.uid() = c.teacher_id then c.learner_id else c.teacher_id end,
    case when auth.uid() = c.teacher_id
      then coalesce(nullif(lp.name, ''), nullif(b.child_name, ''), 'Learner')
      else coalesce(nullif(tp.name, ''), nullif(b.teacher_name, ''), 'Teacher')
    end,
    case when auth.uid() = c.teacher_id then lp.avatar_url else tp.avatar_url end,
    b.subject, b.status, c.last_message_at, c.created_at,
    lm.body, lm.sender_id,
    coalesce(u.cnt, 0)::integer,
    exists (select 1 from public.message_blocks mb
            where mb.blocker_id = auth.uid()
              and mb.blocked_id in (c.teacher_id, c.learner_id)
              and mb.blocked_id <> auth.uid()),
    exists (select 1 from public.message_blocks mb
            where (mb.blocker_id = c.teacher_id and mb.blocked_id = c.learner_id)
               or (mb.blocker_id = c.learner_id and mb.blocked_id = c.teacher_id))
  from public.conversations c
  join public.bookings b on b.id = c.booking_id
  left join public.profiles tp on tp.id = c.teacher_id
  left join public.profiles lp on lp.id = c.learner_id
  left join lateral (
    select m.body, m.sender_id from public.messages m
    where m.conversation_id = c.id
    order by m.created_at desc, m.id desc limit 1
  ) lm on true
  left join lateral (
    select count(*) as cnt from public.messages m
    where m.conversation_id = c.id
      and m.sender_id <> auth.uid() and m.read_at is null
  ) u on true
  where (auth.uid() in (c.teacher_id, c.learner_id)
          and public.caller_role() is not null)
     or public.is_staff()
$$;
revoke all on function public.conversation_summaries()
  from public, anon, authenticated;

create or replace function public.list_my_conversations()
returns table (
  id uuid, booking_id uuid, teacher_id uuid, learner_id uuid,
  teacher_name text, learner_name text, other_id uuid, other_name text,
  other_avatar_url text, subject text, booking_status text,
  last_message_at timestamptz, created_at timestamptz,
  last_message_body text, last_message_sender_id uuid,
  unread_count integer, blocked_by_me boolean, messaging_blocked boolean
)
language sql stable security definer set search_path = public as $$
  select * from public.conversation_summaries()
  order by last_message_at desc
  limit 200
$$;
revoke all on function public.list_my_conversations() from public, anon;
grant execute on function public.list_my_conversations() to authenticated;

create or replace function public.get_conversation(p_conversation_id uuid)
returns table (
  id uuid, booking_id uuid, teacher_id uuid, learner_id uuid,
  teacher_name text, learner_name text, other_id uuid, other_name text,
  other_avatar_url text, subject text, booking_status text,
  last_message_at timestamptz, created_at timestamptz,
  last_message_body text, last_message_sender_id uuid,
  unread_count integer, blocked_by_me boolean, messaging_blocked boolean
)
language sql stable security definer set search_path = public as $$
  select * from public.conversation_summaries() s
  where s.id = p_conversation_id
$$;
revoke all on function public.get_conversation(uuid) from public, anon;
grant execute on function public.get_conversation(uuid) to authenticated;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns integer
language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  if auth.uid() is null then raise exception 'Sign in to message.'; end if;
  if not exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id
      and auth.uid() in (c.teacher_id, c.learner_id)
  ) then
    raise exception 'Conversation not found.';
  end if;
  update public.messages
     set read_at = now()
   where conversation_id = p_conversation_id
     and sender_id <> auth.uid()
     and read_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- Report a conversation (optionally one message) into the existing staff
-- safety queue. The message body is not copied; staff read the thread.
create or replace function public.report_conversation(
  p_conversation_id uuid,
  p_message text default null,
  p_message_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_recent integer;
  v_text text := trim(coalesce(p_message, ''));
begin
  if auth.uid() is null or public.caller_role() is null then
    raise exception 'Sign in to send a report.';
  end if;
  if not exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id
      and (auth.uid() in (c.teacher_id, c.learner_id) or public.is_staff())
  ) then
    raise exception 'Conversation not found.';
  end if;
  if p_message_id is not null and not exists (
    select 1 from public.messages m
    where m.id = p_message_id and m.conversation_id = p_conversation_id
  ) then
    raise exception 'Message not found in this conversation.';
  end if;
  if char_length(v_text) < 10 then
    v_text := 'Report about a message conversation. Please review this thread.';
  end if;
  select count(*) into v_recent from public.safety_reports
   where reporter_id = auth.uid() and created_at > now() - interval '1 hour';
  if v_recent >= 5 then
    raise exception 'Too many reports. Please call 0995270894.';
  end if;
  insert into public.safety_reports
    (reporter_id, kind, message, conversation_id, message_id)
  values (auth.uid(), 'safety', left(v_text, 4000),
          p_conversation_id, p_message_id)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.report_conversation(uuid, text, uuid)
  from public, anon;
grant execute on function public.report_conversation(uuid, text, uuid)
  to authenticated;

-- After a message lands: bump last_message_at and notify the recipient
-- (in-app + Telegram queue via notify_user; no message body in the DM).
-- Deduped: one unread "new message" notification per conversation per
-- 15 minutes, so a burst of messages sends one DM.
create or replace function public.notify_new_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_conversation public.conversations;
  v_recipient uuid;
  v_sender_name text;
begin
  update public.conversations
     set last_message_at = new.created_at
   where id = new.conversation_id
  returning * into v_conversation;
  v_recipient := case when new.sender_id = v_conversation.teacher_id
                      then v_conversation.learner_id
                      else v_conversation.teacher_id end;
  begin
    if exists (
      select 1 from public.notifications n
      where n.user_id = v_recipient
        and n.event_type = 'new_message'
        and n.link = '/messages/' || new.conversation_id
        and n.read_at is null
        and n.created_at > now() - interval '15 minutes'
    ) then
      return new;
    end if;
    select coalesce(nullif(name, ''), 'Abqi user') into v_sender_name
      from public.profiles where id = new.sender_id;
    perform public.notify_user(
      v_recipient, 'message',
      'New message from ' || coalesce(v_sender_name, 'Abqi user'),
      'Open Abqi to read and reply.',
      '/messages/' || new.conversation_id,
      v_conversation.booking_id, 'new_message',
      'ከ' || coalesce(v_sender_name, 'አብቂ') || ' አዲስ መልዕክት',
      'ለማንበብና ለመመለስ አብቂን ይክፈቱ።',
      'message:' || new.id);
  exception when others then
    -- A notification failure must never roll back the message itself.
    null;
  end;
  return new;
end $$;
revoke all on function public.notify_new_message()
  from public, anon, authenticated;
drop trigger if exists notify_new_message on public.messages;
create trigger notify_new_message after insert on public.messages
  for each row execute function public.notify_new_message();

-- Realtime for thread + list updates (RLS still decides who sees what).
alter table public.messages replica identity full;
alter table public.conversations replica identity full;
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;
end $$;

commit;
