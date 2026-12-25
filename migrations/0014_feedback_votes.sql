-- Votable Feature Requests board (v20261225-20).
-- Feature requests are feedback rows with kind = 'suggestion'. Each signed-in user gets one vote
-- (+1 up / -1 down) per request. Bug reports stay private and are never votable.
-- Statuses are unchanged: open, planned, done (Shipped), dismissed (hidden from the public board).
-- Non-destructive and safe to re-run. Apply with:
--   npx wrangler d1 execute ark-manager-db --remote --file migrations/0014_feedback_votes.sql

CREATE TABLE IF NOT EXISTS feedback_votes (
  feedback_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  vote INTEGER NOT NULL CHECK (vote IN (-1, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (feedback_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_feedback_votes_fid ON feedback_votes(feedback_id);
