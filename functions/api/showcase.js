import { requireAuth, json } from './_helpers.js';
import { PUBLIC_SELECT, toPublicItem, statsOf, isRankable } from './_items.js';

const headline = (i) => (i.type === 'dino'
  ? (i.stat_points && i.stat_points.weight && i.stat_points.weight.wild >= 50 ? 'weight' : 'melee')
  : (i.category === 'weapon' || i.category === 'tool' ? 'damage' : 'armor'));

export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const rows = (await env.DB.prepare(PUBLIC_SELECT + ' ORDER BY i.created_at DESC LIMIT 500').bind(user.id).all()).results;
  const items = rows.map(toPublicItem);
  for (const item of items) {
    if (!isRankable(item) || item.sample) continue;
    const stat = headline(item);
    const name = (x) => String(x.species || x.item_name).toLowerCase();
    const better = items.filter((o) => isRankable(o) && !o.sample && o.type === item.type && o.server_mode === item.server_mode &&
      name(o) === name(item) && statsOf(o)[stat] > statsOf(item)[stat]).length;
    item.rank = { position: better + 1, stat, mode: item.server_mode };
  }
  return json({ items });
}
