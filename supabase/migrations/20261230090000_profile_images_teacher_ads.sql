-- Profile images + teacher ads (Jiji-style course listings).
-- Buckets are public-read (avatars/ads are shown publicly); writes are
-- restricted to the owner's own folder: <auth.uid()>/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/jpeg','image/png','image/webp']),
  ('ad-images', 'ad-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars public read" on storage.objects;
create policy "avatars public read" on storage.objects for select
  using (bucket_id in ('avatars','ad-images'));
drop policy if exists "own folder insert" on storage.objects;
create policy "own folder insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars','ad-images')
    and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own folder update" on storage.objects;
create policy "own folder update" on storage.objects for update to authenticated
  using (bucket_id in ('avatars','ad-images')
    and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id in ('avatars','ad-images')
    and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own folder delete" on storage.objects;
create policy "own folder delete" on storage.objects for delete to authenticated
  using (bucket_id in ('avatars','ad-images')
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));

create table if not exists public.teacher_ads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 5 and 120),
  subject text not null,
  description text not null default '' check (char_length(description) <= 3000),
  price_etb integer not null default 0 check (price_etb >= 0 and price_etb <= 1000000),
  format text not null default 'online' check (format in ('online','in-person','both')),
  area text not null default '',
  level text not null default '',
  duration_minutes integer not null default 60 check (duration_minutes between 15 and 600),
  image_urls text[] not null default '{}' check (cardinality(image_urls) <= 6),
  status text not null default 'active' check (status in ('active','paused','hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists teacher_ads_public_idx
  on public.teacher_ads (status, subject, created_at desc);
create index if not exists teacher_ads_user_idx on public.teacher_ads (user_id);

alter table public.teacher_ads enable row level security;

-- Public sees only active ads from verified, enabled teachers.
drop policy if exists "teacher_ads public read" on public.teacher_ads;
create policy "teacher_ads public read" on public.teacher_ads for select
  using (
    (status = 'active'
      and exists (select 1 from public.teachers t
                  where t.user_id = teacher_ads.user_id and t.verified)
      and exists (select 1 from public.profiles p
                  where p.id = teacher_ads.user_id
                    and coalesce(p.is_disabled,false) = false))
    or user_id = auth.uid()
    or public.is_staff()
  );

-- Any teacher (even verification pending) may create/manage own ads;
-- they simply stay invisible publicly until the teacher is verified.
drop policy if exists "teacher_ads own insert" on public.teacher_ads;
create policy "teacher_ads own insert" on public.teacher_ads for insert to authenticated
  with check (
    user_id = auth.uid() and status in ('active','paused')
    and exists (select 1 from public.profiles p
                where p.id = auth.uid() and p.role = 'teacher'
                  and coalesce(p.is_disabled,false) = false)
  );
drop policy if exists "teacher_ads own update" on public.teacher_ads;
create policy "teacher_ads own update" on public.teacher_ads for update to authenticated
  using (user_id = auth.uid() or public.is_staff())
  with check (
    public.is_staff()
    or (user_id = auth.uid() and status in ('active','paused'))
  );
drop policy if exists "teacher_ads own delete" on public.teacher_ads;
create policy "teacher_ads own delete" on public.teacher_ads for delete to authenticated
  using (user_id = auth.uid() or public.is_staff());

create or replace function public.teacher_ads_touch()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists teacher_ads_touch on public.teacher_ads;
create trigger teacher_ads_touch before update on public.teacher_ads
  for each row execute function public.teacher_ads_touch();

-- Policy subqueries run as the caller (anon has no profiles grant), so the
-- verified/enabled check goes through a security-definer helper.
create or replace function public.teacher_ad_is_public(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.teachers t
                 where t.user_id = p_user and t.verified)
     and exists (select 1 from public.profiles p
                 where p.id = p_user and coalesce(p.is_disabled,false) = false)
$$;
revoke all on function public.teacher_ad_is_public(uuid) from public;
grant execute on function public.teacher_ad_is_public(uuid) to anon, authenticated;

drop policy if exists "teacher_ads public read" on public.teacher_ads;
create policy "teacher_ads public read" on public.teacher_ads for select
  using (
    (status = 'active' and public.teacher_ad_is_public(user_id))
    or user_id = auth.uid()
    or public.is_staff()
  );
