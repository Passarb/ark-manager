-- Ark Manager: automatic access approval queue + user feedback (suggestions & bug reports).
CREATE TABLE IF NOT EXISTS access_requests (
  discord_id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','denied')),
  first_requested_at TEXT NOT NULL,
  last_requested_at TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 1,
  reviewed_at TEXT,
  reviewed_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_access_requests_status ON access_requests (status, last_requested_at);

CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('suggestion','bug')),
  title TEXT NOT NULL,
  details TEXT NOT NULL,
  page_tab TEXT,
  environment TEXT,
  app_version TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','planned','done','dismissed')),
  admin_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback (status, created_at);
CREATE INDEX IF NOT EXISTS idx_feedback_user ON feedback (user_id, created_at);
