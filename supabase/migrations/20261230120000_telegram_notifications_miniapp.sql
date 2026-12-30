-- Advanced Telegram bot notifications + Mini App support.
-- In-app notifications stay the source of truth; every notify_user() call
-- also enqueues a Telegram DM (queue table below) for users who have a
-- telegram_id and have not opted out. A pg_cron job every 5 minutes
-- enqueues lesson reminders and pokes the telegram-notify Edge Function
-- (pg_net, shared secret from Vault) to drain the queue. If the bot token
-- secret is missing/invalid the Edge Function leaves rows pending with a
-- clear last_error — bookings/payments are never blocked or rolled back.
-- Manual payment approval and the single immutable owner are untouched.

alter table public.profiles
  add column if not exists preferred_locale text not null default 'en'
    check (preferred_locale in ('en','am','om','ar','es','fr')),
  add column if not exists telegram_notifications boolean not null default true;

alter table public.notifications
  add column if not exists event_type text,
  add column if not exists dedupe_key text;
create unique index if not exists notifications_dedupe_key_uidx
  on public.notifications (dedupe_key) where dedupe_key is not null;

create table if not exists public.telegram_notification_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  notification_id uuid references public.notifications (id) on delete cascade,
  event_type text not null default 'system',
  title_en text not null,
  body_en text not null default '',
  title_am text,
  body_am text,
  link_path text,
  status text not null default 'pending'
    check (status in ('pending','sending','sent','failed','blocked','skipped')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  telegram_message_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz
);
create unique index if not exists telegram_queue_notification_uidx
  on public.telegram_notification_queue (notification_id)
  where notification_id is not null;
create index if not exists telegram_queue_due_idx
  on public.telegram_notification_queue (status, next_attempt_at);
create index if not exists telegram_queue_created_idx
  on public.telegram_notification_queue (created_at desc);

alter table public.telegram_notification_queue enable row level security;
revoke all on public.telegram_notification_queue from public, anon;
grant select on public.telegram_notification_queue to authenticated;
drop policy if exists "telegram queue: staff read" on public.telegram_notification_queue;
create policy "telegram queue: staff read"
  on public.telegram_notification_queue for select
  to authenticated using (public.is_staff());
-- No client writes: only security-definer triggers enqueue, only the
-- Edge Function (service role) updates delivery state.

-- notify_user: in-app row + Telegram queue row in one place.
drop function if exists public.notify_user(uuid, text, text, text, text, uuid);
create or replace function public.notify_user(
  p_user_id uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_link text,
  p_booking_id uuid,
  p_event_type text default null,
  p_title_am text default null,
  p_body_am text default null,
  p_dedupe_key text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_notification_id uuid;
  v_profile record;
  v_status text := 'pending';
  v_error text := null;
begin
  if p_user_id is null then return; end if;
  if not exists (select 1 from auth.users where id = p_user_id) then return; end if;
  if p_dedupe_key is not null and exists (
    select 1 from public.notifications where dedupe_key = p_dedupe_key
  ) then return; end if;

  insert into public.notifications
    (user_id, kind, title, body, link, booking_id, event_type, dedupe_key)
  values (p_user_id, p_kind, p_title, coalesce(p_body, ''), p_link,
          p_booking_id, p_event_type, p_dedupe_key)
  on conflict (dedupe_key) where dedupe_key is not null do nothing
  returning id into v_notification_id;
  if v_notification_id is null then return; end if;

  select telegram_id, telegram_notifications, is_disabled
    into v_profile from public.profiles where id = p_user_id;
  if v_profile.telegram_id is null then
    v_status := 'skipped'; v_error := 'no_telegram_id';
  elsif coalesce(v_profile.telegram_notifications, true) = false then
    v_status := 'skipped'; v_error := 'opted_out';
  elsif coalesce(v_profile.is_disabled, false) then
    v_status := 'skipped'; v_error := 'account_disabled';
  end if;

  insert into public.telegram_notification_queue
    (user_id, notification_id, event_type, title_en, body_en,
     title_am, body_am, link_path, status, last_error)
  values (p_user_id, v_notification_id,
          coalesce(p_event_type, p_kind), p_title, coalesce(p_body, ''),
          p_title_am, p_body_am, p_link, v_status, v_error)
  on conflict (notification_id) where notification_id is not null do nothing;
end;
$$;
revoke all on function public.notify_user(uuid,text,text,text,text,uuid,text,text,text,text)
  from public, anon, authenticated;

create or replace function public.notify_staff(
  p_kind text, p_title text, p_body text, p_link text, p_booking_id uuid,
  p_event_type text default null, p_title_am text default null,
  p_body_am text default null
) returns void
language plpgsql security definer set search_path = public
as $$
declare v_staff record;
begin
  for v_staff in select id from public.profiles where role in ('admin','owner')
  loop
    perform public.notify_user(v_staff.id, p_kind, p_title, p_body, p_link,
      p_booking_id, p_event_type, p_title_am, p_body_am);
  end loop;
end;
$$;
revoke all on function public.notify_staff(text,text,text,text,uuid,text,text,text)
  from public, anon, authenticated;

-- Booking / payment events with event types + Amharic text.
create or replace function public.notify_booking_change()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  v_what text := coalesce(nullif(new.subject, ''), 'Lesson')
    || ' with ' || coalesce(nullif(new.teacher_name, ''), 'your teacher');
  v_what_am text := coalesce(nullif(new.subject, ''), 'ትምህርት')
    || ' ከ' || coalesce(nullif(new.teacher_name, ''), 'መምህርዎ');
begin
  if tg_op = 'INSERT' then
    perform public.notify_user(new.teacher_id, 'booking',
      'New lesson request',
      v_what || ' — open your bookings to accept or decline.',
      '/bookings', new.id, 'booking_requested',
      'አዲስ የትምህርት ጥያቄ',
      v_what_am || ' — ለመቀበል ወይም ላለመቀበል ቦታ ማስያዝዎን ይክፈቱ።');
    perform public.notify_user(new.parent_id, 'booking',
      'Request sent',
      v_what || ' — we will tell you here when the teacher answers. You pay only after the teacher accepts.',
      '/bookings', new.id, 'booking_request_sent',
      'ጥያቄው ተልኳል',
      v_what_am || ' — መምህሩ ሲመልስ እዚህ እንነግርዎታለን። የሚከፍሉት መምህሩ ከተቀበለ በኋላ ብቻ ነው።');
    return new;
  end if;

  if new.payment_status = 'approved'
     and old.payment_status is distinct from 'approved' then
    perform public.notify_user(new.parent_id, 'payment',
      'Payment approved — booking confirmed',
      v_what || ' is confirmed. See you at the lesson.',
      '/my-lessons', new.id, 'payment_approved',
      'ክፍያው ጸድቋል — ቦታ ማስያዙ ተረጋግጧል',
      v_what_am || ' ተረጋግጧል። በትምህርቱ እንገናኝ።');
    perform public.notify_user(new.teacher_id, 'payment',
      'Booking confirmed',
      v_what || ' — admin approved the payment.',
      '/my-lessons', new.id, 'payment_approved',
      'ቦታ ማስያዙ ተረጋግጧል',
      v_what_am || ' — አስተዳዳሪው ክፍያውን አጽድቋል።');
  elsif new.payment_status = 'rejected'
     and old.payment_status is distinct from 'rejected' then
    perform public.notify_user(new.parent_id, 'payment',
      'Payment not approved — please check',
      v_what || '. Admin could not approve your payment'
        || case when coalesce(new.payment_reject_reason, '') <> ''
             then ': ' || new.payment_reject_reason else '.' end
        || ' Open the booking to pay again or call 0995270894.',
      '/bookings', new.id, 'payment_rejected',
      'ክፍያው አልጸደቀም — እባክዎ ይመልከቱ',
      v_what_am || '። አስተዳዳሪው ክፍያዎን ማጽደቅ አልቻለም። እንደገና ለመክፈል ቦታ ማስያዙን ይክፈቱ ወይም በ0995270894 ይደውሉ።');
  elsif new.status = 'awaiting_verification'
     and old.status is distinct from 'awaiting_verification' then
    perform public.notify_staff('payment',
      'Payment to check',
      v_what || ' — a payment reference is waiting for manual checking.',
      '/admin/payments', new.id, 'payment_pending',
      'የሚረጋገጥ ክፍያ',
      v_what_am || ' — የክፍያ ማጣቀሻ በእጅ ማረጋገጫ እየጠበቀ ነው።');
    perform public.notify_user(new.parent_id, 'payment',
      'Admin is checking — we will tell you here',
      v_what || '. You do not need to pay again.',
      '/bookings', new.id, 'payment_pending',
      'አስተዳዳሪው እያረጋገጠ ነው — እዚህ እንነግርዎታለን',
      v_what_am || '። እንደገና መክፈል አያስፈልግዎም።');
  elsif new.status is distinct from old.status then
    if new.status = 'accepted' then
      perform public.notify_user(new.parent_id, 'booking',
        'Teacher accepted — now pay',
        v_what || '. Open the booking to pay; admin checks every payment by hand.',
        '/bookings', new.id, 'booking_accepted',
        'መምህሩ ተቀብሏል — አሁን ይክፈሉ',
        v_what_am || '። ለመክፈል ቦታ ማስያዙን ይክፈቱ፤ እያንዳንዱ ክፍያ በአስተዳዳሪ በእጅ ይረጋገጣል።');
    elsif new.status = 'declined' then
      perform public.notify_user(new.parent_id, 'booking',
        'Teacher could not take this lesson',
        v_what || '. Please request another time or another teacher.',
        '/teachers', new.id, 'booking_declined',
        'መምህሩ ይህን ትምህርት መውሰድ አልቻለም',
        v_what_am || '። እባክዎ ሌላ ጊዜ ወይም ሌላ መምህር ይጠይቁ።');
    elsif new.status = 'cancelled' then
      if auth.uid() is distinct from new.teacher_id then
        perform public.notify_user(new.teacher_id, 'booking',
          'Booking cancelled', v_what || ' was cancelled.',
          '/bookings', new.id, 'booking_cancelled',
          'ቦታ ማስያዙ ተሰርዟል', v_what_am || ' ተሰርዟል።');
      end if;
      if auth.uid() is distinct from new.parent_id then
        perform public.notify_user(new.parent_id, 'booking',
          'Booking cancelled', v_what || ' was cancelled.',
          '/bookings', new.id, 'booking_cancelled',
          'ቦታ ማስያዙ ተሰርዟል', v_what_am || ' ተሰርዟል።');
      end if;
    elsif new.status = 'completed' then
      perform public.notify_user(new.parent_id, 'lesson',
        'Lesson completed',
        v_what || ' — you can rate the lesson from your bookings.',
        '/bookings', new.id, 'lesson_completed',
        'ትምህርቱ ተጠናቋል',
        v_what_am || ' — ከቦታ ማስያዝዎ ትምህርቱን መገምገም ይችላሉ።');
    elsif new.status = 'refunded' then
      perform public.notify_user(new.parent_id, 'payment',
        'Payment refunded', v_what || '.',
        '/payments', new.id, 'payment_refunded',
        'ክፍያው ተመልሷል', v_what_am || '።');
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.notify_booking_change() from public, anon, authenticated;
drop trigger if exists notify_booking_change on public.bookings;
create trigger notify_booking_change
  after insert or update of status, payment_status on public.bookings
  for each row execute function public.notify_booking_change();

-- Attendance events (check-in waiting / confirmed / not confirmed).
create or replace function public.notify_attendance_change()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_b public.bookings;
begin
  if new.booking_id is null then return new; end if;
  select * into v_b from public.bookings where id = new.booking_id;
  if not found then return new; end if;
  if tg_op = 'INSERT' or (old.status = 'rejected' and new.status = 'pending') then
    perform public.notify_user(v_b.teacher_id, 'lesson',
      'Check-in waiting for you',
      v_b.child_name || ' checked in for ' || v_b.subject || '. Please confirm attendance.',
      '/in-person', v_b.id, 'attendance_checkin',
      'የመገኘት ማረጋገጫ እየጠበቀዎት ነው',
      v_b.child_name || ' ለ' || v_b.subject || ' ገብቷል። እባክዎ መገኘቱን ያረጋግጡ።');
  elsif new.status = 'confirmed' and old.status is distinct from 'confirmed' then
    perform public.notify_user(v_b.parent_id, 'lesson',
      'Attendance confirmed',
      v_b.child_name || ' — ' || v_b.subject || ' attendance was confirmed by the teacher.',
      '/in-person', v_b.id, 'attendance_confirmed',
      'መገኘቱ ተረጋግጧል',
      v_b.child_name || ' — የ' || v_b.subject || ' መገኘት በመምህሩ ተረጋግጧል።');
  elsif new.status = 'rejected' and old.status is distinct from 'rejected' then
    perform public.notify_user(v_b.parent_id, 'lesson',
      'Attendance not confirmed',
      v_b.child_name || ' — ' || v_b.subject || ' attendance was not confirmed. Please talk to the teacher.',
      '/in-person', v_b.id, 'attendance_rejected',
      'መገኘቱ አልተረጋገጠም',
      v_b.child_name || ' — የ' || v_b.subject || ' መገኘት አልተረጋገጠም። እባክዎ ከመምህሩ ጋር ይነጋገሩ።');
  end if;
  return new;
end;
$$;
revoke all on function public.notify_attendance_change() from public, anon, authenticated;
drop trigger if exists notify_attendance_change on public.attendance_checkins;
create trigger notify_attendance_change
  after insert or update of status on public.attendance_checkins
  for each row execute function public.notify_attendance_change();

-- NOTE: check_in_with_code / confirm_attendance also called notify_user
-- directly; those calls are removed in the redefinitions below so each
-- attendance event notifies exactly once (via the trigger above).
create or replace function public.check_in_with_code(p_code text, p_session_id uuid default null)
returns public.attendance_checkins
language plpgsql security definer set search_path to 'public' as $$
declare v_s public.checkin_sessions; v_b public.bookings; v_row public.attendance_checkins;
begin
  if auth.uid() is null or public.caller_role() is null then
    raise exception 'Sign in to check in.';
  end if;
  select s.* into v_s from public.checkin_sessions s
    join public.bookings b on b.id = s.booking_id
   where s.is_open and s.booking_id is not null
     and (s.expires_at is null or s.expires_at > now())
     and (p_session_id is null or s.id = p_session_id)
     and s.code_hash = encode(sha256(convert_to(trim(p_code), 'UTF8')), 'hex')
     and b.parent_id = auth.uid() and b.status = 'confirmed' and b.format = 'In person'
   order by s.created_at desc limit 1;
  if not found then
    raise exception 'Code not found. Check the 6-digit code with your teacher.';
  end if;
  select * into v_b from public.bookings where id = v_s.booking_id;
  insert into public.attendance_checkins (session_id, student_id, booking_id, status)
  values (v_s.id, auth.uid(), v_s.booking_id, 'pending')
  on conflict (session_id, student_id) do update
    set status = case when public.attendance_checkins.status = 'rejected'
                      then 'pending' else public.attendance_checkins.status end,
        checked_in_at = case when public.attendance_checkins.status = 'rejected'
                      then now() else public.attendance_checkins.checked_in_at end
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.confirm_attendance(p_checkin_id uuid, p_confirm boolean)
returns public.attendance_checkins
language plpgsql security definer set search_path to 'public' as $$
declare v_row public.attendance_checkins; v_b public.bookings;
begin
  select * into v_row from public.attendance_checkins where id = p_checkin_id for update;
  if not found then raise exception 'Check-in not found.'; end if;
  select * into v_b from public.bookings where id = v_row.booking_id;
  if not (public.is_staff() or auth.uid() = v_b.teacher_id
          or exists (select 1 from public.checkin_sessions s
                      where s.id = v_row.session_id and s.teacher_id = auth.uid())) then
    raise exception 'Only the lesson teacher can confirm attendance.';
  end if;
  update public.attendance_checkins
     set status = case when p_confirm then 'confirmed' else 'rejected' end,
         confirmed_by = auth.uid(), confirmed_at = now()
   where id = p_checkin_id returning * into v_row;
  if v_row.booking_id is not null then
    update public.bookings set attended = p_confirm where id = v_row.booking_id;
  end if;
  return v_row;
end $$;

-- Teacher ad moderation events.
create or replace function public.notify_teacher_ad_change()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.status = 'hidden' and old.status is distinct from 'hidden'
     and auth.uid() is distinct from new.user_id then
    perform public.notify_user(new.user_id, 'system',
      'Your ad was hidden by admin',
      '"' || new.title || '" is no longer shown to students. Call 0995270894 if this is a mistake.',
      '/ads', null, 'ad_hidden',
      'ማስታወቂያዎ በአስተዳዳሪ ተደብቋል',
      '"' || new.title || '" ለተማሪዎች አይታይም። ስህተት ከሆነ በ0995270894 ይደውሉ።');
  elsif old.status = 'hidden' and new.status = 'active'
     and auth.uid() is distinct from new.user_id then
    perform public.notify_user(new.user_id, 'system',
      'Your ad is live again',
      '"' || new.title || '" is approved and shown to students at abqi.org.et/ads.',
      '/ad/' || new.id, null, 'ad_approved',
      'ማስታወቂያዎ እንደገና ወጥቷል',
      '"' || new.title || '" ጸድቆ ለተማሪዎች ይታያል።');
  end if;
  return new;
end;
$$;
revoke all on function public.notify_teacher_ad_change() from public, anon, authenticated;
drop trigger if exists notify_teacher_ad_change on public.teacher_ads;
create trigger notify_teacher_ad_change
  after update of status on public.teacher_ads
  for each row execute function public.notify_teacher_ad_change();

-- Teacher verified -> their active ads become public.
create or replace function public.notify_teacher_verified()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.verified and not coalesce(old.verified, false) and new.user_id is not null then
    perform public.notify_user(new.user_id, 'system',
      'You are verified on Abqi',
      'Students can now find you and your course ads at abqi.org.et/ads.',
      '/ads', null, 'ad_approved',
      'በአብቂ ተረጋግጠዋል',
      'ተማሪዎች አሁን እርስዎንና የማስታወቂያዎን ማግኘት ይችላሉ።');
  end if;
  return new;
end;
$$;
revoke all on function public.notify_teacher_verified() from public, anon, authenticated;
drop trigger if exists notify_teacher_verified on public.teachers;
create trigger notify_teacher_verified
  after update of verified on public.teachers
  for each row execute function public.notify_teacher_verified();

-- New review -> teacher.
create or replace function public.notify_new_review()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  perform public.notify_user(new.teacher_id, 'lesson',
    'New review: ' || new.stars || ' stars',
    coalesce(nullif(new.reviewer_name, ''), 'A student') || ' reviewed your lesson.',
    '/reviews', new.booking_id, 'review_new',
    'አዲስ ግምገማ: ' || new.stars || ' ኮከብ',
    coalesce(nullif(new.reviewer_name, ''), 'ተማሪ') || ' ትምህርትዎን ገምግሟል።');
  return new;
end;
$$;
revoke all on function public.notify_new_review() from public, anon, authenticated;
drop trigger if exists notify_new_review on public.reviews;
create trigger notify_new_review
  after insert on public.reviews
  for each row execute function public.notify_new_review();

-- Lesson reminders (24h + 1h before, Africa/Addis_Ababa lesson time).
create or replace function public.enqueue_lesson_reminders()
returns integer language plpgsql security definer set search_path = public
as $$
declare v_b record; v_count integer := 0; v_starts timestamptz; v_when text;
begin
  for v_b in
    select * from public.bookings
    where status = 'confirmed'
      and booking_date between (now() at time zone 'Africa/Addis_Ababa')::date
                           and (now() at time zone 'Africa/Addis_Ababa')::date + 2
  loop
    begin
      v_starts := (v_b.booking_date
        + split_part(replace(coalesce(v_b.booking_time, ''), '–', '-'), '-', 1)::time)
        at time zone 'Africa/Addis_Ababa';
    exception when others then
      continue;
    end;
    v_when := to_char(v_starts at time zone 'Africa/Addis_Ababa', 'YYYY-MM-DD HH24:MI');
    if v_starts between now() + interval '23 hours' and now() + interval '25 hours' then
      perform public.notify_user(v_b.parent_id, 'lesson',
        'Lesson tomorrow: ' || v_b.subject,
        'With ' || coalesce(nullif(v_b.teacher_name,''),'your teacher') || ' at ' || v_when || ' (' || v_b.format || ').',
        '/my-lessons', v_b.id, 'lesson_reminder_24h',
        'ነገ ትምህርት አለ: ' || v_b.subject,
        'ከ' || coalesce(nullif(v_b.teacher_name,''),'መምህርዎ') || ' ጋር በ' || v_when || ' (' || v_b.format || ')።',
        'reminder24:' || v_b.id);
      perform public.notify_user(v_b.teacher_id, 'lesson',
        'Lesson tomorrow: ' || v_b.subject,
        'With ' || v_b.child_name || ' at ' || v_when || ' (' || v_b.format || ').',
        '/my-lessons', v_b.id, 'lesson_reminder_24h',
        'ነገ ትምህርት አለ: ' || v_b.subject,
        'ከ' || v_b.child_name || ' ጋር በ' || v_when || ' (' || v_b.format || ')።',
        'reminder24t:' || v_b.id);
      v_count := v_count + 1;
    end if;
    if v_starts between now() + interval '45 minutes' and now() + interval '75 minutes' then
      perform public.notify_user(v_b.parent_id, 'lesson',
        'Lesson in about 1 hour: ' || v_b.subject,
        'With ' || coalesce(nullif(v_b.teacher_name,''),'your teacher') || ' at ' || v_when || ' (' || v_b.format || '). Open My Lessons to join.',
        case when v_b.format = 'In person' then '/in-person' else '/video-class/' || v_b.id end,
        v_b.id, 'lesson_reminder_1h',
        'ትምህርቱ ከ1 ሰዓት በኋላ ነው: ' || v_b.subject,
        'ከ' || coalesce(nullif(v_b.teacher_name,''),'መምህርዎ') || ' ጋር በ' || v_when || ' (' || v_b.format || ')።',
        'reminder1:' || v_b.id);
      perform public.notify_user(v_b.teacher_id, 'lesson',
        'Lesson in about 1 hour: ' || v_b.subject,
        'With ' || v_b.child_name || ' at ' || v_when || ' (' || v_b.format || '). Open My Lessons to join.',
        case when v_b.format = 'In person' then '/in-person' else '/video-class/' || v_b.id end,
        v_b.id, 'lesson_reminder_1h',
        'ትምህርቱ ከ1 ሰዓት በኋላ ነው: ' || v_b.subject,
        'ከ' || v_b.child_name || ' ጋር በ' || v_when || ' (' || v_b.format || ')።',
        'reminder1t:' || v_b.id);
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.enqueue_lesson_reminders() from public, anon, authenticated;

-- Dispatch: poke the Edge Function via pg_net. Shared secret lives in
-- Vault (name telegram_notify_secret) and as an Edge Function secret;
-- it is generated by the operator, never stored in this repo.
create extension if not exists pg_net;
create extension if not exists pg_cron;

create or replace function public.dispatch_telegram_notifications()
returns void language plpgsql security definer set search_path = public
as $$
declare v_secret text;
begin
  select decrypted_secret into v_secret
  from vault.decrypted_secrets where name = 'telegram_notify_secret' limit 1;
  if v_secret is null then return; end if;
  perform net.http_post(
    url := 'https://kowdvhqbrgpjoslaulhx.supabase.co/functions/v1/telegram-notify',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-telegram-notify-secret', v_secret),
    body := jsonb_build_object('action', 'process'),
    timeout_milliseconds := 20000);
end;
$$;
revoke all on function public.dispatch_telegram_notifications() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job
  where jobname = 'abqi-telegram-notifications';
select cron.schedule('abqi-telegram-notifications', '*/5 * * * *',
  $$select public.enqueue_lesson_reminders();
    select public.dispatch_telegram_notifications();$$);
