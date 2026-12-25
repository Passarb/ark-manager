-- Direct tribe invites: an Owner/Admin invites one specific Discord member of the Ark Manager server.
-- Separate from tribe_invites (shareable link codes) so existing invite links are untouched.
-- Non-destructive and safe to re-read. Apply with:
--   npx wrangler d1 execute ark-manager-db --remote --file migrations/0013_direct_tribe_invites.sql

CREATE TABLE IF NOT EXISTS tribe_direct_invites (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  tribe_id TEXT NOT NULL,
  target_discord_id TEXT NOT NULL,
  target_username TEXT,
  target_display_name TEXT,
  target_avatar_url TEXT,
  invited_by TEXT NOT NULL,
  server_mode TEXT,
  cluster_name TEXT,
  server_name TEXT,
  server_map TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','revoked')),
  dm_requested INTEGER NOT NULL DEFAULT 0,
  dm_sent INTEGER NOT NULL DEFAULT 0,
  dm_error_code INTEGER,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  responded_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_direct_invites_tribe ON tribe_direct_invites (tribe_id, status);
CREATE INDEX IF NOT EXISTS idx_direct_invites_target ON tribe_direct_invites (target_discord_id, status);
