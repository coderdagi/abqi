-- Telegram group @abqiet integration.
-- The bot is a group admin. Users must join the group to use Abqi
-- (admin-toggleable, default ON, owner/admin bypass). Membership is
-- verified server-side with Bot API getChatMember in the Edge Functions
-- and cached on profiles. Until the owner adds TELEGRAM_BOT_TOKEN,
-- membership is unknown (null) and nobody is locked out — the app shows
-- a join prompt instead. Only a verified non-member (member = false
-- with a check timestamp) is blocked from booking / posting ads.
-- Group announcements (new ad, verified teacher, weekly promo) go
-- through a queue drained by the existing 5-minute cron dispatch.

create table if not exists public.telegram_group_settings (
  id integer primary key default 1 check (id = 1),
  group_username text not null default 'abqiet',
  group_chat_id bigint,
  gate_enabled boolean not null default true,
  announce_ads boolean not null default true,
  welcome_enabled boolean not null default true,
  promo_enabled boolean not null default true,
  last_promo_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.telegram_group_settings (id) values (1)
  on conflict (id) do nothing;

alter table public.telegram_group_settings enable row level security;
revoke all on public.telegram_group_settings from public, anon;
grant select, update on public.telegram_group_settings to authenticated;
drop policy if exists "tg group settings: read" on public.telegram_group_settings;
create policy "tg group settings: read"
  on public.telegram_group_settings for select to authenticated using (true);
drop policy if exists "tg group settings: staff update" on public.telegram_group_settings;
create policy "tg group settings: staff update"
  on public.telegram_group_settings for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

alter table public.profiles
  add column if not exists telegram_group_member boolean,
  add column if not exists telegram_group_checked_at timestamptz;

create table if not exists public.telegram_group_posts (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'promo',
  text text not null,
  link_path text,
  pin boolean not null default false,
  status text not null default 'pending'
    check (status in ('pending','sending','sent','failed','skipped')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  telegram_message_id bigint,
  dedupe_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz
);
create unique index if not exists tg_group_posts_dedupe_uidx
  on public.telegram_group_posts (dedupe_key) where dedupe_key is not null;
create index if not exists tg_group_posts_due_idx
  on public.telegram_group_posts (status, next_attempt_at);

alter table public.telegram_group_posts enable row level security;
revoke all on public.telegram_group_posts from public, anon;
grant select on public.telegram_group_posts to authenticated;
drop policy if exists "tg group posts: staff read" on public.telegram_group_posts;
create policy "tg group posts: staff read"
  on public.telegram_group_posts for select
  to authenticated using (public.is_staff());
-- No client writes: triggers enqueue, Edge Function (service role) sends.

create or replace function public.enqueue_group_post(
  p_kind text, p_text text, p_link text, p_dedupe text default null,
  p_pin boolean default false
) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.telegram_group_posts (kind, text, link_path, dedupe_key, pin)
  values (p_kind, p_text, p_link, p_dedupe, p_pin)
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
end;
$$;
revoke all on function public.enqueue_group_post(text,text,text,text,boolean)
  from public, anon, authenticated;

-- Gate check used by booking / ad guards. Unknown membership (never
-- checked, e.g. bot token not added yet, or manual account with no
-- Telegram id) is prompted in the UI but not hard-blocked in the DB.
create or replace function public.group_gate_blocks(p_user uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select s.gate_enabled
       and p.role not in ('admin','owner')
       and p.telegram_group_member = false
       and p.telegram_group_checked_at is not null
    from public.telegram_group_settings s
    join public.profiles p on p.id = p_user
    where s.id = 1
  ), false)
$$;
revoke all on function public.group_gate_blocks(uuid) from public, anon;
grant execute on function public.group_gate_blocks(uuid) to authenticated;

create or replace function public.guard_group_gate_booking()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_staff()
     and public.group_gate_blocks(new.parent_id) then
    raise exception 'Join the Abqi Telegram group first: t.me/abqiet — then tap Recheck in Abqi.';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_group_gate_booking() from public, anon, authenticated;
drop trigger if exists guard_group_gate_booking on public.bookings;
create trigger guard_group_gate_booking
  before insert on public.bookings
  for each row execute function public.guard_group_gate_booking();

create or replace function public.guard_group_gate_ad()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'active' and auth.uid() is not null
     and not public.is_staff() and public.group_gate_blocks(new.user_id) then
    raise exception 'Join the Abqi Telegram group first: t.me/abqiet — then tap Recheck in Abqi.';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_group_gate_ad() from public, anon, authenticated;
drop trigger if exists guard_group_gate_ad on public.teacher_ads;
create trigger guard_group_gate_ad
  before insert or update of status on public.teacher_ads
  for each row execute function public.guard_group_gate_ad();

-- New / re-activated ad from a verified teacher -> group announcement.
create or replace function public.announce_teacher_ad()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_name text; v_on boolean;
begin
  select announce_ads into v_on from public.telegram_group_settings where id = 1;
  if not coalesce(v_on, true) or new.status <> 'active' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'active' then return new; end if;
  if not public.teacher_ad_is_public(new.user_id) then return new; end if;
  select name into v_name from public.profiles where id = new.user_id;
  perform public.enqueue_group_post(
    'ad',
    '📚 New course ad on Abqi' || E'\n'
      || new.title || E'\n'
      || new.subject
      || case when new.level <> '' then ' · ' || new.level else '' end
      || ' · ETB ' || new.price_etb || ' / ' || new.duration_minutes || ' min'
      || case when new.area <> '' then E'\n📍 ' || new.area else '' end
      || E'\nTeacher: ' || coalesce(nullif(v_name,''), 'Abqi teacher') || ' ✅',
    '/ad/' || new.id,
    'ad:' || new.id);
  return new;
end;
$$;
revoke all on function public.announce_teacher_ad() from public, anon, authenticated;
drop trigger if exists announce_teacher_ad on public.teacher_ads;
create trigger announce_teacher_ad
  after insert or update of status on public.teacher_ads
  for each row execute function public.announce_teacher_ad();

-- Teacher verified -> group announcement (their ads also go public;
-- announce any already-active ads that were waiting for verification).
create or replace function public.announce_teacher_verified()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_on boolean; v_ad record;
begin
  if not (new.verified and not coalesce(old.verified, false)) then return new; end if;
  select announce_ads into v_on from public.telegram_group_settings where id = 1;
  if not coalesce(v_on, true) then return new; end if;
  perform public.enqueue_group_post(
    'teacher_verified',
    '✅ New verified teacher on Abqi' || E'\n'
      || coalesce(nullif(new.name,''), 'Abqi teacher')
      || case when coalesce(array_length(new.subjects,1),0) > 0
           then E'\nSubjects: ' || array_to_string(new.subjects[1:5], ', ')
           else '' end
      || case when coalesce(nullif(new.area,''),'') <> ''
           then E'\n📍 ' || new.area else '' end
      || E'\nETB ' || coalesce(new.price_etb, 0) || ' / lesson',
    '/teachers',
    'teacher_verified:' || new.id);
  for v_ad in
    select * from public.teacher_ads
    where user_id = new.user_id and status = 'active'
  loop
    perform public.enqueue_group_post(
      'ad',
      '📚 New course ad on Abqi' || E'\n' || v_ad.title || E'\n'
        || v_ad.subject
        || case when v_ad.level <> '' then ' · ' || v_ad.level else '' end
        || ' · ETB ' || v_ad.price_etb || ' / ' || v_ad.duration_minutes || ' min'
        || E'\nTeacher: ' || coalesce(nullif(new.name,''), 'Abqi teacher') || ' ✅',
      '/ad/' || v_ad.id,
      'ad:' || v_ad.id);
  end loop;
  return new;
end;
$$;
revoke all on function public.announce_teacher_verified() from public, anon, authenticated;
drop trigger if exists announce_teacher_verified on public.teachers;
create trigger announce_teacher_verified
  after update of verified on public.teachers
  for each row execute function public.announce_teacher_verified();

-- Weekly promo/help post (admin can also trigger one any time).
create or replace function public.enqueue_group_promo_if_due()
returns void language plpgsql security definer set search_path = public as $$
declare v_s public.telegram_group_settings;
begin
  select * into v_s from public.telegram_group_settings where id = 1;
  if not found or not v_s.promo_enabled then return; end if;
  if v_s.last_promo_at > now() - interval '7 days' then return; end if;
  update public.telegram_group_settings set last_promo_at = now() where id = 1;
  perform public.enqueue_group_post(
    'promo',
    '🎓 Abqi — find teachers, book lessons, pay with Telebirr or CBE.' || E'\n'
      || 'Teachers: post your course ad free. Students: choose Teacher or Student, join this group, and book.' || E'\n'
      || 'Help: call 0995270894 · Bot: @Abqibot',
    '/ads',
    'promo:' || to_char(now(), 'YYYY-IW'));
end;
$$;
revoke all on function public.enqueue_group_promo_if_due() from public, anon, authenticated;

-- Existing 5-minute cron now also enqueues the weekly promo; the same
-- dispatch pokes telegram-notify, which drains DMs and group posts.
select cron.unschedule(jobid) from cron.job
  where jobname = 'abqi-telegram-notifications';
select cron.schedule('abqi-telegram-notifications', '*/5 * * * *',
  $$select public.enqueue_lesson_reminders();
    select public.enqueue_group_promo_if_due();
    select public.dispatch_telegram_notifications();$$);
