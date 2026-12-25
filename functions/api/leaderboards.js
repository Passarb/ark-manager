import { requireAuth, json, fail } from './_helpers.js';
import { rankingIds, precedence } from './_leaderboard.js';
import { PUBLIC_SELECT, toItem, isRankable, toPublicItem, statsOf, DSTATS, BP_STATS, OFFICIAL } from './_items.js';

export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const q = new URL(request.url).searchParams;
  const mode = q.get('mode') || 'official_pve';
  if (!OFFICIAL.includes(mode)) return fail(400, 'Leaderboards are Official PvE / PvP only');
  const type = q.get('item_type') === 'blueprint' ? 'blueprint' : 'dino';

  // Official, public, and backed by a scan with a proof image or by a Steam Dino Export. Nothing else is ever ranked.
  const found = (await env.DB.prepare(
    PUBLIC_SELECT + " AND i.server_mode = ?2 AND i.item_type = ?3 AND i.verification IN ('verified_scan','edited_scan') AND (i.image_id IS NOT NULL OR i.data_json LIKE '%dino_export%') AND COALESCE(i.origin_mode, i.server_mode) = i.server_mode ORDER BY i.created_at, i.id LIMIT 2000"
  ).bind(user.id, mode, type).all()).results;
  const eligible = found.filter((r) => isRankable(toItem(r)));
  const keep = await rankingIds(env, eligible);
  const rows = eligible.filter((r) => keep.has(r.id)).map(toPublicItem);

  const nameOf = (i) => (i.type === 'dino' ? i.species : i.item_name);
  const names = new Map();
  for (const r of rows) if (!names.has(nameOf(r).toLowerCase())) names.set(nameOf(r).toLowerCase(), nameOf(r));
  const subjects = [...names.values()].sort();
  const subject = names.get((q.get('subject') || '').toLowerCase()) || subjects[0] || '';
  const matching = rows.filter((r) => nameOf(r).toLowerCase() === subject.toLowerCase());
  const stats = type === 'dino' ? DSTATS : BP_STATS[matching[0] ? matching[0].category : 'saddle'];
  const stat = stats.includes(q.get('stat')) ? q.get('stat') : type === 'dino' ? 'melee' : stats[0];
  const ranked = matching.filter((r) => statsOf(r)[stat] > 0).sort((a, b) => statsOf(b)[stat] - statsOf(a)[stat] || precedence(a, b)).slice(0, 100);
  return json({ mode, item_type: type, subjects, subject, stats, stat, rows: ranked });
}
