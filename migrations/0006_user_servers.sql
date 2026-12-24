CREATE TABLE IF NOT EXISTS user_servers (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  server_mode TEXT NOT NULL,
  cluster_name TEXT NOT NULL DEFAULT '',
  server_name TEXT NOT NULL,
  map TEXT NOT NULL DEFAULT 'The Island',
  is_favorite INTEGER NOT NULL DEFAULT 0,
  last_used_at TEXT NOT NULL,
  UNIQUE(user_id, server_mode, cluster_name, server_name)
);
CREATE INDEX IF NOT EXISTS idx_user_servers_user ON user_servers(user_id, is_favorite DESC, last_used_at DESC);
