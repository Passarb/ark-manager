-- Servers a user has proven with a Server Info scan, and the private Discord channel for each one.
CREATE TABLE IF NOT EXISTS user_verified_servers (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  server_key TEXT NOT NULL,
  server_name TEXT NOT NULL,
  environment TEXT NOT NULL,
  mode TEXT NOT NULL,
  map_name TEXT DEFAULT '',
  server_version TEXT DEFAULT '',
  proof_image_key TEXT DEFAULT '',
  verified_at TEXT NOT NULL,
  UNIQUE(user_id, server_key)
);
CREATE TABLE IF NOT EXISTS discord_server_channels (
  server_key TEXT PRIMARY KEY,
  server_name TEXT NOT NULL,
  environment TEXT NOT NULL,
  discord_channel_id TEXT NOT NULL,
  discord_category_id TEXT NOT NULL,
  discord_channel_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
