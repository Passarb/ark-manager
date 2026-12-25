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

  // Is the scanned draft (d) probably the same thing as a saved item (i) of the same type?
  function sameItem(d, i) {
    if (d.type !== i.type) return false;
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
  // Verified beats edited, then the earliest upload, then id: the same winner on every stat tab.
  const precedence = (a, b) => trust(a) - trust(b) || String(a.created_at).localeCompare(String(b.created_at)) || String(a.id).localeCompare(String(b.id));

  // Tribes an entry belongs to: the item's tag, plus (server side) every tribe its owner is in.
  const tribesOf = (i) => [i.tribe_id, ...(i.owner_tribes || [])].filter(Boolean);

  // One entry per real creature / blueprint: same proof photo (anyone), or same stats within one owner or tribe.
  function dedupe(items) {
    const byProof = new Map(), byStats = new Map(), kept = [];
    for (const i of [...items].sort(precedence)) {
      if (i.sample) { kept.push(i); continue; }
      const proof = i.image_sha256 ? i.type + '|' + i.image_sha256 : '';
      const fp = fingerprint(i);
      let group = proof ? byProof.get(proof) : null;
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
      if (fp) { const list = byStats.get(fp) || []; if (!list.includes(group)) byStats.set(fp, [...list, group]); }
    }
    return kept;
  }

  globalThis.ArkDupes = { sameItem, fingerprint, dedupe, precedence };
})();
