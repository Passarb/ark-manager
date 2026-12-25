-- Chibi-Pets as a third vault item type, plus the synced collection checklist.
-- SQLite cannot alter a CHECK constraint, so items is rebuilt with every row copied over.
CREATE TABLE items_new (
  id TEXT PRIMARY KEY,
  item_type TEXT NOT NULL CHECK (item_type IN ('dino','blueprint','chibi')),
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
  updated_at TEXT NOT NULL,
  cluster_name TEXT,
  origin_mode TEXT
);
INSERT INTO items_new (id, item_type, owner_id, owner_handle, tribe_id, tribe_name, visibility, server_mode, server_name, map, show_server_publicly, verification, image_id, is_sample, data_json, created_at, updated_at, cluster_name, origin_mode)
SELECT id, item_type, owner_id, owner_handle, tribe_id, tribe_name, visibility, server_mode, server_name, map, show_server_publicly, verification, image_id, is_sample, data_json, created_at, updated_at, cluster_name, origin_mode FROM items;
DROP TABLE items;
ALTER TABLE items_new RENAME TO items;
CREATE INDEX idx_items_owner ON items (owner_id, created_at);
CREATE INDEX idx_items_tribe ON items (tribe_id, visibility);
CREATE INDEX idx_items_public ON items (visibility, created_at);
CREATE INDEX idx_items_board ON items (visibility, server_mode, item_type);
CREATE INDEX idx_items_image ON items (image_id);
CREATE INDEX idx_items_env_cluster ON items (owner_id, server_mode, cluster_name);

CREATE TABLE IF NOT EXISTS chibi_checklist (
  user_id TEXT NOT NULL,
  chibi_id TEXT NOT NULL,
  owned INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, chibi_id)
);
