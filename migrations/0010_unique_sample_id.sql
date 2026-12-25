-- One Survivor ID maps to one character.
CREATE UNIQUE INDEX IF NOT EXISTS idx_characters_sample_unique ON characters(sample_id) WHERE sample_id <> '' AND is_sample = 0;
