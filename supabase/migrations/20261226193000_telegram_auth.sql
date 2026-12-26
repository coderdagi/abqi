-- Telegram-only auth: link profiles to Telegram identities.
-- Idempotent: safe to re-run. Apply with `supabase db push` (or paste into
-- the SQL editor) BEFORE deploying the telegram-auth Edge Function.
-- No email/password columns are touched; existing accounts keep working.

alter table public.profiles
  add column if not exists telegram_id bigint,
  add column if not exists telegram_username text,
  add column if not exists avatar_url text;

-- One Abqi profile per Telegram account.
create unique index if not exists profiles_telegram_id_key
  on public.profiles (telegram_id)
  where telegram_id is not null;

comment on column public.profiles.telegram_id is
  'Telegram user id from the official Login Widget (verified server-side).';
comment on column public.profiles.telegram_username is
  'Telegram @username at last sign-in; display only, may change.';
comment on column public.profiles.avatar_url is
  'Telegram profile photo URL at last sign-in.';
