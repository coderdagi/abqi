-- ---------------------------------------------------------------------------
-- Abqi schema — PostgreSQL 17 (AletCloud) and PGlite compatible.
-- Idempotent: every statement uses IF NOT EXISTS so it can run on every boot.
--
-- Naming notes (kept API-friendly):
--   bookings.date/time  -> booking_date/booking_time  (reserved words)
--   lessons.when/date   -> lesson_when/lesson_date
--   payments.date       -> paid_on, amount stored as integer ETB
--   notifications.read  -> is_read
--   rides.from/to       -> from_loc/to_loc
--   audit_log.at        -> acted_at
-- Array columns are jsonb so both the `pg` driver and PGlite serialize
-- JavaScript arrays identically.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
  id            text PRIMARY KEY,
  email         text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  name          text NOT NULL,
  role          text NOT NULL DEFAULT 'learner'
                CHECK (role IN ('visitor', 'user', 'learner', 'parent', 'teacher', 'admin', 'owner')),
  status        text NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'inactive', 'invited', 'suspended')),
  phone         text,
  email_verified_at             timestamptz,
  verification_code_hash        text,
  verification_code_expires_at  timestamptz,
  verification_attempts         integer NOT NULL DEFAULT 0,
  verification_last_sent_at     timestamptz,
  password_reset_code_hash      text,
  password_reset_expires_at     timestamptz,
  password_reset_attempts       integer NOT NULL DEFAULT 0,
  password_reset_last_sent_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS teachers (
  id             text PRIMARY KEY,
  user_id        text UNIQUE REFERENCES users (id) ON DELETE SET NULL,
  name           text NOT NULL,
  subjects       jsonb NOT NULL DEFAULT '[]',
  grades         text,
  rating         numeric NOT NULL DEFAULT 0,
  reviews        integer NOT NULL DEFAULT 0,
  price_etb      integer NOT NULL DEFAULT 0,
  area           text,
  online         boolean NOT NULL DEFAULT false,
  in_person      boolean NOT NULL DEFAULT false,
  verified       boolean NOT NULL DEFAULT false,
  bio            text,
  free_times     jsonb NOT NULL DEFAULT '[]',
  recent_reviews jsonb NOT NULL DEFAULT '[]',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS children (
  id         text PRIMARY KEY,
  parent_id  text REFERENCES users (id) ON DELETE CASCADE,
  name       text NOT NULL,
  grade      text,
  birth_year integer,
  subjects   jsonb NOT NULL DEFAULT '[]',
  consent    text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bookings (
  id            text PRIMARY KEY,
  learner_id    text REFERENCES users (id) ON DELETE SET NULL,
  child_id      text REFERENCES children (id) ON DELETE SET NULL,
  teacher_id    text REFERENCES teachers (id) ON DELETE SET NULL,
  subject       text NOT NULL,
  teacher       text NOT NULL,
  booking_date  text NOT NULL,
  booking_time  text,
  format        text NOT NULL CHECK (format IN ('Online', 'In person')),
  area          text,
  price_etb     integer NOT NULL DEFAULT 0,
  status        text NOT NULL,
  note          text,
  reject_reason text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lessons (
  id          text PRIMARY KEY,
  subject     text NOT NULL,
  teacher     text NOT NULL,
  lesson_when text,
  lesson_date text,
  format      text NOT NULL,
  link        text,
  place       text,
  attended    boolean,
  notes       text,
  homework    text,
  rated       integer NOT NULL DEFAULT 0,
  can_dispute boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS payments (
  id         text PRIMARY KEY,
  subject    text NOT NULL,
  paid_on    text NOT NULL,
  amount_etb integer NOT NULL,
  status     text NOT NULL CHECK (status IN ('Verified', 'Checking receipt', 'Refunded')),
  reference  text NOT NULL
);

CREATE TABLE IF NOT EXISTS progress (
  subject text PRIMARY KEY,
  percent integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS notifications (
  id         text PRIMARY KEY,
  user_id    text REFERENCES users (id) ON DELETE SET NULL,
  email      text NOT NULL,
  title      text NOT NULL,
  body       text NOT NULL,
  kind       text NOT NULL CHECK (kind IN ('booking', 'payment', 'lesson', 'payout', 'system')),
  is_read    boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lesson_requests (
  id            text PRIMARY KEY,
  learner_name  text NOT NULL,
  learner_email text NOT NULL,
  teacher_name  text NOT NULL,
  subject       text NOT NULL,
  request_date  text NOT NULL,
  start_time    text NOT NULL,
  end_time      text NOT NULL,
  format        text NOT NULL CHECK (format IN ('online', 'in-person')),
  note          text,
  area          text,
  price_etb     integer,
  status        text NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rides (
  id           text PRIMARY KEY,
  teacher_name text NOT NULL,
  booking_ref  text NOT NULL,
  from_loc     text,
  to_loc       text,
  km           numeric NOT NULL DEFAULT 0,
  claim_etb    integer NOT NULL DEFAULT 0,
  status       text NOT NULL CHECK (status IN ('requested', 'approved', 'rejected', 'paid')),
  requested_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payouts (
  id           text PRIMARY KEY,
  teacher_name text NOT NULL,
  amount_etb   integer NOT NULL,
  period       text,
  status       text NOT NULL CHECK (status IN ('pending', 'processing', 'sent', 'failed')),
  method       text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS materials (
  id           text PRIMARY KEY,
  teacher_name text NOT NULL,
  subject      text,
  title        text NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('worksheet', 'notes', 'video', 'audio')),
  uploaded_at  timestamptz NOT NULL DEFAULT now(),
  next_due_at  timestamptz
);

-- Uploaded documents (real PDFs and friends). `file_name` is the stored file
-- under server/data/files/; `file_url` is what the browser opens.
CREATE TABLE IF NOT EXISTS documents (
  id             text PRIMARY KEY,
  title          text NOT NULL,
  kind           text NOT NULL,
  mime_type      text NOT NULL DEFAULT 'application/octet-stream',
  size_bytes     integer NOT NULL DEFAULT 0,
  file_name      text,
  file_url       text NOT NULL,
  uploaded_by    text,
  uploaded_by_name text,
  uploaded_at    timestamptz NOT NULL DEFAULT now(),
  course_id      text,
  subject        text,
  download_count integer NOT NULL DEFAULT 0
);

-- Per-user UI preferences (notification toggles, display settings…).
CREATE TABLE IF NOT EXISTS user_prefs (
  email      text PRIMARY KEY,
  data       jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Live classes / embedded streams (YouTube, Jitsi, mp4…).
CREATE TABLE IF NOT EXISTS live_sessions (
  id           text PRIMARY KEY,
  title        text NOT NULL,
  subject      text,
  teacher_name text NOT NULL,
  teacher_email text,
  stream_url   text NOT NULL,
  starts_at    timestamptz NOT NULL DEFAULT now(),
  status       text NOT NULL DEFAULT 'scheduled'
               CHECK (status IN ('scheduled', 'live', 'ended')),
  description  text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS learning_needs (
  id                    text PRIMARY KEY,
  title                 text NOT NULL,
  subject               text NOT NULL,
  level                 text NOT NULL DEFAULT 'any'
                        CHECK (level IN ('beginner', 'intermediate', 'advanced', 'any')),
  goal                  text NOT NULL,
  format                text NOT NULL DEFAULT 'both'
                        CHECK (format IN ('online', 'in-person', 'both')),
  area                  text,
  budget_etb            integer NOT NULL DEFAULT 0,
  frequency             text,
  schedule              text,
  learner_name          text NOT NULL,
  learner_email         text NOT NULL,
  for_name              text,
  status                text NOT NULL DEFAULT 'open'
                        CHECK (status IN ('open', 'matched', 'closed')),
  expires_at            timestamptz,
  matched_offer_id      text,
  matched_teacher_name  text,
  completed_at          timestamptz,
  reviewed              boolean NOT NULL DEFAULT false,
  urgent                boolean NOT NULL DEFAULT false,
  views                 integer NOT NULL DEFAULT 0,
  created_at            timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS need_offers (
  id           text PRIMARY KEY,
  need_id      text NOT NULL,
  teacher_id   text,
  teacher_name text NOT NULL,
  teacher_email text NOT NULL,
  rating       numeric(2,1),
  price_etb    integer NOT NULL DEFAULT 0,
  availability text,
  message      text,
  format       text NOT NULL DEFAULT 'online'
               CHECK (format IN ('online', 'in-person', 'both')),
  status       text NOT NULL DEFAULT 'sent'
               CHECK (status IN ('sent', 'accepted', 'declined', 'withdrawn')),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS support_posts (
  id                text PRIMARY KEY,
  room              text NOT NULL CHECK (room IN ('students', 'teachers')),
  kind              text NOT NULL
                    CHECK (kind IN ('question', 'buddy', 'tip', 'cover', 'mentor', 'resource')),
  title             text NOT NULL,
  body              text NOT NULL,
  subject           text,
  stage             text,
  place             text,
  schedule          text,
  author_name       text NOT NULL,
  author_email      text NOT NULL,
  author_role       text NOT NULL,
  anonymous         boolean NOT NULL DEFAULT false,
  status            text NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open', 'resolved', 'closed')),
  accepted_reply_id text,
  helpful_by        text[],
  flagged           boolean NOT NULL DEFAULT false,
  hidden            boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS support_replies (
  id           text PRIMARY KEY,
  post_id      text NOT NULL,
  body         text NOT NULL,
  author_name  text NOT NULL,
  author_email text NOT NULL,
  author_role  text NOT NULL,
  anonymous    boolean NOT NULL DEFAULT false,
  helpful_by   text[],
  hidden       boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS thread_messages (
  id         text PRIMARY KEY,
  thread_id  text NOT NULL,
  need_id    text,
  author     text NOT NULL CHECK (author IN ('learner', 'teacher', 'system')),
  body       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS need_reviews (
  id           text PRIMARY KEY,
  need_id      text NOT NULL,
  teacher_id   text,
  teacher_name text NOT NULL,
  author       text NOT NULL,
  stars        integer NOT NULL DEFAULT 5 CHECK (stars BETWEEN 1 AND 5),
  body         text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id        text PRIMARY KEY,
  action    text NOT NULL,
  actor     text NOT NULL,
  target    text,
  acted_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_role        ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_status       ON users (status);
CREATE INDEX IF NOT EXISTS idx_teachers_verified  ON teachers (verified);
CREATE INDEX IF NOT EXISTS idx_bookings_teacher   ON bookings (teacher_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status    ON bookings (status);
CREATE INDEX IF NOT EXISTS idx_bookings_child    ON bookings (child_id);
CREATE INDEX IF NOT EXISTS idx_children_parent   ON children (parent_id);
CREATE INDEX IF NOT EXISTS idx_notifications_usr ON notifications (email);
CREATE INDEX IF NOT EXISTS idx_requests_learner  ON lesson_requests (learner_email);
CREATE INDEX IF NOT EXISTS idx_requests_teacher  ON lesson_requests (teacher_name);
CREATE INDEX IF NOT EXISTS idx_lessons_teacher   ON lessons (teacher);
CREATE INDEX IF NOT EXISTS idx_live_starts       ON live_sessions (starts_at);
CREATE INDEX IF NOT EXISTS idx_documents_uploaded ON documents (uploaded_at);
CREATE INDEX IF NOT EXISTS idx_audit_acted       ON audit_log (acted_at DESC);
CREATE INDEX IF NOT EXISTS idx_needs_status      ON learning_needs (status);
CREATE INDEX IF NOT EXISTS idx_needs_learner     ON learning_needs (learner_email);
CREATE INDEX IF NOT EXISTS idx_needs_subject     ON learning_needs (subject);
CREATE INDEX IF NOT EXISTS idx_offers_need       ON need_offers (need_id);
CREATE INDEX IF NOT EXISTS idx_offers_teacher    ON need_offers (teacher_email);
CREATE INDEX IF NOT EXISTS idx_reviews_teacher   ON need_reviews (teacher_name);
CREATE INDEX IF NOT EXISTS idx_thread_messages_thread ON thread_messages (thread_id, created_at);
CREATE INDEX IF NOT EXISTS idx_support_room    ON support_posts (room, status);
CREATE INDEX IF NOT EXISTS idx_support_replies ON support_replies (post_id);

-- Profiles, reviews, safety reports and payment receipts (mirror of
-- schema.mysql.sql). Columns added after the first release are also added
-- to pre-existing tables by db.ts (ensureColumns).
CREATE TABLE IF NOT EXISTS profiles (
  user_id      text PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  display_name text,
  bio          text,
  area         text,
  avatar_url   text,
  subjects     jsonb NOT NULL DEFAULT '[]',
  grades       text,
  languages    jsonb NOT NULL DEFAULT '[]',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reviews (
  id          text PRIMARY KEY,
  booking_id  text REFERENCES bookings (id) ON DELETE SET NULL,
  teacher_id  text REFERENCES teachers (id) ON DELETE SET NULL,
  author_id   text REFERENCES users (id) ON DELETE SET NULL,
  rating      integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body        text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (booking_id, author_id)
);

CREATE TABLE IF NOT EXISTS safety_reports (
  id                 text PRIMARY KEY,
  reporter_id        text REFERENCES users (id) ON DELETE SET NULL,
  reporter_email     text,
  category           text NOT NULL,
  description        text NOT NULL,
  related_user_id    text REFERENCES users (id) ON DELETE SET NULL,
  related_booking_id text REFERENCES bookings (id) ON DELETE SET NULL,
  status             text NOT NULL DEFAULT 'open'
                     CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_receipts (
  id           text PRIMARY KEY,
  booking_id   text REFERENCES bookings (id) ON DELETE SET NULL,
  payer_id     text REFERENCES users (id) ON DELETE SET NULL,
  method       text NOT NULL DEFAULT 'other'
               CHECK (method IN ('telebirr', 'cbe', 'other')),
  amount_etb   integer NOT NULL DEFAULT 0,
  reference    text NOT NULL,
  receipt_url  text,
  status       text NOT NULL DEFAULT 'checking'
               CHECK (status IN ('checking', 'verified', 'rejected')),
  reviewed_by  text REFERENCES users (id) ON DELETE SET NULL,
  reviewed_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bookings_learner ON bookings (learner_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id);
CREATE INDEX IF NOT EXISTS idx_reviews_teacher_id ON reviews (teacher_id);
CREATE INDEX IF NOT EXISTS idx_reviews_author ON reviews (author_id);
CREATE INDEX IF NOT EXISTS idx_safety_status ON safety_reports (status);
CREATE INDEX IF NOT EXISTS idx_safety_reporter ON safety_reports (reporter_id);
CREATE INDEX IF NOT EXISTS idx_receipts_booking ON payment_receipts (booking_id);
CREATE INDEX IF NOT EXISTS idx_receipts_status ON payment_receipts (status);
CREATE INDEX IF NOT EXISTS idx_receipts_payer ON payment_receipts (payer_id);
