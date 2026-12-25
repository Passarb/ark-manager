-- Per-tribe invite approval mode (v20261225-27).
-- Shareable invite links auto-join when require_invite_approval = 0, or create a pending join request when = 1.
-- New tribes default to auto-join (0) on PvE and require approval (1) on PvP; existing tribes are backfilled the same way.
-- Direct 1:1 Discord member invites are not affected (they still auto-join when the invitee accepts).
-- Non-destructive and safe to re-read. Apply with:
--   npx wrangler d1 execute ark-manager-db --remote --file migrations/0015_tribe_invite_approval.sql

ALTER TABLE tribes ADD COLUMN require_invite_approval INTEGER NOT NULL DEFAULT 0;

UPDATE tribes SET require_invite_approval = 1 WHERE environment IN ('official_pvp', 'unofficial_pvp');

-- Any insert that does not set the column (DEFAULT 0) on a PvP tribe gets the PvP default.
CREATE TRIGGER IF NOT EXISTS trg_tribes_invite_approval_pvp AFTER INSERT ON tribes
WHEN NEW.require_invite_approval = 0 AND NEW.environment IN ('official_pvp', 'unofficial_pvp')
BEGIN
  UPDATE tribes SET require_invite_approval = 1 WHERE id = NEW.id;
END;

CREATE TABLE IF NOT EXISTS tribe_join_requests (
  id TEXT PRIMARY KEY,
  tribe_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  invite_code TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','denied')),
  created_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_join_requests_tribe ON tribe_join_requests (tribe_id, status);
CREATE INDEX IF NOT EXISTS idx_join_requests_user ON tribe_join_requests (user_id, status);
-- At most one pending request per user per tribe (duplicate link clicks reuse it).
CREATE UNIQUE INDEX IF NOT EXISTS idx_join_requests_pending ON tribe_join_requests (tribe_id, user_id) WHERE status = 'pending';
