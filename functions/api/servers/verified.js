// /api/servers/verified: servers proven by a Server Info scan, and access to their private Discord channels.
import { requireAuth, json, fail, readJson, now, newId, decodeDataUrl, sha256Hex } from '../_helpers.js';
import { syncServerAccess, revokeChannelAccess, channelUrl } from '../_discord.js';

const MAX_VERIFIED = 25;
const SCAN_TTL_MS = 60 * 60 * 1000;

export async function listVerified(env, userId) {
  const res = await env.DB.prepare(
    `SELECT v.server_key, v.server_name, v.environment, v.mode, v.map_name, v.server_version, v.verified_at, c.discord_channel_id, c.discord_channel_name
     FROM user_verified_servers v LEFT JOIN discord_server_channels c ON c.server_key = v.server_key
     WHERE v.user_id = ? ORDER BY v.verified_at DESC`
  ).bind(userId).all();
  return (res.results || []).map((r) => ({
    ...r,
    guild_id: env.DISCORD_GUILD_ID || null,
    channel_url: r.discord_channel_id && env.DISCORD_GUILD_ID ? channelUrl(env, r.discord_channel_id) : null,
  }));
}

// Favourite the verified server so it appears in the server dropdowns.
async function trackServer(env, userId, v) {
  const mode = v.environment === 'Official PvE' ? 'official_pve' : v.environment === 'Official PvP' ? 'official_pvp' : v.mode === 'PvP' ? 'unofficial_pvp' : 'unofficial_pve';
  const ts = now();
  const res = await env.DB.prepare(
    'UPDATE user_servers SET is_favorite = 1, last_used_at = ? WHERE user_id = ? AND server_mode = ? AND LOWER(server_name) = LOWER(?)'
  ).bind(ts, userId, mode, v.server_name).run();
  if (res.meta && res.meta.changes) return;
  await env.DB.prepare(
    "INSERT OR IGNORE INTO user_servers (id, user_id, server_mode, cluster_name, server_name, map, is_favorite, last_used_at) VALUES (?, ?, ?, '', ?, ?, 1, ?)"
  ).bind(newId('srv'), userId, mode, v.server_name, v.map_name || 'The Island', ts).run();
}

export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  return json({ servers: await listVerified(env, user.id) });
}

export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request);
  if (!b || typeof b.scan_id !== 'string') return fail(400, 'Scan your Server Info screen first');

  // Server details come only from the stored scan, never from the request body.
  const scan = await env.DB.prepare('SELECT image_sha256, result_json, created_at FROM scans WHERE id = ? AND user_id = ?').bind(b.scan_id.slice(0, 80), user.id).first();
  let v = null;
  try { v = scan && JSON.parse(scan.result_json); } catch {}
  if (!v || v.type !== 'server_info') return fail(400, 'Scan your Server Info screen first');
  if (Date.now() - Date.parse(scan.created_at) > SCAN_TTL_MS) return fail(400, 'That scan has expired. Scan the Server Info screen again.');

  const have = await env.DB.prepare('SELECT proof_image_key FROM user_verified_servers WHERE user_id = ? AND server_key = ?').bind(user.id, v.server_key).first();
  if (!have) {
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM user_verified_servers WHERE user_id = ?').bind(user.id).first();
    if (n.n >= MAX_VERIFIED) return fail(400, `You can verify up to ${MAX_VERIFIED} servers. Remove one first.`);
  }

  let proofKey = (have && have.proof_image_key) || '';
  if (b.dataUrl) {
    const img = decodeDataUrl(b.dataUrl);
    if (img.error) return fail(400, img.error);
    if ((await sha256Hex(img.bytes)) !== scan.image_sha256) return fail(400, 'The proof picture does not match the scan');
    proofKey = `server-proof:${user.id}:${v.server_key}`;
    await env.IMAGES.put(proofKey, img.bytes);
  }

  await env.DB.prepare(
    `INSERT INTO user_verified_servers (id, user_id, server_key, server_name, environment, mode, map_name, server_version, proof_image_key, verified_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
     ON CONFLICT(user_id, server_key) DO UPDATE SET server_name = ?4, environment = ?5, mode = ?6, map_name = ?7, server_version = ?8, proof_image_key = ?9, verified_at = ?10`
  ).bind(newId('vsrv'), user.id, v.server_key, v.server_name, v.environment, v.mode, v.map_name || '', v.server_version || '', proofKey, now()).run();
  await trackServer(env, user.id, v);

  const sync = await syncServerAccess(env, user.id, v);
  return json({ ok: true, ...sync, servers: await listVerified(env, user.id) });
}

export async function onRequestDelete({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const key = String(new URL(request.url).searchParams.get('key') || '').slice(0, 100);
  if (!key) return fail(400, 'Server key is required');
  const row = await env.DB.prepare(
    `SELECT v.proof_image_key, c.discord_channel_id FROM user_verified_servers v
     LEFT JOIN discord_server_channels c ON c.server_key = v.server_key WHERE v.user_id = ? AND v.server_key = ?`
  ).bind(user.id, key).first();
  if (!row) return fail(404, 'Verified server not found');
  // Revoke first: if Discord fails, keep the record so the user can retry and access is never orphaned.
  if (row.discord_channel_id) {
    try {
      await revokeChannelAccess(env, row.discord_channel_id, user.id);
    } catch (e) {
      console.error('discord revoke failed', key, String((e && e.message) || e));
      return fail(502, 'Could not remove your Discord channel access, so the server was kept. Try again shortly.');
    }
  }
  await env.DB.prepare('DELETE FROM user_verified_servers WHERE user_id = ? AND server_key = ?').bind(user.id, key).run();
  if (row.proof_image_key) await env.IMAGES.delete(row.proof_image_key);
  return json({ ok: true, servers: await listVerified(env, user.id) });
}
