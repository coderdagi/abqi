-- ---------------------------------------------------------------------------
-- Abqi schema — SQLite (Node built-in node:sqlite, single file database).
--
-- Same tables/columns as the previous MySQL schema; SQLite type affinity
-- accepts the VARCHAR/DATETIME/JSON/DECIMAL names unchanged. Timestamps
-- default to ISO-8601 UTC text, matching what the API sends and parses.
-- Applied idempotently on every boot (CREATE TABLE/INDEX IF NOT EXISTS);
-- columns added after the first release are also added to pre-existing
-- tables by db.ts (ensureColumns). Never drops or rewrites existing rows.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
  id            VARCHAR(64) PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  name          VARCHAR(255) NOT NULL,
  role          VARCHAR(16) NOT NULL DEFAULT 'learner'
                CHECK (role IN ('visitor', 'user', 'learner', 'parent', 'teacher', 'admin', 'owner')),
  status        VARCHAR(16) NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'inactive', 'invited', 'suspended')),
  phone         VARCHAR(64),
  email_verified_at             DATETIME,
  verification_code_hash        VARCHAR(255),
  verification_code_expires_at  DATETIME,
  verification_attempts         INT NOT NULL DEFAULT 0,
  verification_last_sent_at     DATETIME,
  password_reset_code_hash      VARCHAR(255),
  password_reset_expires_at     DATETIME,
  password_reset_attempts       INT NOT NULL DEFAULT 0,
  password_reset_last_sent_at   DATETIME,
  created_at    DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS teachers (
  id             VARCHAR(64) PRIMARY KEY,
  user_id        VARCHAR(64),
  name           VARCHAR(255) NOT NULL,
  subjects       JSON,
  grades         VARCHAR(255),
  rating         DECIMAL(4,2) NOT NULL DEFAULT 0,
  reviews        INT NOT NULL DEFAULT 0,
  price_etb      INT NOT NULL DEFAULT 0,
  area           VARCHAR(255),
  online         TINYINT(1) NOT NULL DEFAULT 0,
  in_person      TINYINT(1) NOT NULL DEFAULT 0,
  verified       TINYINT(1) NOT NULL DEFAULT 0,
  bio            TEXT,
  free_times     JSON,
  recent_reviews JSON,
  created_at     DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at     DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CONSTRAINT fk_teachers_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
  UNIQUE (user_id)
);

CREATE TABLE IF NOT EXISTS children (
  id         VARCHAR(64) PRIMARY KEY,
  parent_id  VARCHAR(64),
  name       VARCHAR(255) NOT NULL,
  grade      VARCHAR(64),
  birth_year INT,
  subjects   JSON,
  consent    VARCHAR(255),
  created_at DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CONSTRAINT fk_children_parent FOREIGN KEY (parent_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bookings (
  id            VARCHAR(64) PRIMARY KEY,
  learner_id    VARCHAR(64),
  child_id      VARCHAR(64),
  teacher_id    VARCHAR(64),
  subject       VARCHAR(255) NOT NULL,
  teacher       VARCHAR(255) NOT NULL,
  booking_date  VARCHAR(32) NOT NULL,
  booking_time  VARCHAR(32),
  format        VARCHAR(16) NOT NULL CHECK (format IN ('Online', 'In person')),
  area          VARCHAR(255),
  price_etb     INT NOT NULL DEFAULT 0,
  status        VARCHAR(32) NOT NULL,
  note          TEXT,
  reject_reason TEXT,
  created_at    DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CONSTRAINT fk_bookings_learner FOREIGN KEY (learner_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_bookings_child FOREIGN KEY (child_id) REFERENCES children (id) ON DELETE SET NULL,
  CONSTRAINT fk_bookings_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS lessons (
  id          VARCHAR(64) PRIMARY KEY,
  subject     VARCHAR(255) NOT NULL,
  teacher     VARCHAR(255) NOT NULL,
  lesson_when VARCHAR(255),
  lesson_date VARCHAR(32),
  format      VARCHAR(16) NOT NULL,
  link        VARCHAR(255),
  place       VARCHAR(255),
  attended    TINYINT(1),
  notes       TEXT,
  homework    TEXT,
  rated       INT NOT NULL DEFAULT 0,
  can_dispute TINYINT(1) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payments (
  id         VARCHAR(64) PRIMARY KEY,
  subject    VARCHAR(255) NOT NULL,
  paid_on    VARCHAR(32) NOT NULL,
  amount_etb INT NOT NULL,
  status     VARCHAR(32) NOT NULL
             CHECK (status IN ('Verified', 'Checking receipt', 'Refunded')),
  reference  VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS progress (
  subject VARCHAR(128) PRIMARY KEY,
  percent INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS notifications (
  id         VARCHAR(64) PRIMARY KEY,
  user_id    VARCHAR(64),
  email      VARCHAR(255) NOT NULL,
  title      VARCHAR(255) NOT NULL,
  body       TEXT NOT NULL,
  kind       VARCHAR(16) NOT NULL
             CHECK (kind IN ('booking', 'payment', 'lesson', 'payout', 'system')),
  is_read    TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS lesson_requests (
  id            VARCHAR(64) PRIMARY KEY,
  learner_name  VARCHAR(255) NOT NULL,
  learner_email VARCHAR(255) NOT NULL,
  teacher_name  VARCHAR(255) NOT NULL,
  subject       VARCHAR(255) NOT NULL,
  request_date  VARCHAR(32) NOT NULL,
  start_time    VARCHAR(16) NOT NULL,
  end_time      VARCHAR(16) NOT NULL,
  format        VARCHAR(16) NOT NULL CHECK (format IN ('online', 'in-person')),
  note          TEXT,
  area          VARCHAR(255),
  price_etb     INT,
  status        VARCHAR(16) NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at    DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS rides (
  id           VARCHAR(64) PRIMARY KEY,
  teacher_name VARCHAR(255) NOT NULL,
  booking_ref  VARCHAR(64) NOT NULL,
  from_loc     VARCHAR(255),
  to_loc       VARCHAR(255),
  km           DECIMAL(6,2) NOT NULL DEFAULT 0,
  claim_etb    INT NOT NULL DEFAULT 0,
  status       VARCHAR(16) NOT NULL
               CHECK (status IN ('requested', 'approved', 'rejected', 'paid')),
  requested_at DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS payouts (
  id           VARCHAR(64) PRIMARY KEY,
  teacher_name VARCHAR(255) NOT NULL,
  amount_etb   INT NOT NULL,
  period       VARCHAR(64),
  status       VARCHAR(16) NOT NULL
               CHECK (status IN ('pending', 'processing', 'sent', 'failed')),
  method       VARCHAR(64),
  created_at   DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS materials (
  id           VARCHAR(64) PRIMARY KEY,
  teacher_name VARCHAR(255) NOT NULL,
  subject      VARCHAR(255),
  title        VARCHAR(255) NOT NULL,
  kind         VARCHAR(16) NOT NULL CHECK (kind IN ('worksheet', 'notes', 'video', 'audio')),
  uploaded_at  DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  next_due_at  DATETIME
);

CREATE TABLE IF NOT EXISTS learning_needs (
  id                   VARCHAR(64) PRIMARY KEY,
  title                VARCHAR(255) NOT NULL,
  subject              VARCHAR(255) NOT NULL,
  level                VARCHAR(16) NOT NULL DEFAULT 'any',
  goal                 TEXT NOT NULL,
  format               VARCHAR(16) NOT NULL DEFAULT 'both',
  area                 VARCHAR(255),
  budget_etb           INT NOT NULL DEFAULT 0,
  frequency            VARCHAR(64),
  schedule             VARCHAR(255),
  learner_name         VARCHAR(255) NOT NULL,
  learner_email        VARCHAR(255) NOT NULL,
  for_name             VARCHAR(255),
  status               VARCHAR(16) NOT NULL DEFAULT 'open',
  expires_at           DATETIME,
  matched_offer_id     VARCHAR(64),
  matched_teacher_name VARCHAR(255),
  completed_at         DATETIME,
  reviewed             BOOLEAN NOT NULL DEFAULT FALSE,
  urgent               BOOLEAN NOT NULL DEFAULT FALSE,
  views                INT NOT NULL DEFAULT 0,
  created_at           DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (level IN ('beginner', 'intermediate', 'advanced', 'any')),
  CHECK (format IN ('online', 'in-person', 'both')),
  CHECK (status IN ('open', 'matched', 'closed'))
);

CREATE TABLE IF NOT EXISTS need_offers (
  id            VARCHAR(64) PRIMARY KEY,
  need_id       VARCHAR(64) NOT NULL,
  teacher_id    VARCHAR(64),
  teacher_name  VARCHAR(255) NOT NULL,
  teacher_email VARCHAR(255) NOT NULL,
  rating        DECIMAL(2,1),
  price_etb     INT NOT NULL DEFAULT 0,
  availability  VARCHAR(255),
  message       TEXT,
  format        VARCHAR(16) NOT NULL DEFAULT 'online',
  status        VARCHAR(16) NOT NULL DEFAULT 'sent',
  created_at    DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (format IN ('online', 'in-person', 'both')),
  CHECK (status IN ('sent', 'accepted', 'declined', 'withdrawn'))
);

CREATE TABLE IF NOT EXISTS support_posts (
  id                VARCHAR(64) PRIMARY KEY,
  room              VARCHAR(16) NOT NULL,
  kind              VARCHAR(16) NOT NULL,
  title             VARCHAR(255) NOT NULL,
  body              TEXT NOT NULL,
  subject           VARCHAR(255),
  stage             VARCHAR(64),
  place             VARCHAR(255),
  schedule          VARCHAR(255),
  author_name       VARCHAR(255) NOT NULL,
  author_email      VARCHAR(255) NOT NULL,
  author_role       VARCHAR(16) NOT NULL,
  anonymous         BOOLEAN NOT NULL DEFAULT FALSE,
  status            VARCHAR(16) NOT NULL DEFAULT 'open',
  accepted_reply_id VARCHAR(64),
  helpful_by        JSON,
  flagged           BOOLEAN NOT NULL DEFAULT FALSE,
  hidden            BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (room IN ('students', 'teachers')),
  CHECK (kind IN ('question', 'buddy', 'tip', 'cover', 'mentor', 'resource')),
  CHECK (status IN ('open', 'resolved', 'closed'))
);

CREATE TABLE IF NOT EXISTS support_replies (
  id           VARCHAR(64) PRIMARY KEY,
  post_id      VARCHAR(64) NOT NULL,
  body         TEXT NOT NULL,
  author_name  VARCHAR(255) NOT NULL,
  author_email VARCHAR(255) NOT NULL,
  author_role  VARCHAR(16) NOT NULL,
  anonymous    BOOLEAN NOT NULL DEFAULT FALSE,
  helpful_by   JSON,
  hidden       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS thread_messages (
  id         VARCHAR(64) PRIMARY KEY,
  thread_id  VARCHAR(64) NOT NULL,
  need_id    VARCHAR(64),
  author     VARCHAR(16) NOT NULL,
  body       TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (author IN ('learner', 'teacher', 'system'))
);

CREATE TABLE IF NOT EXISTS need_reviews (
  id           VARCHAR(64) PRIMARY KEY,
  need_id      VARCHAR(64) NOT NULL,
  teacher_id   VARCHAR(64),
  teacher_name VARCHAR(255) NOT NULL,
  author       VARCHAR(255) NOT NULL,
  stars        INT NOT NULL DEFAULT 5,
  body         TEXT,
  created_at   DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS audit_log (
  id        VARCHAR(64) PRIMARY KEY,
  action    VARCHAR(64) NOT NULL,
  actor     VARCHAR(255) NOT NULL,
  target    TEXT,
  acted_at  DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_status ON users (status);
CREATE INDEX IF NOT EXISTS idx_teachers_verified ON teachers (verified);
CREATE INDEX IF NOT EXISTS idx_bookings_teacher ON bookings (teacher_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings (status);
CREATE INDEX IF NOT EXISTS idx_bookings_child ON bookings (child_id);
CREATE INDEX IF NOT EXISTS idx_children_parent ON children (parent_id);
CREATE INDEX IF NOT EXISTS idx_notifications_usr ON notifications (email);
CREATE INDEX IF NOT EXISTS idx_requests_learner ON lesson_requests (learner_email);
CREATE INDEX IF NOT EXISTS idx_requests_teacher ON lesson_requests (teacher_name);
CREATE INDEX IF NOT EXISTS idx_lessons_teacher ON lessons (teacher);
CREATE TABLE IF NOT EXISTS documents (
  id               VARCHAR(64) PRIMARY KEY,
  title            VARCHAR(255) NOT NULL,
  kind             VARCHAR(16) NOT NULL,
  mime_type        VARCHAR(128) NOT NULL DEFAULT 'application/octet-stream',
  size_bytes       INT NOT NULL DEFAULT 0,
  file_name        VARCHAR(255),
  file_url         VARCHAR(512) NOT NULL,
  uploaded_by      VARCHAR(64),
  uploaded_by_name VARCHAR(255),
  uploaded_at      DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  course_id        VARCHAR(64),
  subject          VARCHAR(255),
  download_count   INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS user_prefs (
  email      VARCHAR(255) PRIMARY KEY,
  data       JSON,
  updated_at DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS live_sessions (
  id            VARCHAR(64) PRIMARY KEY,
  title         VARCHAR(255) NOT NULL,
  subject       VARCHAR(255),
  teacher_name  VARCHAR(255) NOT NULL,
  teacher_email VARCHAR(255),
  stream_url    VARCHAR(1024) NOT NULL,
  starts_at     DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  status        VARCHAR(16) NOT NULL DEFAULT 'scheduled',
  description   TEXT,
  created_at    DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_live_starts ON live_sessions (starts_at);
CREATE INDEX IF NOT EXISTS idx_documents_uploaded ON documents (uploaded_at);
CREATE INDEX IF NOT EXISTS idx_audit_acted ON audit_log (acted_at DESC);
CREATE INDEX IF NOT EXISTS idx_needs_status ON learning_needs (status);
CREATE INDEX IF NOT EXISTS idx_needs_learner ON learning_needs (learner_email);
CREATE INDEX IF NOT EXISTS idx_needs_subject ON learning_needs (subject);
CREATE INDEX IF NOT EXISTS idx_offers_need ON need_offers (need_id);
CREATE INDEX IF NOT EXISTS idx_offers_teacher ON need_offers (teacher_email);
CREATE INDEX IF NOT EXISTS idx_reviews_teacher ON need_reviews (teacher_name);
CREATE INDEX IF NOT EXISTS idx_thread_messages_thread ON thread_messages (thread_id, created_at);
CREATE INDEX IF NOT EXISTS idx_support_room ON support_posts (room, status);
CREATE INDEX IF NOT EXISTS idx_support_replies ON support_replies (post_id);

-- ---------------------------------------------------------------------------
-- Profiles, reviews, safety reports and payment receipts.
-- profiles holds the public-facing profile for any account role. The
-- teachers table above remains the searchable teacher directory row and is
-- created for teacher accounts once their email is verified.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS profiles (
  user_id      VARCHAR(64) PRIMARY KEY,
  display_name VARCHAR(255),
  bio          TEXT,
  area         VARCHAR(255),
  avatar_url   VARCHAR(512),
  subjects     JSON,
  grades       VARCHAR(255),
  languages    JSON,
  created_at   DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at   DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CONSTRAINT fk_profiles_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reviews (
  id          VARCHAR(64) PRIMARY KEY,
  booking_id  VARCHAR(64),
  teacher_id  VARCHAR(64),
  author_id   VARCHAR(64),
  rating      INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body        TEXT,
  created_at  DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CONSTRAINT fk_reviews_booking FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE SET NULL,
  CONSTRAINT fk_reviews_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (id) ON DELETE SET NULL,
  CONSTRAINT fk_reviews_author FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE SET NULL,
  UNIQUE (booking_id, author_id)
);

CREATE TABLE IF NOT EXISTS safety_reports (
  id                VARCHAR(64) PRIMARY KEY,
  reporter_id       VARCHAR(64),
  reporter_email    VARCHAR(255),
  category          VARCHAR(64) NOT NULL,
  description       TEXT NOT NULL,
  related_user_id   VARCHAR(64),
  related_booking_id VARCHAR(64),
  status            VARCHAR(16) NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at        DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at        DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CONSTRAINT fk_safety_reporter FOREIGN KEY (reporter_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_safety_related_user FOREIGN KEY (related_user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_safety_booking FOREIGN KEY (related_booking_id) REFERENCES bookings (id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS payment_receipts (
  id           VARCHAR(64) PRIMARY KEY,
  booking_id   VARCHAR(64),
  payer_id     VARCHAR(64),
  method       VARCHAR(32) NOT NULL DEFAULT 'other'
               CHECK (method IN ('telebirr', 'cbe', 'other')),
  amount_etb   INT NOT NULL DEFAULT 0,
  reference    VARCHAR(255) NOT NULL,
  receipt_url  VARCHAR(512),
  status       VARCHAR(16) NOT NULL DEFAULT 'checking'
               CHECK (status IN ('checking', 'verified', 'rejected')),
  reviewed_by  VARCHAR(64),
  reviewed_at  DATETIME,
  created_at   DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at   DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CONSTRAINT fk_receipts_booking FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE SET NULL,
  CONSTRAINT fk_receipts_payer FOREIGN KEY (payer_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_receipts_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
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
