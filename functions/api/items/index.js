import { requireAuth, json, fail, readJson, membership, now, newId } from '../_helpers.js';
import { MAPS, MODES, VISIBILITY, str, cleanData, statSignature, toItem, clusterFor, serverNameFor } from '../_items.js';

export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const scope = new URL(request.url).searchParams.get('scope') === 'tribe' ? 'tribe' : 'solo';
  let rows = [];
  if (scope === 'solo') {
    rows = (await env.DB.prepare('SELECT * FROM items WHERE owner_id = ? ORDER BY created_at DESC LIMIT 1000').bind(user.id).all()).results;
  } else {
    const m = await membership(env, user.id);
    if (m) {
      rows = (await env.DB.prepare(
        "SELECT * FROM items WHERE tribe_id = ?1 AND (owner_id = ?2 OR (visibility IN ('tribe','public') AND is_sample = 0)) ORDER BY created_at DESC LIMIT 1000"
      ).bind(m.tribe_id, user.id).all()).results;
    }
  }
  const servers = new Map();
  for (const r of rows) {
    const key = [r.server_mode, (r.cluster_name || '').toLowerCase(), r.server_name].join('|');
    if (!servers.has(key)) servers.set(key, { server_name: r.server_name, map: r.map, server_mode: r.server_mode, cluster_name: r.cluster_name || null });
  }
  return json({ scope, items: rows.map(toItem), knownServers: [...servers.values()] });
}

export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 100000);
  if (!b) return fail(400, 'Invalid JSON body');
  const type = b.item_type || b.type;
  if (type !== 'dino' && type !== 'blueprint') return fail(400, 'item_type must be dino or blueprint');
  const data = cleanData(type, b);
  if (type === 'dino' && !data.species) return fail(400, 'Species is required');
  if (type === 'blueprint' && !data.item_name) return fail(400, 'Item name is required');
  if (!MAPS.includes(b.map)) return fail(400, 'Unknown map');
  if (!MODES.includes(b.server_mode)) return fail(400, 'Unknown environment');
  const server = serverNameFor(b.server_mode, b.server_name);
  if (!server) return fail(400, 'Server name is required');

  let image = null;
  if (b.image_id) {
    image = await env.DB.prepare('SELECT id, sha256 FROM images WHERE id = ? AND owner_id = ?').bind(str(b.image_id, 60), user.id).first();
    if (!image) return fail(400, 'Unknown image');
  }

  // "verified_scan" / "edited_scan" only when this user's AI scan of this exact image backs the entry.
  let verification = 'manual';
  if (b.scan_id && image) {
    const scan = await env.DB.prepare('SELECT result_json, image_sha256 FROM scans WHERE id = ? AND user_id = ?').bind(str(b.scan_id, 60), user.id).first();
    if (scan && scan.result_json && scan.image_sha256 === image.sha256) {
      const result = JSON.parse(scan.result_json);
      verification = result.type === type && statSignature(type, cleanData(type, result)) === statSignature(type, data) ? 'verified_scan' : 'edited_scan';
    }
  }

  const m = await membership(env, user.id);
  const id = newId(type === 'dino' ? 'dino' : 'bp');
  const t = now();
  await env.DB.prepare(
    `INSERT INTO items (id, item_type, owner_id, owner_handle, tribe_id, tribe_name, visibility, server_mode, server_name, map, show_server_publicly, verification, image_id, is_sample, data_json, created_at, updated_at, cluster_name, origin_mode)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,?)`
  ).bind(id, type, user.id, '@' + user.username, m ? m.tribe_id : null, m ? m.name : null,
    VISIBILITY.includes(b.visibility) ? b.visibility : 'private', b.server_mode, server, b.map,
    b.show_server_publicly === true ? 1 : 0, verification, image ? image.id : null, JSON.stringify(data), t, t, clusterFor(b.server_mode, b.cluster_name), b.server_mode).run();
  const row = await env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(id).first();
  return json({ item: toItem(row) }, 201);
}
