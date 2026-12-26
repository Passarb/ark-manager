-- v20261225-31: public Showcase privacy controls.
-- users.hide_showcase_owner: per-user preference (only the user themself can change it). 1 = hide the @handle on
--   that user's public Showcase cards for every other viewer.
-- tribes.hide_tribe_on_showcase: tribe default set by the tribe Owner. 1 = hide the tribe name on public Showcase cards.
-- tribe_memberships.showcase_tribe_override: any member's own choice for their items shared with this tribe.
--   NULL = follow the tribe default, 1 = hide, 0 = show.
-- Non-destructive and safe to re-read. Apply with:
--   npx wrangler d1 execute ark-manager-db --remote --file migrations/0016_showcase_privacy.sql
ALTER TABLE users ADD COLUMN hide_showcase_owner INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tribes ADD COLUMN hide_tribe_on_showcase INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tribe_memberships ADD COLUMN showcase_tribe_override INTEGER;
