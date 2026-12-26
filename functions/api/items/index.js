import { requireAuth, json, fail, readJson, now, newId } from '../_helpers.js';
import { MAPS, cleanMap, MODES, VISIBILITY, str, cleanData, statSignature, toItem, clusterFor, serverNameFor, shaColumn } from '../_items.js';
import { memberships, resolveItemTribe, activeLink } from '../tribes/_tribes.js';
import { readExport, resolveVerification } from '../_verification.js';

export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const q = new URL(request.url).searchParams;
  const scope = q.get('scope') === 'tribe' ? 'tribe' : 'solo';
  const ms = await memberships(env, user.id);
  let rows = [];
  let tribeId = null;
  if (scope === 'solo') {
    rows = (await env.DB.prepare('SELECT items.*, ' + shaColumn('items') + ' FROM items WHERE owner_id = ? ORDER BY created_at DESC LIMIT 1000').bind(user.id).all()).results;
  } else {
    const want = str(q.get('tribe_id'), 60);
    const chosen = want ? ms.filter((m) => m.tribe_id === want) : ms;
    if (want && !chosen.length) return fail(404, 'You are not in that tribe');
    tribeId = want || null;
    const seen = new Set();
    for (const m of chosen) {
      // Shared items bound to this tribe, plus the viewer's own items from the same environment (and cluster).
      const part = (await env.DB.prepare(
        `SELECT items.*, ${shaColumn('items')} FROM items WHERE (tribe_id = ?1 AND (owner_id = ?2 OR (visibility IN ('tribe','public') AND is_sample = 0)))
           OR (owner_id = ?2 AND server_mode = ?3 AND (?4 = 0 OR LOWER(COALESCE(cluster_name, '')) = LOWER(?5)))
         ORDER BY created_at DESC LIMIT 1000`
      ).bind(m.tribe_id, user.id, m.environment, m.environment.startsWith('unofficial_') ? 1 : 0, m.cluster_name || '').all()).results;
      for (const r of part) if (!seen.has(r.id)) { seen.add(r.id); rows.push(r); }
    }
    rows.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }
  const servers = new Map();
  for (const r of rows) {
    const key = [r.server_mode, (r.cluster_name || '').toLowerCase(), r.server_name].join('|');
    if (!servers.has(key)) servers.set(key, { server_name: r.server_name, map: r.map, server_mode: r.server_mode, cluster_name: r.cluster_name || null });
  }
  return json({ scope, tribe_id: tribeId, items: rows.map(toItem), knownServers: [...servers.values()] });
}

export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 100000);
  if (!b) return fail(400, 'Invalid JSON body');
  const type = b.item_type || b.type;
  if (!['dino', 'blueprint', 'chibi'].includes(type)) return fail(400, 'item_type must be dino, blueprint or chibi');
  const data = cleanData(type, b);
  if (type === 'dino' && !data.species) return fail(400, 'Species is required');
  if (type === 'blueprint' && !data.item_name) return fail(400, 'Item name is required');
  if (type === 'chibi' && !data.chibi_name) return fail(400, 'Chibi name is required');
  if (!MODES.includes(b.server_mode)) return fail(400, 'Unknown environment');
  b.map = cleanMap(b.server_mode, b.map);
  if (!b.map) return fail(400, 'Unknown map');
  const server = serverNameFor(b.server_mode, b.server_name);
  if (!server) return fail(400, 'Server name is required');

  let image = null;
  if (b.image_id) {
    image = await env.DB.prepare('SELECT id, sha256 FROM images WHERE id = ? AND owner_id = ?').bind(str(b.image_id, 60), user.id).first();
    if (!image) return fail(400, 'Unknown image');
  }

  // A checkmark needs proof the server can read itself: this user's AI scan of this exact image,
  // and / or the Steam Dino Export file.
  let scanned = null;
  if (b.scan_id && image) {
    const scan = await env.DB.prepare('SELECT result_json, image_sha256 FROM scans WHERE id = ? AND user_id = ?').bind(str(b.scan_id, 60), user.id).first();
    if (scan && scan.result_json && scan.image_sha256 === image.sha256) {
      const result = JSON.parse(scan.result_json);
      // A scan of something else never matches, but still marks the entry as edited.
      scanned = result.type === type ? cleanData(type, result) : cleanData(type, {});
    }
  }
  let exp = null;
  if (type === 'dino' && b.export_ini) {
    exp = await readExport(b.export_ini);
    if (exp.error) return fail(400, exp.error);
  }
  const proof = resolveVerification({ type, data, before: null, beforeRow: null, scan: scanned, exp });
  // v20261225-32: an export carries origin / neutered; use them when the request did not say otherwise.
  const fromExport = exp && !b.dino_origin ? { dino_origin: exp.parsed.dino_origin, ...(b.is_neutered === undefined ? { is_neutered: exp.parsed.is_neutered } : {}) } : {};
  const stored = { ...proof.data, ...fromExport, ...(exp ? exp.fields : {}), verification_sources: proof.verification_sources };
  const verification = proof.verification;

  const cluster = clusterFor(b.server_mode, b.cluster_name);
  // Unspecified access: share with the tribe you play with on this server, else keep it private.
  const visibility = VISIBILITY.includes(b.visibility) ? b.visibility
    : (await activeLink(env, user.id, b.server_mode, cluster, server)) ? 'tribe' : 'private';
  const bind = await resolveItemTribe(env, user.id, { visibility, mode: b.server_mode, cluster, server, requested: b.tribe_id });
  if (bind.error) return fail(400, bind.error);
  if (visibility === 'tribe' && !bind.tribe) return fail(400, 'Tribe items can only be shared in Official or Unofficial environments where you have a tribe');

  const id = newId(type === 'blueprint' ? 'bp' : type);
  const t = now();
  await env.DB.prepare(
    `INSERT INTO items (id, item_type, owner_id, owner_handle, tribe_id, tribe_name, visibility, server_mode, server_name, map, show_server_publicly, verification, image_id, is_sample, data_json, created_at, updated_at, cluster_name, origin_mode)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,?)`
  ).bind(id, type, user.id, '@' + user.username, bind.tribe ? bind.tribe.tribe_id : null, bind.tribe ? bind.tribe.name : null,
    visibility, b.server_mode, server, b.map,
    b.show_server_publicly === true ? 1 : 0, verification, image ? image.id : null, JSON.stringify(stored), t, t, cluster, b.server_mode).run();
  const row = await env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(id).first();
  return json({ item: toItem(row) }, 201);
}
