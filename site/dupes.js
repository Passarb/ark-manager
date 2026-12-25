// Duplicate rules shared by the Scan tab (browser) and the Leaderboard / Showcase (Pages Functions).
// Plain script on purpose: it sets globalThis.ArkDupes, so both <script> and import work.
(() => {
  const DINO_STATS = ['hp', 'stamina', 'oxygen', 'food', 'weight', 'melee'];
  const BP_STATS = ['armor', 'damage', 'durability', 'hypo_insulation', 'hyper_insulation'];
  const TOLERANCE = 0.05 + 1e-9;

  const text = (v) => String(v ?? '').trim().toLowerCase();
  const num = (v) => { const n = Number(String(v ?? '').replace(/[,%\s]/g, '')); return Number.isFinite(n) ? n : 0; };
  const hasStats = (keys, s) => keys.some((k) => num((s || {})[k]) > 0);
  const sameStats = (keys, a, b) => keys.every((k) => Math.abs(num((a || {})[k]) - num((b || {})[k])) <= TOLERANCE);
  // '' means "not recorded", which never conflicts with anything.
  const points = (d) => DINO_STATS.map((k) => { const p = d.stat_points && d.stat_points[k]; return p && (num(p.wild) || num(p.mutated)) ? k + ':' + num(p.wild) + '/' + num(p.mutated) : ''; }).filter(Boolean).join(',');
  const colors = (d) => (d.color_regions ? JSON.stringify(d.color_regions).toLowerCase() : '');
  const compatible = (a, b) => !a || !b || a === b;

  // ARK's own unique creature id from a Steam Dino Export; '' when unknown.
  const dinoKey = (i) => (i && i.type === 'dino' && i.dino_id_1 && i.dino_id_2 ? String(i.dino_id_1) + ':' + String(i.dino_id_2) : '');
  const fromExport = (i) => i.capture_source === 'dino_export' || (i.verification_sources || []).includes('dino_export');
  // "R-Rex" or "Aberrant Rex" from an export still matches a "Rex" read off a screenshot.
  const baseSpecies = (v) => text(v).replace(/^((aberrant|tek) )+/, '').replace(/^[rx]-/, '');
  // Export values are exact while a screenshot shows rounded ones and can miss a row, so compare loosely:
  // same creature, same level, and at least three stats that both sides read agree (within 1 or 0.2%).
  function closeStats(a, b) {
    if (!a || !b || baseSpecies(a.species) !== baseSpecies(b.species) || num(a.level) !== num(b.level)) return false;
    const both = DINO_STATS.filter((k) => num((a.final_stats || {})[k]) > 0 && num((b.final_stats || {})[k]) > 0);
    return both.length >= 3 && both.every((k) => { const x = num(a.final_stats[k]), y = num(b.final_stats[k]); return Math.abs(x - y) <= Math.max(1, x * 0.002) + 1e-9; });
  }

  // Is the scanned draft (d) probably the same thing as a saved item (i) of the same type?
  function sameItem(d, i) {
    if (d.type !== i.type) return false;
    if (dinoKey(d) && dinoKey(d) === dinoKey(i)) return true;
    if (d.type === 'dino' && fromExport(d) !== fromExport(i) && d.sex === i.sex && closeStats(d, i)) return true;
    if (d.type === 'chibi') return !!text(d.chibi_name) && text(d.chibi_name) === text(i.chibi_name);
    if (d.type === 'blueprint') {
      return !!text(d.item_name) && text(d.item_name) === text(i.item_name) && d.quality_tier === i.quality_tier &&
        hasStats(BP_STATS, d.stats) && sameStats(BP_STATS, d.stats, i.stats);
    }
    if (d.type !== 'dino' || !text(d.species) || text(d.species) !== text(i.species) || !compatible(colors(d), colors(i))) return false;
    const both = hasStats(DINO_STATS, d.final_stats) && hasStats(DINO_STATS, i.final_stats);
    const finals = both && sameStats(DINO_STATS, d.final_stats, i.final_stats);
    if (finals && text(d.nickname) && text(d.nickname) === text(i.nickname)) return true;
    if (num(d.level) !== num(i.level) || d.sex !== i.sex) return false;
    const a = points(d), b = points(i);
    return (finals && compatible(a, b)) || (!both && !!a && a === b);
  }

  // Stat fingerprint used by the leaderboard; '' when there are no stats to compare.
  function fingerprint(i) {
    const fixed = (keys, s) => keys.map((k) => num((s || {})[k]).toFixed(1)).join('/');
    if (i.type === 'dino') return hasStats(DINO_STATS, i.final_stats) ? ['dino', text(i.species), i.sex, fixed(DINO_STATS, i.final_stats)].join('|') : '';
    if (i.type === 'blueprint') return hasStats(BP_STATS, i.stats) ? ['bp', text(i.item_name), i.quality_tier, fixed(BP_STATS, i.stats)].join('|') : '';
    return '';
  }

  const trust = (i) => (i.verification === 'verified_scan' ? 0 : i.verification === 'edited_scan' ? 1 : 2);
  const proofs = (i) => (i.verification_sources || []).length;
  // Verified beats edited, then more proof sources, then the earliest upload, then id: the same winner on every stat tab.
  const precedence = (a, b) => trust(a) - trust(b) || proofs(b) - proofs(a) || String(a.created_at).localeCompare(String(b.created_at)) || String(a.id).localeCompare(String(b.id));

  // Tribes an entry belongs to: the item's tag, plus (server side) every tribe its owner is in.
  const tribesOf = (i) => [i.tribe_id, ...(i.owner_tribes || [])].filter(Boolean);

  // One entry per real creature / blueprint: same proof photo or Dino ID (anyone), or same stats within one owner or tribe.
  function dedupe(items) {
    const byProof = new Map(), byStats = new Map(), byDino = new Map(), kept = [];
    for (const i of [...items].sort(precedence)) {
      if (i.sample) { kept.push(i); continue; }
      const proof = i.image_sha256 ? i.type + '|' + i.image_sha256 : '';
      const fp = fingerprint(i);
      const dino = dinoKey(i);
      let group = (dino && byDino.get(dino)) || (proof ? byProof.get(proof) : null);
      if (!group && fp) {
        group = (byStats.get(fp) || []).find((g) => (g.owners.has(i.owner_id) || tribesOf(i).some((t) => g.tribes.has(t))) &&
          compatible(g.points, points(i)) && compatible(g.colors, colors(i)));
      }
      if (!group) { group = { owners: new Set(), tribes: new Set(), points: '', colors: '' }; kept.push(i); }
      group.owners.add(i.owner_id);
      for (const t of tribesOf(i)) group.tribes.add(t);
      group.points = group.points || points(i);
      group.colors = group.colors || colors(i);
      if (proof) byProof.set(proof, group);
      if (dino) byDino.set(dino, group);
      if (fp) { const list = byStats.get(fp) || []; if (!list.includes(group)) byStats.set(fp, [...list, group]); }
    }
    return kept;
  }

  globalThis.ArkDupes = { sameItem, fingerprint, dedupe, precedence, dinoKey, closeStats };
})();
