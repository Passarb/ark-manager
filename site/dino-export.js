// ARK: Survival Ascended Steam PC "Export Dino" (DinoExports/*.ini) reader.
// Plain script on purpose: it sets globalThis.ArkDinoExport, so both <script> (browser) and import
// (Pages Functions, which re-reads the file before granting a verification checkmark) work. No AI.
(() => {
  const EMPTY_MESSAGE = 'This `.ini` export file is empty (a known ASA export bug) — try exporting the dino in-game again.';
  const INVALID_MESSAGE = 'This `.ini` file is not an ARK Dino Export (no dino class found). Export the dino in-game again and pick the file from ShooterGame\\Saved\\DinoExports.';
  const MAX_CHARS = 90000;

  // Positions inside [Max Character Status Values]: fixed, while the key names follow the game language.
  const STAT_ORDER = { hp: 0, stamina: 1, oxygen: 3, food: 4, weight: 7, melee: 8 };
  const STAT_NAMES = { hp: 'health', stamina: 'stamina', oxygen: 'oxygen', food: 'food', weight: 'weight', melee: 'melee damage' };

  // Blueprint class / name tag (lower case, without _Character_BP_C) to the in-game species name.
  const SPECIES = {
    argent: 'Argentavis', argentavis: 'Argentavis', ankylo: 'Ankylosaurus', therizino: 'Therizinosaurus', giga: 'Giganotosaurus',
    gigant: 'Giganotosaurus', carcha: 'Carcharodontosaurus', ptera: 'Pteranodon', quetz: 'Quetzalcoatlus', spino: 'Spinosaurus',
    stego: 'Stegosaurus', trike: 'Triceratops', raptor: 'Raptor', rex: 'Rex', para: 'Parasaur', doed: 'Doedicurus',
    doedic: 'Doedicurus', bronto: 'Brontosaurus', sauropod: 'Brontosaurus', allo: 'Allosaurus', carno: 'Carnotaurus', yuty: 'Yutyrannus',
    yutyrannus: 'Yutyrannus', sarco: 'Sarco', baryonyx: 'Baryonyx', mosa: 'Mosasaurus', plesia: 'Plesiosaur', tuso: 'Tusoteuthis',
    basilo: 'Basilosaurus', megalodon: 'Megalodon', dunkle: 'Dunkleosteus', ichthy: 'Ichthyosaurus', thylacoleo: 'Thylacoleo',
    dire_bear: 'Dire Bear', direbear: 'Dire Bear', direwolf: 'Direwolf', wolf: 'Direwolf', saber: 'Sabertooth', daeodon: 'Daeodon',
    equus: 'Equus', paracer: 'Paraceratherium', paracertherium: 'Paraceratherium', mammoth: 'Mammoth', gacha: 'Gacha', managarmr: 'Managarmr',
    griffin: 'Griffin', wyvern: 'Wyvern', rockdrake: 'Rock Drake', owl: 'Snow Owl', phoenix: 'Phoenix', reaper: 'Reaper',
    xenomorph: 'Reaper', megalania: 'Megalania', bary: 'Baryonyx', kentro: 'Kentrosaurus', pachyrhino: 'Pachyrhinosaurus',
    pachy: 'Pachycephalosaurus', procoptodon: 'Procoptodon', gallimimus: 'Gallimimus', galli: 'Gallimimus', dilo: 'Dilophosaur',
    compy: 'Compsognathus', terrorbird: 'Terror Bird', tapejara: 'Tapejara', pela: 'Pelagornis', ptero: 'Pteranodon',
    diplodocus: 'Diplodocus', chalico: 'Chalicotherium', beelzebufo: 'Beelzebufo', toad: 'Beelzebufo', castoroides: 'Castoroides',
    beaver: 'Castoroides', megatherium: 'Megatherium', ovis: 'Ovis', sheep: 'Ovis', microraptor: 'Microraptor', troodon: 'Troodon',
    maewing: 'Maewing', sinomacrops: 'Sinomacrops', shadowmane: 'Shadowmane', desmodus: 'Desmodus', gasbags: 'Gasbags',
    andrewsarchus: 'Andrewsarchus', carbonemys: 'Carbonemys', turtle: 'Carbonemys', achatina: 'Achatina', dodo: 'Dodo',
    lystro: 'Lystrosaurus', moschops: 'Moschops', iguanodon: 'Iguanodon', deinonychus: 'Deinonychus', gigantoraptor: 'Gigantoraptor',
  };

  const clean = (v, max = 80) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
  const words = (s) => s.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim().replace(/\b[a-z]/g, (c) => c.toUpperCase());

  function speciesName(dinoClass, nameTag) {
    const path = String(dinoClass || '').replace(/^\s*Blueprint/i, '').replace(/['"]/g, '').trim();
    let cls = path.split(/[./]/).filter(Boolean).pop() || '';
    cls = cls.replace(/_C$/i, '');
    const prefixes = [];
    if (/aberrant|_ab(_|$)|_aberration/i.test(cls)) prefixes.push('Aberrant');
    if (/^tek|_tek|^bionic|_bionic/i.test(cls)) prefixes.push('Tek');
    let prefix = '';
    if (/_rockwell|^r_|_r$/i.test(cls)) prefix = 'R-';
    else if (/^x_|_x$|_volcano_x|_ocean_x|_snow_x|_bog_x/i.test(cls)) prefix = 'X-';
    const base = cls
      .replace(/_Character(_|$)/i, '_').replace(/_BP(_|$)/gi, '_')
      .replace(/_(Aberrant|Aberration|Ab|Tek|Bionic|Rockwell|Ocean|Snow|Bog|Volcano|ASA|Base|R|X)(?=_|$)/gi, '')
      .replace(/^(R_|X_|Tek|Bionic)/i, '').replace(/^_+|_+$/g, '');
    const key = base.toLowerCase();
    const tag = String(nameTag || '').trim().toLowerCase();
    const name = SPECIES[key] || SPECIES[key.replace(/_/g, '')] || (base ? words(base) : SPECIES[tag] || words(String(nameTag || '')));
    if (!name) return '';
    return clean((prefixes.length ? prefixes.join(' ') + ' ' : '') + prefix + name);
  }

  // Accepts bytes (UTF-8 or UTF-16, which the game writes for non-Latin names) or a string.
  function decode(input) {
    if (typeof input === 'string') return input.replace(/^\uFEFF/, '');
    const b = new Uint8Array(input || []);
    let enc = 'utf-8';
    if (b[0] === 0xff && b[1] === 0xfe) enc = 'utf-16le';
    else if (b[0] === 0xfe && b[1] === 0xff) enc = 'utf-16be';
    else if (b.length > 3 && b[1] === 0 && b[3] === 0) enc = 'utf-16le';
    return new TextDecoder(enc).decode(b).replace(/^\uFEFF/, '');
  }

  // Ancestry can grow long and is not used, so it is left out of what gets uploaded.
  const compact = (text) => String(text).split(/\r?\n/).filter((l) => !/^\s*(Dino)?Ancestors(Male|Female)/i.test(l)).join('\n').slice(0, MAX_CHARS);

  const toNum = (v) => {
    let t = String(v ?? '').trim();
    if (/^-?\d+,\d+$/.test(t)) t = t.replace(',', '.');
    const n = Number(t);
    return t !== '' && Number.isFinite(n) ? n : null;
  };
  const round1 = (n) => Math.min(10000000, Math.max(0, Math.round(n * 10) / 10));

  function colorValue(v) {
    const t = String(v ?? '').trim();
    const m = /R\s*=\s*([\d.]+)\s*,\s*G\s*=\s*([\d.]+)\s*,\s*B\s*=\s*([\d.]+)/i.exec(t);
    if (m) return '#' + [m[1], m[2], m[3]].map((x) => Math.round(Math.min(1, Math.max(0, Number(x) || 0)) * 255).toString(16).padStart(2, '0')).join('');
    const n = toNum(t);
    return n === null ? null : Math.round(n);
  }

  function parse(input) {
    let text;
    try { text = decode(input); } catch { return { ok: false, error: 'invalid', message: INVALID_MESSAGE }; }
    if (!text.replace(/[\s\u0000]/g, '')) return { ok: false, error: 'empty', message: EMPTY_MESSAGE };

    const kv = new Map(), stats = [], statByName = new Map(), traits = [];
    let section = '';
    for (const raw of text.slice(0, 200000).split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith(';')) continue;
      const head = /^\[(.+)\]$/.exec(line);
      if (head) { section = head[1].toLowerCase(); continue; }
      const at = line.indexOf('=');
      if (section.includes('trait')) { traits.push(clean(at < 0 ? line : line.slice(at + 1), 60)); continue; }
      if (at < 0) continue;
      const key = line.slice(0, at).trim().toLowerCase(), value = line.slice(at + 1).trim();
      if (section.includes('max character status')) { stats.push(value); statByName.set(key, value); continue; }
      if (/^(dino)?traits?(\[\d+\])?$/.test(key)) { traits.push(...value.split(',').map((t) => clean(t.replace(/[()"]/g, ''), 60))); continue; }
      if (!kv.has(key)) kv.set(key, value);
    }
    const get = (k) => kv.get(k.toLowerCase());

    const species = speciesName(get('DinoClass'), get('DinoNameTag'));
    const level = toNum(get('CharacterLevel'));
    const final_stats = {};
    for (const [k, index] of Object.entries(STAT_ORDER)) {
      let v = toNum(statByName.get(STAT_NAMES[k]));
      if (v === null) v = toNum(stats[index]);
      if (v === null) v = toNum(get(STAT_NAMES[k]));
      // Melee is stored as the bonus over 100% (1.95 is shown in game as 295%).
      final_stats[k] = v === null ? 0 : round1(k === 'melee' ? (v + 1) * 100 : v);
    }
    if (!species || level === null || !Object.values(final_stats).some((v) => v > 0)) return { ok: false, error: 'invalid', message: INVALID_MESSAGE };

    const points = (name, i) => toNum(get(name + '[' + i + ']'));
    const stat_points = {};
    for (const [k, i] of Object.entries(STAT_ORDER)) {
      const wild = points('NumberOfLevelUpPointsApplied', i), mutated = points('NumberOfMutationsApplied', i), tamed = points('NumberOfLevelUpPointsAppliedTamed', i);
      if (wild || mutated || tamed) stat_points[k] = { wild: wild || 0, mutated: mutated || 0, ...(tamed ? { tamed } : {}) };
    }

    const colors = [0, 1, 2, 3, 4, 5].map((i) => colorValue(get('ColorSet[' + i + ']') ?? get('ColorSetIndices[' + i + ']') ?? get('ColorSetNames[' + i + ']')));
    const imprint = toNum(get('DinoImprintingQuality')) || 0;
    const id = (v) => { const t = String(v ?? '').trim(); return /^-?\d{1,20}$/.test(t) && t !== '0' ? t : ''; };
    // v20261225-32: origin & neutered. Bred when imprinted, mutated, or with recorded ancestors; cloned when flagged.
    const yes = (v) => /^(true|1|yes)$/i.test(String(v ?? '').trim());
    const hasAncestors = [...kv.entries()].some(([k, v]) => /^(dino)?ancestors(male|female)/.test(k) && /[A-Za-z0-9]/.test(String(v).replace(/[()",\s]/g, '')))
      || text.split(/\r?\n/).some((l) => /^\s*(Dino)?Ancestors(Male|Female)\s*(=|\[)/i.test(l) && /[A-Za-z]{3,}/.test(l.replace(/^[^\[(]*[\[(]?\d*[\])]?\s*=?/, '')));
    const mutM = Math.max(0, Math.round(toNum(get('RandomMutationsMale')) || 0)), mutF = Math.max(0, Math.round(toNum(get('RandomMutationsFemale')) || 0));
    const cloned = yes(get('bIsClone')) || yes(get('bCloned')) || yes(get('bIsCloned'));
    const dino_origin = cloned ? 'cloned' : (imprint > 0 || mutM > 0 || mutF > 0 || hasAncestors) ? 'bred' : 'tamed';
    const is_neutered = yes(get('bNeutered')) || yes(get('Neutered')) || yes(get('bIsNeutered'));
    const id1 = id(get('DinoID1')), id2 = id(get('DinoID2'));
    const data = {
      species,
      nickname: clean(get('TamedName')),
      level: Math.min(100000, Math.max(0, Math.round(level))),
      sex: /^true$/i.test(get('bIsFemale') || '') ? 'F' : 'M',
      imprint_pct: Math.min(100, round1(imprint * 100)),
      capture_source: 'dino_export',
      final_stats,
      stat_points: Object.keys(stat_points).length ? stat_points : null,
      traits: [...new Set(traits.filter(Boolean))].slice(0, 20),
      mutations_male: Math.max(0, Math.round(toNum(get('RandomMutationsMale')) || 0)),
      mutations_female: Math.max(0, Math.round(toNum(get('RandomMutationsFemale')) || 0)),
      color_regions: colors.some((c) => c !== null) ? colors : null,
      dino_origin,
      is_neutered,
      dino_id_1: id1 && id2 ? id1 : '',
      dino_id_2: id1 && id2 ? id2 : '',
    };
    return { ok: true, data };
  }

  globalThis.ArkDinoExport = { parse, decode, compact, speciesName, EMPTY_MESSAGE, INVALID_MESSAGE };
})();
