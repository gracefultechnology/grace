-- Pilot signups from the Grace landing page.
-- Timestamps are ISO 8601 UTC strings (sortable as text).
CREATE TABLE IF NOT EXISTS signups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('senior', 'caregiver', 'other')),
  situation TEXT,
  ip_hash TEXT,
  country TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS signups_created_at_idx ON signups (created_at);
CREATE INDEX IF NOT EXISTS signups_ip_hash_idx ON signups (ip_hash);

-- One row per accepted submission, used only for the per-IP rate limit.
-- Holds a salted hash of the client IP, never the raw address.
CREATE TABLE IF NOT EXISTS signup_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS signup_attempts_ip_created_idx ON signup_attempts (ip_hash, created_at);
