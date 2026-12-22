-- Real "teacher replies to a review" (commenting) feature — one public
-- reply per review, written by the reviewed teacher only.
create table if not exists public.review_replies (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint review_replies_review_id_key unique (review_id)
);

comment on table public.review_replies is
  'A teacher''s public reply to one of their reviews. One reply per review, enforced by the unique review_id.';

create index if not exists review_replies_teacher_id_idx on public.review_replies (teacher_id);
