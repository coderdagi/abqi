-- Admin-created username/password accounts (student/parent/teacher).
-- Idempotent. Passwords live only in Supabase Auth (hashed); never here.
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists must_change_password boolean not null default false;
alter table public.profiles add column if not exists is_disabled boolean not null default false;
create unique index if not exists profiles_username_unique
  on public.profiles (lower(username)) where username is not null;

create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  action text not null,
  target_id uuid,
  target_username text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.admin_audit_log enable row level security;
drop policy if exists "audit: staff can read" on public.admin_audit_log;
create policy "audit: staff can read" on public.admin_audit_log
  for select using (public.is_staff());
-- No client insert/update/delete policies: only service role (Edge Function) writes.
