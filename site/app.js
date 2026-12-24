/* Ark Manager — interactive test mockup (vanilla JS, localStorage, simulated AI scan) */
(() => {
'use strict';

const STORE_KEY = 'ark-manager:v1';
const LEGACY_OWNER_ID = 'usr_brian_passarb';
const ME = { owner_id: LEGACY_OWNER_ID, owner_handle: '@Passarb', name: 'Brian', username: 'Passarb', role: 'Owner', tribe_name: 'Ironfang', avatarUrl: null, discord_id: null };

/* ---------------- Discord auth ---------------- */
let authUser = null;
const AUTH_ERRORS = {
  not_allowed: "This Discord account isn't on the beta allowlist. Public sign-ups are currently closed.",
  cancelled: 'Discord sign-in was cancelled. Nothing was changed — you can try again.',
  oauth_failed: 'Discord sign-in could not be completed. Please try again.',
};
function avatarHtml() {
  if (ME.avatarUrl) return `<img class="avatar" src="${esc(ME.avatarUrl)}" alt="" referrerpolicy="no-referrer">`;
  return `<span class="avatar">${esc((ME.name || '?').charAt(0).toUpperCase())}</span>`;
}
function adoptUser(user) {
  authUser = user;
  const prevId = ME.owner_id;
  ME.discord_id = String(user.id);
  ME.owner_id = 'discord:' + user.id;
  ME.owner_handle = '@' + user.username;
  ME.username = user.username;
  ME.name = user.displayName || user.username;
  ME.avatarUrl = user.avatarUrl || null;
  ME.role = user.role === 'owner' ? 'Owner' : (user.role || 'Member');
  // Re-key the owner's existing local records (legacy sample owner id) to the Discord account.
  const legacy = new Set([LEGACY_OWNER_ID, prevId]);
  let changed = false;
  const rekey = (i) => { if (i && legacy.has(i.owner_id) && i.owner_id !== ME.owner_id) { i.owner_id = ME.owner_id; i.owner_handle = ME.owner_handle; changed = true; } };
  (state.items || []).forEach(rekey);
  (state.leaderboard || []).forEach(rekey);
  ((state.tribe && state.tribe.members) || []).forEach(m => { if (m.role === 'Owner' && legacy.has(m.owner_id)) { m.owner_id = ME.owner_id; m.handle = ME.owner_handle; m.name = ME.name; changed = true; } });
  if (state.ui && state.ui.locked) { state.ui.locked = false; changed = true; }
  if (changed) saveState();
}
function setChromeVisible(on) { document.body.classList.toggle('signed-out', !on); }
function hideLoading() {
  document.body.classList.remove('auth-pending');
  const l = $('#auth-loading'); if (l) l.remove();
}
const DISCORD_ICON = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M19.3 5.3A17.4 17.4 0 0 0 15 4l-.2.4a12 12 0 0 1 3.8 1.9 13.2 13.2 0 0 0-11.2 0A12 12 0 0 1 11.2 4.4L11 4a17.4 17.4 0 0 0-4.3 1.3C4 9.3 3.3 13.2 3.6 17a17.5 17.5 0 0 0 5.3 2.7l.6-1a11 11 0 0 1-1.8-.9l.4-.3a12.4 12.4 0 0 0 10.6 0l.4.3a11 11 0 0 1-1.8.9l.6 1a17.4 17.4 0 0 0 5.3-2.7c.4-4.4-.6-8.3-3-11.7ZM9.5 14.7c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Zm5 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Z"/></svg>`;
function signInBrand() {
  return `<div class="signin-mark" aria-hidden="true"><span class="brand-mark"></span></div>
      <div class="signin-title">ARK <em>MANAGER</em></div>
      <div class="signin-sub">ASA Dino &amp; Blueprint Tracker</div>`;
}
function renderPendingCard(u) {
  const name = u.displayName || u.username || 'Discord user';
  const avatar = u.avatarUrl
    ? `<img class="avatar pending-avatar" src="${esc(u.avatarUrl)}" alt="" referrerpolicy="no-referrer">`
    : `<span class="avatar pending-avatar">${esc(String(name).charAt(0).toUpperCase())}</span>`;
  return `<div class="signin-screen">
    <div class="signin-card pending-card panel">
      ${signInBrand()}
      <span class="pill locked signin-badge">⏳ Private Beta · Access Pending</span>
      <div class="pending-user">${avatar}<div class="pending-names"><b>${esc(name)}</b><span class="muted">@${esc(u.username || '')}</span></div></div>
      <div class="pending-id-label small muted">Your Discord User ID</div>
      <div class="pending-id">
        <code id="pending-id-value">${esc(u.id)}</code>
        <button class="btn sm" type="button" data-action="copy-pending-id" data-id-value="${esc(u.id)}">📋 Copy ID</button>
      </div>
      <p class="small pending-help">Send this ID to Brian to be added to the Ark Manager beta allowlist.</p>
      <div class="pending-actions">
        <a class="btn discord block" href="/api/auth/login">${DISCORD_ICON}<span>Try Signing In Again</span></a>
        <button class="btn block ghost" type="button" data-action="switch-account">Switch Account</button>
      </div>
    </div>
  </div>`;
}
function showPending(u) {
  authUser = null;
  closeModal();
  setChromeVisible(false);
  $('#app').innerHTML = renderPendingCard(u);
  hideLoading();
}
async function copyPendingId(btn) {
  const value = btn.dataset.idValue || '';
  let ok = false;
  try { await navigator.clipboard.writeText(value); ok = true; }
  catch {
    const ta = document.createElement('textarea'); ta.value = value; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, value.length);
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
  }
  if (!ok) {
    const code = $('#pending-id-value');
    if (code) { const range = document.createRange(); range.selectNodeContents(code); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range); }
    btn.textContent = 'Press Ctrl+C';
  } else {
    btn.textContent = '✓ Copied!'; btn.classList.add('copied');
  }
  clearTimeout(btn._t); btn._t = setTimeout(() => { btn.textContent = '📋 Copy ID'; btn.classList.remove('copied'); }, 2000);
}
async function switchAccount() {
  try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin', cache: 'no-store' }); } catch {}
  showSignIn(null);
}
function renderSignInGate(errKey) {
  const msg = errKey ? (AUTH_ERRORS[errKey] || AUTH_ERRORS.oauth_failed) : '';
  return `<div class="signin-screen">
    <div class="signin-card panel">
      ${signInBrand()}
      <span class="pill locked signin-badge">🔒 Private Beta · Invite-only · Sign-ups closed</span>
      ${msg ? `<div class="auth-error" role="alert">${esc(msg)}</div>` : ''}
      <a class="btn discord block" href="/api/auth/login">
        ${DISCORD_ICON}
        <span>Sign in with Discord</span>
      </a>
      <p class="small muted signin-note">Access is limited to allow-listed Discord accounts. There is no public sign-up.</p>
    </div>
  </div>`;
}
function showSignIn(errKey) {
  authUser = null;
  closeModal();
  setChromeVisible(false);
  $('#app').innerHTML = renderSignInGate(errKey);
  hideLoading();
}
function showApp() {
  setChromeVisible(true);
  render();
  renderChrome();
  hideLoading();
}
async function fetchMe() {
  try {
    const res = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return null;
    return await res.json();
  } catch { return null; }
}
async function boot() {
  const params = new URLSearchParams(location.search);
  const errKey = params.get('auth_error');
  if (errKey) { params.delete('auth_error'); const q = params.toString(); history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); }
  const me = await fetchMe();
  if (me && me.authenticated && me.user && me.user.id) { adoptUser(me.user); showApp(); }
  else if (me && !me.authenticated && me.pendingApproval && me.pendingUser && me.pendingUser.id) showPending(me.pendingUser);
  else showSignIn(errKey);
}
async function signOut() {
  try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin', cache: 'no-store' }); } catch {}
  showSignIn(null);
  toast('Signed out');
}

const MAPS = ['The Island','Scorched Earth','The Center','Aberration','Extinction','Astraeos','Ragnarok','Valguero'];
const MODES = { official_pve:'Official PvE', official_pvp:'Official PvP', small_tribes:'Small Tribes', unofficial:'Unofficial' };
const TIERS = ['Primitive','Ramshackle','Apprentice','Journeyman','Mastercraft','Ascendant'];
const VERIF = { verified_scan:'Verified Scan', edited_scan:'Edited Scan', manual:'Manual' };
const CAPTURE = { inventory:'Inventory', tek_binoculars:'Tek Binoculars', gene_scanner:'Gene Scanner', cryopod:'Cryopod' };
const CATS = { armor:'Armor', saddle:'Saddle', weapon:'Weapon', tool:'Tool' };
const DSTATS = [['hp','Health'],['stamina','Stamina'],['oxygen','Oxygen'],['food','Food'],['weight','Weight'],['melee','Melee %']];
const BP_STAT_LABELS = { armor:'Armor', durability:'Durability', damage:'Damage %', hypo_insulation:'Hypothermic Insulation', hyper_insulation:'Hyperthermic Insulation' };
const BP_STATS_BY_CAT = { armor:['armor','durability','hypo_insulation','hyper_insulation'], saddle:['armor'], weapon:['damage','durability'], tool:['damage','durability'] };
const VIS_ICON = { private:'🔒', tribe:'🛡️', public:'🌐' };

/* ---------------- utils ---------------- */
const $ = (s, r=document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = (p='itm') => p + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const tierKey = (t) => (t || '').toLowerCase();
const fmtNum = (n) => n == null || n === '' ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 });
const clone = (o) => JSON.parse(JSON.stringify(o));

function toast(msg) {
  const root = $('#toast-root');
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  root.appendChild(t); setTimeout(() => t.remove(), 2400);
}
async function copyText(text, okMsg='Copied') {
  try { await navigator.clipboard.writeText(text); toast(okMsg); }
  catch { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast(okMsg); } catch { toast('Copy failed'); } ta.remove(); }
}

/* ---------------- sample proof images (SVG data URLs) ---------------- */
function proofSvg(title, lines, hue) {
  const rows = lines.map((l, i) => `<text x="26" y="${118 + i * 30}" font-family="monospace" font-size="19" fill="#bfe9d6">${esc(l)}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0a1a14"/><stop offset="1" stop-color="#061018"/></linearGradient></defs>
<rect width="640" height="400" fill="url(#g)"/>
<rect x="12" y="12" width="616" height="376" rx="10" fill="none" stroke="hsl(${hue},70%,45%)" stroke-opacity=".7" stroke-width="2"/>
<rect x="12" y="12" width="616" height="52" rx="10" fill="hsl(${hue},60%,30%)" fill-opacity=".35"/>
<text x="26" y="46" font-family="monospace" font-size="24" font-weight="bold" fill="#e6fff4">${esc(title)}</text>
${rows}
<text x="26" y="372" font-family="monospace" font-size="14" fill="#5f8f7c">SAMPLE SCAN PROOF · DEMO DATA</text>
</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
function dinoProof(d) {
  const s = d.final_stats || {};
  return proofSvg(`${d.species} - Lvl ${d.level} (${d.sex === 'F' ? 'Female' : 'Male'})`, [
    `Health: ${fmtNum(s.hp)}    Stamina: ${fmtNum(s.stamina)}`,
    `Oxygen: ${fmtNum(s.oxygen)}    Food: ${fmtNum(s.food)}`,
    `Weight: ${fmtNum(s.weight)}    Melee Damage: ${fmtNum(s.melee)}%`,
    `Imprint: ${d.imprint_pct ?? 0}%`,
    `Source: ${CAPTURE[d.capture_source] || 'Inventory'}`,
  ], 150);
}
function bpProof(b) {
  const st = b.stats || {};
  const lines = BP_STATS_BY_CAT[b.category].map(k => `${BP_STAT_LABELS[k]}: ${fmtNum(st[k])}`);
  lines.push(`Quality: ${b.quality_tier}`);
  return proofSvg(`${b.item_name} (Blueprint)`, lines.concat([`Class: ${CATS[b.category]}`]), 190);
}

/* ---------------- sample data ---------------- */
const SERVERS = [
  { server_name:'NA-PVE-TheIsland5042', map:'The Island', server_mode:'official_pve' },
  { server_name:'NA-PVE-ScorchedEarth1187', map:'Scorched Earth', server_mode:'official_pve' },
  { server_name:'NA-PVP-TheCenter2104', map:'The Center', server_mode:'official_pvp' },
  { server_name:'NA-PVP-Aberration0911', map:'Aberration', server_mode:'official_pvp' },
  { server_name:'EU-SmallTribes-Extinction0450', map:'Extinction', server_mode:'small_tribes' },
  { server_name:'Passaro-Unofficial-Cluster', map:'Astraeos', server_mode:'unofficial' },
];

function dino(o) {
  const d = Object.assign({
    id: uid('dino'), type:'dino', owner_id: ME.owner_id, owner_handle: ME.owner_handle, tribe_name: ME.tribe_name,
    visibility:'private', show_server_publicly:false, verification:'verified_scan', nickname:'', imprint_pct:0,
    capture_source:'inventory', traits:[], stat_points:null, created_at: Date.now(),
  }, o);
  if (!d.source_image_url && d.verification !== 'manual') d.source_image_url = dinoProof(d);
  return d;
}
function bp(o) {
  const b = Object.assign({
    id: uid('bp'), type:'blueprint', owner_id: ME.owner_id, owner_handle: ME.owner_handle, tribe_name: ME.tribe_name,
    visibility:'private', show_server_publicly:false, verification:'verified_scan', crafting_costs:null, clipped_tooltip:false, created_at: Date.now(),
  }, o);
  if (!b.source_image_url && b.verification !== 'manual') b.source_image_url = bpProof(b);
  return b;
}
const S = (i) => SERVERS[i];
function other(handle, tribe, id) { return { owner_id: id, owner_handle: handle, tribe_name: tribe }; }

function sampleState() {
  const items = [
    dino({ ...S(0), species:'Rex', nickname:'Chomper', level:298, sex:'F', imprint_pct:100, capture_source:'tek_binoculars', visibility:'public',
      final_stats:{hp:42800, stamina:2140, oxygen:615, food:11400, weight:1420, melee:1185},
      stat_points:{hp:{wild:54,mutated:18}, stamina:{wild:38,mutated:0}, oxygen:{wild:29,mutated:0}, food:{wild:32,mutated:0}, weight:{wild:41,mutated:0}, melee:{wild:58,mutated:24}},
      traits:['Vampiric II','Heavy Hitter I'] }),
    dino({ ...S(0), species:'Argentavis', nickname:'Skycrane', level:265, sex:'M', imprint_pct:100, capture_source:'inventory', visibility:'tribe',
      final_stats:{hp:6120, stamina:2980, oxygen:760, food:8900, weight:2610, melee:612},
      stat_points:{hp:{wild:30,mutated:0}, stamina:{wild:44,mutated:0}, oxygen:{wild:25,mutated:0}, food:{wild:35,mutated:0}, weight:{wild:55,mutated:20}, melee:{wild:36,mutated:0}} }),
    dino({ ...S(0), species:'Therizinosaurus', nickname:'Berry Boss', level:240, sex:'F', imprint_pct:85, capture_source:'gene_scanner', visibility:'private',
      final_stats:{hp:21500, stamina:1600, oxygen:540, food:9800, weight:1100, melee:980}, traits:['Mutable Melee +2'] }),
    dino({ ...S(1), species:'Gigantoraptor', nickname:'Big Bird', level:310, sex:'M', imprint_pct:100, capture_source:'cryopod', visibility:'public', show_server_publicly:true, verification:'edited_scan',
      final_stats:{hp:18900, stamina:2400, oxygen:600, food:7600, weight:1300, melee:1040} }),
    dino({ ...S(2), species:'Rex', nickname:'Widowmaker', level:334, sex:'M', imprint_pct:0, capture_source:'tek_binoculars', visibility:'public',
      final_stats:{hp:51200, stamina:2300, oxygen:640, food:12000, weight:1500, melee:1340},
      stat_points:{hp:{wild:60,mutated:26}, stamina:{wild:40,mutated:0}, oxygen:{wild:28,mutated:0}, food:{wild:33,mutated:0}, weight:{wild:42,mutated:0}, melee:{wild:61,mutated:30}},
      traits:['Vampiric III'] }),
    dino({ ...S(2), species:'Giganotosaurus', nickname:'Doom', level:225, sex:'F', imprint_pct:0, capture_source:'inventory', visibility:'tribe',
      final_stats:{hp:96000, stamina:1800, oxygen:700, food:15000, weight:1800, melee:890} }),
    dino({ ...S(3), species:'Rock Drake', nickname:'Shade', level:280, sex:'F', imprint_pct:100, capture_source:'cryopod', visibility:'private', verification:'manual', source_image_url:null,
      final_stats:{hp:14200, stamina:2100, oxygen:1200, food:6000, weight:1250, melee:760} }),
    dino({ ...S(5), species:'Rex', nickname:'Uno Rex', level:450, sex:'M', imprint_pct:100, capture_source:'inventory', visibility:'public', show_server_publicly:true,
      final_stats:{hp:180000, stamina:4000, oxygen:900, food:20000, weight:3000, melee:2400} }),
    dino({ ...S(0), ...other('@NovaAdmin','Ironfang','usr_nova'), species:'Yutyrannus', nickname:'Rally', level:275, sex:'F', imprint_pct:100, capture_source:'tek_binoculars', visibility:'tribe',
      final_stats:{hp:38000, stamina:2200, oxygen:650, food:13000, weight:1350, melee:540} }),
    dino({ ...S(2), ...other('@RexRider','Ironfang','usr_rexrider'), species:'Rex', nickname:'Ironhide', level:305, sex:'F', imprint_pct:0, capture_source:'inventory', visibility:'tribe',
      final_stats:{hp:47500, stamina:2100, oxygen:620, food:11500, weight:1450, melee:1120} }),
    bp({ ...S(0), item_name:'Rex Saddle', category:'saddle', quality_tier:'Ascendant', visibility:'public', show_server_publicly:true,
      stats:{armor:124.0}, crafting_costs:{'Hide':18420,'Fiber':9850,'Metal Ingot':2640}, clipped_tooltip:true }),
    bp({ ...S(0), item_name:'Flak Chestpiece', category:'armor', quality_tier:'Mastercraft', visibility:'tribe',
      stats:{armor:612.4, durability:980, hypo_insulation:84, hyper_insulation:61} }),
    bp({ ...S(1), item_name:'Longneck Rifle', category:'weapon', quality_tier:'Journeyman', visibility:'private',
      stats:{damage:298.5, durability:120}, crafting_costs:{'Metal Ingot':420,'Cementing Paste':180,'Polymer':95} }),
    bp({ ...S(2), item_name:'Rex Saddle', category:'saddle', quality_tier:'Ascendant', visibility:'public',
      stats:{armor:118.6}, crafting_costs:{'Hide':17900,'Fiber':9600,'Metal Ingot':2580} }),
    bp({ ...S(2), item_name:'Pump-Action Shotgun', category:'weapon', quality_tier:'Ascendant', visibility:'tribe', verification:'edited_scan',
      stats:{damage:412.0, durability:210} }),
    bp({ ...S(4), item_name:'Flak Leggings', category:'armor', quality_tier:'Ascendant', visibility:'public', show_server_publicly:true,
      stats:{armor:701.2, durability:1100, hypo_insulation:90, hyper_insulation:72} }),
    bp({ ...S(5), item_name:'Fabricated Pick', category:'tool', quality_tier:'Mastercraft', visibility:'private', verification:'manual', source_image_url:null,
      stats:{damage:520.0, durability:340} }),
    bp({ ...S(0), ...other('@BuilderBee','Ironfang','usr_builder'), item_name:'Flak Helmet', category:'armor', quality_tier:'Ascendant', visibility:'tribe',
      stats:{armor:688.0, durability:1040, hypo_insulation:88, hyper_insulation:70} }),
  ];

  const lbDino = (mode, srv, species, handle, tribe, stats, ver='verified_scan', extra={}) =>
    dino({ ...(mode==='official_pve'?S(srv):S(srv)), server_mode:mode, ...other(handle, tribe, 'usr_'+handle.slice(1).toLowerCase()), species, level: extra.level||300, sex: extra.sex||'F', imprint_pct: extra.imprint ?? 100,
      visibility:'public', show_server_publicly: !!extra.show, verification: ver, final_stats: stats, nickname: extra.nick||'', capture_source: extra.cap||'tek_binoculars', traits: extra.traits||[] });
  const lbBp = (mode, srv, name, cat, tier, handle, tribe, stats, ver='verified_scan', show=false) =>
    bp({ ...S(srv), server_mode:mode, ...other(handle, tribe, 'usr_'+handle.slice(1).toLowerCase()), item_name:name, category:cat, quality_tier:tier, visibility:'public', show_server_publicly:show, verification:ver, stats });

  const leaderboard = [
    // Official PvE dinos
    lbDino('official_pve',0,'Rex','@AlphaQueen','Nightwatch',{hp:58400,stamina:2400,oxygen:650,food:12500,weight:1550,melee:1390}),
    lbDino('official_pve',1,'Rex','@DinoDad','TrikeForce',{hp:54900,stamina:2200,oxygen:640,food:12000,weight:1500,melee:1310},'edited_scan'),
    lbDino('official_pve',0,'Rex','@SaddleSore','Obsidian',{hp:49600,stamina:2300,oxygen:630,food:11800,weight:1480,melee:1240}),
    lbDino('official_pve',0,'Argentavis','@SkyHauler','Nightwatch',{hp:6400,stamina:3100,oxygen:780,food:9000,weight:3120,melee:590}),
    lbDino('official_pve',1,'Argentavis','@CargoCult','TrikeForce',{hp:6100,stamina:2900,oxygen:750,food:8800,weight:2880,melee:640}),
    lbDino('official_pve',0,'Argentavis','@FeatherLite','Solo',{hp:5900,stamina:2800,oxygen:740,food:8600,weight:2705,melee:560},'edited_scan'),
    lbDino('official_pve',1,'Gigantoraptor','@PlumeHunter','Obsidian',{hp:22400,stamina:2600,oxygen:620,food:8000,weight:1400,melee:1290}),
    lbDino('official_pve',0,'Giganotosaurus','@GigaGang','TrikeForce',{hp:102000,stamina:1900,oxygen:720,food:16000,weight:1900,melee:910}),
    lbDino('official_pve',0,'Rex','@ManualMike','Solo',{hp:61000,stamina:2500,oxygen:660,food:13000,weight:1600,melee:1450},'manual'),
    // Official PvP dinos
    lbDino('official_pvp',2,'Rex','@WipeKings','Wipeout',{hp:62000,stamina:2500,oxygen:670,food:13000,weight:1600,melee:1480}),
    lbDino('official_pvp',3,'Rex','@RedTide','Crimson',{hp:57500,stamina:2400,oxygen:650,food:12500,weight:1550,melee:1410},'edited_scan'),
    lbDino('official_pvp',2,'Rex','@RaidNight','Wipeout',{hp:53000,stamina:2200,oxygen:640,food:12000,weight:1500,melee:1365}),
    lbDino('official_pvp',2,'Giganotosaurus','@ApexPred','Crimson',{hp:110000,stamina:2000,oxygen:740,food:17000,weight:2000,melee:980}),
    lbDino('official_pvp',3,'Argentavis','@LootGoblin','Solo',{hp:6600,stamina:3200,oxygen:800,food:9200,weight:3250,melee:610}),
    lbDino('official_pvp',2,'Gigantoraptor','@Talon','Crimson',{hp:24000,stamina:2700,oxygen:630,food:8200,weight:1450,melee:1380},'edited_scan'),
    // Official PvE blueprints
    lbBp('official_pve',1,'Rex Saddle','saddle','Ascendant','@SaddleSmith','Nightwatch',{armor:131.2}),
    lbBp('official_pve',0,'Rex Saddle','saddle','Ascendant','@HideHoarder','TrikeForce',{armor:128.5},'edited_scan'),
    lbBp('official_pve',0,'Flak Chestpiece','armor','Ascendant','@TankTop','Obsidian',{armor:742.8,durability:1200,hypo_insulation:95,hyper_insulation:80}),
    lbBp('official_pve',1,'Flak Chestpiece','armor','Mastercraft','@PlateMail','Solo',{armor:690.1,durability:1100,hypo_insulation:90,hyper_insulation:74}),
    lbBp('official_pve',0,'Longneck Rifle','weapon','Ascendant','@SharpShot','Nightwatch',{damage:455.0,durability:240}),
    lbBp('official_pve',0,'Longneck Rifle','weapon','Mastercraft','@Scopes','TrikeForce',{damage:398.2,durability:200},'edited_scan'),
    // Official PvP blueprints
    lbBp('official_pvp',2,'Rex Saddle','saddle','Ascendant','@ArmorKing','Wipeout',{armor:129.9}),
    lbBp('official_pvp',3,'Rex Saddle','saddle','Mastercraft','@HideNSeek','Crimson',{armor:112.4}),
    lbBp('official_pvp',2,'Flak Chestpiece','armor','Ascendant','@IronWall','Crimson',{armor:755.3,durability:1250,hypo_insulation:98,hyper_insulation:82}),
    lbBp('official_pvp',2,'Longneck Rifle','weapon','Ascendant','@Headshot','Wipeout',{damage:471.6,durability:260},'edited_scan'),
    lbBp('official_pvp',3,'Pump-Action Shotgun','weapon','Ascendant','@Buckshot','Solo',{damage:430.0,durability:220}),
    // Unofficial + small tribes entries that must NOT appear
    lbBp('unofficial',5,'Rex Saddle','saddle','Ascendant','@Boosted','Modded',{armor:240.0},'verified_scan',true),
    dino({ ...S(5), ...other('@Boosted','Modded','usr_boosted'), species:'Rex', level:600, sex:'M', visibility:'public', show_server_publicly:true, final_stats:{hp:250000,stamina:5000,oxygen:1000,food:25000,weight:4000,melee:3100} }),
    dino({ ...S(4), ...other('@SmallFry','TinyTribe','usr_smallfry'), species:'Rex', level:320, sex:'F', visibility:'public', final_stats:{hp:59000,stamina:2400,oxygen:650,food:12500,weight:1550,melee:1400} }),
  ];

  return {
    version: 1,
    items,
    leaderboard,
    activeServer: { ...SERVERS[0] },
    knownServers: SERVERS.map(s => ({ ...s })),
    flags: {},
    ui: { vaultScope:'solo', lbTab:'official_pve', lbType:'dino', lbSubject:'Rex', lbStat:'melee', locked:false },
    tribe: {
      name: 'Ironfang', invite_code: 'IRON-' + Math.random().toString(36).slice(2, 6).toUpperCase(),
      members: [
        { handle:'@Passarb', name:'Brian', role:'Owner', owner_id: ME.owner_id },
        { handle:'@NovaAdmin', name:'Nova', role:'Admin', owner_id:'usr_nova' },
        { handle:'@RexRider', name:'Rex Rider', role:'Member', owner_id:'usr_rexrider' },
        { handle:'@BuilderBee', name:'Builder Bee', role:'Member', owner_id:'usr_builder' },
      ],
    },
  };
}

/* ---------------- state ---------------- */
let state;
function load() {
  try { const raw = localStorage.getItem(STORE_KEY); if (raw) { const s = JSON.parse(raw); if (s && s.version === 1) return s; } } catch (e) { console.warn('load failed', e); }
  const s = sampleState(); saveState(s); return s;
}
function saveState(s = state) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); return true; }
  catch (e) { toast('Storage full — try a smaller image or reset sample data'); console.warn(e); return false; }
}
state = load();

const allItems = () => state.items;
const findItem = (id) => state.items.find(i => i.id === id) || state.leaderboard.find(i => i.id === id);
const isMine = (i) => i.owner_id === ME.owner_id;
const itemTitle = (i) => i.type === 'dino' ? i.species : i.item_name;

/* ---------------- badges ---------------- */
const modePill = (m) => `<span class="pill mode-${esc(m)}">${esc(MODES[m] || m)}</span>`;
const verPill = (v) => `<span class="pill ver-${esc(v)}">${v === 'verified_scan' ? '✓ ' : v === 'edited_scan' ? '✎ ' : ''}${esc(VERIF[v] || v)}</span>`;
const tierPill = (t) => `<span class="pill tier-${tierKey(t)}">${esc(t)}</span>`;
const visPill = (v) => `<span class="pill vis-${esc(v)}">${VIS_ICON[v]} ${esc(v)}</span>`;
const typePill = (i) => i.type === 'dino'
  ? `<span class="pill neutral">Dino · ${esc(CAPTURE[i.capture_source] || 'Inventory')}</span>`
  : `<span class="pill neutral">Blueprint · ${esc(CATS[i.category])}</span>`;

function accentFor(i) {
  if (i.type === 'blueprint') return `var(--t-${tierKey(i.quality_tier)})`;
  return i.server_mode === 'official_pvp' ? 'var(--red)' : 'var(--green)';
}

/* ---------------- stat rendering ---------------- */
function dinoStatsHtml(d, highlight) {
  const s = d.final_stats || {}; const pts = d.stat_points || {};
  const maxes = { hp: 120000, stamina: 5000, oxygen: 2000, food: 25000, weight: 4000, melee: 2000 };
  const colors = { hp:'#22c55e', stamina:'#38bdf8', oxygen:'#94a3b8', food:'#94a3b8', weight:'#38bdf8', melee:'#f5b324' };
  return `<div class="statgrid">${DSTATS.map(([k, label]) => {
    const p = pts[k];
    const pct = Math.max(4, Math.min(100, (Number(s[k]) || 0) / maxes[k] * 100));
    return `<div class="stat ${highlight === k ? 'hl' : ''}"><div class="k"><span>${label}</span>${p ? `<span class="pts">${p.wild}W${p.mutated ? ' +' + p.mutated + 'M' : ''}</span>` : ''}</div>
      <div class="v">${fmtNum(s[k])}${k === 'melee' ? '%' : ''}</div><div class="bar"><i style="width:${pct}%;--barc:${colors[k]}"></i></div></div>`;
  }).join('')}</div>`;
}
function bpStatsHtml(b, highlight) {
  const st = b.stats || {};
  const keys = BP_STATS_BY_CAT[b.category] || [];
  return `<div class="statgrid">${keys.map(k => `<div class="stat ${highlight === k ? 'hl' : ''}"><div class="k"><span>${esc(BP_STAT_LABELS[k])}</span></div><div class="v">${fmtNum(st[k])}${(k === 'damage') ? '%' : ''}</div></div>`).join('')}</div>`;
}
const traitsHtml = (d) => (d.traits && d.traits.length) ? `<div class="traits">${d.traits.map(t => `<span class="trait">${esc(t)}</span>`).join('')}</div>` : '';

function itemMetaHtml(i, { showServer = true } = {}) {
  const bits = [];
  if (showServer) bits.push(`<span>🖥️ <b>${esc(i.server_name)}</b></span>`);
  bits.push(`<span>🗺️ <b>${esc(i.map)}</b></span>`);
  bits.push(`<span>${esc(i.owner_handle)}${i.tribe_name ? ' · ' + esc(i.tribe_name) : ''}</span>`);
  return `<div class="meta">${bits.join('')}</div>`;
}

function itemCard(i, { actions = true, scope } = {}) {
  const head = i.type === 'dino'
    ? `<h3>${esc(i.species)}<small>Lv. ${esc(i.level)} · ${i.sex === 'F' ? 'Female' : 'Male'} · ${esc(i.imprint_pct ?? 0)}% Imprint</small></h3>${i.nickname ? `<div class="nick">“${esc(i.nickname)}”</div>` : ''}`
    : `<h3>${esc(i.item_name)}<small>Blueprint · ${esc(CATS[i.category])}</small></h3>`;
  return `<article class="item" style="--accent:${accentFor(i)}" data-id="${i.id}">
    <div class="item-body" data-action="detail" data-id="${i.id}">
      <div class="item-top">${i.type === 'blueprint' ? tierPill(i.quality_tier) : ''}${modePill(i.server_mode)}${verPill(i.verification)}${visPill(i.visibility)}</div>
      ${head}
      ${itemMetaHtml(i)}
      ${i.type === 'dino' ? dinoStatsHtml(i) : bpStatsHtml(i)}
      ${i.type === 'dino' ? traitsHtml(i) : ''}
    </div>
    ${actions ? `<div class="item-actions">
      ${isMine(i) ? `<div class="vis-toggle" title="Visibility">${['private','tribe','public'].map(v => `<button type="button" data-action="vis" data-id="${i.id}" data-vis="${v}" class="${i.visibility === v ? 'on ' + v : ''}">${VIS_ICON[v]} ${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div>` : ''}
      <span class="spacer"></span>
      ${isMine(i) ? `<button class="btn sm" type="button" data-action="move" data-id="${i.id}">⇄ Move Server</button>` : ''}
      <button class="btn sm ghost" type="button" data-action="detail" data-id="${i.id}">Details</button>
    </div>` : ''}
  </article>`;
}

/* ---------------- share card (showcase) ---------------- */
function rankBadge(i) {
  if (i.server_mode !== 'official_pve' && i.server_mode !== 'official_pvp') return '';
  if (i.verification === 'manual') return '';
  const stat = i.type === 'dino' ? bestDinoStat(i) : primaryBpStat(i);
  const rows = leaderboardRows(i.server_mode, i.type, itemTitle(i), stat);
  const idx = rows.findIndex(r => r.id === i.id);
  if (idx < 0) return '';
  return `<span class="pill rank">#${idx + 1} ${esc(MODES[i.server_mode])} · ${esc(statLabel(i.type, stat))}</span>`;
}
function bestDinoStat(d) { return (d.stat_points && d.stat_points.weight && d.stat_points.weight.wild >= 50) ? 'weight' : 'melee'; }
function primaryBpStat(b) { return b.category === 'weapon' || b.category === 'tool' ? 'damage' : 'armor'; }
function statLabel(type, k) { return type === 'dino' ? (DSTATS.find(s => s[0] === k) || [k, k])[1] : BP_STAT_LABELS[k]; }
function statValue(i, k) { const v = i.type === 'dino' ? (i.final_stats || {})[k] : (i.stats || {})[k]; return v; }
function statUnit(type, k) { return (type === 'dino' && k === 'melee') || (type === 'blueprint' && k === 'damage') ? '%' : ''; }

function proofThumb(i) {
  if (!i.source_image_url) return `<div class="proof-thumb"><div class="ph">No scan</div><div><div class="small"><b>Manual entry</b></div><div class="small muted">No scan proof attached</div></div></div>`;
  return `<button type="button" class="proof-thumb" data-action="proof" data-id="${i.id}"><img src="${i.source_image_url}" alt="Original scan proof"><div><div class="small"><b>Scan Proof Attached</b></div><div class="small muted">${i.verification === 'verified_scan' ? 'Vision-parsed · 0 manual edits' : 'Vision-parsed · edited by owner'} · tap to view</div></div></button>`;
}

function shareCard(i) {
  const head = i.type === 'dino'
    ? `<h3>${esc(i.species)}<small>Lv. ${esc(i.level)} · ${i.sex === 'F' ? 'Female' : 'Male'} · ${esc(i.imprint_pct ?? 0)}% Imprint</small></h3>${i.nickname ? `<div class="nick">“${esc(i.nickname)}”</div>` : ''}`
    : `<h3>${esc(i.item_name)}<small>Blueprint · Class: ${esc(CATS[i.category])}</small></h3>`;
  const serverLine = i.show_server_publicly ? ` · 🖥️ ${esc(i.server_name)}` : ' · 🖥️ <span class="faint">server hidden</span>';
  return `<article class="share" style="--accent:${accentFor(i)}" data-id="${i.id}">
    <div class="share-in">
      <div class="row"><div class="row">${i.type === 'blueprint' ? tierPill(i.quality_tier) : ''}${modePill(i.server_mode)}${verPill(i.verification)}${typePill(i)}</div><span class="spacer"></span>${rankBadge(i)}</div>
      ${head}
      <div class="share-cols">
        <div><div class="section-title">${i.type === 'dino' ? 'Final Stats' + (i.stat_points ? ' &amp; Wild / Mutated Points' : '') : 'Item Stats'}</div>${i.type === 'dino' ? dinoStatsHtml(i) : bpStatsHtml(i)}${i.type === 'dino' ? traitsHtml(i) : ''}</div>
        <div>${i.type === 'blueprint' && i.crafting_costs ? `<div class="section-title">Crafting Costs${i.clipped_tooltip ? ' · Clipped tooltip' : ''}</div><div class="panel" style="padding:8px 10px">${Object.entries(i.crafting_costs).map(([k, v]) => `<div class="row small" style="justify-content:space-between;padding:3px 0"><span>${esc(k)}</span><b>${fmtNum(v)}</b></div>`).join('')}</div>` : ''}
          <div class="section-title">Proof</div>${proofThumb(i)}</div>
      </div>
    </div>
    <div class="share-foot"><span>${esc(i.owner_handle)}${i.tribe_name ? ' · Tribe: ' + esc(i.tribe_name) : ''} · 🗺️ ${esc(i.map)}${serverLine}</span><span>SAMPLE DATA · ARK MANAGER</span></div>
    <div class="share-actions"><button class="btn sm primary" type="button" data-action="share" data-id="${i.id}">🔗 Copy Share Card Text / Link</button>${isMine(i) ? `<button class="btn sm" type="button" data-action="detail" data-id="${i.id}">Manage</button>` : ''}</div>
  </article>`;
}

function shareText(i) {
  const lines = [];
  lines.push(`🦖 Ark Manager · ${i.type === 'dino' ? 'Dino' : 'Blueprint'} Card`);
  if (i.type === 'dino') {
    lines.push(`${i.species}${i.nickname ? ` “${i.nickname}”` : ''} · Lv. ${i.level} · ${i.sex === 'F' ? 'Female' : 'Male'} · ${i.imprint_pct ?? 0}% Imprint`);
    lines.push(DSTATS.map(([k, l]) => `${l}: ${fmtNum(i.final_stats[k])}${k === 'melee' ? '%' : ''}`).join(' | '));
    if (i.traits && i.traits.length) lines.push('Traits: ' + i.traits.join(', '));
  } else {
    lines.push(`${i.item_name} Blueprint · ${i.quality_tier} · ${CATS[i.category]}`);
    lines.push(BP_STATS_BY_CAT[i.category].map(k => `${BP_STAT_LABELS[k]}: ${fmtNum(i.stats[k])}${k === 'damage' ? '%' : ''}`).join(' | '));
  }
  lines.push(`${MODES[i.server_mode]} · ${i.map}${i.show_server_publicly ? ' · ' + i.server_name : ''} · ${VERIF[i.verification]}`);
  lines.push(`${i.owner_handle}${i.tribe_name ? ' · ' + i.tribe_name : ''}`);
  lines.push(`${location.origin}${location.pathname}#showcase/${i.id}`);
  return lines.join('\n');
}

/* ---------------- leaderboards ---------------- */
function leaderboardRows(mode, type, subject, stat) {
  const pool = state.items.concat(state.leaderboard);
  return pool.filter(i => i.type === type && i.server_mode === mode && itemTitle(i) === subject && i.verification !== 'manual' && i.visibility === 'public' && statValue(i, stat) != null && statValue(i, stat) !== '')
    .sort((a, b) => Number(statValue(b, stat)) - Number(statValue(a, stat)));
}
function lbSubjects(mode, type) {
  const pool = state.items.concat(state.leaderboard).filter(i => i.type === type && i.server_mode === mode && i.verification !== 'manual' && i.visibility === 'public');
  return [...new Set(pool.map(itemTitle))].sort();
}
function lbStatsFor(type, subject, mode) {
  if (type === 'dino') return DSTATS.map(([k]) => k);
  const sample = state.items.concat(state.leaderboard).find(i => i.type === 'blueprint' && i.item_name === subject);
  return sample ? BP_STATS_BY_CAT[sample.category] : ['armor'];
}

/* ---------------- routing ---------------- */
let route = { view: 'vault', arg: null };
function parseHash() {
  const h = (location.hash || '#vault').slice(1);
  const [view, arg] = h.split('/');
  const views = ['vault','scan','showcase','leaderboards','tribe','account'];
  route = { view: views.includes(view) ? view : 'vault', arg: arg || null };
}
function go(v) { location.hash = '#' + v; }

/* ---------------- filters ---------------- */
const vaultFilters = { q:'', type:'all', server:'', map:'', mode:'', tier:'', vis:'' };
const showcaseFilters = { q:'', type:'all', mode:'', map:'' };

function opt(v, label, cur) { return `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(label)}</option>`; }
function knownServers() {
  const m = new Map();
  state.knownServers.forEach(s => m.set(s.server_name, s));
  state.items.forEach(i => { if (!m.has(i.server_name)) m.set(i.server_name, { server_name:i.server_name, map:i.map, server_mode:i.server_mode }); });
  return [...m.values()];
}

/* ---------------- views ---------------- */
function renderVault() {
  const scope = state.ui.vaultScope;
  let list = scope === 'solo'
    ? allItems().filter(isMine)
    : allItems().filter(i => i.tribe_name === state.tribe.name && (i.visibility !== 'private' || isMine(i)));
  const f = vaultFilters;
  const q = f.q.trim().toLowerCase();
  list = list.filter(i =>
    (f.type === 'all' || (f.type === 'dino' ? i.type === 'dino' : i.type === 'blueprint')) &&
    (!f.server || i.server_name === f.server) && (!f.map || i.map === f.map) && (!f.mode || i.server_mode === f.mode) &&
    (!f.tier || (i.type === 'blueprint' && i.quality_tier === f.tier)) && (!f.vis || i.visibility === f.vis) &&
    (!q || [itemTitle(i), i.nickname, i.server_name, i.map, i.owner_handle, (i.traits || []).join(' '), i.quality_tier].join(' ').toLowerCase().includes(q)));
  const mine = allItems().filter(isMine);
  const counts = { dino: mine.filter(i => i.type === 'dino').length, bp: mine.filter(i => i.type === 'blueprint').length, servers: new Set(mine.map(i => i.server_name)).size };
  return `
  <div class="page-head"><div><div class="eyebrow">My Vault</div><h1>${scope === 'solo' ? 'Solo Vault' : 'Tribe Vault · ' + esc(state.tribe.name)}</h1>
    <p>${counts.dino} dinos · ${counts.bp} blueprints · across ${counts.servers} servers <span class="faint">(sample data)</span></p></div>
    <div class="row"><div class="seg"><button type="button" data-action="scope" data-scope="solo" class="${scope === 'solo' ? 'active' : ''}">Solo</button><button type="button" data-action="scope" data-scope="tribe" class="${scope === 'tribe' ? 'active' : ''}">Tribe</button></div>
    <a class="btn primary" href="#scan">📷 Scan / Add</a></div></div>
  <div class="filters">
    <div class="search"><input type="text" placeholder="Search species, nickname, server, trait…" value="${esc(f.q)}" data-filter="q" data-scope-filter="vault"></div>
    <select data-filter="type" data-scope-filter="vault">${opt('all','All types',f.type)}${opt('dino','Dinos',f.type)}${opt('blueprint','Blueprints',f.type)}</select>
    <select data-filter="server" data-scope-filter="vault">${opt('','All servers',f.server)}${knownServers().map(s => opt(s.server_name, s.server_name, f.server)).join('')}</select>
    <select data-filter="map" data-scope-filter="vault">${opt('','All maps',f.map)}${MAPS.map(m => opt(m, m, f.map)).join('')}</select>
    <select data-filter="mode" data-scope-filter="vault">${opt('','All server modes',f.mode)}${Object.entries(MODES).map(([k, v]) => opt(k, v, f.mode)).join('')}</select>
    <select data-filter="tier" data-scope-filter="vault">${opt('','Any quality tier',f.tier)}${TIERS.map(t => opt(t, t, f.tier)).join('')}</select>
    <select data-filter="vis" data-scope-filter="vault">${opt('','Any visibility',f.vis)}${opt('private','Private',f.vis)}${opt('tribe','Tribe',f.vis)}${opt('public','Public',f.vis)}</select>
  </div>
  <div class="legend">${TIERS.map(t => `<span style="color:var(--t-${tierKey(t)})">${t}</span>`).join('')}</div>
  <div class="row small muted" style="margin-bottom:10px">${list.length} item${list.length === 1 ? '' : 's'} shown ${scope === 'tribe' ? '· tribe view shows tribe/public items plus your own' : ''}</div>
  ${list.length ? `<div class="cards">${list.map(i => itemCard(i)).join('')}</div>` : `<div class="empty">No items match these filters. <button class="btn sm" type="button" data-action="clear-filters">Clear filters</button></div>`}
  `;
}

/* ---- scan ---- */
let scan = { image: null, imageName: '', manual: false, type: 'dino', draft: null, lowConf: [], confirmed: new Set(), scanning: false, sample: null };

function activeServerBar() {
  const a = state.activeServer;
  return `<div class="active-server">
    <div class="as-title"><span>📌 Active Server</span><span class="spacer"></span>${modePill(a.server_mode)}<span class="faint" style="letter-spacing:0;text-transform:none;font-weight:600">remembered across scans</span></div>
    <div class="as-grid">
      <label class="f">Server name<input type="text" list="server-list" value="${esc(a.server_name)}" data-active="server_name"><datalist id="server-list">${knownServers().map(s => `<option value="${esc(s.server_name)}">`).join('')}</datalist></label>
      <label class="f">Map<select data-active="map">${MAPS.map(m => opt(m, m, a.map)).join('')}</select></label>
      <label class="f">Server mode<select data-active="server_mode">${Object.entries(MODES).map(([k, v]) => opt(k, v, a.server_mode)).join('')}</select></label>
    </div></div>`;
}

function renderScan() {
  let body = '';
  if (scan.draft) body = confirmCard();
  else {
    body = `<div class="scan-layout">
      <div class="panel">
        <div class="section-title" style="margin-top:0">1 · Capture</div>
        <div class="drop" id="dropzone">
          <div class="big">📸</div>
          <p style="margin:6px 0 12px"><b>Snap the ASA stat screen</b><br><span class="small muted">or drop a screenshot here</span></p>
          <div class="row" style="justify-content:center">
            <button class="btn primary" type="button" data-action="camera">📷 Take Photo</button>
            <button class="btn" type="button" data-action="upload">🖼️ Upload Screenshot</button>
          </div>
        </div>
        ${scan.image ? `<div class="preview"><img src="${scan.image}" alt="Selected scan preview"><span class="pill ver-verified_scan tag">Preview · ${esc(scan.imageName || 'image')}</span>${scan.scanning ? `<div class="scanline"></div><div class="scanning">ANALYZING STAT SCREEN…</div>` : ''}</div>` : ''}
        <div class="row" style="margin-top:12px">
          <button class="btn success" type="button" data-action="run-scan" ${(!scan.image || scan.scanning) ? 'disabled' : ''}>✨ Run Mock AI Scan</button>
          <button class="btn ghost sm" type="button" data-action="sample-dino">Try Sample Dino Scan</button>
          <button class="btn ghost sm" type="button" data-action="sample-bp">Try Sample Blueprint Scan</button>
        </div>
        <hr class="sep">
        <div class="row"><span class="small muted">No screenshot? Enter stats by hand:</span><span class="spacer"></span>
          <button class="btn sm" type="button" data-action="manual" data-type="dino">✍️ Manual Dino</button>
          <button class="btn sm" type="button" data-action="manual" data-type="blueprint">✍️ Manual Blueprint</button></div>
      </div>
      <div class="panel">
        <div class="section-title" style="margin-top:0">How verification works</div>
        <div class="row" style="margin-bottom:6px">${verPill('verified_scan')}<span class="small muted">saved exactly as scanned, no stat edits</span></div>
        <div class="row" style="margin-bottom:6px">${verPill('edited_scan')}<span class="small muted">any extracted stat changed before saving</span></div>
        <div class="row" style="margin-bottom:6px">${verPill('manual')}<span class="small muted">manual entry with no image (excluded from leaderboards)</span></div>
        <hr class="sep">
        <p class="small muted" style="margin:0">Photos are resized to a compact JPEG in your browser before saving, so the vault stays small in local storage. The AI scan here is simulated for testing.</p>
      </div>
    </div>`;
  }
  return `<div class="page-head"><div><div class="eyebrow">Scan / Add Item</div><h1>Scan a Dino or Blueprint</h1><p>Mobile camera or screenshot upload · confirm &amp; edit before saving</p></div></div>
  ${activeServerBar()}${body}`;
}

function lowTag(field) {
  if (!scan.lowConf.includes(field)) return '';
  const ok = scan.confirmed.has(field);
  return `<span class="lowconf-tag ${ok ? 'ok' : ''}" data-action="confirm-field" data-field="${field}">${ok ? '✓ Confirmed' : '⚠ Low confidence · tap to verify'}</span>`;
}
function fld(label, field, inputHtml) {
  const low = scan.lowConf.includes(field) && !scan.confirmed.has(field);
  return `<label class="f ${low ? 'lowconf' : ''}" style="${low ? 'border:1px solid;border-radius:12px;padding:6px' : ''}"><span class="row" style="justify-content:space-between"><span>${label}</span>${lowTag(field)}</span>${inputHtml}</label>`;
}

function confirmCard() {
  const d = scan.draft; const a = state.activeServer;
  const isDino = d.type === 'dino';
  const common = `
    <div class="section-title">Location &amp; sharing</div>
    <div class="grid-form">
      ${fld('Server name', 'server_name', `<input type="text" list="server-list" value="${esc(d.server_name)}" data-draft="server_name">`)}<datalist id="server-list">${knownServers().map(s => `<option value="${esc(s.server_name)}">`).join('')}</datalist>
      <label class="f">Map<select data-draft="map">${MAPS.map(m => opt(m, m, d.map)).join('')}</select></label>
      <label class="f">Server mode<select data-draft="server_mode">${Object.entries(MODES).map(([k, v]) => opt(k, v, d.server_mode)).join('')}</select></label>
      <label class="f">Visibility<select data-draft="visibility">${opt('private','🔒 Private',d.visibility)}${opt('tribe','🛡️ Tribe',d.visibility)}${opt('public','🌐 Public',d.visibility)}</select></label>
      <label class="check full"><input type="checkbox" data-draft="show_server_publicly" ${d.show_server_publicly ? 'checked' : ''}> Show server name on public showcase/leaderboard cards <span class="faint small">(off by default)</span></label>
    </div>`;
  let specific = '';
  if (isDino) {
    specific = `<div class="section-title">Dino</div><div class="grid-form">
      ${fld('Species', 'species', `<input type="text" value="${esc(d.species)}" data-draft="species">`)}
      <label class="f">Nickname<input type="text" value="${esc(d.nickname)}" data-draft="nickname" placeholder="optional"></label>
      ${fld('Level', 'level', `<input type="number" value="${esc(d.level)}" data-draft="level">`)}
      <label class="f">Sex<select data-draft="sex">${opt('M','Male',d.sex)}${opt('F','Female',d.sex)}</select></label>
      <label class="f">Imprint %<input type="number" min="0" max="100" value="${esc(d.imprint_pct)}" data-draft="imprint_pct"></label>
      <label class="f">Capture source<select data-draft="capture_source">${Object.entries(CAPTURE).map(([k, v]) => opt(k, v, d.capture_source)).join('')}</select></label>
    </div>
    <div class="section-title">Final stats</div><div class="grid-form" style="grid-template-columns:repeat(3,minmax(0,1fr))">
      ${DSTATS.map(([k, l]) => fld(l, 'stat:' + k, `<input type="number" step="any" value="${esc(d.final_stats[k])}" data-draft="final_stats.${k}">`)).join('')}
    </div>
    <div class="section-title">Traits (comma separated, optional)</div><input type="text" value="${esc((d.traits || []).join(', '))}" data-draft="traits" placeholder="e.g. Mutable Melee +2, Vampiric">`;
  } else {
    const keys = BP_STATS_BY_CAT[d.category] || [];
    specific = `<div class="section-title">Blueprint</div><div class="grid-form">
      ${fld('Item name', 'item_name', `<input type="text" value="${esc(d.item_name)}" data-draft="item_name">`)}
      <label class="f">Category<select data-draft="category">${Object.entries(CATS).map(([k, v]) => opt(k, v, d.category)).join('')}</select></label>
      ${fld('Quality tier', 'quality_tier', `<select data-draft="quality_tier">${TIERS.map(t => opt(t, t, d.quality_tier)).join('')}</select>`)}
    </div>
    <div class="section-title">Item stats</div><div class="grid-form">
      ${keys.map(k => fld(BP_STAT_LABELS[k], 'stat:' + k, `<input type="number" step="any" value="${esc((d.stats || {})[k] ?? '')}" data-draft="stats.${k}">`)).join('')}
    </div>
    <div class="section-title">Crafting costs (optional)</div>
    <div class="grid-form">
      <label class="f full">One per line, e.g. “Hide: 18420”<textarea rows="3" data-draft="crafting_costs_text">${esc(d.crafting_costs ? Object.entries(d.crafting_costs).map(([k, v]) => `${k}: ${v}`).join('\n') : '')}</textarea></label>
      <label class="check full"><input type="checkbox" data-draft="clipped_tooltip" ${d.clipped_tooltip ? 'checked' : ''}> Clipped tooltip (cost list was cut off in the screenshot)</label>
    </div>`;
  }
  const pending = scan.lowConf.filter(f => !scan.confirmed.has(f)).length;
  return `<div class="panel">
    <div class="row"><div><div class="eyebrow">Confirm &amp; Edit Card</div><h2 style="margin:2px 0 0;font-size:20px">${scan.manual ? 'Manual entry' : 'Review extracted stats'}</h2></div><span class="spacer"></span>
      <div class="seg"><button type="button" data-action="draft-type" data-type="dino" class="${isDino ? 'active' : ''}">Dino</button><button type="button" data-action="draft-type" data-type="blueprint" class="${!isDino ? 'active' : ''}">Blueprint</button></div></div>
    <div class="row" style="margin-top:10px">${scan.manual ? verPill('manual') : `<span class="pill neutral">Will save as: ${scanEdited() ? 'EDITED SCAN' : 'VERIFIED SCAN'}</span>`}${modePill(d.server_mode)}
      ${scan.lowConf.length ? `<span class="pill locked">${pending ? pending + ' low-confidence field' + (pending > 1 ? 's' : '') + ' to verify' : 'All flagged fields confirmed'}</span>` : ''}</div>
    ${scan.image ? `<div class="preview" style="max-width:420px"><img src="${scan.image}" alt="Scan proof"><span class="pill ver-verified_scan tag">Scan proof</span></div>` : ''}
    ${specific}${common}
    <div class="row" style="margin-top:16px"><button class="btn success" type="button" data-action="save-draft">💾 Save to Vault</button><button class="btn ghost" type="button" data-action="discard-draft">Discard</button>
      <span class="spacer"></span><span class="small muted">Owner: ${esc(ME.owner_handle)} · owner_id ${esc(ME.owner_id)}</span></div>
  </div>`;
}

function scanEdited() {
  if (!scan.original) return false;
  const d = scan.draft, o = scan.original;
  const keys = ['species','level','item_name','quality_tier','category'];
  if (keys.some(k => String(d[k] ?? '') !== String(o[k] ?? ''))) return true;
  if (d.type === 'dino') return DSTATS.some(([k]) => Number(d.final_stats[k]) !== Number(o.final_stats[k]));
  return (BP_STATS_BY_CAT[d.category] || []).some(k => Number((d.stats || {})[k]) !== Number((o.stats || {})[k]));
}

function blankDraft(type) {
  const a = state.activeServer;
  const base = { type, ...a, visibility:'private', show_server_publicly:false };
  return type === 'dino'
    ? { ...base, species:'', nickname:'', level:'', sex:'F', imprint_pct:0, capture_source:'inventory', final_stats:{hp:'',stamina:'',oxygen:'',food:'',weight:'',melee:''}, traits:[] }
    : { ...base, item_name:'', category:'saddle', quality_tier:'Journeyman', stats:{}, crafting_costs:null, clipped_tooltip:false };
}
function sampleDraft(type) {
  const a = state.activeServer;
  if (type === 'dino') return { type:'dino', ...a, visibility:'private', show_server_publicly:false, species:'Rex', nickname:'', level:287, sex:'F', imprint_pct:100, capture_source:'tek_binoculars',
    final_stats:{hp:38400, stamina:2050, oxygen:600, food:10900, weight:1380, melee:1102}, stat_points:{hp:{wild:49,mutated:12}, stamina:{wild:36,mutated:0}, oxygen:{wild:27,mutated:0}, food:{wild:31,mutated:0}, weight:{wild:40,mutated:0}, melee:{wild:55,mutated:18}}, traits:['Mutable Melee +2'] };
  return { type:'blueprint', ...a, visibility:'private', show_server_publicly:false, item_name:'Rex Saddle', category:'saddle', quality_tier:'Ascendant', stats:{armor:124.0}, crafting_costs:{'Hide':18420,'Fiber':9850,'Metal Ingot':2640}, clipped_tooltip:true };
}

function runScan(sampleType) {
  if (sampleType) {
    const d = sampleDraft(sampleType);
    scan.image = d.type === 'dino' ? dinoProof(d) : bpProof(d);
    scan.imageName = d.type === 'dino' ? 'sample_dino_scan.jpg' : 'sample_blueprint_scan.jpg';
    scan.sample = sampleType;
  }
  if (!scan.image) return;
  scan.manual = false; scan.scanning = true; render();
  setTimeout(() => {
    const type = scan.sample || (Math.random() < 0.5 ? 'dino' : 'blueprint');
    const d = sampleDraft(type);
    // user-provided images: vary values a bit so repeat scans differ
    if (!scan.sample) {
      if (type === 'dino') { d.level = 220 + Math.floor(Math.random() * 120); d.final_stats.melee = 800 + Math.floor(Math.random() * 500); d.final_stats.hp = 25000 + Math.floor(Math.random() * 30000); }
      else { d.stats.armor = Math.round((90 + Math.random() * 40) * 10) / 10; }
    }
    scan.draft = d; scan.original = clone(d);
    scan.lowConf = type === 'dino' ? ['stat:melee', 'level'] : ['quality_tier', 'stat:armor'];
    scan.confirmed = new Set(); scan.scanning = false; scan.type = type;
    render();
  }, 1000);
}

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = 900; let { width: w, height: h } = img;
      const s = Math.min(1, max / Math.max(w, h)); w = Math.round(w * s); h = Math.round(h * s);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read image')); };
    img.src = url;
  });
}
async function handleFile(file) {
  if (!file || !file.type.startsWith('image/')) { toast('Please choose an image'); return; }
  try { scan.image = await compressImage(file); scan.imageName = file.name || 'photo.jpg'; scan.sample = null; scan.draft = null; render(); toast('Image ready — tap Run Mock AI Scan'); }
  catch (e) { toast(e.message); }
}

function saveDraft() {
  const d = scan.draft;
  const verification = scan.manual ? 'manual' : (scanEdited() ? 'edited_scan' : 'verified_scan');
  const base = { ...d, id: uid(d.type), owner_id: ME.owner_id, owner_handle: ME.owner_handle, tribe_name: ME.tribe_name, verification,
    source_image_url: scan.manual ? null : scan.image, created_at: Date.now() };
  if (d.type === 'dino') {
    if (!d.species) { toast('Species is required'); return; }
    base.level = Number(d.level) || 0; base.imprint_pct = Number(d.imprint_pct) || 0;
    base.final_stats = Object.fromEntries(DSTATS.map(([k]) => [k, Number(d.final_stats[k]) || 0]));
    if (typeof base.traits === 'string') base.traits = base.traits.split(',').map(s => s.trim()).filter(Boolean);
  } else {
    if (!d.item_name) { toast('Item name is required'); return; }
    base.stats = Object.fromEntries((BP_STATS_BY_CAT[d.category] || []).map(k => [k, Number((d.stats || {})[k]) || 0]));
    if (typeof d.crafting_costs_text === 'string') {
      const costs = {}; d.crafting_costs_text.split('\n').forEach(l => { const m = l.split(':'); if (m.length >= 2 && m[0].trim()) costs[m[0].trim()] = Number(m[1].replace(/[^\d.]/g, '')) || 0; });
      base.crafting_costs = Object.keys(costs).length ? costs : null;
    }
    delete base.crafting_costs_text;
  }
  if (!state.knownServers.some(s => s.server_name === base.server_name)) state.knownServers.push({ server_name: base.server_name, map: base.map, server_mode: base.server_mode });
  state.activeServer = { server_name: base.server_name, map: base.map, server_mode: base.server_mode };
  state.items.unshift(base);
  if (!saveState()) { state.items.shift(); return; }
  scan = { image:null, imageName:'', manual:false, type:'dino', draft:null, lowConf:[], confirmed:new Set(), scanning:false, sample:null };
  toast(`Saved · ${VERIF[verification]}`);
  go('vault');
}

/* ---- showcase ---- */
function renderShowcase() {
  const f = showcaseFilters; const q = f.q.trim().toLowerCase();
  let list = allItems().concat(state.leaderboard).filter(i => i.visibility === 'public');
  list = list.filter(i => (f.type === 'all' || i.type === f.type) && (!f.mode || i.server_mode === f.mode) && (!f.map || i.map === f.map) &&
    (!q || [itemTitle(i), i.nickname, i.map, i.owner_handle, i.tribe_name, i.quality_tier].join(' ').toLowerCase().includes(q)));
  if (route.arg) list.sort((a, b) => (b.id === route.arg) - (a.id === route.arg));
  return `<div class="page-head"><div><div class="eyebrow">Community Showcase</div><h1>Public Stat Cards</h1><p>Shareable cards from public vaults. Server names stay hidden unless the owner opts in.</p></div></div>
  <div class="filters">
    <div class="search"><input type="text" placeholder="Search showcase…" value="${esc(f.q)}" data-filter="q" data-scope-filter="showcase"></div>
    <select data-filter="type" data-scope-filter="showcase">${opt('all','All types',f.type)}${opt('dino','Dinos',f.type)}${opt('blueprint','Blueprints',f.type)}</select>
    <select data-filter="mode" data-scope-filter="showcase">${opt('','All server modes',f.mode)}${Object.entries(MODES).map(([k, v]) => opt(k, v, f.mode)).join('')}</select>
    <select data-filter="map" data-scope-filter="showcase">${opt('','All maps',f.map)}${MAPS.map(m => opt(m, m, f.map)).join('')}</select>
  </div>
  ${list.length ? `<div class="cards two">${list.map(shareCard).join('')}</div>` : `<div class="empty">No public items match. Toggle one of your vault items to <b>Public</b> to feature it here.</div>`}`;
}

/* ---- leaderboards ---- */
function renderLeaderboards() {
  const ui = state.ui; const mode = ui.lbTab;
  let subjects = lbSubjects(mode, ui.lbType);
  if (!subjects.includes(ui.lbSubject)) ui.lbSubject = subjects[0] || '';
  const stats = lbStatsFor(ui.lbType, ui.lbSubject, mode);
  if (!stats.includes(ui.lbStat)) ui.lbStat = stats[0];
  const rows = leaderboardRows(mode, ui.lbType, ui.lbSubject, ui.lbStat);
  const unit = statUnit(ui.lbType, ui.lbStat);
  const excluded = allItems().concat(state.leaderboard).filter(i => (i.server_mode !== 'official_pve' && i.server_mode !== 'official_pvp') || i.verification === 'manual').length;
  return `<div class="page-head"><div><div class="eyebrow">Leaderboards · Official Only</div><h1>${esc(MODES[mode])} Rankings</h1><p>Top scanned ${ui.lbType === 'dino' ? 'dinos' : 'blueprints'} on Official servers</p></div></div>
  <div class="tabs"><button type="button" class="pve ${mode === 'official_pve' ? 'active' : ''}" data-action="lb-tab" data-tab="official_pve">🟢 OFFICIAL PVE</button><button type="button" class="pvp ${mode === 'official_pvp' ? 'active' : ''}" data-action="lb-tab" data-tab="official_pvp">🔴 OFFICIAL PVP</button></div>
  <div class="filters" style="grid-template-columns:repeat(3,minmax(0,1fr))">
    <div class="seg" style="grid-column:1/-1;justify-self:start"><button type="button" data-action="lb-type" data-type="dino" class="${ui.lbType === 'dino' ? 'active' : ''}">Dinos</button><button type="button" data-action="lb-type" data-type="blueprint" class="${ui.lbType === 'blueprint' ? 'active' : ''}">Blueprints</button></div>
    <label class="f">${ui.lbType === 'dino' ? 'Species' : 'Blueprint item'}<select data-lb="lbSubject">${subjects.map(s => opt(s, s, ui.lbSubject)).join('')}</select></label>
    <label class="f">Stat<select data-lb="lbStat">${stats.map(k => opt(k, statLabel(ui.lbType, k), ui.lbStat)).join('')}</select></label>
  </div>
  <div class="note">⚖️ <span><b>Official servers only.</b> Unofficial, Small Tribes and Manual-entry items are excluded (${excluded} demo entries hidden) so rankings compare like-for-like stats with scan proof. Server names are hidden unless the owner opted in.</span></div>
  ${rows.length ? `<div style="overflow-x:auto"><table class="lb"><thead><tr><th>Rank</th><th>${esc(statLabel(ui.lbType, ui.lbStat))}</th><th>${ui.lbType === 'dino' ? 'Species' : 'Item'}</th><th class="hide-sm">Player / Tribe</th><th class="hide-sm">Verification</th><th>Proof</th><th></th></tr></thead><tbody>
    ${rows.map((r, n) => `<tr class="${n < 3 ? 'top' + (n + 1) : ''} ${isMine(r) ? 'mine' : ''}">
      <td class="rank">#${n + 1}</td>
      <td class="val">${fmtNum(statValue(r, ui.lbStat))}${unit}</td>
      <td><b>${esc(itemTitle(r))}</b>${r.nickname ? ` <span class="muted small">“${esc(r.nickname)}”</span>` : ''}${r.type === 'dino' ? ` <span class="muted small">Lv. ${esc(r.level)}</span>` : ` ${tierPill(r.quality_tier)}`}<div class="small muted hide-sm-off">🗺️ ${esc(r.map)}${r.show_server_publicly ? ' · ' + esc(r.server_name) : ''}</div><div class="small muted">${esc(r.owner_handle)}${r.tribe_name ? ' · ' + esc(r.tribe_name) : ''}</div><div class="only-mobile" style="margin-top:4px">${verPill(r.verification)}</div></td>
      <td class="hide-sm">${esc(r.owner_handle)}<div class="small muted">${esc(r.tribe_name || 'Solo')}</div></td>
      <td class="hide-sm">${verPill(r.verification)}</td>
      <td>${r.source_image_url ? `<button class="btn sm" type="button" data-action="proof" data-id="${r.id}">🖼️ View</button>` : '<span class="small faint">—</span>'}</td>
      <td><button class="btn sm ${state.flags[r.id] ? 'danger' : 'ghost'}" type="button" data-action="flag" data-id="${r.id}">${state.flags[r.id] ? '⚑ Flagged' : '⚐ Flag Entry'}</button></td>
    </tr>`).join('')}
  </tbody></table></div>` : `<div class="empty">No ranked entries for this combination yet.</div>`}`;
}

/* ---- tribe ---- */
function renderTribe() {
  const t = state.tribe; const link = `${location.origin}${location.pathname}#tribe/join-${t.invite_code}`;
  const shared = allItems().filter(i => i.tribe_name === t.name && (i.visibility === 'tribe' || i.visibility === 'public'));
  return `<div class="page-head"><div><div class="eyebrow">Tribe Workspace</div><h1>🛡️ ${esc(t.name)}</h1><p>${t.members.length} members · ${shared.length} shared items</p></div></div>
  <div class="scan-layout">
    <div class="panel"><div class="section-title" style="margin-top:0">Invite link <span class="pill locked">Invite-only</span></div>
      <div class="invite"><input type="text" readonly value="${esc(link)}" id="invite-link"><button class="btn sm primary" type="button" data-action="copy-invite">Copy</button></div>
      <div class="row" style="margin-top:8px"><button class="btn sm" type="button" data-action="new-invite">↻ Generate new link</button><span class="small muted">Mock link for testing — joining is disabled while sign-ups are closed.</span></div>
      <div class="section-title">Members</div>
      <div class="members">${t.members.map(m => `<div class="member"><span class="avatar">${esc(m.name[0])}</span><div><b>${esc(m.name)}</b> <span class="muted small">${esc(m.handle)}</span></div><span class="spacer"></span><span class="pill ${m.role === 'Owner' ? 'rank' : 'neutral'}">${esc(m.role)}</span></div>`).join('')}</div>
    </div>
    <div class="panel"><div class="section-title" style="margin-top:0">Roles</div>
      <div class="small muted"><b>Owner</b> manages members, roles and invites · <b>Admin</b> can invite and edit shared items · <b>Member</b> can add and view tribe items.</div>
      <hr class="sep"><div class="small muted">Items marked <span class="pill vis-tribe">🛡️ Tribe</span> or <span class="pill vis-public">🌐 Public</span> appear in the shared Tribe Vault below. Private items stay in each member's Solo Vault.</div></div>
  </div>
  <div class="section-title">Shared Tribe Vault</div>
  ${shared.length ? `<div class="cards">${shared.map(i => itemCard(i)).join('')}</div>` : `<div class="empty">No shared tribe items yet.</div>`}`;
}

/* ---- account ---- */
function renderAccount() {
  const mine = allItems().filter(isMine);
  return `<div class="page-head"><div><div class="eyebrow">Account</div><h1>Owner Account</h1><p>Discord sign-in &amp; user tracking</p></div><span class="pill locked">🔒 Invite-only · Sign-ups closed</span></div>
  <div class="scan-layout">
    <div class="panel">
      <div class="account-hero">${avatarHtml()}<div><div style="font-size:20px;font-weight:900">${esc(ME.name)} <span class="muted" style="font-weight:600">${esc(ME.owner_handle)}</span></div><div class="row" style="margin-top:4px"><span class="pill rank">Role: ${esc(ME.role)}</span><span class="pill ver-verified_scan">✓ Signed in with Discord</span></div></div></div>
      <hr class="sep">
      <dl class="kv">
        <dt>Discord</dt><dd>${esc(ME.owner_handle)}${ME.discord_id ? ` <span class="faint small">ID ${esc(ME.discord_id)}</span>` : ''}</dd>
        <dt>owner_id</dt><dd><code>${esc(ME.owner_id)}</code></dd>
        <dt>owner_handle</dt><dd>${esc(ME.owner_handle)}</dd>
        <dt>Tribe</dt><dd>${esc(state.tribe.name)}</dd>
        <dt>Session</dt><dd>Discord OAuth · signed session cookie (7 days)</dd>
        <dt>Access</dt><dd>App-level Discord login · allow-list: owner only</dd>
        <dt>Owned records</dt><dd>${mine.length} (${mine.filter(i => i.type === 'dino').length} dinos, ${mine.filter(i => i.type === 'blueprint').length} blueprints)</dd>
      </dl>
      <hr class="sep">
      <div class="row"><button class="btn sm danger" type="button" data-action="signout">Sign Out</button><button class="btn sm ghost" type="button" data-action="reset">Reset Sample Data</button></div>
    </div>
    <div class="panel">
      <div class="section-title" style="margin-top:0">Sign-in &amp; sign-ups</div>
      <div class="note info">🔐 <span>Sign-in is handled by this app with <b>Discord</b>. Access is limited to the owner. <b>Public sign-ups are disabled</b> — there is no create-account option.</span></div>
      <button class="btn block" type="button" disabled>Steam / Xbox login (later)</button>
      <button class="btn block" type="button" disabled style="margin-top:8px">Email magic link (later)</button>
      <p class="small muted">Every Dino and Blueprint stores <code>owner_id</code> and <code>owner_handle</code>, so records are tied to the Discord account that saved them.</p>
      <div class="section-title">Records by owner_id</div>
      <div class="members">${ownerSummary().map(o => `<div class="member"><div><b>${esc(o.handle)}</b><div class="small faint"><code>${esc(o.id)}</code></div></div><span class="spacer"></span><span class="pill neutral">${o.count} items</span></div>`).join('')}</div>
    </div>
  </div>`;
}
function ownerSummary() {
  const m = new Map();
  allItems().forEach(i => { const e = m.get(i.owner_id) || { id: i.owner_id, handle: i.owner_handle, count: 0 }; e.count++; m.set(i.owner_id, e); });
  return [...m.values()].sort((a, b) => b.count - a.count);
}
/* ---------------- modals ---------------- */
function openModal(title, body) {
  $('#modal-root').innerHTML = `<div class="modal-backdrop" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>${title}</h2><button class="icon-btn" type="button" data-action="close-modal-btn" aria-label="Close">✕</button></div><div class="modal-body">${body}</div></div></div>`;
  document.body.style.overflow = 'hidden';
}
function closeModal() { $('#modal-root').innerHTML = ''; document.body.style.overflow = ''; }

function detailModal(id) {
  const i = findItem(id); if (!i) return;
  const head = i.type === 'dino'
    ? `<h3 style="margin:0;font-size:22px">${esc(i.species)} <small class="muted" style="font-size:13px">Lv. ${esc(i.level)} · ${i.sex === 'F' ? 'Female' : 'Male'} · ${esc(i.imprint_pct ?? 0)}% Imprint</small></h3>${i.nickname ? `<div class="nick" style="color:var(--cyan)">“${esc(i.nickname)}”</div>` : ''}`
    : `<h3 style="margin:0;font-size:22px">${esc(i.item_name)} <small class="muted" style="font-size:13px">Blueprint · ${esc(CATS[i.category])}</small></h3>`;
  const costs = i.type === 'blueprint' && i.crafting_costs ? `<div class="section-title">Crafting costs${i.clipped_tooltip ? ' · clipped tooltip' : ''}</div>${Object.entries(i.crafting_costs).map(([k, v]) => `<div class="row small" style="justify-content:space-between"><span>${esc(k)}</span><b>${fmtNum(v)}</b></div>`).join('')}` : '';
  openModal(i.type === 'dino' ? 'Dino Details' : 'Blueprint Details', `
    <div class="row">${i.type === 'blueprint' ? tierPill(i.quality_tier) : ''}${modePill(i.server_mode)}${verPill(i.verification)}${visPill(i.visibility)}${typePill(i)}</div>
    <div style="margin-top:10px">${head}</div>
    <dl class="kv" style="margin-top:12px">
      <dt>Server</dt><dd>${esc(i.server_name)} ${i.show_server_publicly ? '<span class="pill neutral">shown publicly</span>' : '<span class="pill neutral">hidden on public cards</span>'}</dd>
      <dt>Map</dt><dd>${esc(i.map)}</dd>
      <dt>Owner</dt><dd>${esc(i.owner_handle)} <span class="faint small"><code>${esc(i.owner_id)}</code></span></dd>
      <dt>Tribe</dt><dd>${esc(i.tribe_name || '—')}</dd>
    </dl>
    <div class="section-title">${i.type === 'dino' ? 'Final stats' : 'Item stats'}</div>${i.type === 'dino' ? dinoStatsHtml(i) : bpStatsHtml(i)}
    ${i.type === 'dino' ? traitsHtml(i) : ''}${costs}
    ${isMine(i) ? `<label class="check" style="margin-top:12px"><input type="checkbox" data-action="toggle-show-server" data-id="${i.id}" ${i.show_server_publicly ? 'checked' : ''}> Show server name publicly</label>` : ''}
    <div class="section-title">Original scan proof</div>
    ${i.source_image_url ? `<img class="proof-full" src="${i.source_image_url}" alt="Original scan proof">` : `<div class="empty">Manual entry — no scan image.</div>`}
    <div class="row" style="margin-top:14px">
      ${isMine(i) ? `<button class="btn sm" type="button" data-action="move" data-id="${i.id}">⇄ Move Server</button>` : ''}
      <button class="btn sm" type="button" data-action="share" data-id="${i.id}">🔗 Copy Share Card Text / Link</button>
      <span class="spacer"></span>
      ${isMine(i) ? `<button class="btn sm danger" type="button" data-action="delete" data-id="${i.id}">Delete</button>` : ''}
    </div>`);
}
function proofModal(id) {
  const i = findItem(id); if (!i || !i.source_image_url) return;
  openModal('Scan Proof', `<div class="row" style="margin-bottom:10px">${verPill(i.verification)}${modePill(i.server_mode)}<span class="small muted">${esc(itemTitle(i))} · ${esc(i.owner_handle)}</span></div><img class="proof-full" src="${i.source_image_url}" alt="Original scan proof">`);
}
function moveModal(id) {
  const i = state.items.find(x => x.id === id); if (!i) return;
  openModal('Move to Server', `<p class="small muted" style="margin-top:0"><b>${esc(itemTitle(i))}</b> is currently on <b>${esc(i.server_name)}</b> (${esc(i.map)} · ${esc(MODES[i.server_mode])}).</p>
    <div class="section-title">Quick move to a known server</div>
    <div class="members">${knownServers().filter(s => s.server_name !== i.server_name).map(s => `<button type="button" class="member" style="text-align:left;width:100%" data-action="move-to" data-id="${i.id}" data-server="${esc(s.server_name)}"><span>🖥️</span><div><b>${esc(s.server_name)}</b><div class="small muted">${esc(s.map)}</div></div><span class="spacer"></span>${modePill(s.server_mode)}</button>`).join('')}</div>
    <div class="section-title">Or add a new server</div>
    <div class="grid-form">
      <label class="f full">Server name<input type="text" id="mv-name" placeholder="e.g. NA-PVE-Ragnarok0123"></label>
      <label class="f">Map<select id="mv-map">${MAPS.map(m => opt(m, m, i.map)).join('')}</select></label>
      <label class="f">Server mode<select id="mv-mode">${Object.entries(MODES).map(([k, v]) => opt(k, v, i.server_mode)).join('')}</select></label>
    </div>
    <div class="row" style="margin-top:12px"><button class="btn success" type="button" data-action="move-new" data-id="${i.id}">Move to new server</button></div>`);
}
function moveItem(id, srv) {
  const i = state.items.find(x => x.id === id); if (!i) return;
  Object.assign(i, { server_name: srv.server_name, map: srv.map, server_mode: srv.server_mode });
  if (!state.knownServers.some(s => s.server_name === srv.server_name)) state.knownServers.push({ ...srv });
  saveState(); closeModal(); render(); toast(`Moved to ${srv.server_name}`);
}

/* ---------------- render ---------------- */
function renderChrome() {
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === route.view));
  const u = $('.topbar-user');
  if (u && authUser) {
    u.title = `Signed in with Discord as ${ME.owner_handle}`;
    u.innerHTML = `${avatarHtml()}<span class="handle">${esc(ME.name)} · ${esc(ME.owner_handle)}<small>${esc(ME.role)} · Discord</small></span>`;
  }
}
function render() {
  parseHash();
  const app = $('#app');
  const views = { vault: renderVault, scan: renderScan, showcase: renderShowcase, leaderboards: renderLeaderboards, tribe: renderTribe, account: renderAccount };
  app.innerHTML = views[route.view]();
  renderChrome();
}

/* ---------------- events ---------------- */
function setDraftField(path, value, isCheck) {
  const d = scan.draft; if (!d) return;
  if (path === 'traits') { d.traits = value; return; }
  const parts = path.split('.');
  if (parts.length === 2) { d[parts[0]] = d[parts[0]] || {}; d[parts[0]][parts[1]] = value; }
  else d[path] = isCheck ? value : value;
  if (path.startsWith('stat:') || path.startsWith('final_stats.') || path.startsWith('stats.')) { const f = 'stat:' + parts[1]; if (scan.lowConf.includes(f)) scan.confirmed.add(f); }
  if (scan.lowConf.includes(path)) scan.confirmed.add(path);
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (e.target.closest('.topbar-user')) { go('account'); return; }
  if (!el) return;
  const a = el.dataset.action; const id = el.dataset.id;
  if (a === 'close-modal') { if (e.target === el) closeModal(); return; }
  if (a === 'close-modal-btn') { closeModal(); return; }
  if (a === 'reset') { if (confirm('Reset all sample data? Your locally saved scans and edits will be replaced.')) { state = sampleState(); saveState(); scan.draft = null; scan.image = null; closeModal(); render(); toast('Sample data reset'); } return; }
  if (a === 'detail') { detailModal(id); return; }
  if (a === 'proof') { proofModal(id); return; }
  if (a === 'move') { moveModal(id); return; }
  if (a === 'move-to') { const s = knownServers().find(x => x.server_name === el.dataset.server); if (s) moveItem(id, s); return; }
  if (a === 'move-new') { const name = $('#mv-name').value.trim(); if (!name) { toast('Enter a server name'); return; } moveItem(id, { server_name: name, map: $('#mv-map').value, server_mode: $('#mv-mode').value }); return; }
  if (a === 'vis') { const i = state.items.find(x => x.id === id); if (i && isMine(i)) { i.visibility = el.dataset.vis; saveState(); render(); toast(`Visibility: ${i.visibility}${i.visibility === 'public' ? ' · now in Showcase' : ''}`); } return; }
  if (a === 'delete') { if (confirm('Delete this item from your vault?')) { state.items = state.items.filter(x => x.id !== id); saveState(); closeModal(); render(); toast('Deleted'); } return; }
  if (a === 'share') { const i = findItem(id); if (i) copyText(shareText(i), 'Share card text + link copied'); return; }
  if (a === 'scope') { state.ui.vaultScope = el.dataset.scope; saveState(); render(); return; }
  if (a === 'clear-filters') { Object.assign(vaultFilters, { q:'', type:'all', server:'', map:'', mode:'', tier:'', vis:'' }); render(); return; }
  if (a === 'camera') { $('#file-camera').click(); return; }
  if (a === 'upload') { $('#file-upload').click(); return; }
  if (a === 'run-scan') { runScan(null); return; }
  if (a === 'sample-dino') { runScan('dino'); return; }
  if (a === 'sample-bp') { runScan('blueprint'); return; }
  if (a === 'manual') { scan.manual = true; scan.image = null; scan.sample = null; scan.draft = blankDraft(el.dataset.type); scan.original = null; scan.lowConf = []; scan.confirmed = new Set(); render(); return; }
  if (a === 'draft-type') { const t = el.dataset.type; if (scan.draft && scan.draft.type !== t) { const keep = { server_name: scan.draft.server_name, map: scan.draft.map, server_mode: scan.draft.server_mode }; scan.draft = { ...(scan.manual ? blankDraft(t) : sampleDraft(t)), ...keep }; if (!scan.manual) scan.original = clone(scan.draft); scan.lowConf = []; render(); } return; }
  if (a === 'confirm-field') { scan.confirmed.add(el.dataset.field); render(); return; }
  if (a === 'save-draft') { saveDraft(); return; }
  if (a === 'discard-draft') { scan.draft = null; scan.original = null; render(); return; }
  if (a === 'lb-tab') { state.ui.lbTab = el.dataset.tab; saveState(); render(); return; }
  if (a === 'lb-type') { state.ui.lbType = el.dataset.type; state.ui.lbSubject = ''; saveState(); render(); return; }
  if (a === 'flag') { state.flags[id] = !state.flags[id]; saveState(); render(); toast(state.flags[id] ? 'Entry flagged for review (demo)' : 'Flag removed'); return; }
  if (a === 'copy-invite') { copyText($('#invite-link').value, 'Invite link copied'); return; }
  if (a === 'new-invite') { state.tribe.invite_code = 'IRON-' + Math.random().toString(36).slice(2, 6).toUpperCase(); saveState(); render(); toast('New invite link generated'); return; }
  if (a === 'signout') { signOut(); return; }
  if (a === 'copy-pending-id') { copyPendingId(el); return; }
  if (a === 'switch-account') { switchAccount(); return; }
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.filter && t.tagName === 'INPUT') {
    const f = t.dataset.scopeFilter === 'vault' ? vaultFilters : showcaseFilters;
    f[t.dataset.filter] = t.value; const pos = t.selectionStart; render();
    const again = $(`[data-filter="${t.dataset.filter}"][data-scope-filter="${t.dataset.scopeFilter}"]`); if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch {} }
    return;
  }
  if (t.dataset.draft && scan.draft && (t.tagName === 'INPUT' && t.type !== 'checkbox' || t.tagName === 'TEXTAREA')) {
    setDraftField(t.dataset.draft, t.value);
    if (t.dataset.draft.startsWith('final_stats.') || t.dataset.draft.startsWith('stats.') || ['species','level','item_name'].includes(t.dataset.draft)) {
      const pill = $('.pill.neutral'); // update status lazily on change
    }
  }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.filter && t.tagName === 'SELECT') { const f = t.dataset.scopeFilter === 'vault' ? vaultFilters : showcaseFilters; f[t.dataset.filter] = t.value; render(); return; }
  if (t.dataset.active) {
    state.activeServer[t.dataset.active] = t.value;
    if (t.dataset.active === 'server_name') { const k = knownServers().find(s => s.server_name === t.value); if (k) { state.activeServer.map = k.map; state.activeServer.server_mode = k.server_mode; } }
    saveState(); render(); return;
  }
  if (t.dataset.lb) { state.ui[t.dataset.lb] = t.value; saveState(); render(); return; }
  if (t.dataset.action === 'toggle-show-server') { const i = state.items.find(x => x.id === t.dataset.id); if (i) { i.show_server_publicly = t.checked; saveState(); render(); toast(t.checked ? 'Server name will show publicly' : 'Server name hidden publicly'); } return; }
  if (t.dataset.draft && scan.draft) {
    if (t.type === 'checkbox') setDraftField(t.dataset.draft, t.checked, true);
    else setDraftField(t.dataset.draft, t.value);
    if (t.dataset.draft === 'category' && scan.draft.type === 'blueprint') { const s = {}; BP_STATS_BY_CAT[t.value].forEach(k => s[k] = (scan.draft.stats || {})[k] ?? ''); scan.draft.stats = s; }
    if (t.dataset.draft === 'server_name') { const k = knownServers().find(s => s.server_name === t.value); if (k) { scan.draft.map = k.map; scan.draft.server_mode = k.server_mode; } }
    render();
  }
});

['file-camera','file-upload'].forEach(id => $('#' + id).addEventListener('change', (e) => { handleFile(e.target.files[0]); e.target.value = ''; }));
document.addEventListener('dragover', (e) => { const dz = e.target.closest && e.target.closest('#dropzone'); if (dz) { e.preventDefault(); dz.classList.add('over'); } });
document.addEventListener('dragleave', (e) => { const dz = e.target.closest && e.target.closest('#dropzone'); if (dz) dz.classList.remove('over'); });
document.addEventListener('drop', (e) => { const dz = e.target.closest && e.target.closest('#dropzone'); if (dz) { e.preventDefault(); dz.classList.remove('over'); handleFile(e.dataTransfer.files[0]); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
window.addEventListener('hashchange', () => { if (!authUser) return; closeModal(); render(); window.scrollTo(0, 0); });

boot();
})();
