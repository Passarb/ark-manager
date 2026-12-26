// Item validation and shaping shared by the item, showcase, leaderboard and scan routes.
import { CHIBI_RARITIES, findChibi, rarityName } from './_chibis.js';
import { serverKey as slug } from './_serverinfo.js';

export const MAPS = [
  'The Island', 'Scorched Earth', 'The Center', 'Aberration', 'Extinction',
  'Astraeos', 'Ragnarok', 'Valguero', 'Lost Colony', 'Genesis: Part 1',
  'Dragontopia', 'Club ARK',
  'Svartalfheim', 'Forglar', 'The Volcano', 'Appalachia', 'Lost City', 'Althemia',
];
export const OFFICIAL_MAP_CODES = {
  TheIsland_WP: 'The Island',
  ScorchedEarth_WP: 'Scorched Earth',
  TheCenter_WP: 'The Center',
  Aberration_WP: 'Aberration',
  Extinction_WP: 'Extinction',
  Astraeos_WP: 'Astraeos',
  Ragnarok_WP: 'Ragnarok',
  Valguero_WP: 'Valguero',
  LostColony_WP: 'Lost Colony',
  Genesis_WP: 'Genesis: Part 1',
  Dragontopia_WP: 'Dragontopia',
  BobsMissions_WP: 'Club ARK',
  Svartalfheim_WP: 'Svartalfheim',
  Forglar_WP: 'Forglar',
  TheVolcano_WP: 'The Volcano',
  Appalachia_Official_WP: 'Appalachia',
  LostCity_WP: 'Lost City',
  ALTHEMIA: 'Althemia',
};
export function mapDisplayName(raw) {
  const k = str(raw, 60);
  if (!k) return '';
  if (OFFICIAL_MAP_CODES[k]) return OFFICIAL_MAP_CODES[k];
  if (MAPS.includes(k)) return k;
  return k.replace(/_Official_WP$|_WP$/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim();
}
// Official environments allow any known official map; Unofficial / Single Player also allow custom modded map names.
export function cleanMap(mode, v) {
  const m = str(v, 60);
  if (!m) return '';
  if (MAPS.includes(m)) return m;
  if (OFFICIAL_MAP_CODES[m]) return OFFICIAL_MAP_CODES[m];
  return OFFICIAL.includes(mode) ? '' : m;
}
export const MODES = ['official_pve', 'official_pvp', 'unofficial_pve', 'unofficial_pvp', 'single_player'];
export const OFFICIAL = ['official_pve', 'official_pvp'];
export const TIERS = ['Primitive', 'Ramshackle', 'Apprentice', 'Journeyman', 'Mastercraft', 'Ascendant'];
export const CAPTURE = ['inventory', 'tek_binoculars', 'gene_scanner', 'cryopod', 'dino_export'];
// Proof sources that can each earn a checkmark. Add new ones here (and in dupes/app labels).
export const SOURCES = ['photo', 'dino_export'];
export const orderedSources = (list) => SOURCES.filter((s) => (list || []).includes(s));
// Sources backing a stored row. Rows saved before this feature count a verified scan as a photo proof.
export function sourcesOf(verification, data) {
  if (verification !== 'verified_scan') return [];
  const stored = orderedSources(Array.isArray(data.verification_sources) ? data.verification_sources : []);
  return stored.length ? stored : ['photo'];
}
// Server-written facts from a Steam Dino Export (never taken from a request body).
const EXPORT_FIELDS = ['dino_id_1', 'dino_id_2', 'export_sha256', 'color_regions', 'mutations_male', 'mutations_female'];
export const exportFields = (data) => Object.fromEntries(EXPORT_FIELDS.filter((k) => data[k] !== undefined && data[k] !== null && data[k] !== '').map((k) => [k, data[k]]));
export function provenance(verification, data) {
  const prior = verification === 'edited_scan' ? orderedSources(data.prior_sources) : [];
  return { ...exportFields(data), verification_sources: sourcesOf(verification, data), ...(prior.length ? { prior_sources: prior } : {}) };
}
export const CATS = ['armor', 'saddle', 'weapon', 'tool'];
export const DSTATS = ['hp', 'stamina', 'oxygen', 'food', 'weight', 'melee'];
export const BP_STATS = {
  armor: ['armor', 'durability', 'hypo_insulation', 'hyper_insulation'],
  saddle: ['armor'],
  weapon: ['damage', 'durability'],
  tool: ['damage', 'durability'],
};
export const VISIBILITY = ['private', 'tribe', 'public'];

export const str = (v, max = 80) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '');
export const num = (v, max = 10000000) => {
  const n = Number(typeof v === 'string' ? v.replace(/[,%\s]/g, '') : v);
  return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n * 10) / 10)) : 0;
};
const pick = (v, list, fallback) => (list.includes(v) ? v : fallback);

export const UNOFFICIAL = ['unofficial_pve', 'unofficial_pvp'];
// Clusters only exist on unofficial servers.
export const clusterFor = (mode, v) => (UNOFFICIAL.includes(mode) ? str(v, 60) || null : null);
export const sameCluster = (a, b) => str(a, 60).toLowerCase() === str(b, 60).toLowerCase();
// One stable key per server. Official names are unique; unofficial names are only unique inside a cluster.
// Matches discord_server_channels / user_verified_servers keys for every server without a cluster.
export function serverKeyFor(mode, cluster, name) {
  const raw = str(name).toLowerCase();
  if (!raw) return '';
  const base = slug(raw) || 'u-' + encodeURIComponent(raw).slice(0, 90);
  const c = UNOFFICIAL.includes(mode) ? str(cluster, 60).toLowerCase() : '';
  return c ? (slug(c) || 'u-' + encodeURIComponent(c).slice(0, 90)) + '~' + base : base;
}
export const sameServer = (a, mode, cluster, name) => a.server_mode === mode && serverKeyFor(a.server_mode, a.cluster_name, a.server_name) === serverKeyFor(mode, cluster, name);
// A single player world needs no server name.
export const serverNameFor = (mode, v) => str(v) || (mode === 'single_player' ? 'Single Player' : '');
export const TRANSFER_ERROR = "Items can't transfer between environments or clusters. Move them only between servers or maps in the same one; to fix a data entry mistake, use Edit.";

function statPoints(v) {
  if (!v || typeof v !== 'object') return null;
  const out = {};
  for (const k of DSTATS) {
    const p = v[k];
    if (p && typeof p === 'object' && (num(p.wild) || num(p.mutated))) out[k] = { wild: num(p.wild, 1000), mutated: num(p.mutated, 1000) };
  }
  return Object.keys(out).length ? out : null;
}
// Crafting materials (v20261225-16). Blueprints store crafting_costs as { "Hide": 65094, ... }.
// crafting_materials is the same list as ordered rows [{ material, amount }], and crafting_cost is a
// readable summary ("Hide x65,094, Fiber x45,949"). All three are kept in sync from one source.
const amountOf = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.min(10000000, Math.max(0, Math.round(v * 10) / 10)) : 0;
  const t = String(v ?? '').replace(/[^\d.,]/g, '').replace(/,/g, '');
  const n = Number(t);
  return t && Number.isFinite(n) ? Math.min(10000000, Math.max(0, Math.round(n * 10) / 10)) : 0;
};
const materialName = (v) => str(v, 60).replace(/^[\s:x×\-–—=]+|[\s:×\-–—=]+$/gi, '').replace(/\s+/g, ' ').trim();
const NUM = '\\d[\\d,]*(?:\\.\\d+)?';
// One entry such as "Hide x4200", "4200 Hide", "Hide: 4,200", "Hide 4200", "x12 Polymer".
function parseCostEntry(part) {
  const t = String(part || '').replace(/\u00a0/g, ' ').trim();
  if (!t) return null;
  let m;
  if ((m = t.match(new RegExp('^(' + NUM + ')\\s*[x×*]?\\s*(.+)$', 'i'))) && /[a-z]/i.test(m[2]) && materialName(m[2])) return { material: materialName(m[2]), amount: amountOf(m[1]) };
  if ((m = t.match(new RegExp('^(.+?)\\s*[:\\-–—=]?\\s*(?:[x×*]\\s*)?(' + NUM + ')\\s*(?:x|pcs?)?\\.?$', 'i'))) && /[a-z]/i.test(m[1]) && materialName(m[1])) return { material: materialName(m[1]), amount: amountOf(m[2]) };
  return null;
}
// Legacy free text: comma / semicolon / newline / pipe / bullet separated lists.
export function parseCraftingText(text) {
  const rows = [];
  const chunks = String(text || '').split(/[\n\r;|•]+|,(?!\d{3}(?!\d))/);
  for (const chunk of chunks) {
    const c = chunk.trim();
    if (!c) continue;
    const one = parseCostEntry(c);
    // A "name" holding digits or an x-quantity means several materials share one chunk.
    if (one && !/\d|\s[x×]\s*\d/i.test(one.material)) { rows.push(one); continue; }
    // Space-separated run like "Hide x4200 Fiber x2100" or "4200 Hide 2100 Fiber".
    const re = new RegExp('(' + NUM + ')\\s*[x×*]?\\s*([A-Za-z][A-Za-z\\s\\-\'()]*?)(?=\\s+' + NUM + '|$)|([A-Za-z][A-Za-z\\s\\-\'()]*?)\\s*[:\\-]?\\s*(?:[x×*]\\s*)?(' + NUM + ')(?=\\s|$|\\s+[A-Za-z])', 'g');
    let m;
    while ((m = re.exec(c))) {
      const name = materialName(m[2] ?? m[3]);
      if (name) rows.push({ material: name, amount: amountOf(m[1] ?? m[4]) });
    }
  }
  return rows;
}
function rowsFromAny(v) {
  if (v == null) return null;
  if (typeof v === 'string' || typeof v === 'number') return parseCraftingText(String(v));
  if (Array.isArray(v)) {
    const rows = [];
    for (const e of v.slice(0, 60)) {
      if (typeof e === 'string') { rows.push(...parseCraftingText(e)); continue; }
      if (Array.isArray(e)) { const name = materialName(e[0]); if (name) rows.push({ material: name, amount: amountOf(e[1]) }); continue; }
      if (e && typeof e === 'object') {
        const name = materialName(e.material ?? e.name ?? e.resource ?? e.item);
        if (name) rows.push({ material: name, amount: amountOf(e.amount ?? e.quantity ?? e.qty ?? e.count ?? 0) });
      }
    }
    return rows;
  }
  if (typeof v === 'object') {
    return Object.entries(v).slice(0, 60).map(([k, n]) => ({ material: materialName(k), amount: amountOf(n) })).filter((r) => r.material);
  }
  return null;
}
const hasValue = (v) => v !== undefined && v !== null && !(typeof v === 'string' && !v.trim()) && !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
// Picks the source: an explicit crafting_materials list wins, then crafting_costs, then legacy text fields.
export function craftingRows(s) {
  let rows = null;
  if (Array.isArray(s.crafting_materials) && s.crafting_materials.length) rows = rowsFromAny(s.crafting_materials);
  if ((!rows || !rows.length) && hasValue(s.crafting_costs)) rows = rowsFromAny(s.crafting_costs);
  if ((!rows || !rows.length) && Array.isArray(s.materials)) rows = rowsFromAny(s.materials);
  if (!rows || !rows.length) for (const k of ['crafting_cost', 'crafting_costs_text', 'crafting_materials_text']) {
    if (typeof s[k] === 'string' && s[k].trim()) { rows = parseCraftingText(s[k]); if (rows.length) break; }
  }
  if (!rows && Array.isArray(s.crafting_materials)) rows = [];
  if (!rows) return [];
  // Merge repeats of the same material (case-insensitive), keeping the first spelling and position.
  const out = [];
  for (const r of rows) {
    if (!r.material || r.material === '__proto__') continue;
    const hit = out.find((o) => o.material.toLowerCase() === r.material.toLowerCase());
    if (hit) hit.amount = Math.min(10000000, Math.round((hit.amount + r.amount) * 10) / 10);
    else out.push({ material: r.material, amount: r.amount });
  }
  return out.slice(0, 30);
}
const fmtAmount = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 });
export const craftingSummary = (rows) => rows.map((r) => r.material + ' x' + fmtAmount(r.amount)).join(', ');
function blueprintCosts(s) {
  const rows = craftingRows(s);
  const obj = {};
  for (const r of rows) obj[r.material] = r.amount;
  return {
    crafting_costs: rows.length ? obj : null,
    crafting_materials: rows,
    crafting_cost: rows.length ? craftingSummary(rows) : '',
  };
}
function costs(v) {
  if (!v || typeof v !== 'object') return null;
  const out = {};
  for (const [k, n] of Object.entries(v).slice(0, 30)) {
    const key = str(k, 60);
    if (key && key !== '__proto__') out[key] = num(n);
  }
  return Object.keys(out).length ? out : null;
}

// v20261225-32: Dino Origin & Neutered, Gear Source tagging. Stored inside items.data_json (no schema change).
export const DINO_ORIGINS = ['tamed', 'bred', 'cloned'];
export const GEAR_SOURCES = ['blueprint', 'crafted', 'looted'];
const truthy = (v) => v === true || v === 1 || /^(true|1|yes)$/i.test(String(v ?? '').trim());
function dinoOrigin(s) {
  const o = String(s.dino_origin ?? '').trim().toLowerCase();
  if (DINO_ORIGINS.includes(o)) return o;
  // Auto-default: an imprinted creature was bred (unless it is marked cloned).
  return num(s.imprint_pct, 100) > 0 ? 'bred' : null;
}
function gearSource(v) {
  const o = String(v ?? '').trim().toLowerCase();
  if (GEAR_SOURCES.includes(o)) return o;
  if (/blueprint|^bp$/.test(o)) return 'blueprint';
  if (/craft/.test(o)) return 'crafted';
  if (/loot|drop/.test(o)) return 'looted';
  return null;
}
function craftingBonus(v) {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  const m = /-?\d+(?:[.,]\d+)?/.exec(String(v));
  if (!m) return null;
  const n = Number(m[0].replace(',', '.'));
  return Number.isFinite(n) ? Math.min(10000, Math.max(0, Math.round(n * 10) / 10)) : null;
}

// Normalises the dino / blueprint / chibi specific fields.
export function cleanData(type, src) {
  const s = src || {};
  if (type === 'dino') {
    const fs = s.final_stats || {};
    return {
      species: str(s.species),
      nickname: str(s.nickname),
      level: Math.round(num(s.level, 100000)),
      sex: pick(s.sex, ['M', 'F'], 'F'),
      imprint_pct: num(s.imprint_pct, 100),
      capture_source: pick(s.capture_source, CAPTURE, 'inventory'),
      final_stats: Object.fromEntries(DSTATS.map((k) => [k, num(fs[k])])),
      stat_points: statPoints(s.stat_points),
      traits: (Array.isArray(s.traits) ? s.traits : typeof s.traits === 'string' ? s.traits.split(',') : [])
        .map((t) => str(t, 60)).filter(Boolean).slice(0, 20),
      deceased: !!s.deceased,
      dino_origin: dinoOrigin(s),
      is_neutered: truthy(s.is_neutered),
      notes: str(s.notes, 1000),
    };
  }
  if (type === 'chibi') {
    const name = str(s.chibi_name);
    const colors = str(s.colors, 120);
    const known = findChibi(name, colors);
    const whole = (v, min, max, fallback) => {
      const n = parseInt(String(v ?? '').replace(/[,\s]/g, ''), 10);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
    };
    return {
      chibi_name: known ? known.name : name,
      rarity: rarityName(s.rarity) || rarityName(known && known.rarity) || CHIBI_RARITIES[0],
      level: whole(s.level, 1, 6, 1),
      xp: whole(s.xp, 0, 10000000, null),
      quantity: whole(s.quantity, 1, 9999, 1),
      event_source: str(s.event_source, 60),
      colors,
      notes: str(s.notes, 1000),
    };
  }
  const category = pick(s.category, CATS, 'saddle');
  const stats = s.stats || {};
  return {
    item_name: str(s.item_name),
    category,
    quality_tier: pick(s.quality_tier, TIERS, 'Primitive'),
    stats: Object.fromEntries(BP_STATS[category].map((k) => [k, num(stats[k])])),
    ...blueprintCosts(s),
    clipped_tooltip: !!s.clipped_tooltip,
    gear_source: gearSource(s.gear_source),
    crafting_bonus: craftingBonus(s.crafting_bonus),
    crafted_by: str(s.crafted_by, 60),
    notes: str(s.notes, 1000),
  };
}

// Fields whose change means a scan was edited by hand.
export function statSignature(type, d) {
  if (type === 'chibi') return JSON.stringify([d.chibi_name.toLowerCase(), d.rarity, d.level, d.xp]);
  if (type === 'dino') return JSON.stringify([d.species.toLowerCase(), d.level, DSTATS.map((k) => d.final_stats[k]), DSTATS.map((k) => d.stat_points?.[k] ? [d.stat_points[k].wild, d.stat_points[k].mutated] : null)]);
  return JSON.stringify([d.item_name.toLowerCase(), d.category, d.quality_tier, BP_STATS[d.category].map((k) => d.stats[k])]);
}

export function parseData(row) {
  try { return JSON.parse(row.data_json) || {}; } catch { return {}; }
}

export function toItem(row) {
  return {
    ...cleanData(row.item_type, parseData(row)),
    ...provenance(row.verification, parseData(row)),
    id: row.id,
    type: row.item_type,
    owner_id: row.owner_id,
    owner_handle: row.owner_handle,
    tribe_id: row.tribe_id,
    tribe_name: row.tribe_name,
    visibility: row.visibility,
    server_mode: row.server_mode,
    cluster_name: row.cluster_name || null,
    server_name: row.server_name,
    map: row.map,
    show_server_publicly: !!row.show_server_publicly,
    verification: row.verification,
    env_changed: !!row.origin_mode && row.origin_mode !== row.server_mode,
    image_id: row.image_id,
    ...(row.image_sha256 ? { image_sha256: row.image_sha256 } : {}),
    source_image_url: row.image_id ? '/api/images/' + row.image_id : null,
    sample: !!row.is_sample,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// Public cards: server and cluster names only if the owner opted in; no internal tribe id.
export function toPublicItem(row) {
  const item = toItem(row);
  if (!item.show_server_publicly) {
    delete item.server_name;
    delete item.cluster_name;
  }
  delete item.tribe_id;
  delete item.notes;
  delete item.image_sha256;
  delete item.dino_id_1;
  delete item.dino_id_2;
  delete item.export_sha256;
  item.flag_count = row.flag_count || 0;
  item.flagged_by_me = !!row.flagged_by_me;
  return item;
}

// Proof photo hash, for duplicate detection.
export const shaColumn = (alias) => `(SELECT sha256 FROM images WHERE images.id = ${alias}.image_id) AS image_sha256`;

export const PUBLIC_SELECT = `SELECT i.*,
  ${shaColumn('i')},
  (SELECT COUNT(*) FROM flags f WHERE f.item_id = i.id AND f.status = 'open') AS flag_count,
  (SELECT COUNT(*) FROM flags f WHERE f.item_id = i.id AND f.reporter_id = ?1) AS flagged_by_me
  FROM items i WHERE i.visibility = 'public' AND (i.is_sample = 0 OR i.owner_id = ?1)`;

export const statsOf = (item) => (item.type === 'dino' ? item.final_stats : item.stats) || {};

export const isRankable = (item) =>
  item.type !== 'chibi' && OFFICIAL.includes(item.server_mode) && !item.env_changed && item.verification !== 'manual' && (!!item.image_id || (item.verification_sources || []).includes('dino_export'));
