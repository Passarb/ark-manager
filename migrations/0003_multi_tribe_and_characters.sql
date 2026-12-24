-- Multi-tribe per environment + character progress. Apply with: wrangler d1 migrations apply (tracked, runs once).

-- Tribes belong to one environment (and, on unofficial servers, optionally one cluster).
ALTER TABLE tribes ADD COLUMN environment TEXT NOT NULL DEFAULT 'official_pve';
ALTER TABLE tribes ADD COLUMN cluster_name TEXT;

-- Many-to-many memberships. The old one-tribe-per-user table is copied and kept (not dropped) so nothing is lost.
CREATE TABLE IF NOT EXISTS tribe_memberships (
  tribe_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Member',
  joined_at TEXT NOT NULL,
  PRIMARY KEY (tribe_id, user_id)
);
INSERT OR IGNORE INTO tribe_memberships (tribe_id, user_id, role, joined_at)
SELECT tribe_id, user_id, role, joined_at FROM tribe_members;
CREATE INDEX IF NOT EXISTS idx_tribe_memberships_user ON tribe_memberships (user_id);

-- Single Player is solo-only.
CREATE TRIGGER IF NOT EXISTS trg_tribes_environment_ins BEFORE INSERT ON tribes
WHEN NEW.environment NOT IN ('official_pve','official_pvp','unofficial_pve','unofficial_pvp')
BEGIN SELECT RAISE(ABORT, 'tribe environment must be official_pve, official_pvp, unofficial_pve or unofficial_pvp'); END;
CREATE TRIGGER IF NOT EXISTS trg_tribes_environment_upd BEFORE UPDATE OF environment ON tribes
WHEN NEW.environment NOT IN ('official_pve','official_pvp','unofficial_pve','unofficial_pvp')
BEGIN SELECT RAISE(ABORT, 'tribe environment must be official_pve, official_pvp, unofficial_pve or unofficial_pvp'); END;

-- At most one tribe per user in Official PvE and in Official PvP (unofficial allows several).
CREATE TRIGGER IF NOT EXISTS trg_tribe_slot_ins BEFORE INSERT ON tribe_memberships
WHEN (SELECT environment FROM tribes WHERE id = NEW.tribe_id) IN ('official_pve','official_pvp')
 AND EXISTS (SELECT 1 FROM tribe_memberships m JOIN tribes t ON t.id = m.tribe_id
             WHERE m.user_id = NEW.user_id AND m.tribe_id != NEW.tribe_id
               AND t.environment = (SELECT environment FROM tribes WHERE id = NEW.tribe_id))
BEGIN SELECT RAISE(ABORT, 'already in a tribe in this official environment'); END;

-- Existing items: private items were tagged with the owner's tribe but never shared; make them personal again.
UPDATE items SET tribe_id = NULL, tribe_name = NULL WHERE visibility = 'private' AND tribe_id IS NOT NULL;
-- Shared items whose tribe is in another environment go back to private / untagged.
UPDATE items SET visibility = CASE visibility WHEN 'tribe' THEN 'private' ELSE visibility END, tribe_id = NULL, tribe_name = NULL
WHERE tribe_id IS NOT NULL AND tribe_id IN (SELECT t.id FROM tribes t WHERE t.environment != items.server_mode);
UPDATE items SET tribe_name = (SELECT name FROM tribes WHERE id = items.tribe_id) WHERE tribe_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  environment TEXT NOT NULL,
  cluster_name TEXT,
  server_name TEXT,
  map TEXT NOT NULL,
  tribe_id TEXT,
  role TEXT NOT NULL DEFAULT 'Main',
  level INTEGER NOT NULL DEFAULT 1,
  chibi_bonus INTEGER NOT NULL DEFAULT 0,
  explorer_notes_json TEXT NOT NULL DEFAULT '{}',
  bosses_json TEXT NOT NULL DEFAULT '{}',
  tekgrams_json TEXT NOT NULL DEFAULT '[]',
  implant_image_id TEXT,
  notes TEXT,
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_characters_owner ON characters (owner_id, created_at);
CREATE INDEX IF NOT EXISTS idx_characters_tribe ON characters (tribe_id);
