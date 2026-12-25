import { requireAuth, json, fail, readJson, now, newId } from '../_helpers.js';
import { str, MAPS, cleanMap, MODES, clusterFor, serverNameFor, cleanBosses, cleanNotes, cleanTekgrams, cleanChibi, cleanSampleId, toCharacter, CHAR_SELECT, resolveCharacterTribe, checkImplantImage, memberships, checkSampleId, isSampleIdConflict, sampleIdTakenMessage, cleanPlatform, PLATFORM_ERROR, serverLinks, activeLink, withServerTribes, presentCharacter } from '../_characters.js';

// GET /api/characters[?include_tribe=1][&tribe_id=...]: own characters, plus tribemates' tribe-tagged characters when asked.
export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const q = new URL(request.url).searchParams;
  const mine = (await env.DB.prepare(CHAR_SELECT + ' WHERE c.owner_id = ? ORDER BY c.created_at DESC LIMIT 500').bind(user.id).all()).results;
  let tribe = [];
  if (q.get('include_tribe') === '1' || q.get('scope') === 'tribe') {
    const ms = await memberships(env, user.id);
    const want = str(q.get('tribe_id'), 60);
    const ids = ms.map((m) => m.tribe_id).filter((id) => !want || id === want);
    if (ids.length) {
      tribe = (await env.DB.prepare(CHAR_SELECT + ` WHERE c.owner_id != ?1 AND c.is_sample = 0 AND c.tribe_id IN (${ids.map((_, i) => '?' + (i + 2)).join(',')}) ORDER BY c.updated_at DESC LIMIT 500`)
        .bind(user.id, ...ids).all()).results;
    }
  }
  const links = await serverLinks(env, user.id);
  const present = (r) => withServerTribes(toCharacter(r, user.id), links);
  return json({ characters: mine.map(present), tribe_characters: tribe.map(present) });
}

export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 20000);
  if (!b) return fail(400, 'Invalid JSON body');
  const name = str(b.name, 60);
  if (!name) return fail(400, 'Survivor name is required');
  const environment = b.environment || b.server_mode;
  if (!MODES.includes(environment)) return fail(400, 'Unknown environment');
  b.map = cleanMap(b.environment, b.map);
  if (!b.map) return fail(400, 'Unknown map');
  const cluster = clusterFor(environment, b.cluster_name);
  // Unspecified: share with the tribe you play with on this server, if any.
  const link = b.tribe_id === undefined ? await activeLink(env, user.id, environment, cluster, serverNameFor(environment, b.server_name)) : null;
  const tribe = await resolveCharacterTribe(env, user.id, link ? link.tribe_id : b.tribe_id, environment, cluster);
  if (tribe.error) return fail(400, tribe.error);
  const img = await checkImplantImage(env, user.id, b.implant_image_id);
  if (img.error) return fail(400, img.error);
  const sampleId = cleanSampleId(b.sample_id);
  if (sampleId) {
    const problem = await checkSampleId(env, user.id, sampleId);
    if (problem) return fail(problem.status, problem.error);
  }
  const platform = cleanPlatform(b.platform);
  if (platform === null) return fail(400, PLATFORM_ERROR);
  const id = newId('chr');
  const t = now();
  try {
  await env.DB.prepare(
    `INSERT INTO characters (id, owner_id, name, sample_id, platform, environment, cluster_name, server_name, map, tribe_id, role, level, chibi_bonus, explorer_notes_json, bosses_json, tekgrams_json, implant_image_id, notes, is_sample, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)`
  ).bind(id, user.id, name, sampleId, platform, environment, cluster, serverNameFor(environment, b.server_name), b.map, tribe.tribe ? tribe.tribe.tribe_id : null,
    str(b.role, 30) || 'Main', Math.max(1, Math.round(Number(b.level) || 1)), cleanChibi(b.chibi_bonus),
    JSON.stringify(cleanNotes(b.explorer_notes)), JSON.stringify(cleanBosses(b.bosses)), JSON.stringify(cleanTekgrams(b.tekgrams)),
    img.id, str(b.notes, 1000) || null, t, t).run();
  } catch (e) {
    if (isSampleIdConflict(e)) return fail(409, sampleIdTakenMessage(sampleId));
    throw e;
  }
  const row = await env.DB.prepare(CHAR_SELECT + ' WHERE c.id = ?').bind(id).first();
  return json({ character: await presentCharacter(env, row, user.id) }, 201);
}
