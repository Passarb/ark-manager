// Stacked verification: which proof sources back an item's current values.
// Stored inside items.data_json and only ever written by the server:
//   verification_sources  ['photo'], ['dino_export'] or both (more sources can be added later)
//   prior_sources         what backed an entry before a hand edit (shown on "Modified")
//   dino_id_1/2, export_sha256, color_regions, mutations_male/female   from the Steam Dino Export
import '../../site/dino-export.js';
import '../../site/dupes.js';
import { sha256Hex } from './_helpers.js';
import { cleanData, statSignature, sourcesOf, orderedSources as ordered, exportFields, DSTATS } from './_items.js';

// Re-reads the uploaded export on the server: the client never gets to claim a checkmark itself.
export async function readExport(text) {
  const parsed = globalThis.ArkDinoExport.parse(String(text || ''));
  if (!parsed.ok) return { error: parsed.message };
  const d = parsed.data;
  return {
    parsed: cleanData('dino', d),
    raw: d,
    fields: exportFields({ ...d, export_sha256: await sha256Hex(new TextEncoder().encode(String(text))) }),
  };
}

// Does the saved entry say exactly what the export file says?
export function matchesExport(exp, data) {
  const e = exp.parsed, text = (v) => String(v || '').toLowerCase();
  if (text(e.species) !== text(data.species) || e.level !== data.level || e.sex !== data.sex) return false;
  if (Math.abs(e.imprint_pct - data.imprint_pct) > 0.5) return false;
  if (!DSTATS.every((k) => Math.abs(e.final_stats[k] - data.final_stats[k]) <= 0.05 + 1e-9)) return false;
  return !e.stat_points || DSTATS.every((k) => !e.stat_points[k] || (data.stat_points?.[k]?.wild === e.stat_points[k].wild && data.stat_points?.[k]?.mutated === e.stat_points[k].mutated));
}

export const closeStats = (a, b) => globalThis.ArkDupes.closeStats(a, b);

// Works out the verification of a saved dino / blueprint / chibi after a write.
//   type, data    the cleaned values about to be stored (may be adjusted to keep exact export numbers)
//   before        cleaned values of the existing row, or null for a new item
//   beforeRow     { verification, data } of the existing row, or null
//   scan          cleaned AI scan of the attached / saved photo, or null
//   exp           readExport() result, or null
//   sameStats     true when the stats and environment are what they were
//   samePhoto     true when the proof photo is what it was
export function resolveVerification({ type, data, before, beforeRow, scan, exp, sameStats = false, samePhoto = false }) {
  const had = beforeRow ? sourcesOf(beforeRow.verification, beforeRow.data) : [];
  const out = { ...data };
  const sources = [];
  const dino = type === 'dino';
  // A screenshot of a creature already proven by its export: keep the exact export numbers, add the photo.
  if (dino && scan && had.includes('dino_export') && closeStats(before, scan) && closeStats(before, out)) {
    out.final_stats = before.final_stats;
    out.stat_points = before.stat_points;
    out.species = before.species;
    sources.push('photo', 'dino_export');
  }
  if (scan && !sources.includes('photo') && statSignature(type, scan) === statSignature(type, out)) sources.push('photo');
  if (exp && !sources.includes('dino_export') && matchesExport(exp, out)) sources.push('dino_export');
  if (sources.length && before && dino) {
    // Fresh proof: an older source carries over when it still describes the same numbers.
    for (const s of had) if (!sources.includes(s) && closeStats(before, out)) sources.push(s);
  }
  // Nothing changed means nothing lost: an export keeps backing the same numbers even if the photo is swapped.
  if (sameStats) for (const s of had) if (!sources.includes(s) && (s !== 'photo' || samePhoto)) sources.push(s);

  const list = ordered([...new Set(sources)]);
  const touched = !!(scan || exp || (beforeRow && beforeRow.verification !== 'manual'));
  const verification = list.length ? 'verified_scan' : touched ? 'edited_scan' : 'manual';
  const prior = list.length ? [] : ordered([...had, ...((beforeRow && beforeRow.data.prior_sources) || [])]);
  return { data: out, verification, verification_sources: list, ...(prior.length ? { prior_sources: prior } : {}) };
}
