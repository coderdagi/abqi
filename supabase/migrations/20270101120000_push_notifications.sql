-- Native push notifications for the Expo Android app (et.org.abqi.app).
--
-- Reuses the existing notification pipeline: every public.notify_user()
-- call already writes the in-app row and enqueues a Telegram DM; it now
-- also enqueues a push row (queue table below) when the user has an
-- enabled Expo push token and has not opted out. A pg_cron job every
-- minute pokes the push-notify Edge Function (pg_net, same Vault shared
-- secret as telegram-notify: telegram_notify_secret) to drain the queue
-- through the Expo Push API. If no device token exists the row is
-- 'skipped' with a clear last_error -- bookings/payments are never
-- blocked or rolled back, and manual payment approval is untouched.
-- The single immutable owner is untouched; staff means public.is_staff().
-- Idempotent: safe to re-run.

alter table public.profiles
  add column if not exists push_notifications boolean not null default true;

-- One row per device. The Expo push token is unique across users: a
-- shared phone re-registers to whoever signs in last (register RPC).
create table if not exists public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  expo_push_token text not null unique,
  platform text not null default 'android'
    check (platform in ('android', 'ios')),
  device_name text,
  app_version text,
  enabled boolean not null default true,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx
  on public.push_tokens (user_id) where enabled;

alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from public, anon;
grant select, delete on public.push_tokens to authenticated;
drop policy if exists "push tokens: read own" on public.push_tokens;
create policy "push tokens: read own"
  on public.push_tokens for select
  to authenticated using (auth.uid() = user_id);
drop policy if exists "push tokens: delete own" on public.push_tokens;
create policy "push tokens: delete own"
  on public.push_tokens for delete
  to authenticated using (auth.uid() = user_id);
-- No direct client insert/update: registration goes through the RPC
-- below so a token can move between accounts on a shared device
-- without either user being able to read the other's rows.

create or replace function public.register_push_token(
  p_token text,
  p_platform text default 'android',
  p_device_name text default null,
  p_app_version text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  if p_token is null
     or p_token !~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$' then
    raise exception 'invalid_expo_push_token';
  end if;
  insert into public.push_tokens
    (user_id, expo_push_token, platform, device_name, app_version,
     enabled, last_seen_at, updated_at)
  values (auth.uid(), p_token,
          case when p_platform in ('android', 'ios') then p_platform
               else 'android' end,
          left(p_device_name, 120), left(p_app_version, 40),
          true, now(), now())
  on conflict (expo_push_token) do update
    set user_id = excluded.user_id,
        platform = excluded.platform,
        device_name = excluded.device_name,
        app_version = excluded.app_version,
        enabled = true,
        last_seen_at = now(),
        updated_at = now();
end;
$$;
revoke all on function public.register_push_token(text, text, text, text)
  from public, anon;
grant execute on function public.register_push_token(text, text, text, text)
  to authenticated;

create or replace function public.unregister_push_token(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  delete from public.push_tokens
   where expo_push_token = p_token and user_id = auth.uid();
end;
$$;
revoke all on function public.unregister_push_token(text) from public, anon;
grant execute on function public.unregister_push_token(text) to authenticated;

-- Push delivery queue, mirroring telegram_notification_queue.
create table if not exists public.push_notification_queue (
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
    check (status in ('pending', 'sending', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  tickets jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz
);
create unique index if not exists push_queue_notification_uidx
  on public.push_notification_queue (notification_id)
  where notification_id is not null;
create index if not exists push_queue_due_idx
  on public.push_notification_queue (status, next_attempt_at);
create index if not exists push_queue_created_idx
  on public.push_notification_queue (created_at desc);

alter table public.push_notification_queue enable row level security;
revoke all on public.push_notification_queue from public, anon;
grant select on public.push_notification_queue to authenticated;
drop policy if exists "push queue: staff read" on public.push_notification_queue;
create policy "push queue: staff read"
  on public.push_notification_queue for select
  to authenticated using (public.is_staff());
-- No client writes: only security-definer triggers enqueue, only the
-- Edge Function (service role) updates delivery state.

-- notify_user: in-app row + Telegram queue row + push queue row.
-- Body copied from 20261230120000 with the push block added; signature
-- and behaviour for existing callers are unchanged.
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
  v_push_status text := 'pending';
  v_push_error text := null;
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

  select telegram_id, telegram_notifications, push_notifications, is_disabled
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

  if coalesce(v_profile.is_disabled, false) then
    v_push_status := 'skipped'; v_push_error := 'account_disabled';
  elsif coalesce(v_profile.push_notifications, true) = false then
    v_push_status := 'skipped'; v_push_error := 'opted_out';
  elsif not exists (
    select 1 from public.push_tokens
     where user_id = p_user_id and enabled
  ) then
    v_push_status := 'skipped'; v_push_error := 'no_push_token';
  end if;

  insert into public.push_notification_queue
    (user_id, notification_id, event_type, title_en, body_en,
     title_am, body_am, link_path, status, last_error)
  values (p_user_id, v_notification_id,
          coalesce(p_event_type, p_kind), p_title, coalesce(p_body, ''),
          p_title_am, p_body_am, p_link, v_push_status, v_push_error)
  on conflict (notification_id) where notification_id is not null do nothing;
end;
$$;
revoke all on function public.notify_user(uuid,text,text,text,text,uuid,text,text,text,text)
  from public, anon, authenticated;

-- Dispatch: poke the push-notify Edge Function via pg_net, reusing the
-- Vault shared secret telegram-notify already uses (Edge Function
-- secrets are project-wide, so no new secret setup is needed; the
-- function also accepts PUSH_NOTIFY_SECRET if one is set later).
create extension if not exists pg_net;
create extension if not exists pg_cron;

create or replace function public.dispatch_push_notifications()
returns void language plpgsql security definer set search_path = public
as $$
declare v_secret text;
begin
  if not exists (
    select 1 from public.push_notification_queue
     where status = 'pending' and next_attempt_at <= now()
  ) then return; end if;
  select decrypted_secret into v_secret
  from vault.decrypted_secrets where name = 'telegram_notify_secret' limit 1;
  if v_secret is null then return; end if;
  perform net.http_post(
    url := 'https://kowdvhqbrgpjoslaulhx.supabase.co/functions/v1/push-notify',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-notify-secret', v_secret),
    body := jsonb_build_object('action', 'process'),
    timeout_milliseconds := 20000);
end;
$$;
revoke all on function public.dispatch_push_notifications()
  from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job
  where jobname = 'abqi-push-notifications';
select cron.schedule('abqi-push-notifications', '* * * * *',
  $$select public.dispatch_push_notifications();$$);
