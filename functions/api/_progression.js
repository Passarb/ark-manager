// Data-driven ASA survivor progression catalog. Wildcard adds maps and raises caps, so every
// level-cap number lives here (never in SQL or the UI); the front end reads it from GET /api/progression.

export const BASE_LEVEL_CAP = 105;
export const DIFFICULTIES = ['none', 'gamma', 'beta', 'alpha'];
export const DIFFICULTY_BONUS = { none: 0, gamma: 5, beta: 10, alpha: 15 };
export const CHIBI_MAX = 5;

// kind: 'ascension' bosses raise the cap by the highest difficulty beaten (difficulties do not stack).
// 'guardian' / 'arena' bosses are tracked and unlock Tekgrams but add no levels.
export const BOSSES = [
  { id: 'broodmother', name: 'Broodmother Lysrix', map: 'The Island', kind: 'guardian' },
  { id: 'megapithecus', name: 'Megapithecus', map: 'The Island', kind: 'guardian' },
  { id: 'dragon', name: 'Dragon', map: 'The Island', kind: 'guardian' },
  { id: 'overseer', name: 'Overseer', map: 'The Island', kind: 'ascension' },
  { id: 'manticore', name: 'Manticore', map: 'Scorched Earth', kind: 'ascension' },
  { id: 'rockwell', name: 'Rockwell', map: 'Aberration', kind: 'ascension' },
  { id: 'king_titan', name: 'King Titan', map: 'Extinction', kind: 'ascension' },
  { id: 'center_arena', name: 'The Center Arena (Megapithecus & Broodmother)', map: 'The Center', kind: 'arena' },
  { id: 'ragnarok_arena', name: 'Ragnarok Arena (Dragon & Manticore)', map: 'Ragnarok', kind: 'arena' },
  { id: 'valguero_arena', name: 'Valguero Arena (Dragon, Manticore & Megapithecus)', map: 'Valguero', kind: 'arena' },
];

export const EXPLORER_NOTE_SETS = [
  { id: 'base', name: 'Explorer Notes (all base notes)', bonus: 10 },
  { id: 'bobs_tall_tales', name: "Bob's Tall Tales notes", bonus: 5 },
  { id: 'tides_of_fortune', name: 'Tides of Fortune notes', bonus: 5 },
];

export const TEKGRAM_GROUPS = [
  { id: 'armor', name: 'Tek Armor' },
  { id: 'structures', name: 'Tek Structures' },
  { id: 'utility', name: 'Tek Utility, Saddles & Weapons' },
];

// unlocked_by: boss ids; beating any one of them on any difficulty unlocks the Tekgram.
const T = (id, name, group, unlocked_by) => ({ id, name, group, unlocked_by });
export const TEKGRAMS = [
  T('tek_helmet', 'Tek Helmet', 'armor', ['megapithecus', 'center_arena', 'valguero_arena']),
  T('tek_chestpiece', 'Tek Chestpiece', 'armor', ['broodmother', 'center_arena']),
  T('tek_gauntlets', 'Tek Gauntlets', 'armor', ['dragon', 'ragnarok_arena', 'valguero_arena']),
  T('tek_leggings', 'Tek Leggings', 'armor', ['megapithecus', 'center_arena', 'valguero_arena']),
  T('tek_boots', 'Tek Boots', 'armor', ['broodmother', 'center_arena']),
  T('tek_shield', 'Tek Shield', 'armor', ['manticore']),
  T('tek_replicator', 'Tek Replicator', 'structures', ['overseer', 'manticore', 'rockwell', 'center_arena', 'ragnarok_arena', 'valguero_arena']),
  T('tek_foundation', 'Tek Foundation', 'structures', ['broodmother', 'center_arena']),
  T('tek_wall', 'Tek Wall', 'structures', ['broodmother', 'center_arena']),
  T('tek_ceiling', 'Tek Ceiling', 'structures', ['megapithecus', 'center_arena', 'valguero_arena']),
  T('tek_doorframe', 'Tek Doorframe', 'structures', ['broodmother', 'center_arena']),
  T('tek_door', 'Tek Door', 'structures', ['dragon', 'ragnarok_arena', 'valguero_arena']),
  T('tek_ramp', 'Tek Ramp', 'structures', ['megapithecus', 'center_arena', 'valguero_arena']),
  T('tek_pillar', 'Tek Pillar', 'structures', ['broodmother', 'center_arena']),
  T('tek_staircase', 'Tek Staircase', 'structures', ['dragon', 'ragnarok_arena', 'valguero_arena']),
  T('tek_fence_foundation', 'Tek Fence Foundation', 'structures', ['manticore']),
  T('tek_window', 'Tek Window', 'structures', ['rockwell']),
  T('tek_windowframe', 'Tek Windowframe', 'structures', ['rockwell']),
  T('tek_hatchframe', 'Tek Hatchframe', 'structures', ['dragon', 'ragnarok_arena', 'valguero_arena']),
  T('tek_trapdoor', 'Tek Trapdoor', 'structures', ['megapithecus', 'center_arena', 'valguero_arena']),
  T('tek_ladder', 'Tek Ladder', 'structures', ['king_titan']),
  T('tek_generator', 'Tek Generator', 'utility', ['broodmother', 'center_arena']),
  T('tek_teleporter', 'Tek Teleporter', 'utility', ['dragon', 'ragnarok_arena', 'valguero_arena']),
  T('tek_forcefield', 'Tek Forcefield', 'utility', ['overseer']),
  T('tek_trough', 'Tek Trough', 'utility', ['overseer']),
  T('tek_dedicated_storage', 'Tek Dedicated Storage', 'utility', ['rockwell']),
  T('cryofridge', 'Cryofridge', 'utility', ['king_titan']),
  T('cloning_chamber', 'Cloning Chamber', 'utility', ['king_titan']),
  T('tek_transmitter', 'Tek Transmitter', 'utility', ['overseer', 'manticore', 'rockwell']),
  T('tek_rifle', 'Tek Rifle', 'utility', ['overseer', 'manticore', 'rockwell']),
  T('tek_grenade', 'Tek Grenade', 'utility', ['broodmother', 'center_arena']),
  T('tek_sword', 'Tek Sword', 'utility', ['king_titan']),
  T('tek_railgun', 'Tek Railgun', 'utility', ['king_titan']),
  T('tek_rex_saddle', 'Tek Rex Saddle', 'utility', ['overseer']),
  T('tek_megalodon_saddle', 'Tek Megalodon Saddle', 'utility', ['overseer']),
  T('tek_mosasaur_saddle', 'Tek Mosasaur Saddle', 'utility', ['overseer']),
  T('tek_tapajara_saddle', 'Tek Tapejara Saddle', 'utility', ['manticore']),
  T('tek_rock_drake_saddle', 'Tek Rock Drake Saddle', 'utility', ['rockwell']),
  T('hover_skiff', 'Hover Skiff', 'utility', ['king_titan']),
  T('tek_hover_sail', 'Tek Hover Sail', 'utility', ['rockwell']),
];

export const CHARACTER_ROLES = ['Main', 'Crafter', 'Boss Runner', 'Breeder', 'Builder', 'Farmer', 'Alt'];

export const catalog = () => ({
  base_level_cap: BASE_LEVEL_CAP,
  difficulties: DIFFICULTIES,
  difficulty_bonus: DIFFICULTY_BONUS,
  chibi_max: CHIBI_MAX,
  bosses: BOSSES,
  explorer_note_sets: EXPLORER_NOTE_SETS,
  tekgram_groups: TEKGRAM_GROUPS,
  tekgrams: TEKGRAMS,
  roles: CHARACTER_ROLES,
});

const BOSS_IDS = new Set(BOSSES.map((b) => b.id));
const NOTE_IDS = new Set(EXPLORER_NOTE_SETS.map((n) => n.id));
const TEK_IDS = new Set(TEKGRAMS.map((t) => t.id));

export function cleanBosses(v) {
  const out = {};
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    for (const [k, d] of Object.entries(v)) {
      const diff = String(d || '').toLowerCase();
      if (BOSS_IDS.has(k) && DIFFICULTIES.includes(diff) && diff !== 'none') out[k] = diff;
    }
  }
  return out;
}
export function cleanNotes(v) {
  const out = {};
  if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k, on] of Object.entries(v)) if (NOTE_IDS.has(k) && on === true) out[k] = true;
  return out;
}
export function cleanTekgrams(v) {
  return [...new Set((Array.isArray(v) ? v : []).map(String).filter((id) => TEK_IDS.has(id)))];
}
export const cleanChibi = (v) => Math.max(0, Math.min(CHIBI_MAX, Math.round(Number(v) || 0)));

// Tekgrams unlocked by the bosses beaten so far.
export function tekgramsFromBosses(bosses) {
  const beaten = new Set(Object.keys(bosses || {}).filter((id) => bosses[id] && bosses[id] !== 'none'));
  return TEKGRAMS.filter((t) => t.unlocked_by.some((b) => beaten.has(b))).map((t) => t.id);
}

export function levelCap(c) {
  const bosses = c.bosses || {};
  const breakdown = [{ id: 'base', label: 'Base level cap', bonus: BASE_LEVEL_CAP }];
  for (const b of BOSSES) {
    if (b.kind !== 'ascension') continue;
    const d = bosses[b.id];
    if (d && DIFFICULTY_BONUS[d]) breakdown.push({ id: 'boss:' + b.id, label: b.name + ' (' + d[0].toUpperCase() + d.slice(1) + ')', bonus: DIFFICULTY_BONUS[d] });
  }
  const chibi = cleanChibi(c.chibi_bonus);
  if (chibi) breakdown.push({ id: 'chibi', label: 'Chibi levels', bonus: chibi });
  const notes = c.explorer_notes || {};
  for (const n of EXPLORER_NOTE_SETS) if (notes[n.id]) breakdown.push({ id: 'notes:' + n.id, label: n.name, bonus: n.bonus });
  return { max_level_cap: breakdown.reduce((s, x) => s + x.bonus, 0), cap_breakdown: breakdown };
}
