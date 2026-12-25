import { getSessionUser } from './auth/_session.js';
import { json, fail, readJson, now, newId } from './_helpers.js';
import { listUserServers } from './_servers.js';

const VALID_MODES = new Set(['official_pve', 'official_pvp', 'unofficial_pve', 'unofficial_pvp', 'single_player']);
const isUnofficial = (m) => m === 'unofficial_pve' || m === 'unofficial_pvp';
const cleanText = (v, max = 80) => String(v || '').trim().slice(0, max);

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
