-- Servers-first: a tribe is an optional layer on each server. tribe_memberships stays the tribe roster;
-- this table says which of your tribes you play with on a given server (at most one per server, and one
-- tribe may be linked to many servers). Non-destructive and safe to re-read. Apply with:
--   npx wrangler d1 execute ark-manager-db --remote --file migrations/0012_servers_first.sql

CREATE TABLE IF NOT EXISTS server_tribe_memberships (
  user_id TEXT NOT NULL,
  server_key TEXT NOT NULL,
  server_mode TEXT NOT NULL,
  cluster_name TEXT NOT NULL DEFAULT '',
  server_name TEXT NOT NULL,
  map TEXT NOT NULL DEFAULT '',
  tribe_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, server_key)
);
CREATE INDEX IF NOT EXISTS idx_server_tribes_tribe ON server_tribe_memberships (tribe_id, user_id);

-- The old "one tribe per Official environment" rule no longer applies.
DROP TRIGGER IF EXISTS trg_tribe_slot_ins;

-- Backfill: link each existing membership to the servers that member already uses in the tribe's environment
-- (saved, verified, or holding their items / characters). The oldest tribe wins if there is more than one.
-- server_key is the same slug functions/api/_items.js builds: lower-case, runs of other characters become "-".
WITH RECURSIVE
known (user_id, mode, cluster, name, map) AS (
  SELECT user_id, server_mode, COALESCE(cluster_name, ''), TRIM(server_name), map FROM user_servers
  UNION ALL
  SELECT user_id, CASE environment WHEN 'Official PvE' THEN 'official_pve' WHEN 'Official PvP' THEN 'official_pvp'
    ELSE CASE mode WHEN 'PvP' THEN 'unofficial_pvp' ELSE 'unofficial_pve' END END, '', TRIM(server_name), map_name FROM user_verified_servers
  UNION ALL
  SELECT owner_id, server_mode, COALESCE(cluster_name, ''), TRIM(server_name), map FROM items WHERE is_sample = 0
  UNION ALL
  SELECT owner_id, environment, COALESCE(cluster_name, ''), TRIM(COALESCE(server_name, '')), map FROM characters WHERE is_sample = 0
),
words (word) AS (
  SELECT DISTINCT LOWER(name) FROM known WHERE name != ''
  UNION SELECT DISTINCT LOWER(TRIM(cluster)) FROM known WHERE cluster != ''
),
walk (word, i, out) AS (
  SELECT word, 1, '' FROM words
  UNION ALL
  SELECT word, i + 1, out || CASE
    WHEN substr(word, i, 1) GLOB '[a-z0-9]' THEN substr(word, i, 1)
    WHEN out = '' OR substr(out, -1) = '-' THEN '' ELSE '-' END
  FROM walk WHERE i <= length(word)
),
slug (word, s) AS (SELECT word, rtrim(substr(rtrim(out, '-'), 1, 100), '-') FROM walk WHERE i = length(word) + 1),
keyed AS (
  SELECT k.user_id, k.mode, k.cluster, k.name, k.map,
    CASE WHEN k.mode LIKE 'unofficial%' AND k.cluster != '' THEN c.s || '~' || n.s ELSE n.s END AS server_key
  FROM known k
  JOIN slug n ON n.word = LOWER(k.name)
  LEFT JOIN slug c ON c.word = LOWER(TRIM(k.cluster))
  WHERE k.name != '' AND n.s != '' AND k.mode != 'single_player'
)
INSERT OR IGNORE INTO server_tribe_memberships (user_id, server_key, server_mode, cluster_name, server_name, map, tribe_id, created_at)
SELECT k.user_id, k.server_key, k.mode, CASE WHEN k.mode LIKE 'unofficial%' THEN k.cluster ELSE '' END, k.name, COALESCE(k.map, ''), m.tribe_id, m.joined_at
FROM keyed k
JOIN tribe_memberships m ON m.user_id = k.user_id
JOIN tribes t ON t.id = m.tribe_id AND t.environment = k.mode
  AND (k.mode NOT LIKE 'unofficial%' OR LOWER(COALESCE(t.cluster_name, '')) = LOWER(k.cluster))
ORDER BY m.joined_at, m.tribe_id;
