alter table public.review_replies enable row level security;

-- Replies are public, same as the review they answer.
create policy "review_replies: anyone can read"
  on public.review_replies for select
  using (true);

-- Only the reviewed teacher may write the reply to their own review.
create policy "review_replies: teacher can reply to their own review"
  on public.review_replies for insert
  with check (
    auth.uid() = teacher_id
    and exists (
      select 1 from public.reviews r
      where r.id = review_id and r.teacher_id = teacher_id
    )
  );

create policy "review_replies: teacher can edit own reply"
  on public.review_replies for update
  using (auth.uid() = teacher_id)
  with check (
    auth.uid() = teacher_id
    and exists (
      select 1 from public.reviews r
      where r.id = review_id and r.teacher_id = teacher_id
    )
  );

create policy "review_replies: teacher can delete own reply"
  on public.review_replies for delete
  using (auth.uid() = teacher_id);

create policy "review_replies: staff manage all"
  on public.review_replies for all
  using (is_staff())
  with check (is_staff());
