// Data-driven ASA survivor progression catalog. Wildcard adds maps and raises caps, so every
// level-cap number lives here (never in SQL or the UI); the front end reads it from GET /api/progression.

export const BASE_LEVEL_CAP = 105;
export const DIFFICULTIES = ['none', 'gamma', 'beta', 'alpha'];
export const DIFF_RANK = { none: 0, gamma: 1, beta: 2, alpha: 3 };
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
  { id: 'lost_king', name: 'Lost King', map: 'Lost Colony', kind: 'ascension' },
  { id: 'master_controller', name: 'Corrupted Master Controller', map: 'Genesis: Part 1', kind: 'ascension' },
  { id: 'astraeos_kraken', name: 'Kraken (Both)', map: 'Astraeos', kind: 'ascension' },
  { id: 'drathorak', name: 'Drathorak', map: 'Dragontopia', kind: 'ascension' },
  { id: 'center_arena', name: 'The Center Arena (Megapithecus & Broodmother)', map: 'The Center', kind: 'arena' },
  { id: 'ragnarok_arena', name: 'Nunatak', map: 'Ragnarok', kind: 'arena' },
  { id: 'valguero_arena', name: 'Grendel', map: 'Valguero', kind: 'arena' },
];

export const EXPLORER_NOTE_SETS = [
  { id: 'base', name: 'Explorer Notes (The Island & Scorched Earth)', bonus: 10 },
  { id: 'btt_scorched_earth', name: "Bob's Tall Tales (Scorched Earth)", bonus: 5 },
  { id: 'btt_aberration', name: "Bob's Tall Tales (Aberration)", bonus: 5 },
  { id: 'btt_extinction', name: "Bob's Tall Tales (Extinction)", bonus: 5 },
  { id: 'tides_of_fortune', name: 'Tides of Fortune (Genesis: Part 1)', bonus: 5 },
];

export const TEKGRAM_GROUPS = [
  { id: 'armor', name: 'Tek Armor' },
  { id: 'structures', name: 'Tek Structures' },
  { id: 'utility', name: 'Tek Utility, Saddles & Weapons' },
];

// unlocked_by: [bossId, minDifficulty] pairs (harder difficulties grant lower-tier unlocks).
const T = (id, name, group, unlocked_by) => ({ id, name, group, unlocked_by });
export const TEKGRAMS = [
  // Armor
  T('tek_helmet', 'Tek Helmet', 'armor', [['broodmother', 'alpha'], ['center_arena', 'alpha'], ['lost_king', 'beta']]),
  T('tek_chestpiece', 'Tek Chestpiece', 'armor', [['dragon', 'alpha'], ['ragnarok_arena', 'alpha'], ['valguero_arena', 'alpha'], ['rockwell', 'beta'], ['master_controller', 'alpha'], ['lost_king', 'beta']]),
  T('tek_gauntlets', 'Tek Gauntlets', 'armor', [['megapithecus', 'gamma'], ['center_arena', 'gamma'], ['manticore', 'gamma'], ['ragnarok_arena', 'gamma'], ['valguero_arena', 'gamma'], ['lost_king', 'beta']]),
  T('tek_leggings', 'Tek Leggings', 'armor', [['dragon', 'gamma'], ['manticore', 'gamma'], ['ragnarok_arena', 'gamma'], ['valguero_arena', 'gamma'], ['rockwell', 'gamma'], ['master_controller', 'beta'], ['lost_king', 'beta']]),
  T('tek_boots', 'Tek Boots', 'armor', [['broodmother', 'beta'], ['center_arena', 'beta'], ['rockwell', 'beta'], ['lost_king', 'beta']]),
  T('tek_shield', 'Tek Shield', 'armor', [['manticore', 'beta'], ['ragnarok_arena', 'alpha'], ['lost_king', 'alpha']]),
  // Structures
  T('tek_replicator', 'Tek Replicator', 'structures', [['broodmother', 'gamma'], ['megapithecus', 'gamma'], ['dragon', 'gamma'], ['center_arena', 'gamma'], ['manticore', 'gamma'], ['ragnarok_arena', 'gamma'], ['valguero_arena', 'gamma'], ['rockwell', 'gamma'], ['master_controller', 'gamma'], ['lost_king', 'beta']]),
  T('tek_foundation', 'Tek Foundation', 'structures', [['broodmother', 'gamma'], ['center_arena', 'gamma']]),
  T('tek_wall', 'Tek Wall', 'structures', [['broodmother', 'beta'], ['center_arena', 'beta'], ['valguero_arena', 'gamma']]),
  T('tek_ceiling', 'Tek Ceiling', 'structures', [['broodmother', 'beta'], ['center_arena', 'beta'], ['valguero_arena', 'gamma']]),
  T('tek_doorframe', 'Tek Doorframe', 'structures', [['megapithecus', 'beta'], ['center_arena', 'beta'], ['valguero_arena', 'gamma']]),
  T('tek_door', 'Tek Door', 'structures', [['megapithecus', 'beta'], ['center_arena', 'beta'], ['ragnarok_arena', 'beta'], ['valguero_arena', 'gamma']]),
  T('tek_ramp', 'Tek Ramp', 'structures', [['broodmother', 'beta'], ['center_arena', 'beta'], ['ragnarok_arena', 'alpha']]),
  T('tek_pillar', 'Tek Pillar', 'structures', [['broodmother', 'beta'], ['center_arena', 'beta']]),
  T('tek_staircase', 'Tek Staircase', 'structures', [['broodmother', 'beta'], ['center_arena', 'beta']]),
  T('tek_fence_foundation', 'Tek Fence Foundation', 'structures', [['broodmother', 'beta'], ['center_arena', 'beta'], ['ragnarok_arena', 'beta']]),
  T('tek_window', 'Tek Window', 'structures', [['megapithecus', 'gamma'], ['center_arena', 'gamma'], ['valguero_arena', 'gamma']]),
  T('tek_windowframe', 'Tek Windowframe', 'structures', [['megapithecus', 'gamma'], ['center_arena', 'gamma'], ['valguero_arena', 'gamma']]),
  T('tek_hatchframe', 'Tek Hatchframe', 'structures', [['megapithecus', 'gamma'], ['center_arena', 'gamma'], ['valguero_arena', 'gamma']]),
  T('tek_trapdoor', 'Tek Trapdoor', 'structures', [['megapithecus', 'gamma'], ['center_arena', 'gamma'], ['valguero_arena', 'gamma']]),
  T('tek_ladder', 'Tek Ladder', 'structures', [['broodmother', 'beta'], ['center_arena', 'beta']]),
  // Utility, Saddles & Weapons
  T('tek_binoculars', 'Tek Binoculars', 'utility', [['overseer', 'alpha']]),
  T('tek_generator', 'Tek Generator', 'utility', [['megapithecus', 'beta'], ['center_arena', 'beta'], ['manticore', 'gamma'], ['ragnarok_arena', 'gamma'], ['valguero_arena', 'gamma'], ['rockwell', 'gamma'], ['lost_king', 'beta']]),
  T('tek_teleporter', 'Tek Teleporter', 'utility', [['dragon', 'alpha'], ['manticore', 'alpha'], ['ragnarok_arena', 'alpha'], ['valguero_arena', 'alpha'], ['rockwell', 'alpha'], ['lost_king', 'beta']]),
  T('tek_forcefield', 'Tek Forcefield', 'utility', [['dragon', 'beta'], ['manticore', 'alpha'], ['ragnarok_arena', 'beta'], ['valguero_arena', 'beta'], ['rockwell', 'alpha'], ['lost_king', 'alpha']]),
  T('tek_trough', 'Tek Trough', 'utility', [['megapithecus', 'beta'], ['center_arena', 'beta'], ['manticore', 'gamma'], ['ragnarok_arena', 'gamma'], ['valguero_arena', 'gamma'], ['rockwell', 'gamma'], ['lost_king', 'beta']]),
  T('tek_dedicated_storage', 'Tek Dedicated Storage', 'utility', [['dragon', 'beta'], ['manticore', 'beta'], ['ragnarok_arena', 'beta'], ['rockwell', 'beta'], ['master_controller', 'gamma'], ['lost_king', 'beta']]),
  T('cloning_chamber', 'Cloning Chamber', 'utility', [['dragon', 'alpha'], ['manticore', 'alpha'], ['ragnarok_arena', 'alpha'], ['rockwell', 'alpha'], ['valguero_arena', 'alpha']]),
  T('tek_transmitter', 'Tek Transmitter', 'utility', [['dragon', 'beta'], ['ragnarok_arena', 'beta'], ['valguero_arena', 'beta']]),
  T('tek_rifle', 'Tek Rifle', 'utility', [['megapithecus', 'beta'], ['center_arena', 'beta'], ['manticore', 'beta'], ['ragnarok_arena', 'beta'], ['rockwell', 'beta'], ['valguero_arena', 'beta']]),
  T('tek_grenade', 'Tek Grenade', 'utility', [['megapithecus', 'alpha'], ['center_arena', 'alpha'], ['manticore', 'alpha'], ['ragnarok_arena', 'alpha'], ['valguero_arena', 'alpha']]),
  T('tek_sword', 'Tek Sword', 'utility', [['ragnarok_arena', 'beta']]),
  T('tek_railgun', 'Tek Railgun', 'utility', [['rockwell', 'alpha']]),
  T('tek_rex_saddle', 'Tek Rex Saddle', 'utility', [['megapithecus', 'alpha'], ['ragnarok_arena', 'gamma'], ['valguero_arena', 'gamma']]),
  T('tek_megalodon_saddle', 'Tek Megalodon Saddle', 'utility', [['dragon', 'gamma'], ['ragnarok_arena', 'gamma'], ['valguero_arena', 'gamma']]),
  T('tek_mosasaur_saddle', 'Tek Mosasaur Saddle', 'utility', [['broodmother', 'alpha'], ['center_arena', 'alpha']]),
  T('tek_tapejara_saddle', 'Tek Tapejara Saddle', 'utility', [['dragon', 'gamma'], ['manticore', 'beta'], ['ragnarok_arena', 'gamma'], ['valguero_arena', 'gamma']]),
  T('tek_rock_drake_saddle', 'Tek Rock Drake Saddle', 'utility', [['rockwell', 'beta']]),
  T('hover_skiff', 'Hover Skiff', 'utility', [['master_controller', 'gamma']]),
];

export const CHARACTER_ROLES = ['Main', 'Crafter', 'Boss Runner', 'Breeder', 'Builder', 'Farmer', 'Alt'];

export const catalog = () => ({
  base_level_cap: BASE_LEVEL_CAP,
  difficulties: DIFFICULTIES,
  diff_rank: DIFF_RANK,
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
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    for (const [k, on] of Object.entries(v)) if (NOTE_IDS.has(k) && on === true) out[k] = true;
    if (v.bobs_tall_tales === true && !out.btt_scorched_earth && !out.btt_aberration && !out.btt_extinction) {
      out.btt_scorched_earth = true;
    }
  }
  return out;
}
export function cleanTekgrams(v) {
  const mapped = (Array.isArray(v) ? v : []).map((x) => (x === 'tek_tapajara_saddle' ? 'tek_tapejara_saddle' : String(x)));
  return [...new Set(mapped.filter((id) => TEK_IDS.has(id)))];
}
export const cleanChibi = (v) => Math.max(0, Math.min(CHIBI_MAX, Math.round(Number(v) || 0)));

// Tekgrams unlocked by the bosses beaten so far (difficulty-tiered: Alpha unlocks Beta & Gamma too).
export function tekgramsFromBosses(bosses) {
  const b = bosses || {};
  return TEKGRAMS.filter((t) =>
    t.unlocked_by.some((rule) => {
      const [id, minDiff] = Array.isArray(rule) ? rule : [rule, 'gamma'];
      return (DIFF_RANK[b[id]] || 0) >= (DIFF_RANK[minDiff] || 1);
    })
  ).map((t) => t.id);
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
