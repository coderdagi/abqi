-- The old recent_reviews jsonb blob was hand-authored, fabricated review
-- data with no real reviewer identity. It has been fully replaced by the
-- real public.reviews / public.review_replies tables.
alter table public.teachers drop column if exists recent_reviews;
