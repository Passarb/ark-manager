// Leaderboard anti-dupe: one slot per real creature / blueprint.
import '../../site/dupes.js';
import { toItem } from './_items.js';

// rows: D1 item rows carrying image_sha256. Returns the ids allowed to hold a rank.
// Tribemates count as one crew even when an upload was not tagged with the tribe.
export async function rankingIds(env, rows) {
  const tribes = new Map();
  for (const m of (await env.DB.prepare('SELECT user_id, tribe_id FROM tribe_memberships').all()).results) tribes.set(m.user_id, [...(tribes.get(m.user_id) || []), m.tribe_id]);
  return new Set(globalThis.ArkDupes.dedupe(rows.map((r) => ({ ...toItem(r), owner_tribes: tribes.get(r.owner_id) }))).map((i) => i.id));
}
export const { precedence } = globalThis.ArkDupes;
