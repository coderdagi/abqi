-- Group announcements can carry a photo: public https URL, or base64
-- JPEG data for a direct multipart sendPhoto upload (cleared after send).
alter table public.telegram_group_posts
  add column if not exists photo_url text,
  add column if not exists photo_data text;
