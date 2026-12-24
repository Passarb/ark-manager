// Sample items for trying out filters and leaderboards. Only ever touches rows with is_sample = 1.
import { requireAuth, json, newId, now, sha256Hex, deleteImageIfUnused } from './_helpers.js';
import { cleanData } from './_items.js';
import { memberships, tribeFits } from './tribes/_tribes.js';

const dino = (species, level, stats, extra = {}) => ({ type: 'dino', data: { species, nickname: 'Sample', level, sex: 'F', imprint_pct: 100, capture_source: 'tek_binoculars', final_stats: stats, ...extra } });
const bp = (item_name, category, quality_tier, stats, extra = {}) => ({ type: 'blueprint', data: { item_name, category, quality_tier, stats, ...extra } });

const SERVERS = {
  pve: ['SAMPLE-PVE-TheIsland', 'The Island', 'official_pve', null],
  pvp: ['SAMPLE-PVP-TheCenter', 'The Center', 'official_pvp', null],
  clusterIsland: ['SAMPLE-Cluster-Island', 'The Island', 'unofficial_pve', 'Sample Cluster'],
  clusterRag: ['SAMPLE-Cluster-Ragnarok', 'Ragnarok', 'unofficial_pve', 'Sample Cluster'],
  solo: ['Single Player', 'Astraeos', 'single_player', null],
};

const SAMPLES = [
  [SERVERS.pve, 'public', 'verified_scan', dino('Rex', 298, { hp: 42800, stamina: 2140, oxygen: 615, food: 11400, weight: 1420, melee: 1185 }, { traits: ['Vampiric II'] })],
  [SERVERS.pve, 'tribe', 'verified_scan', dino('Argentavis', 265, { hp: 6120, stamina: 2980, oxygen: 760, food: 8900, weight: 2610, melee: 612 })],
  [SERVERS.pvp, 'public', 'edited_scan', dino('Rex', 334, { hp: 51200, stamina: 2300, oxygen: 640, food: 12000, weight: 1500, melee: 1340 })],
  [SERVERS.clusterIsland, 'public', 'verified_scan', dino('Rex', 450, { hp: 180000, stamina: 4000, oxygen: 900, food: 20000, weight: 3000, melee: 2400 })],
  [SERVERS.clusterRag, 'tribe', 'verified_scan', dino('Therizinosaurus', 240, { hp: 21500, stamina: 1600, oxygen: 540, food: 9800, weight: 1100, melee: 980 })],
  [SERVERS.pve, 'public', 'verified_scan', bp('Rex Saddle', 'saddle', 'Ascendant', { armor: 124 }, { crafting_costs: { Hide: 18420, Fiber: 9850, 'Metal Ingot': 2640 }, clipped_tooltip: true })],
  [SERVERS.pvp, 'public', 'verified_scan', bp('Longneck Rifle', 'weapon', 'Journeyman', { damage: 298.5, durability: 120 })],
  [SERVERS.solo, 'private', 'manual', bp('Flak Chestpiece', 'armor', 'Mastercraft', { armor: 612.4, durability: 980, hypo_insulation: 84, hyper_insulation: 61 })],
];

const SAMPLE_CHARACTERS = [
  { name: 'Sample Survivor (PvE Main)', environment: 'official_pve', server_name: 'SAMPLE-PVE-TheIsland', map: 'The Island', role: 'Main', level: 112, chibi_bonus: 2,
    explorer_notes: { base: true }, bosses: { broodmother: 'alpha', megapithecus: 'beta', dragon: 'gamma', overseer: 'beta' }, tekgrams: ['tek_helmet', 'tek_chestpiece', 'tek_replicator', 'tek_rifle'] },
  { name: 'Sample Survivor (PvP Boss Runner)', environment: 'official_pvp', server_name: 'SAMPLE-PVP-TheCenter', map: 'The Center', role: 'Boss Runner', level: 130, chibi_bonus: 5,
    explorer_notes: { base: true, btt_scorched_earth: true }, bosses: { overseer: 'alpha', manticore: 'alpha', rockwell: 'beta', center_arena: 'alpha' }, tekgrams: ['tek_rex_saddle', 'tek_shield', 'tek_replicator'] },
];

const svg = (title) => new TextEncoder().encode(
  `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#0a1a14"/><text x="320" y="165" text-anchor="middle" font-family="monospace" font-size="30" fill="#e6fff4">${title}</text><text x="320" y="215" text-anchor="middle" font-family="monospace" font-size="20" fill="#f5b324">SAMPLE PROOF - NOT A REAL SCAN</text></svg>`);

export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const existing = await env.DB.prepare('SELECT COUNT(*) AS n FROM items WHERE owner_id = ? AND is_sample = 1').bind(user.id).first();
  const existingChars = await env.DB.prepare('SELECT COUNT(*) AS n FROM characters WHERE owner_id = ? AND is_sample = 1').bind(user.id).first();
  if (existing.n && existingChars.n) return json({ added: 0, characters_added: 0, message: 'Sample items are already loaded' });
  if (existing.n) {
    // Samples loaded before character tracking existed: add just the sample characters.
    const only = [];
    const tribesNow = await memberships(env, user.id);
    const t0 = now();
    for (const c of SAMPLE_CHARACTERS) {
      const tribe = tribesNow.find((x) => x.environment === c.environment) || null;
      only.push(env.DB.prepare(
        `INSERT INTO characters (id, owner_id, name, environment, cluster_name, server_name, map, tribe_id, role, level, chibi_bonus, explorer_notes_json, bosses_json, tekgrams_json, notes, is_sample, created_at, updated_at)
         VALUES (?,?,?,?,NULL,?,?,?,?,?,?,?,?,?,?,1,?,?)`
      ).bind(newId('chr'), user.id, c.name, c.environment, c.server_name, c.map, tribe ? tribe.tribe_id : null, c.role, c.level, c.chibi_bonus,
        JSON.stringify(c.explorer_notes), JSON.stringify(c.bosses), JSON.stringify(c.tekgrams), 'Sample character', t0, t0));
    }
    await env.DB.batch(only);
    return json({ added: 0, characters_added: SAMPLE_CHARACTERS.length }, 201);
  }
  const tribes = await memberships(env, user.id);
  const t = now();
  const statements = [];
  for (const [[server, map, mode, cluster], vis0, verification, s] of SAMPLES) {
    let visibility = vis0;
    let imageId = null;
    if (verification !== 'manual') {
      imageId = newId('img');
      const bytes = svg(String(s.data.species || s.data.item_name));
      await env.IMAGES.put(imageId, bytes);
      statements.push(env.DB.prepare("INSERT INTO images (id, owner_id, content_type, sha256, bytes, created_at) VALUES (?,?,'image/svg+xml',?,?,?)")
        .bind(imageId, user.id, await sha256Hex(bytes), bytes.length, t));
    }
    // Sample items are only bound to a tribe that lives in the same environment (and cluster).
    const m = visibility === 'private' ? null : tribes.find((x) => tribeFits(x, mode, cluster)) || null;
    if (!m && visibility === 'tribe') visibility = 'private';
    statements.push(env.DB.prepare(
      `INSERT INTO items (id, item_type, owner_id, owner_handle, tribe_id, tribe_name, visibility, server_mode, server_name, map, show_server_publicly, verification, image_id, is_sample, data_json, created_at, updated_at, cluster_name, origin_mode)
       VALUES (?,?,?,?,?,?,?,?,?,?,0,?,?,1,?,?,?,?,?)`
    ).bind(newId(s.type === 'dino' ? 'dino' : 'bp'), s.type, user.id, '@' + user.username, m ? m.tribe_id : null, m ? m.name : null,
      visibility, mode, server, map, verification, imageId, JSON.stringify(cleanData(s.type, s.data)), t, t, cluster, mode));
  }
  for (const c of SAMPLE_CHARACTERS) {
    const tribe = tribes.find((x) => x.environment === c.environment) || null;
    statements.push(env.DB.prepare(
      `INSERT INTO characters (id, owner_id, name, environment, cluster_name, server_name, map, tribe_id, role, level, chibi_bonus, explorer_notes_json, bosses_json, tekgrams_json, notes, is_sample, created_at, updated_at)
       VALUES (?,?,?,?,NULL,?,?,?,?,?,?,?,?,?,?,1,?,?)`
    ).bind(newId('chr'), user.id, c.name, c.environment, c.server_name, c.map, tribe ? tribe.tribe_id : null, c.role, c.level, c.chibi_bonus,
      JSON.stringify(c.explorer_notes), JSON.stringify(c.bosses), JSON.stringify(c.tekgrams), 'Sample character', t, t));
  }
  await env.DB.batch(statements);
  return json({ added: SAMPLES.length, characters_added: SAMPLE_CHARACTERS.length }, 201);
}

export async function onRequestDelete({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const rows = (await env.DB.prepare('SELECT id, image_id FROM items WHERE owner_id = ? AND is_sample = 1').bind(user.id).all()).results;
  if (rows.length) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM flags WHERE item_id IN (SELECT id FROM items WHERE owner_id = ? AND is_sample = 1)').bind(user.id),
      env.DB.prepare('DELETE FROM items WHERE owner_id = ? AND is_sample = 1').bind(user.id),
    ]);
    for (const r of rows) await deleteImageIfUnused(env, r.image_id);
  }
  const chars = await env.DB.prepare('SELECT id, implant_image_id FROM characters WHERE owner_id = ? AND is_sample = 1').bind(user.id).all();
  if (chars.results.length) {
    await env.DB.prepare('DELETE FROM characters WHERE owner_id = ? AND is_sample = 1').bind(user.id).run();
    for (const c of chars.results) await deleteImageIfUnused(env, c.implant_image_id);
  }
  return json({ removed: rows.length, characters_removed: chars.results.length });
}
