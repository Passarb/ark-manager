import { requireAuth, json, fail, readJson, now, deleteImageIfUnused } from '../_helpers.js';
import { membershipOf, resolveItemTribe } from '../tribes/_tribes.js';
import { readExport, resolveVerification, closeStats } from '../_verification.js';
import { MAPS, cleanMap, MODES, VISIBILITY, str, cleanData, statSignature, parseData, toItem, clusterFor, sameCluster, sameServer, serverNameFor, exportFields, TRANSFER_ERROR } from '../_items.js';

async function load(env, user, id) {
  const row = await env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(id).first();
  if (!row) return {};
  const isOwner = row.owner_id === user.id;
  const m = isOwner || !row.tribe_id ? null : await membershipOf(env, user.id, row.tribe_id);
  const tribeRole = m && row.tribe_id === m.tribe_id && row.visibility !== 'private' && !row.is_sample ? m.role : null;
  return { row, isOwner, tribeRole };
}
const canSee = (a) => a.row && (a.isOwner || a.tribeRole || (a.row.visibility === 'public' && !a.row.is_sample));

export async function onRequestPatch({ request, env, params }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const a = await load(env, user, params.id);
  if (!canSee(a)) return fail(404, 'Item not found');
  const { row, isOwner, tribeRole } = a;
  if (!isOwner && tribeRole !== 'Owner' && tribeRole !== 'Admin') return fail(403, 'Only the owner or a tribe Owner/Admin can edit this item');
  const b = await readJson(request, 100000);
  if (!b) return fail(400, 'Invalid JSON body');
  if (!isOwner && (b.visibility !== undefined || b.show_server_publicly !== undefined)) {
    return fail(403, 'Only the item owner can change visibility or server privacy');
  }

  // Only a full Edit ({ action: 'edit' }) may correct the environment or cluster; a move never can.
  if (b.action !== undefined && b.action !== 'move' && b.action !== 'edit') return fail(400, 'action must be move or edit');
  const isEdit = b.action === 'edit';
  if (!isEdit && ((b.server_mode !== undefined && b.server_mode !== row.server_mode) ||
      (b.cluster_name !== undefined && !sameCluster(b.cluster_name, row.cluster_name)))) {
    return fail(400, TRANSFER_ERROR);
  }

  const type = row.item_type;
  const before = cleanData(type, parseData(row));
  const src = { ...before, ...b };
  // Crafting costs: a body that sends only the legacy crafting_costs object (or a text list) replaces the
  // stored rows, so the derived crafting_materials from `before` must not win over it.
  if (type === 'blueprint') {
    const sent = (k) => Object.prototype.hasOwnProperty.call(b, k);
    if (!sent('crafting_materials') && (sent('crafting_costs') || sent('crafting_cost') || sent('crafting_costs_text'))) delete src.crafting_materials;
    if (sent('crafting_materials') && !sent('crafting_costs')) { delete src.crafting_costs; delete src.crafting_cost; }
  }
  const merged = cleanData(type, src);
  if (type === 'dino' && !merged.species) return fail(400, 'Species is required');
  if (type === 'blueprint' && !merged.item_name) return fail(400, 'Item name is required');

  if (type === 'chibi' && !merged.chibi_name) return fail(400, 'Chibi name is required');

  const next = {
    visibility: row.visibility,
    server_mode: row.server_mode,
    server_name: row.server_name,
    map: row.map,
    show_server_publicly: row.show_server_publicly,
    verification: row.verification,
    cluster_name: row.cluster_name || null,
  };
  if (b.visibility !== undefined) {
    if (!VISIBILITY.includes(b.visibility)) return fail(400, 'Unknown visibility');
    next.visibility = b.visibility;
  }
  if (isEdit && b.server_mode !== undefined) {
    if (!MODES.includes(b.server_mode)) return fail(400, 'Unknown environment');
    next.server_mode = b.server_mode;
  }
  const modeChanged = next.server_mode !== row.server_mode;
  if (isEdit) next.cluster_name = clusterFor(next.server_mode, b.cluster_name !== undefined ? b.cluster_name : row.cluster_name);
  if (b.map !== undefined) {
    b.map = cleanMap(next.server_mode, b.map);
    if (!b.map) return fail(400, 'Unknown map');
    next.map = b.map;
  }
  if (b.server_name !== undefined) {
    const name = serverNameFor(next.server_mode, b.server_name);
    if (!name) return fail(400, 'Server name is required');
    next.server_name = name;
  }
  if (b.show_server_publicly !== undefined) next.show_server_publicly = b.show_server_publicly === true ? 1 : 0;
  let nextImageId = row.image_id;
  let nextSha = null;
  if (isEdit && b.image_id && typeof b.image_id === 'string') {
    const imgRow = await env.DB.prepare('SELECT id, sha256 FROM images WHERE id = ? AND owner_id = ?').bind(b.image_id, user.id).first();
    if (imgRow) { nextImageId = imgRow.id; nextSha = imgRow.sha256; }
  }
  // A scan only backs this edit if it read the photo being attached (when a new one is).
  let scClean = null;
  if (isEdit && b.scan_id) {
    const sc = await env.DB.prepare('SELECT result_json, image_sha256 FROM scans WHERE id = ? AND user_id = ?').bind(String(b.scan_id), user.id).first();
    if (sc && sc.result_json && (!nextSha || sc.image_sha256 === nextSha)) {
      try { scClean = cleanData(type, JSON.parse(sc.result_json)); } catch {}
    }
  }
  let exp = null;
  if (type === 'dino' && isEdit && b.export_ini) {
    exp = await readExport(b.export_ini);
    if (exp.error) return fail(400, exp.error);
  }
  const beforeData = parseData(row);
  const proof = resolveVerification({ type, data: merged, before, beforeRow: { verification: row.verification, data: beforeData }, scan: scClean, exp,
    sameStats: !modeChanged && statSignature(type, before) === statSignature(type, merged), samePhoto: nextImageId === row.image_id });
  next.verification = proof.verification;
  // Export facts stay with the entry until it turns into a different creature (new species or a new export).
  const kept = exp ? exp.fields : (type === 'dino' && before.species.toLowerCase() === proof.data.species.toLowerCase()) || closeStats(before, proof.data) ? exportFields(beforeData) : {};
  // v20261225-32: a newly attached export brings its origin / neutered unless the edit set them.
  const fromExport = exp && b.dino_origin === undefined ? { dino_origin: exp.parsed.dino_origin, ...(b.is_neutered === undefined ? { is_neutered: exp.parsed.is_neutered } : {}) } : {};
  const stored = { ...proof.data, ...fromExport, ...kept, verification_sources: proof.verification_sources, ...(proof.prior_sources ? { prior_sources: proof.prior_sources } : {}) };

  // Tribe binding: explicit tribe_id, or re-checked against the (possibly changed) visibility / environment / cluster.
  let tribeId = row.tribe_id, tribeName = row.tribe_name;
  const moved = !sameServer(row, next.server_mode, next.cluster_name, next.server_name);
  if (moved && !isOwner) return fail(403, 'Only the item owner can move it to another server');
  // Moving to another server drops the old tribe tag; asking for the destination tribe shares it there.
  if (moved && b.tribe_id && b.visibility === undefined && next.visibility === 'private') next.visibility = 'tribe';
  if (isOwner) {
    const bind = await resolveItemTribe(env, user.id, { visibility: next.visibility, mode: next.server_mode, cluster: next.cluster_name,
      server: next.server_name, moved, requested: b.tribe_id !== undefined ? b.tribe_id : undefined, current: row.tribe_id });
    if (bind.error) {
      // An implicit re-check (environment edited, visibility changed) never fails the save: the item just becomes personal/private.
      if (b.tribe_id !== undefined) return fail(400, bind.error);
      if (next.visibility === 'tribe') next.visibility = 'private';
      tribeId = null; tribeName = null;
    } else {
      tribeId = bind.tribe ? bind.tribe.tribe_id : null;
      tribeName = bind.tribe ? bind.tribe.name : null;
      if (next.visibility === 'tribe' && !bind.tribe) next.visibility = 'private';
    }
  } else if (b.tribe_id !== undefined) {
    return fail(403, 'Only the item owner can change which tribe it is shared with');
  }

  await env.DB.prepare(
    'UPDATE items SET visibility=?, server_mode=?, server_name=?, map=?, show_server_publicly=?, verification=?, data_json=?, updated_at=?, cluster_name=?, origin_mode=COALESCE(origin_mode, ?), tribe_id=?, tribe_name=?, image_id=? WHERE id=?'
  ).bind(next.visibility, next.server_mode, next.server_name, next.map, next.show_server_publicly, next.verification, JSON.stringify(stored), now(), next.cluster_name, row.server_mode, tribeId, tribeName, nextImageId, row.id).run();
  if (nextImageId !== row.image_id && row.image_id) await deleteImageIfUnused(env, row.image_id);
  const updated = await env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(row.id).first();
  return json({ item: toItem(updated) });
}

export async function onRequestDelete({ request, env, params }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const a = await load(env, user, params.id);
  if (!canSee(a)) return fail(404, 'Item not found');
  if (!a.isOwner && a.tribeRole !== 'Owner') return fail(403, 'Only the item owner or the tribe Owner can delete this item');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM flags WHERE item_id = ?').bind(a.row.id),
    env.DB.prepare('DELETE FROM items WHERE id = ?').bind(a.row.id),
  ]);
  await deleteImageIfUnused(env, a.row.image_id);
  return json({ ok: true });
}
