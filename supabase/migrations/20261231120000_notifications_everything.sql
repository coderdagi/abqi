-- Notifications for everything (gaps only; existing booking/payment/
-- attendance/ad-moderation/verified/review/reminder triggers stay).
-- Every event below writes in-app + Telegram queue via notify_user /
-- notify_staff_except, EN + Amharic, Mini App deep link, deduped.
-- Manual payment approval and the single immutable owner are untouched.

begin;

-- Staff notify with actor exclusion + per-recipient dedupe.
create or replace function public.notify_staff_except(
  p_exclude uuid, p_kind text, p_title text, p_body text, p_link text,
  p_booking_id uuid, p_event_type text, p_title_am text, p_body_am text,
  p_dedupe_prefix text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_staff record;
begin
  for v_staff in
    select id from public.profiles
    where (role in ('admin','owner') or 'admin' = any (additional_roles))
      and coalesce(is_disabled, false) = false
      and (p_exclude is null or id <> p_exclude)
  loop
    perform public.notify_user(v_staff.id, p_kind, p_title, p_body, p_link,
      p_booking_id, p_event_type, p_title_am, p_body_am,
      case when p_dedupe_prefix is null then null
           else p_dedupe_prefix || ':' || v_staff.id end);
  end loop;
end $$;
revoke all on function public.notify_staff_except(uuid,text,text,text,text,uuid,text,text,text,text)
  from public, anon, authenticated;

-- 1) New user registered -> staff + welcome to the user.
create or replace function public.notify_new_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_staff_except(new.id, 'system',
    '🆕 New user registered',
    coalesce(nullif(new.name,''), 'A new user')
      || ' joined as ' || new.role::text || '.',
    '/admin/users', null, 'user_registered',
    '🆕 አዲስ ተጠቃሚ ተመዝግቧል',
    coalesce(nullif(new.name,''), 'አዲስ ተጠቃሚ')
      || ' እንደ ' || new.role::text || ' ተቀላቅሏል።',
    'user_registered:' || new.id);
  perform public.notify_user(new.id, 'system',
    '👋 Welcome to Abqi!',
    'Find teachers, book lessons, or teach and post your ad. Tap Open in Abqi.',
    '/', null, 'welcome',
    '👋 ወደ አብቂ እንኳን ደህና መጡ!',
    'መምህራንን ይፈልጉ፣ ትምህርት ይያዙ፣ ወይም ያስተምሩና ማስታወቂያዎን ይለጥፉ።',
    'welcome:' || new.id);
  return new;
exception when others then return new;
end $$;
revoke all on function public.notify_new_profile() from public, anon, authenticated;
drop trigger if exists notify_new_profile on public.profiles;
create trigger notify_new_profile after insert on public.profiles
  for each row execute function public.notify_new_profile();

-- 2) Role added/removed, admin granted, account disabled/enabled.
create or replace function public.notify_profile_role_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_old text[] := array[old.role::text] || coalesce(old.additional_roles, '{}');
  v_new text[] := array[new.role::text] || coalesce(new.additional_roles, '{}');
  v_added text[]; v_removed text[]; r text;
begin
  select coalesce(array_agg(x), '{}') into v_added
    from unnest(v_new) x where not (x = any (v_old));
  select coalesce(array_agg(x), '{}') into v_removed
    from unnest(v_old) x where not (x = any (v_new));
  foreach r in array v_added loop
    perform public.notify_user(new.id, 'system',
      case when r = 'admin' then '🛡️ You are now an Abqi admin'
           else '✅ Role added: ' || r end,
      case when r = 'teacher' then 'Complete verification (/verify) to appear to students.'
           when r = 'admin' then 'The owner gave you admin access. Open Admin in Abqi.'
           else 'You can now use Abqi as ' || r || '. Switch roles in your profile menu.' end,
      case when r = 'teacher' then '/teacher-verification'
           when r = 'admin' then '/admin' else '/' end,
      null, 'role_added',
      case when r = 'admin' then '🛡️ አሁን የአብቂ አስተዳዳሪ ነዎት'
           else '✅ ሚና ተጨምሯል: ' || r end,
      'አሁን አብቂን እንደ ' || r || ' መጠቀም ይችላሉ።',
      'role_added:' || new.id || ':' || r || ':' || extract(epoch from now())::bigint);
    perform public.notify_staff_except(new.id, 'system',
      'Role added: ' || r,
      coalesce(nullif(new.name,''), 'A user')
        || ' is now also ' || r || '.',
      '/admin/users', null, 'role_added_admin',
      'ሚና ተጨምሯል: ' || r, 'ተጠቃሚ አሁን ' || r || 'ም ነው።', null);
  end loop;
  foreach r in array v_removed loop
    perform public.notify_user(new.id, 'system',
      'Role removed: ' || r, 'Your ' || r || ' access was removed. Call 0995270894 if this is a mistake.',
      '/', null, 'role_removed',
      'ሚና ተወግዷል: ' || r, 'የ' || r || ' መዳረሻዎ ተወግዷል።', null);
  end loop;
  if coalesce(new.is_disabled,false) and not coalesce(old.is_disabled,false) then
    perform public.notify_staff_except(auth.uid(), 'system',
      'Account disabled',
      coalesce(nullif(new.name,''), 'A user') || ' was disabled.',
      '/admin/users', null, 'account_disabled',
      'መለያ ተሰናክሏል', 'ተጠቃሚ ተሰናክሏል።', null);
  elsif coalesce(old.is_disabled,false) and not coalesce(new.is_disabled,false) then
    perform public.notify_user(new.id, 'system',
      '✅ Your Abqi account is active again', 'You can sign in and use Abqi now.',
      '/', null, 'account_enabled',
      '✅ መለያዎ እንደገና ንቁ ሆኗል', 'አሁን መግባት ይችላሉ።', null);
  end if;
  return new;
exception when others then return new;
end $$;
revoke all on function public.notify_profile_role_change() from public, anon, authenticated;
drop trigger if exists notify_profile_role_change on public.profiles;
create trigger notify_profile_role_change
  after update of role, additional_roles, is_disabled on public.profiles
  for each row execute function public.notify_profile_role_change();

-- 3) New / deleted teacher ad -> staff; teacher confirmation.
create or replace function public.notify_teacher_ad_lifecycle()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify_staff_except(new.user_id, 'system',
      '📣 New teacher ad',
      '"' || new.title || '" (' || new.subject || ') was posted. Check it in Course ads.',
      '/admin/ads', null, 'ad_created_admin',
      '📣 አዲስ የመምህር ማስታወቂያ',
      '"' || new.title || '" (' || new.subject || ') ተለጥፏል።',
      'ad_created:' || new.id);
    perform public.notify_user(new.user_id, 'system',
      '📣 Your ad is saved',
      '"' || new.title || '" — students see it once you are verified and it is active.',
      '/ads', null, 'ad_created',
      '📣 ማስታወቂያዎ ተቀምጧል',
      '"' || new.title || '" — ከተረጋገጡ በኋላ ተማሪዎች ያዩታል።',
      'ad_created_teacher:' || new.id);
    return new;
  end if;
  perform public.notify_staff_except(auth.uid(), 'system',
    'Teacher ad deleted', '"' || old.title || '" was deleted.',
    '/admin/ads', null, 'ad_deleted_admin',
    'ማስታወቂያ ተሰርዟል', '"' || old.title || '" ተሰርዟል።', null);
  return old;
exception when others then return coalesce(new, old);
end $$;
revoke all on function public.notify_teacher_ad_lifecycle() from public, anon, authenticated;
drop trigger if exists notify_teacher_ad_lifecycle on public.teacher_ads;
create trigger notify_teacher_ad_lifecycle
  after insert or delete on public.teacher_ads
  for each row execute function public.notify_teacher_ad_lifecycle();

-- 4) Booking lifecycle -> staff copy (parties already notified).
create or replace function public.notify_booking_staff()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_what text := coalesce(nullif(new.subject,''),'Lesson')
  || ' with ' || coalesce(nullif(new.teacher_name,''),'teacher');
begin
  if tg_op = 'INSERT' then
    perform public.notify_staff_except(null, 'booking',
      '🆕 New booking request', v_what || ' — waiting for the teacher.',
      '/admin/bookings', new.id, 'booking_created_admin',
      '🆕 አዲስ የቦታ ማስያዝ ጥያቄ', v_what || ' — መምህሩን እየጠበቀ ነው።',
      'booking_created:' || new.id);
  elsif new.payment_status = 'approved' and old.payment_status is distinct from 'approved' then
    perform public.notify_staff_except(auth.uid(), 'payment',
      '✅ Payment approved', v_what || ' is confirmed.',
      '/admin/payments', new.id, 'payment_approved_admin',
      '✅ ክፍያ ጸድቋል', v_what || ' ተረጋግጧል።', null);
  elsif new.payment_status = 'rejected' and old.payment_status is distinct from 'rejected' then
    perform public.notify_staff_except(auth.uid(), 'payment',
      '❌ Payment rejected', v_what || '.',
      '/admin/payments', new.id, 'payment_rejected_admin',
      '❌ ክፍያ አልጸደቀም', v_what || '።', null);
  elsif new.status is distinct from old.status
        and new.status in ('accepted','declined','cancelled','completed','refunded') then
    perform public.notify_staff_except(auth.uid(), 'booking',
      'Booking ' || new.status, v_what || ' is now ' || new.status || '.',
      '/admin/bookings', new.id, 'booking_' || new.status || '_admin',
      'ቦታ ማስያዝ ' || new.status, v_what || ' አሁን ' || new.status || ' ነው።', null);
  end if;
  return new;
exception when others then return new;
end $$;
revoke all on function public.notify_booking_staff() from public, anon, authenticated;
drop trigger if exists notify_booking_staff on public.bookings;
create trigger notify_booking_staff
  after insert or update of status, payment_status on public.bookings
  for each row execute function public.notify_booking_staff();

-- 5) Verification: documents sent (deduped daily) + status changes.
create or replace function public.notify_teacher_document_sent()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  select name into v_name from public.teachers where user_id = new.teacher_id;
  perform public.notify_staff_except(new.teacher_id, 'verification',
    '🪪 Teacher sent verification documents',
    coalesce(nullif(v_name,''),'A teacher') || ' uploaded ' || new.doc_type
      || '. Review in Admin → Teachers.',
    '/admin/teachers', null, 'teacher_documents_sent',
    '🪪 መምህር የማረጋገጫ ሰነዶች ልኳል',
    coalesce(nullif(v_name,''),'መምህር') || ' ' || new.doc_type || ' ሰቅሏል።',
    'teacher_docs:' || new.teacher_id || ':' || (now() at time zone 'Africa/Addis_Ababa')::date);
  return new;
exception when others then return new;
end $$;
revoke all on function public.notify_teacher_document_sent() from public, anon, authenticated;
drop trigger if exists notify_teacher_document_sent on public.teacher_documents;
create trigger notify_teacher_document_sent
  after insert or update of storage_path on public.teacher_documents
  for each row execute function public.notify_teacher_document_sent();

create or replace function public.notify_teacher_verification_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.verification_status = 'pending' and old.verification_status is distinct from 'pending' then
    perform public.notify_staff_except(new.user_id, 'verification',
      '🪪 Teacher verification to review',
      coalesce(nullif(new.name,''),'A teacher') || ' submitted info/documents for review.',
      '/admin/teachers', null, 'teacher_verification_pending',
      '🪪 የሚገመገም የመምህር ማረጋገጫ',
      coalesce(nullif(new.name,''),'መምህር') || ' መረጃ/ሰነዶች ለግምገማ ልኳል።',
      'teacher_pending:' || new.user_id || ':' ||
        coalesce(extract(epoch from new.verification_submitted_at)::bigint::text, 'x'));
    perform public.notify_user(new.user_id, 'verification',
      '📨 Verification received',
      'Admin is reviewing your documents. We will tell you here.',
      '/teacher-verification', null, 'teacher_verification_submitted',
      '📨 ማረጋገጫው ደርሷል', 'አስተዳዳሪው ሰነዶችዎን እየገመገመ ነው።',
      'teacher_submitted:' || new.user_id || ':' ||
        coalesce(extract(epoch from new.verification_submitted_at)::bigint::text, 'x'));
  elsif new.verification_status = 'rejected' and old.verification_status is distinct from 'rejected' then
    perform public.notify_user(new.user_id, 'verification',
      '❌ Verification not approved — please fix',
      coalesce(nullif(new.verification_rejection_reason,''),
        'Open verification to see what to fix and resubmit.'),
      '/teacher-verification', null, 'teacher_verification_rejected',
      '❌ ማረጋገጫው አልጸደቀም — እባክዎ ያስተካክሉ',
      coalesce(nullif(new.verification_rejection_reason,''),
        'ምን እንደሚስተካከል ለማየት ማረጋገጫውን ይክፈቱ።'),
      'teacher_rejected:' || new.user_id || ':' ||
        coalesce(extract(epoch from new.verification_reviewed_at)::bigint::text,
                 extract(epoch from now())::bigint::text));
  elsif new.verification_status = 'verified' and old.verification_status is distinct from 'verified' then
    -- Teacher already notified by notify_teacher_verified; staff copy here.
    perform public.notify_staff_except(auth.uid(), 'verification',
      '✅ Teacher verified',
      coalesce(nullif(new.name,''),'A teacher') || ' is now verified and visible to students.',
      '/admin/teachers', null, 'teacher_verified_admin',
      '✅ መምህር ተረጋግጧል',
      coalesce(nullif(new.name,''),'መምህር') || ' አሁን ተረጋግጧል።', null);
  end if;
  return new;
exception when others then return new;
end $$;
revoke all on function public.notify_teacher_verification_status() from public, anon, authenticated;
drop trigger if exists notify_teacher_verification_status on public.teachers;
create trigger notify_teacher_verification_status
  after update of verification_status on public.teachers
  for each row execute function public.notify_teacher_verification_status();

-- 6) Reviews -> staff; review reply -> reviewer + staff.
create or replace function public.notify_review_staff()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_staff_except(new.teacher_id, 'lesson',
    '⭐ New review: ' || new.stars || ' stars',
    coalesce(nullif(new.reviewer_name,''),'A student') || ' reviewed a lesson.',
    '/admin', new.booking_id, 'review_new_admin',
    '⭐ አዲስ ግምገማ: ' || new.stars || ' ኮከብ', 'ተማሪ ትምህርት ገምግሟል።',
    'review_staff:' || new.id);
  return new;
exception when others then return new;
end $$;
revoke all on function public.notify_review_staff() from public, anon, authenticated;
drop trigger if exists notify_review_staff on public.reviews;
create trigger notify_review_staff after insert on public.reviews
  for each row execute function public.notify_review_staff();

create or replace function public.notify_review_reply()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_reviewer uuid; v_booking uuid;
begin
  select reviewer_id, booking_id into v_reviewer, v_booking
    from public.reviews where id = new.review_id;
  if v_reviewer is not null and v_reviewer <> new.teacher_id then
    perform public.notify_user(v_reviewer, 'lesson',
      '💬 Teacher replied to your review', 'Open your reviews to read the reply.',
      '/reviews', v_booking, 'review_reply',
      '💬 መምህሩ ለግምገማዎ መልሷል', 'መልሱን ለማንበብ ግምገማዎችዎን ይክፈቱ።',
      'review_reply:' || new.review_id);
  end if;
  perform public.notify_staff_except(new.teacher_id, 'lesson',
    '💬 Teacher replied to a review', 'A review reply was posted.',
    '/admin', v_booking, 'review_reply_admin',
    '💬 መምህር ለግምገማ መልሷል', 'የግምገማ መልስ ተለጥፏል።',
    'review_reply_staff:' || new.review_id);
  return new;
exception when others then return new;
end $$;
revoke all on function public.notify_review_reply() from public, anon, authenticated;
drop trigger if exists notify_review_reply on public.review_replies;
create trigger notify_review_reply after insert on public.review_replies
  for each row execute function public.notify_review_reply();

-- 7) Attendance opened by teacher -> student/parent; confirmed -> staff.
create or replace function public.notify_checkin_opened()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_b public.bookings;
begin
  if new.booking_id is null or not coalesce(new.is_open, false) then return new; end if;
  select * into v_b from public.bookings where id = new.booking_id;
  if not found then return new; end if;
  perform public.notify_user(v_b.parent_id, 'lesson',
    '📍 Attendance is open',
    'Scan the QR or type the code from your teacher to check in for ' || v_b.subject || '.',
    '/in-person', v_b.id, 'attendance_open',
    '📍 መገኘት ተከፍቷል', 'ለ' || v_b.subject || ' ለመግባት QR ይቃኙ ወይም ኮዱን ይጻፉ።',
    'attendance_open:' || new.id);
  return new;
exception when others then return new;
end $$;
revoke all on function public.notify_checkin_opened() from public, anon, authenticated;
drop trigger if exists notify_checkin_opened on public.checkin_sessions;
create trigger notify_checkin_opened after insert on public.checkin_sessions
  for each row execute function public.notify_checkin_opened();

create or replace function public.notify_attendance_staff()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_b public.bookings;
begin
  if new.booking_id is null then return new; end if;
  if new.status not in ('confirmed','rejected')
     or old.status is not distinct from new.status then return new; end if;
  select * into v_b from public.bookings where id = new.booking_id;
  if not found then return new; end if;
  perform public.notify_staff_except(auth.uid(), 'lesson',
    case when new.status = 'confirmed' then '✅ Attendance confirmed'
         else '❌ Attendance not confirmed' end,
    v_b.child_name || ' — ' || v_b.subject || ' attendance ' || new.status || '.',
    '/admin/bookings', v_b.id, 'attendance_' || new.status || '_admin',
    'መገኘት ' || new.status, v_b.child_name || ' — ' || v_b.subject || '።', null);
  return new;
exception when others then return new;
end $$;
revoke all on function public.notify_attendance_staff() from public, anon, authenticated;
drop trigger if exists notify_attendance_staff on public.attendance_checkins;
create trigger notify_attendance_staff
  after update of status on public.attendance_checkins
  for each row execute function public.notify_attendance_staff();

-- 8) Safety / problem reports: real queue + staff notification.
create table if not exists public.safety_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('safety','problem','feedback')),
  message text not null check (char_length(message) between 10 and 4000),
  status text not null default 'open'
    check (status in ('open','reviewing','resolved','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.safety_reports enable row level security;
revoke all on public.safety_reports from public, anon;
grant select, update on public.safety_reports to authenticated;
drop policy if exists "safety reports: own or staff read" on public.safety_reports;
create policy "safety reports: own or staff read" on public.safety_reports
  for select to authenticated
  using (reporter_id = auth.uid() or public.is_staff());
drop policy if exists "safety reports: staff update" on public.safety_reports;
create policy "safety reports: staff update" on public.safety_reports
  for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

create or replace function public.submit_report(p_kind text, p_message text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_recent integer;
begin
  if auth.uid() is null then raise exception 'Sign in to send a report.'; end if;
  if p_kind not in ('safety','problem','feedback') then
    raise exception 'Choose a report type.';
  end if;
  if char_length(trim(coalesce(p_message,''))) < 10 then
    raise exception 'Please write at least 10 characters.';
  end if;
  select count(*) into v_recent from public.safety_reports
   where reporter_id = auth.uid() and created_at > now() - interval '1 hour';
  if v_recent >= 5 then raise exception 'Too many reports. Please call 0995270894.'; end if;
  insert into public.safety_reports (reporter_id, kind, message)
  values (auth.uid(), p_kind, left(trim(p_message), 4000))
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.submit_report(text, text) from public, anon;
grant execute on function public.submit_report(text, text) to authenticated;

create or replace function public.notify_safety_report()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify_staff_except(new.reporter_id, 'system',
      case when new.kind = 'safety' then '🚨 Safety report'
           else '📩 New ' || new.kind || ' report' end,
      left(new.message, 180),
      '/admin', null, 'report_' || new.kind,
      case when new.kind = 'safety' then '🚨 የደህንነት ሪፖርት'
           else '📩 አዲስ ሪፖርት' end,
      left(new.message, 180),
      'report_staff:' || new.id);
    if new.reporter_id is not null then
      perform public.notify_user(new.reporter_id, 'system',
        '📨 Report received',
        'Abqi admin received your report and will review it. For urgent danger call local emergency services, then 0995270894.',
        '/help-center', null, 'report_received',
        '📨 ሪፖርትዎ ደርሷል', 'አስተዳዳሪው ሪፖርትዎን ተቀብሎ ይገመግማል።',
        'report_received:' || new.id);
    end if;
    return new;
  end if;
  if new.status is distinct from old.status and new.reporter_id is not null
     and new.status in ('reviewing','resolved','closed') then
    perform public.notify_user(new.reporter_id, 'system',
      'Report update: ' || new.status,
      'Your ' || new.kind || ' report is now ' || new.status || '.',
      '/help-center', null, 'report_' || new.status,
      'የሪፖርት ዝማኔ: ' || new.status, 'ሪፖርትዎ አሁን ' || new.status || ' ነው።', null);
  end if;
  return new;
exception when others then return coalesce(new, old);
end $$;
revoke all on function public.notify_safety_report() from public, anon, authenticated;
drop trigger if exists notify_safety_report on public.safety_reports;
create trigger notify_safety_report
  after insert or update of status on public.safety_reports
  for each row execute function public.notify_safety_report();

commit;
