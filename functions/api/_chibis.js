// ASA Chibi-Pet catalog (source of truth: chibis-catalog.json at the repo root) and name matching.
import catalog from '../../chibis-catalog.json';

export const CHIBI_RARITIES = ['Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary'];
export const CHIBIS = catalog.chibis;
export const CHIBI_XP = catalog.xp_thresholds;

// Ignores "Chibi", "Pet", punctuation and case so "Rex Chibi-Pet" matches "Chibi-Rex".
const key = (name) => String(name || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && w !== 'chibi' && w !== 'pet').join('');
const byKey = new Map(CHIBIS.map((c) => [key(c.name), c]));
export const chibiIds = new Set(CHIBIS.map((c) => c.id));

// Festive pets come in Green and Red entries; the colours field can pick the variant.
export function findChibi(name, colors) {
  const k = key(name);
  if (!k) return null;
  if (byKey.has(k)) return byKey.get(k);
  const colour = /\b(green|red)\b/i.exec(String(colors || ''));
  return (colour && byKey.get(k + colour[1].toLowerCase())) || null;
}
export const rarityName = (v) => CHIBI_RARITIES.find((r) => r.toLowerCase() === String(v || '').toLowerCase().replace(/_/g, ' ').trim()) || '';
