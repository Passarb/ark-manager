ALTER TABLE characters ADD COLUMN sample_id TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_characters_owner_sample ON characters(owner_id, sample_id);
