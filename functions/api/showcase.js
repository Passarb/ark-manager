import { requireAuth, json } from './_helpers.js';
import { rankingIds } from './_leaderboard.js';
import { PUBLIC_SELECT, toPublicItem, statsOf, isRankable } from './_items.js';

const headline = (i) => (i.type === 'dino'
  ? (i.stat_points && i.stat_points.weight && i.stat_points.weight.wild >= 50 ? 'weight' : 'melee')
  : (i.category === 'weapon' || i.category === 'tool' ? 'damage' : 'armor'));

export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const rows = (await env.DB.prepare(PUBLIC_SELECT + ' ORDER BY i.created_at DESC LIMIT 500').bind(user.id).all()).results;
  const items = rows.map(toPublicItem);
  await applyShowcasePrivacy(env, user.id, rows, items);
  const rankable = new Set(items.filter((i) => isRankable(i) && !i.sample).map((i) => i.id));
  const keep = await rankingIds(env, rows.filter((r) => rankable.has(r.id)));
  for (const item of items) {
    if (!keep.has(item.id)) continue;
    const stat = headline(item);
    const name = (x) => String(x.species || x.item_name).toLowerCase();
    const better = items.filter((o) => keep.has(o.id) && o.type === item.type && o.server_mode === item.server_mode &&
      name(o) === name(item) && statsOf(o)[stat] > statsOf(item)[stat]).length;
    item.rank = { position: better + 1, stat, mode: item.server_mode };
  }
  return json({ items });
}

// v20261225-31: owner handle + tribe name privacy, enforced server-side so hidden values never reach other viewers.
// Handle: hidden for other viewers when the item owner turned on their hide_showcase_owner preference.
// Tribe: the item owner's own override for that tribe (hide/show) wins; otherwise the Owner-set tribe default applies.
async function applyShowcasePrivacy(env, viewerId, rows, items) {
  if (!rows.length) return;
  const ownerIds = [...new Set(rows.map((r) => r.owner_id))];
  const tribeIds = [...new Set(rows.map((r) => r.tribe_id).filter(Boolean))];
  const marks = (a) => a.map(() => '?').join(',');
  const hiddenOwners = new Set();
  if (ownerIds.length) {
    const res = await env.DB.prepare(`SELECT id FROM users WHERE hide_showcase_owner = 1 AND id IN (${marks(ownerIds)})`).bind(...ownerIds).all();
    for (const r of res.results) hiddenOwners.add(r.id);
  }
  const tribeDefault = new Map();
  const overrides = new Map();
  if (tribeIds.length) {
    const res = await env.DB.prepare(`SELECT id, hide_tribe_on_showcase FROM tribes WHERE id IN (${marks(tribeIds)})`).bind(...tribeIds).all();
    for (const r of res.results) tribeDefault.set(r.id, !!r.hide_tribe_on_showcase);
    const ov = await env.DB.prepare(`SELECT tribe_id, user_id, showcase_tribe_override FROM tribe_memberships WHERE showcase_tribe_override IS NOT NULL AND tribe_id IN (${marks(tribeIds)})`).bind(...tribeIds).all();
    for (const r of ov.results) overrides.set(r.tribe_id + '|' + r.user_id, Number(r.showcase_tribe_override) === 1);
  }
  rows.forEach((row, n) => {
    const item = items[n];
    const mine = row.owner_id === viewerId;
    if (hiddenOwners.has(row.owner_id)) {
      if (mine) item.owner_hidden_from_others = true;
      else { delete item.owner_handle; item.owner_hidden = true; }
    }
    if (row.tribe_id) {
      const key = row.tribe_id + '|' + row.owner_id;
      const hide = overrides.has(key) ? overrides.get(key) : !!tribeDefault.get(row.tribe_id);
      if (hide) {
        if (mine) item.tribe_hidden_from_others = true;
        else { delete item.tribe_name; item.tribe_hidden = true; }
      }
    }
  });
}
