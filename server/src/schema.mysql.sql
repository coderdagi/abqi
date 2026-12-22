-- ---------------------------------------------------------------------------
-- Abqi schema — MySQL 8.0 (Plesk / Ethio Telecom hosting).
--
-- Mirrors schema.sql (PostgreSQL) column-for-column; only types differ:
--   jsonb            -> JSON (nullable, mappers tolerate NULL)
--   boolean          -> TINYINT(1)
--   timestamptz      -> DATETIME DEFAULT CURRENT_TIMESTAMP
--   numeric          -> DECIMAL
--   text (ids/names) -> VARCHAR (indexed lookups)
--
-- No IF NOT EXISTS for indexes (MySQL syntax) — db.ts swallows duplicate
-- index error 1061 while ensuring the schema.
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
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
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
  CONSTRAINT fk_teachers_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
  UNIQUE KEY uq_teachers_user (user_id)
);

CREATE TABLE IF NOT EXISTS children (
  id         VARCHAR(64) PRIMARY KEY,
  parent_id  VARCHAR(64),
  name       VARCHAR(255) NOT NULL,
  grade      VARCHAR(64),
  birth_year INT,
  subjects   JSON,
  consent    VARCHAR(255),
  CONSTRAINT fk_children_parent FOREIGN KEY (parent_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bookings (
  id            VARCHAR(64) PRIMARY KEY,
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
  email      VARCHAR(255) NOT NULL,
  title      VARCHAR(255) NOT NULL,
  body       TEXT NOT NULL,
  kind       VARCHAR(16) NOT NULL
             CHECK (kind IN ('booking', 'payment', 'lesson', 'payout', 'system')),
  is_read    TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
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
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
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
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS payouts (
  id           VARCHAR(64) PRIMARY KEY,
  teacher_name VARCHAR(255) NOT NULL,
  amount_etb   INT NOT NULL,
  period       VARCHAR(64),
  status       VARCHAR(16) NOT NULL
               CHECK (status IN ('pending', 'processing', 'sent', 'failed')),
  method       VARCHAR(64),
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS materials (
  id           VARCHAR(64) PRIMARY KEY,
  teacher_name VARCHAR(255) NOT NULL,
  subject      VARCHAR(255),
  title        VARCHAR(255) NOT NULL,
  kind         VARCHAR(16) NOT NULL CHECK (kind IN ('worksheet', 'notes', 'video', 'audio')),
  uploaded_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
  created_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS thread_messages (
  id         VARCHAR(64) PRIMARY KEY,
  thread_id  VARCHAR(64) NOT NULL,
  need_id    VARCHAR(64),
  author     VARCHAR(16) NOT NULL,
  body       TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_log (
  id        VARCHAR(64) PRIMARY KEY,
  action    VARCHAR(64) NOT NULL,
  actor     VARCHAR(255) NOT NULL,
  target    TEXT,
  acted_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_users_role ON users (role);
CREATE INDEX idx_users_status ON users (status);
CREATE INDEX idx_teachers_verified ON teachers (verified);
CREATE INDEX idx_bookings_teacher ON bookings (teacher_id);
CREATE INDEX idx_bookings_status ON bookings (status);
CREATE INDEX idx_bookings_child ON bookings (child_id);
CREATE INDEX idx_children_parent ON children (parent_id);
CREATE INDEX idx_notifications_usr ON notifications (email);
CREATE INDEX idx_requests_learner ON lesson_requests (learner_email);
CREATE INDEX idx_requests_teacher ON lesson_requests (teacher_name);
CREATE INDEX idx_lessons_teacher ON lessons (teacher);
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
  uploaded_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  course_id        VARCHAR(64),
  subject          VARCHAR(255),
  download_count   INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS user_prefs (
  email      VARCHAR(255) PRIMARY KEY,
  data       JSON,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS live_sessions (
  id            VARCHAR(64) PRIMARY KEY,
  title         VARCHAR(255) NOT NULL,
  subject       VARCHAR(255),
  teacher_name  VARCHAR(255) NOT NULL,
  teacher_email VARCHAR(255),
  stream_url    VARCHAR(1024) NOT NULL,
  starts_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status        VARCHAR(16) NOT NULL DEFAULT 'scheduled',
  description   TEXT,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_live_starts ON live_sessions (starts_at);
CREATE INDEX idx_documents_uploaded ON documents (uploaded_at);
CREATE INDEX idx_audit_acted ON audit_log (acted_at DESC);
CREATE INDEX idx_needs_status ON learning_needs (status);
CREATE INDEX idx_needs_learner ON learning_needs (learner_email);
CREATE INDEX idx_needs_subject ON learning_needs (subject);
CREATE INDEX idx_offers_need ON need_offers (need_id);
CREATE INDEX idx_offers_teacher ON need_offers (teacher_email);
CREATE INDEX idx_reviews_teacher ON need_reviews (teacher_name);
CREATE INDEX idx_thread_messages_thread ON thread_messages (thread_id, created_at);
CREATE INDEX idx_support_room ON support_posts (room, status);
CREATE INDEX idx_support_replies ON support_replies (post_id);
