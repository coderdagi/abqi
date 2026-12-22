alter table public.reviews enable row level security;

-- Reviews are public, same as the teacher directory itself: anyone can
-- read a teacher's reviews, signed in or not.
create policy "reviews: anyone can read"
  on public.reviews for select
  using (true);

-- A learner/parent may only review a booking that is actually theirs,
-- actually completed, and actually assigned to the teacher being rated.
-- This is the real gate that replaces hand-authored fake reviews.
create policy "reviews: reviewer can insert for their own completed booking"
  on public.reviews for insert
  with check (
    auth.uid() = reviewer_id
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and b.parent_id = auth.uid()
        and b.status = 'completed'
        and b.teacher_id = teacher_id
    )
  );

-- A reviewer can edit their own review later (fix a typo, change the
-- rating) under the same booking-ownership guarantee.
create policy "reviews: reviewer can update own review"
  on public.reviews for update
  using (auth.uid() = reviewer_id)
  with check (
    auth.uid() = reviewer_id
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and b.parent_id = auth.uid()
        and b.status = 'completed'
        and b.teacher_id = teacher_id
    )
  );

-- A reviewer can retract their own review.
create policy "reviews: reviewer can delete own review"
  on public.reviews for delete
  using (auth.uid() = reviewer_id);

-- Staff moderate reviews (take down abusive content, fix disputes).
create policy "reviews: staff manage all"
  on public.reviews for all
  using (is_staff())
  with check (is_staff());
