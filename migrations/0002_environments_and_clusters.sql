-- Environments and unofficial clusters. Apply with: wrangler d1 migrations apply (tracked, runs once).
ALTER TABLE items ADD COLUMN cluster_name TEXT;
-- Environment the entry was created in. An entry whose server_mode no longer matches never ranks.
ALTER TABLE items ADD COLUMN origin_mode TEXT;
UPDATE items SET server_mode = 'unofficial_pve' WHERE server_mode IN ('unofficial', 'small_tribes');
UPDATE items SET origin_mode = server_mode WHERE origin_mode IS NULL;
CREATE INDEX IF NOT EXISTS idx_items_env_cluster ON items (owner_id, server_mode, cluster_name);
