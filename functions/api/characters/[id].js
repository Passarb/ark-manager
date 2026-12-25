import { requireAuth, json, fail, readJson, now, deleteImageIfUnused } from '../_helpers.js';
import { str, MAPS, cleanMap, MODES, clusterFor, sameCluster, serverNameFor, cleanBosses, cleanNotes, cleanTekgrams, cleanChibi, cleanSampleId, toCharacter, CHAR_SELECT, resolveCharacterTribe, checkImplantImage, CHAR_MOVE_ERROR, checkSampleId, isSampleIdConflict, sampleIdTakenMessage, cleanPlatform, PLATFORM_ERROR, activeLink, sameServer, presentCharacter } from '../_characters.js';
import { membershipOf } from '../tribes/_tribes.js';

async function load(env, user, id) {
  const row = await env.DB.prepare(CHAR_SELECT + ' WHERE c.id = ?').bind(id).first();
  if (!row) return null;
  if (row.owner_id === user.id) return { row, mine: true };
  if (row.tribe_id && !row.is_sample && await membershipOf(env, user.id, row.tribe_id)) return { row, mine: false };
  return null;
}

export async function onRequestGet({ request, env, params }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const a = await load(env, user, params.id);
  if (!a) return fail(404, 'Character not found');
  return json({ character: await presentCharacter(env, a.row, user.id) });
}

// PATCH { action: 'move', server_name, map } moves only within the same environment and cluster.
// Otherwise edits the character (owner only); environment/cluster may be corrected by an edit.
export async function onRequestPatch({ request, env, params }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const a = await load(env, user, params.id);
  if (!a || !a.mine) return fail(404, 'Character not found');
  const row = a.row;
  const b = await readJson(request, 20000);
  if (!b) return fail(400, 'Invalid JSON body');
  if (b.action !== undefined && b.action !== 'move' && b.action !== 'edit') return fail(400, 'action must be move or edit');
  const envIn = b.environment !== undefined ? b.environment : b.server_mode;

  if (b.action === 'move') {
    if ((envIn !== undefined && envIn !== row.environment) || (b.cluster_name !== undefined && !sameCluster(b.cluster_name, row.cluster_name))) return fail(400, CHAR_MOVE_ERROR);
    const server = b.server_name !== undefined ? serverNameFor(row.environment, b.server_name) : row.server_name;
    if (row.environment !== 'single_player' && !server) return fail(400, 'Server name is required');
    if (b.map !== undefined) { b.map = cleanMap(row.environment, b.map); if (!b.map) return fail(400, 'Unknown map'); }
    // A shared character follows the destination server's tribe.
    let tribeId = row.tribe_id;
    if (tribeId && !sameServer({ server_mode: row.environment, cluster_name: row.cluster_name, server_name: row.server_name }, row.environment, row.cluster_name, server)) {
      const link = await activeLink(env, user.id, row.environment, row.cluster_name, server);
      tribeId = link ? link.tribe_id : null;
    }
    await env.DB.prepare('UPDATE characters SET server_name = ?, map = ?, tribe_id = ?, updated_at = ? WHERE id = ?').bind(server || '', b.map !== undefined ? b.map : row.map, tribeId, now(), row.id).run();
    const moved = await env.DB.prepare(CHAR_SELECT + ' WHERE c.id = ?').bind(row.id).first();
    return json({ character: await presentCharacter(env, moved, user.id) });
  }

  const next = {
    name: row.name, sample_id: row.sample_id || '', environment: row.environment, cluster_name: row.cluster_name || null, server_name: row.server_name || '', map: row.map,
    tribe_id: row.tribe_id || null, role: row.role, level: row.level, chibi_bonus: row.chibi_bonus,
    explorer_notes_json: row.explorer_notes_json, bosses_json: row.bosses_json, tekgrams_json: row.tekgrams_json,
    implant_image_id: row.implant_image_id || null, notes: row.notes || null, platform: row.platform || '',
  };
  if (b.name !== undefined) { next.name = str(b.name, 60); if (!next.name) return fail(400, 'Survivor name is required'); }
  // Survivor ID is locked once set: a blank value keeps it, a different one is refused.
  const sampleId = b.sample_id !== undefined ? cleanSampleId(b.sample_id) : '';
  if (sampleId && sampleId !== next.sample_id) {
    if (next.sample_id) return fail(409, 'This character is locked to Survivor ID ' + next.sample_id + '. That implant belongs to Survivor ID ' + sampleId + ', so nothing was saved.');
    const problem = await checkSampleId(env, user.id, sampleId, row.id);
    if (problem) return fail(problem.status, problem.error);
    next.sample_id = sampleId;
  }
  if (envIn !== undefined) { if (!MODES.includes(envIn)) return fail(400, 'Unknown environment'); next.environment = envIn; }
  next.cluster_name = clusterFor(next.environment, b.cluster_name !== undefined ? b.cluster_name : row.cluster_name);
  if (b.server_name !== undefined || next.environment !== row.environment) next.server_name = serverNameFor(next.environment, b.server_name !== undefined ? b.server_name : row.server_name);
  if (b.map !== undefined) { const nextMap = cleanMap(next.environment, b.map); if (!nextMap) return fail(400, 'Unknown map'); next.map = nextMap; }
  if (b.platform !== undefined) { const pf = cleanPlatform(b.platform); if (pf === null) return fail(400, PLATFORM_ERROR); next.platform = pf; }
  if (b.role !== undefined) next.role = str(b.role, 30) || 'Main';
  if (b.level !== undefined) next.level = Math.max(1, Math.round(Number(b.level) || 1));
  if (b.chibi_bonus !== undefined) next.chibi_bonus = cleanChibi(b.chibi_bonus);
  if (b.explorer_notes !== undefined) next.explorer_notes_json = JSON.stringify(cleanNotes(b.explorer_notes));
  if (b.bosses !== undefined) next.bosses_json = JSON.stringify(cleanBosses(b.bosses));
  if (b.tekgrams !== undefined) next.tekgrams_json = JSON.stringify(cleanTekgrams(b.tekgrams));
  if (b.notes !== undefined) next.notes = str(b.notes, 1000) || null;
  let oldImage = null;
  if (b.implant_image_id !== undefined) {
    const img = await checkImplantImage(env, user.id, b.implant_image_id);
    if (img.error) return fail(400, img.error);
    if (img.id !== next.implant_image_id) oldImage = next.implant_image_id;
    next.implant_image_id = img.id;
  }
  if (b.tribe_id !== undefined) {
    const t = await resolveCharacterTribe(env, user.id, b.tribe_id, next.environment, next.cluster_name);
    if (t.error) return fail(400, t.error);
    next.tribe_id = t.tribe ? t.tribe.tribe_id : null;
  } else if (next.tribe_id) {
    // Environment/cluster corrected: drop a tribe tag that no longer matches.
    const t = await resolveCharacterTribe(env, user.id, next.tribe_id, next.environment, next.cluster_name);
    if (t.error) next.tribe_id = null;
  }
  try {
  await env.DB.prepare(
    `UPDATE characters SET name=?, sample_id=?, platform=?, environment=?, cluster_name=?, server_name=?, map=?, tribe_id=?, role=?, level=?, chibi_bonus=?, explorer_notes_json=?, bosses_json=?, tekgrams_json=?, implant_image_id=?, notes=?, updated_at=? WHERE id=?`
  ).bind(next.name, next.sample_id, next.platform, next.environment, next.cluster_name, next.server_name, next.map, next.tribe_id, next.role, next.level, next.chibi_bonus,
    next.explorer_notes_json, next.bosses_json, next.tekgrams_json, next.implant_image_id, next.notes, now(), row.id).run();
  } catch (e) {
    if (isSampleIdConflict(e)) return fail(409, sampleIdTakenMessage(next.sample_id));
    throw e;
  }
  if (oldImage) await deleteImageIfUnused(env, oldImage);
  const updated = await env.DB.prepare(CHAR_SELECT + ' WHERE c.id = ?').bind(row.id).first();
  return json({ character: await presentCharacter(env, updated, user.id) });
}

export async function onRequestDelete({ request, env, params }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const a = await load(env, user, params.id);
  if (!a || !a.mine) return fail(404, 'Character not found');
  await env.DB.prepare('DELETE FROM characters WHERE id = ?').bind(a.row.id).run();
  await deleteImageIfUnused(env, a.row.implant_image_id);
  return json({ ok: true });
}

// PUT edits the character the same way as PATCH (owner only).
export const onRequestPut = onRequestPatch;
