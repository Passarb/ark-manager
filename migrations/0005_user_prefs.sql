-- Per-user item preferences synced across devices.
ALTER TABLE users ADD COLUMN default_public INTEGER NOT NULL DEFAULT 0;
