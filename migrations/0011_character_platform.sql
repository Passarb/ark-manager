-- Platform tracking for characters (Steam, Xbox / Windows, PlayStation 5, Epic Games Store).
-- Existing characters stay unspecified ('' = Not set) until the owner picks a platform.
ALTER TABLE characters ADD COLUMN platform TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_characters_owner_platform ON characters(owner_id, platform);
