-- Ark Manager initial schema (safe to re-run).
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'member',
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS allowlist (
  discord_id TEXT PRIMARY KEY,
  note TEXT,
  added_by TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tribes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tribe_members (
  tribe_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Member',
  joined_at TEXT NOT NULL,
  PRIMARY KEY (tribe_id, user_id)
);
-- One tribe per user.
CREATE UNIQUE INDEX IF NOT EXISTS idx_tribe_members_user ON tribe_members (user_id);
CREATE TABLE IF NOT EXISTS tribe_invites (
  code TEXT PRIMARY KEY,
  tribe_id TEXT NOT NULL,
  created_by TEXT NOT NULL,
  expires_at TEXT,
  max_uses INTEGER,
  uses INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_invites_tribe ON tribe_invites (tribe_id);
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  item_type TEXT NOT NULL CHECK (item_type IN ('dino','blueprint')),
  owner_id TEXT NOT NULL,
  owner_handle TEXT NOT NULL,
  tribe_id TEXT,
  tribe_name TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','tribe','public')),
  server_mode TEXT NOT NULL,
  server_name TEXT NOT NULL,
  map TEXT NOT NULL,
  show_server_publicly INTEGER NOT NULL DEFAULT 0,
  verification TEXT NOT NULL DEFAULT 'manual',
  image_id TEXT,
  is_sample INTEGER NOT NULL DEFAULT 0,
  data_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_items_owner ON items (owner_id, created_at);
CREATE INDEX IF NOT EXISTS idx_items_tribe ON items (tribe_id, visibility);
CREATE INDEX IF NOT EXISTS idx_items_public ON items (visibility, created_at);
CREATE INDEX IF NOT EXISTS idx_items_board ON items (visibility, server_mode, item_type);
CREATE INDEX IF NOT EXISTS idx_items_image ON items (image_id);
CREATE TABLE IF NOT EXISTS flags (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  reporter_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_flags_item_reporter ON flags (item_id, reporter_id);
-- Image ownership (bytes live in KV).
CREATE TABLE IF NOT EXISTS images (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  content_type TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_images_owner ON images (owner_id, created_at);
-- Server-side record of each AI scan, so "verified" cannot be claimed by the browser.
CREATE TABLE IF NOT EXISTS scans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  image_sha256 TEXT NOT NULL,
  provider TEXT,
  result_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_scans_user ON scans (user_id, created_at);

INSERT OR IGNORE INTO allowlist (discord_id, note, added_by, created_at)
VALUES ('434196554757177354', 'Owner', '434196554757177354', strftime('%Y-%m-%dT%H:%M:%fZ','now'));
INSERT OR IGNORE INTO app_settings (key, value) VALUES ('open_signup', 'false');
