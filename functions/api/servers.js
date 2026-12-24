import { getSessionUser } from './auth/_session.js';
import { json, fail, readJson, now, newId } from './_helpers.js';

const VALID_MODES = new Set(['official_pve', 'official_pvp', 'unofficial_pve', 'unofficial_pvp', 'single_player']);
const isUnofficial = (m) => m === 'unofficial_pve' || m === 'unofficial_pvp';
const cleanText = (v, max = 80) => String(v || '').trim().slice(0, max);

async function listUserServers(env, userId) {
  const trackedRes = await env.DB.prepare(
    'SELECT id, server_mode, cluster_name, server_name, map, is_favorite, last_used_at FROM user_servers WHERE user_id = ? ORDER BY is_favorite DESC, last_used_at DESC'
  ).bind(userId).all();
  const rows = (trackedRes.results || []).map((r) => ({
    id: r.id,
    server_mode: r.server_mode,
    cluster_name: r.cluster_name || '',
    server_name: r.server_name,
    map: r.map || 'The Island',
    is_favorite: !!r.is_favorite,
    last_used_at: r.last_used_at,
  }));

  const seen = new Set(rows.map((r) => `${r.server_mode}|${r.cluster_name.toLowerCase()}|${r.server_name.toLowerCase()}`));

  const [itemSrv, charSrv] = await Promise.all([
    env.DB.prepare(
      "SELECT server_mode, COALESCE(cluster_name, '') AS cluster_name, server_name, map, MAX(updated_at) AS last_used FROM items WHERE owner_user_id = ? AND server_name != '' GROUP BY server_mode, COALESCE(cluster_name, ''), server_name"
    ).bind(userId).all().catch(() => ({ results: [] })),
    env.DB.prepare(
      "SELECT environment AS server_mode, COALESCE(cluster_name, '') AS cluster_name, server_name, map, MAX(updated_at) AS last_used FROM characters WHERE user_id = ? AND server_name != '' GROUP BY environment, COALESCE(cluster_name, ''), server_name"
    ).bind(userId).all().catch(() => ({ results: [] })),
  ]);

  for (const r of [...(itemSrv.results || []), ...(charSrv.results || [])]) {
    const mode = VALID_MODES.has(r.server_mode) ? r.server_mode : 'official_pve';
    const cluster = isUnofficial(mode) ? cleanText(r.cluster_name, 60) : '';
    const name = cleanText(r.server_name, 80);
    if (!name) continue;
    const key = `${mode}|${cluster.toLowerCase()}|${name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const id = newId('srv');
    const ts = r.last_used || now();
    const map = cleanText(r.map, 60) || 'The Island';
    try {
      await env.DB.prepare(
        'INSERT OR IGNORE INTO user_servers (id, user_id, server_mode, cluster_name, server_name, map, is_favorite, last_used_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
      ).bind(id, userId, mode, cluster, name, map, ts).run();
    } catch {}
    rows.push({ id, server_mode: mode, cluster_name: cluster, server_name: name, map, is_favorite: false, last_used_at: ts });
  }

  rows.sort((a, b) => (b.is_favorite - a.is_favorite) || String(b.last_used_at).localeCompare(String(a.last_used_at)));
  return rows;
}

export async function onRequestGet({ request, env }) {
  const s = await getSessionUser(request, env);
  if (!s) return fail(401, 'Sign in required');
  const servers = await listUserServers(env, s.id);
  return json({ servers });
}

export async function onRequestPost({ request, env }) {
  const s = await getSessionUser(request, env);
  if (!s) return fail(401, 'Sign in required');
  const b = await readJson(request, 4000);
  if (!b) return fail(400, 'Invalid JSON');

  const mode = VALID_MODES.has(b.server_mode) ? b.server_mode : null;
  if (!mode) return fail(400, 'Invalid server_mode');
  const serverName = cleanText(b.server_name, 80) || (mode === 'single_player' ? 'Single Player' : '');
  if (!serverName) return fail(400, 'Server name is required');
  const cluster = isUnofficial(mode) ? cleanText(b.cluster_name, 60) : '';
  const map = cleanText(b.map, 60) || 'The Island';
  const ts = now();

  const existing = await env.DB.prepare(
    'SELECT id, is_favorite FROM user_servers WHERE user_id = ? AND server_mode = ? AND LOWER(cluster_name) = LOWER(?) AND LOWER(server_name) = LOWER(?)'
  ).bind(s.id, mode, cluster, serverName).first();

  if (existing) {
    const nextFav = typeof b.is_favorite === 'boolean' ? (b.is_favorite ? 1 : 0) : existing.is_favorite;
    await env.DB.prepare(
      'UPDATE user_servers SET map = ?, is_favorite = ?, last_used_at = ? WHERE id = ? AND user_id = ?'
    ).bind(map, nextFav, ts, existing.id, s.id).run();
  } else {
    const fav = b.is_favorite === true ? 1 : 0;
    await env.DB.prepare(
      'INSERT INTO user_servers (id, user_id, server_mode, cluster_name, server_name, map, is_favorite, last_used_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(newId('srv'), s.id, mode, cluster, serverName, map, fav, ts).run();
  }

  const servers = await listUserServers(env, s.id);
  return json({ ok: true, servers });
}

export async function onRequestDelete({ request, env }) {
  const s = await getSessionUser(request, env);
  if (!s) return fail(401, 'Sign in required');
  const url = new URL(request.url);
  let id = cleanText(url.searchParams.get('id'), 80);
  if (!id) {
    const b = await readJson(request, 2000).catch(() => null);
    id = cleanText(b && b.id, 80);
  }
  if (!id) return fail(400, 'Server id is required');
  await env.DB.prepare('DELETE FROM user_servers WHERE id = ? AND user_id = ?').bind(id, s.id).run();
  const servers = await listUserServers(env, s.id);
  return json({ ok: true, servers });
}
