-- Real, relational teacher reviews — one row per completed booking.
-- Replaces the fabricated public.teachers.recent_reviews jsonb blob.
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  -- One review per booking: a lesson can only be reviewed once, and only
  -- the booking's own parent can leave it (enforced in RLS).
  booking_id uuid not null references public.bookings(id) on delete cascade,
  -- Denormalized onto the review row (immutable snapshot of who was being
  -- rated) so a review survives even if the booking's teacher assignment
  -- is ever cleared; also what every aggregate/query filters on.
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewer_name text not null,
  stars smallint not null check (stars between 1 and 5),
  body text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reviews_booking_id_key unique (booking_id)
);

comment on table public.reviews is
  'Real learner/parent reviews of a teacher, one per completed booking. Source of truth for teacher rating + review count (see recalc_teacher_rating trigger).';

create index if not exists reviews_teacher_id_idx on public.reviews (teacher_id);
create index if not exists reviews_reviewer_id_idx on public.reviews (reviewer_id);
