// The unified Servers list: saved + verified servers, the tribe you play with on each, and what you keep there.
import { now, newId } from './_helpers.js';
import { MODES, UNOFFICIAL, str, serverKeyFor } from './_items.js';
import { serverKey as slug } from './_serverinfo.js';
import { serverLinks } from './tribes/_tribes.js';
import { listVerified } from './servers/verified.js';

export const verifiedMode = (v) => (v.environment === 'Official PvE' ? 'official_pve' : v.environment === 'Official PvP' ? 'official_pvp' : v.mode === 'PvP' ? 'unofficial_pvp' : 'unofficial_pve');

export async function listUserServers(env, userId) {
  const [tracked, verified, links, items, chars, tribeShared] = await Promise.all([
    env.DB.prepare('SELECT id, server_mode, cluster_name, server_name, map, is_favorite, last_used_at FROM user_servers WHERE user_id = ? ORDER BY is_favorite DESC, last_used_at DESC').bind(userId).all(),
    listVerified(env, userId),
    serverLinks(env, userId),
    env.DB.prepare("SELECT server_mode, COALESCE(cluster_name, '') AS cluster_name, server_name, map, COUNT(*) AS n, MAX(updated_at) AS last_used FROM items WHERE owner_id = ? AND server_name != '' GROUP BY server_mode, COALESCE(cluster_name, ''), server_name, map").bind(userId).all(),
    env.DB.prepare("SELECT environment AS server_mode, COALESCE(cluster_name, '') AS cluster_name, server_name, map, COUNT(*) AS n, MAX(updated_at) AS last_used FROM characters WHERE owner_id = ? AND server_name != '' GROUP BY environment, COALESCE(cluster_name, ''), server_name, map").bind(userId).all(),
    // v20261225-31: servers that other members of my tribes linked to those tribes.
    env.DB.prepare(`SELECT s.server_mode, s.cluster_name, s.server_name, s.map, s.tribe_id, t.name AS tribe_name, MIN(s.created_at) AS linked_at
      FROM server_tribe_memberships s
      JOIN tribe_memberships me ON me.tribe_id = s.tribe_id AND me.user_id = ?1
      JOIN tribe_memberships them ON them.tribe_id = s.tribe_id AND them.user_id = s.user_id
      JOIN tribes t ON t.id = s.tribe_id
      WHERE s.user_id != ?1
      GROUP BY s.server_mode, s.cluster_name, s.server_name, s.map, s.tribe_id, t.name
      ORDER BY linked_at`).bind(userId).all(),
  ]);
  const list = new Map();
  const entry = (mode, cluster, name, map, lastUsed) => {
    const server_mode = MODES.includes(mode) ? mode : 'official_pve';
    const cluster_name = UNOFFICIAL.includes(server_mode) ? str(cluster, 60) : '';
    const server_name = str(name);
    const server_key = serverKeyFor(server_mode, cluster_name, server_name);
    const k = server_mode + '|' + server_key;
    let e = list.get(k);
    if (!e) {
      e = { id: null, server_key, server_mode, cluster_name, server_name, map: str(map, 60), is_favorite: false, last_used_at: lastUsed || '', verified: null, tribe: null, tribe_shared: null, item_count: 0, character_count: 0, removable: false };
      list.set(k, e);
    }
    if (!e.map) e.map = str(map, 60);
    return e;
  };
  for (const r of tracked.results) {
    const e = entry(r.server_mode, r.cluster_name, r.server_name, r.map, r.last_used_at);
    if (!e.id) e.id = r.id;
    e.is_favorite = e.is_favorite || !!r.is_favorite;
  }
  for (const v of verified) {
    const mode = verifiedMode(v);
    // A verified unofficial server has no cluster, so also match a saved entry that does.
    const e = [...list.values()].find((x) => x.server_mode === mode && (slug(x.server_name) === v.server_key))
      || entry(mode, '', v.server_name, v.map_name, v.verified_at);
    e.verified = { server_key: v.server_key, channel_url: v.channel_url, channel_name: v.discord_channel_name || null };
  }
  for (const l of links) {
    const e = entry(l.server_mode, l.cluster_name, l.server_name, l.map, '');
    e.tribe = { id: l.tribe_id, name: l.tribe_name, role: l.role, member_count: l.member_count };
  }
  for (const r of tribeShared.results) {
    const e = entry(r.server_mode, r.cluster_name, r.server_name, r.map, '');
    if (!e.tribe_shared) e.tribe_shared = { id: r.tribe_id, name: r.tribe_name };
  }
  for (const r of items.results) entry(r.server_mode, r.cluster_name, r.server_name, r.map, r.last_used).item_count += r.n;
  for (const r of chars.results) entry(r.server_mode, r.cluster_name, r.server_name, r.map, r.last_used).character_count += r.n;
  const out = [...list.values()];
  for (const e of out) {
    if (!e.map) e.map = 'The Island';
    e.removable = !!e.id && !e.verified && !e.tribe && !e.item_count && !e.character_count;
  }
  return out.sort((a, b) => (b.is_favorite - a.is_favorite) || String(b.last_used_at).localeCompare(String(a.last_used_at)));
}

// Saves a server the user plays on (used before linking a tribe to it). Keeps an existing favourite flag.
export async function trackServer(env, userId, s) {
  const have = await env.DB.prepare('SELECT id FROM user_servers WHERE user_id = ? AND server_mode = ? AND LOWER(cluster_name) = LOWER(?) AND LOWER(server_name) = LOWER(?)')
    .bind(userId, s.server_mode, s.cluster_name, s.server_name).first();
  if (have) return;
  await env.DB.prepare('INSERT OR IGNORE INTO user_servers (id, user_id, server_mode, cluster_name, server_name, map, is_favorite, last_used_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)')
    .bind(newId('srv'), userId, s.server_mode, s.cluster_name, s.server_name, s.map, now()).run();
}
