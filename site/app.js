/* Ark Manager — ASA dino & blueprint tracker (vanilla JS front end for /api/*) */
(() => {
'use strict';

const ME = { owner_id:null, owner_handle:'', name:'', username:'', role:'Member', isOwner:false, avatarUrl:null };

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
  ME.owner_id = String(user.id);
  ME.owner_handle = '@' + user.username;
  ME.username = user.username;
  ME.name = user.displayName || user.username;
  ME.avatarUrl = user.avatarUrl || null;
  ME.isOwner = !!user.isOwner;
  ME.role = ME.isOwner ? 'Owner' : 'Member';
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
      <span class="pill locked signin-badge">🔒 Private Beta · Invite-only</span>
      ${msg ? `<div class="auth-error" role="alert">${esc(msg)}</div>` : ''}
      <a class="btn discord block" href="/api/auth/login">
        ${DISCORD_ICON}
        <span>Sign in with Discord</span>
      </a>
      <p class="small muted signin-note">Access is limited to allow-listed Discord accounts.</p>
      ${canOfferInstall() ? '<button class="btn block ghost" type="button" data-action="install" style="margin-top:10px">📲 Install App</button>' : ''}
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
  parseHash();
  render();
  hideLoading();
  processJoin().then(refresh);
}
async function fetchMe() {
  try {
    const res = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return null;
    return await res.json();
  } catch { return null; }
}
async function boot() {
  captureJoin();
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
const MODES = { official_pve:'Official PvE', official_pvp:'Official PvP', unofficial_pve:'Unofficial PvE', unofficial_pvp:'Unofficial PvP', single_player:'Single Player' };
const ENV_FILTERS = [['','All environments'],['official_pve','Official PvE'],['official_pvp','Official PvP'],['unofficial','Unofficial'],['single_player','Single Player']];
const isUnofficial = (m) => m === 'unofficial_pve' || m === 'unofficial_pvp';
const envMatch = (mode, f) => !f || (f === 'unofficial' ? isUnofficial(mode) : mode === f);
const clusterKey = (v) => String(v || '').trim().toLowerCase();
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

/* ---------------- preferences (the only thing kept in the browser) ---------------- */
const PREF_KEY = 'ark-manager:prefs:v2';
const JOIN_KEY = 'ark_join';
const prefs = Object.assign({ activeServer: { server_name:'', map:'The Island', server_mode:'official_pve' }, vaultScope:'solo', lbTab:'official_pve', lbType:'dino', lbSubject:'', lbStat:'melee' },
  (() => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; } })());
prefs.activeServer = { cluster_name:'', ...prefs.activeServer };
if (!MODES[prefs.activeServer.server_mode]) prefs.activeServer.server_mode = 'unofficial_pve';
function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch {} }

/* ---------------- server data ---------------- */
const emptyData = () => ({ mine:[], tribeItems:[], servers:[], showcase:[], lb:null, tribe:{ tribe:null, members:[], invites:[] }, admin:null, scanInfo:null, loaded:new Set() });
let data = emptyData();
let pending = 0, loadSeq = 0;

function setStatus(text, kind = 'ok') {
  const el = $('#sync-status'); if (!el) return;
  el.textContent = text; el.dataset.kind = kind;
}
async function api(path, { method = 'GET', body } = {}) {
  pending++; setStatus(method === 'GET' ? 'Syncing…' : 'Saving…', 'busy');
  let failed = false;
  try {
    const res = await fetch(path, { method, credentials:'same-origin', cache:'no-store', headers: body ? { 'Content-Type':'application/json', accept:'application/json' } : { accept:'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const out = await res.json().catch(() => null);
    if (res.status === 401) { data = emptyData(); showSignIn(null); throw new Error('Please sign in again'); }
    if (!res.ok || !out) throw new Error((out && out.error) || 'Request failed (' + res.status + ')');
    return out;
  } catch (e) { failed = true; throw e; }
  finally { pending--; if (failed) setStatus('Could not sync', 'err'); else if (!pending) setStatus('Synced to your account'); }
}
const run = async (fn) => { try { await fn(); } catch (e) { console.warn(e); toast(e.message || 'Something went wrong'); } };

const loadSolo = async () => { const r = await api('/api/items?scope=solo'); data.mine = r.items; data.servers = r.knownServers; };
const loadTribe = async () => {
  const [t, items] = await Promise.all([api('/api/tribes'), api('/api/items?scope=tribe')]);
  data.tribe = t; data.tribeItems = items.items;
  items.knownServers.forEach(s => { if (!data.servers.some(x => x.server_name === s.server_name)) data.servers.push(s); });
};
const loaders = {
  vault: async () => { await loadSolo(); await loadTribe(); },
  scan: async () => { const [, info] = await Promise.all([loadSolo(), api('/api/scan')]); data.scanInfo = info; },
  showcase: async () => { const [r] = await Promise.all([api('/api/showcase'), loadSolo()]); data.showcase = r.items; },
  leaderboards: async () => {
    const q = new URLSearchParams({ mode: prefs.lbTab, item_type: prefs.lbType, subject: prefs.lbSubject || '', stat: prefs.lbStat || '' });
    const [r] = await Promise.all([api('/api/leaderboards?' + q), loadSolo()]);
    data.lb = r; prefs.lbSubject = r.subject; prefs.lbStat = r.stat; savePrefs();
  },
  tribe: async () => { await loadSolo(); await loadTribe(); },
  account: async () => {
    await loadSolo(); await loadTribe();
    const [admin, info] = await Promise.all([ME.isOwner ? api('/api/admin/allowlist') : null, api('/api/scan')]);
    data.admin = admin; data.scanInfo = info;
  },
};
async function refresh() {
  if (!authUser) return;
  const seq = ++loadSeq; const view = route.view;
  try { await loaders[view](); data.loaded.add(view); }
  catch (e) { console.warn(e); toast(e.message); }
  if (seq === loadSeq && authUser) render();
}

const uniqueById = (list) => [...new Map(list.map(i => [i.id, i])).values()];
const findItem = (id) => data.mine.find(i => i.id === id) || data.tribeItems.find(i => i.id === id) || data.showcase.find(i => i.id === id) || ((data.lb && data.lb.rows) || []).find(i => i.id === id);
const isMine = (i) => i.owner_id === ME.owner_id;
const tribeRole = (i) => { const t = data.tribe.tribe; return t && i.tribe_id === t.id && i.visibility !== 'private' && !i.sample ? t.my_role : null; };
const canEdit = (i) => isMine(i) || ['Owner','Admin'].includes(tribeRole(i));
const canDelete = (i) => isMine(i) || tribeRole(i) === 'Owner';
const itemTitle = (i) => i.type === 'dino' ? i.species : i.item_name;

/* ---------------- badges ---------------- */
const clusterNames = (lists) => [...new Map(lists.flat().filter(x => x && x.cluster_name).map(x => [clusterKey(x.cluster_name), x.cluster_name])).values()].sort();
const clusterPill = (i) => i.cluster_name ? `<span class="pill cluster">🔗 ${esc(i.cluster_name)}</span>` : '';
const myClusters = () => clusterNames([data.servers, data.mine, data.tribeItems]);
const clusterList = (id) => `<datalist id="${id}">${myClusters().map(c => `<option value="${esc(c)}">`).join('')}</datalist>`;
const serverList = (id, mode, cluster) => `<datalist id="${id}">${[...new Set(data.servers.filter(s => s.server_mode === mode && (!cluster || clusterKey(s.cluster_name) === clusterKey(cluster))).map(s => s.server_name))].map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
const modePill = (m) => `<span class="pill mode-${esc(m)}">${esc(MODES[m] || m)}</span>`;
const verPill = (v) => `<span class="pill ver-${esc(v)}">${v === 'verified_scan' ? '✓ ' : v === 'edited_scan' ? '✎ ' : ''}${esc(VERIF[v] || v)}</span>`;
const tierPill = (t) => `<span class="pill tier-${esc(tierKey(t))}">${esc(t)}</span>`;
const visPill = (v) => `<span class="pill vis-${esc(v)}">${VIS_ICON[v] || ''} ${esc(v)}</span>`;
const samplePill = (i) => i.sample ? '<span class="pill locked">Sample</span>' : '';
const typePill = (i) => i.type === 'dino'
  ? `<span class="pill neutral">Dino · ${esc(CAPTURE[i.capture_source] || 'Inventory')}</span>`
  : `<span class="pill neutral">Blueprint · ${esc(CATS[i.category])}</span>`;
const accentFor = (i) => i.type === 'blueprint' ? `var(--t-${tierKey(i.quality_tier)})` : i.server_mode.endsWith('_pvp') ? 'var(--red)' : 'var(--green)';

/* ---------------- stat rendering ---------------- */
function dinoStatsHtml(d, highlight) {
  const s = d.final_stats || {}; const pts = d.stat_points || {};
  const maxes = { hp: 120000, stamina: 5000, oxygen: 2000, food: 25000, weight: 4000, melee: 2000 };
  const colors = { hp:'#22c55e', stamina:'#38bdf8', oxygen:'#94a3b8', food:'#94a3b8', weight:'#38bdf8', melee:'#f5b324' };
  return `<div class="statgrid">${DSTATS.map(([k, label]) => {
    const p = pts[k];
    const pct = Math.max(4, Math.min(100, (Number(s[k]) || 0) / maxes[k] * 100));
    return `<div class="stat ${highlight === k ? 'hl' : ''}"><div class="k"><span>${label}</span>${p ? `<span class="pts">${esc(p.wild)}W${p.mutated ? ' +' + esc(p.mutated) + 'M' : ''}</span>` : ''}</div>
      <div class="v">${fmtNum(s[k])}${k === 'melee' ? '%' : ''}</div><div class="bar"><i style="width:${pct}%;--barc:${colors[k]}"></i></div></div>`;
  }).join('')}</div>`;
}
function bpStatsHtml(b, highlight) {
  const st = b.stats || {};
  return `<div class="statgrid">${(BP_STATS_BY_CAT[b.category] || []).map(k => `<div class="stat ${highlight === k ? 'hl' : ''}"><div class="k"><span>${esc(BP_STAT_LABELS[k])}</span></div><div class="v">${fmtNum(st[k])}${k === 'damage' ? '%' : ''}</div></div>`).join('')}</div>`;
}
const traitsHtml = (d) => (d.traits && d.traits.length) ? `<div class="traits">${d.traits.map(t => `<span class="trait">${esc(t)}</span>`).join('')}</div>` : '';
const costRows = (c) => Object.entries(c).map(([k, v]) => `<div class="row small" style="justify-content:space-between;padding:3px 0"><span>${esc(k)}</span><b>${fmtNum(v)}</b></div>`).join('');
const headHtml = (i) => i.type === 'dino'
  ? `<h3>${esc(i.species)}<small>Lv. ${esc(i.level)} · ${i.sex === 'F' ? 'Female' : 'Male'} · ${esc(i.imprint_pct ?? 0)}% Imprint</small></h3>${i.nickname ? `<div class="nick">“${esc(i.nickname)}”</div>` : ''}`
  : `<h3>${esc(i.item_name)}<small>Blueprint · ${esc(CATS[i.category])}</small></h3>`;

function itemCard(i) {
  return `<article class="item" style="--accent:${accentFor(i)}">
    <div class="item-body" data-action="detail" data-id="${esc(i.id)}">
      <div class="item-top">${i.type === 'blueprint' ? tierPill(i.quality_tier) : ''}${modePill(i.server_mode)}${clusterPill(i)}${verPill(i.verification)}${visPill(i.visibility)}${samplePill(i)}</div>
      ${headHtml(i)}
      <div class="meta">${i.server_name ? `<span>🖥️ <b>${esc(i.server_name)}</b></span>` : ''}<span>🗺️ <b>${esc(i.map)}</b></span><span>${esc(i.owner_handle)}${i.tribe_name ? ' · ' + esc(i.tribe_name) : ''}</span></div>
      ${i.type === 'dino' ? dinoStatsHtml(i) + traitsHtml(i) : bpStatsHtml(i)}
    </div>
    <div class="item-actions">
      ${isMine(i) ? `<div class="vis-toggle" title="Visibility">${['private','tribe','public'].map(v => `<button type="button" data-action="vis" data-id="${esc(i.id)}" data-vis="${v}" class="${i.visibility === v ? 'on ' + v : ''}">${VIS_ICON[v]} ${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div>` : ''}
      <span class="spacer"></span>
      ${canEdit(i) ? `<button class="btn sm" type="button" data-action="move" data-id="${esc(i.id)}">⇄ Move Server</button>` : ''}
      <button class="btn sm ghost" type="button" data-action="detail" data-id="${esc(i.id)}">Details</button>
    </div>
  </article>`;
}

function statLabel(type, k) { return type === 'dino' ? (DSTATS.find(s => s[0] === k) || [k, k])[1] : BP_STAT_LABELS[k]; }
const statValue = (i, k) => (i.type === 'dino' ? i.final_stats : i.stats || {})[k];
const statUnit = (type, k) => (type === 'dino' && k === 'melee') || (type === 'blueprint' && k === 'damage') ? '%' : '';

function proofNote(i) {
  if (i.sample) return ['Sample proof', 'Placeholder image, not a real scan'];
  if (i.verification === 'verified_scan') return ['Scan proof attached', 'AI-read · 0 manual edits'];
  if (i.verification === 'edited_scan') return ['Scan proof attached', 'AI-read · edited by hand'];
  return ['Photo attached', 'Stats entered by hand'];
}
function proofThumb(i) {
  if (!i.source_image_url) return `<div class="proof-thumb"><div class="ph">No scan</div><div><div class="small"><b>Manual entry</b></div><div class="small muted">No photo attached</div></div></div>`;
  const [a, b] = proofNote(i);
  return `<button type="button" class="proof-thumb" data-action="proof" data-id="${esc(i.id)}"><img src="${esc(i.source_image_url)}" alt="Original scan proof" loading="lazy"><div><div class="small"><b>${a}</b></div><div class="small muted">${b} · tap to view</div></div></button>`;
}
const flagButton = (i) => isMine(i) ? '' : `<button class="btn sm ${i.flagged_by_me ? 'danger' : 'ghost'}" type="button" data-action="flag" data-id="${esc(i.id)}">${i.flagged_by_me ? '⚑ Flagged' : '⚐ Flag'}${i.flag_count ? ' (' + esc(i.flag_count) + ')' : ''}</button>`;

function shareCard(i) {
  const serverLine = i.show_server_publicly && i.server_name ? ` · 🖥️ ${esc(i.server_name)}` : ' · 🖥️ <span class="faint">server hidden</span>';
  return `<article class="share" style="--accent:${accentFor(i)}">
    <div class="share-in">
      <div class="row"><div class="row">${i.type === 'blueprint' ? tierPill(i.quality_tier) : ''}${modePill(i.server_mode)}${clusterPill(i)}${verPill(i.verification)}${typePill(i)}${samplePill(i)}</div><span class="spacer"></span>${i.rank ? `<span class="pill rank">#${esc(i.rank.position)} ${esc(MODES[i.rank.mode])} · ${esc(statLabel(i.type, i.rank.stat))}</span>` : ''}</div>
      ${headHtml(i)}
      <div class="share-cols">
        <div><div class="section-title">${i.type === 'dino' ? 'Final Stats' + (i.stat_points ? ' &amp; Wild / Mutated Points' : '') : 'Item Stats'}</div>${i.type === 'dino' ? dinoStatsHtml(i) + traitsHtml(i) : bpStatsHtml(i)}</div>
        <div>${i.type === 'blueprint' && i.crafting_costs ? `<div class="section-title">Crafting Costs${i.clipped_tooltip ? ' · Clipped tooltip' : ''}</div><div class="panel" style="padding:8px 10px">${costRows(i.crafting_costs)}</div>` : ''}
          <div class="section-title">Proof</div>${proofThumb(i)}</div>
      </div>
    </div>
    <div class="share-foot"><span>${esc(i.owner_handle)}${i.tribe_name ? ' · Tribe: ' + esc(i.tribe_name) : ''} · 🗺️ ${esc(i.map)}${serverLine}</span><span>${i.sample ? 'SAMPLE DATA · ' : ''}ARK MANAGER</span></div>
    <div class="share-actions"><button class="btn sm primary" type="button" data-action="share" data-id="${esc(i.id)}">🔗 Copy Share Card Text / Link</button>${isMine(i) ? `<button class="btn sm" type="button" data-action="detail" data-id="${esc(i.id)}">Manage</button>` : flagButton(i)}</div>
  </article>`;
}

function shareText(i) {
  const lines = [`🦖 Ark Manager · ${i.type === 'dino' ? 'Dino' : 'Blueprint'} Card${i.sample ? ' (sample)' : ''}`];
  if (i.type === 'dino') {
    lines.push(`${i.species}${i.nickname ? ` “${i.nickname}”` : ''} · Lv. ${i.level} · ${i.sex === 'F' ? 'Female' : 'Male'} · ${i.imprint_pct ?? 0}% Imprint`);
    lines.push(DSTATS.map(([k, l]) => `${l}: ${fmtNum(i.final_stats[k])}${k === 'melee' ? '%' : ''}`).join(' | '));
    if (i.traits && i.traits.length) lines.push('Traits: ' + i.traits.join(', '));
  } else {
    lines.push(`${i.item_name} Blueprint · ${i.quality_tier} · ${CATS[i.category]}`);
    lines.push(BP_STATS_BY_CAT[i.category].map(k => `${BP_STAT_LABELS[k]}: ${fmtNum(i.stats[k])}${k === 'damage' ? '%' : ''}`).join(' | '));
  }
  lines.push(`${MODES[i.server_mode]} · ${i.map}${i.show_server_publicly && i.cluster_name ? ' · Cluster ' + i.cluster_name : ''}${i.show_server_publicly && i.server_name ? ' · ' + i.server_name : ''} · ${VERIF[i.verification]}`);
  lines.push(`${i.owner_handle}${i.tribe_name ? ' · ' + i.tribe_name : ''}`);
  lines.push(`${location.origin}/#showcase/${i.id}`);
  return lines.join('\n');
}

/* ---------------- routing ---------------- */
let route = { view: 'vault', arg: null };
function parseHash() {
  const [view, arg] = (location.hash || '#vault').slice(1).split('/');
  const views = ['vault','scan','showcase','leaderboards','tribe','account'];
  route = { view: views.includes(view) ? view : 'vault', arg: arg || null };
}
function go(v) { if (location.hash === '#' + v) { render(); refresh(); } else location.hash = '#' + v; }
function captureJoin() {
  const m = /^#join=([A-Za-z0-9]{4,16})/.exec(location.hash);
  if (!m) return false;
  try { sessionStorage.setItem(JOIN_KEY, m[1].toUpperCase()); } catch {}
  history.replaceState(null, '', location.pathname + location.search + '#tribe');
  return true;
}
async function processJoin() {
  let code = null;
  try { code = sessionStorage.getItem(JOIN_KEY); sessionStorage.removeItem(JOIN_KEY); } catch {}
  if (!code) return;
  await run(async () => {
    const r = await api('/api/tribes/join', { method:'POST', body:{ code } });
    toast(r.alreadyMember ? 'You are already in this tribe' : 'Joined ' + r.tribe.name);
  });
}

/* ---------------- filters ---------------- */
const vaultFilters = { q:'', type:'all', server:'', map:'', mode:'', cluster:'', tier:'', vis:'' };
const showcaseFilters = { q:'', type:'all', mode:'', cluster:'', map:'' };
function opt(v, label, cur) { return `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(label)}</option>`; }
const knownServers = () => data.servers;

// Switching environment drops a server name that belongs elsewhere; picking a known server fills map and cluster.
function applyLocationChange(target, key, value) {
  target[key] = value;
  if (key === 'server_mode') {
    if (!isUnofficial(value)) target.cluster_name = '';
    const here = data.servers.some(s => s.server_name === target.server_name && s.server_mode === value);
    const elsewhere = data.servers.some(s => s.server_name === target.server_name && s.server_mode !== value);
    if (target.server_name === 'Single Player' || (elsewhere && !here && !(target === scan.draft && scan.editing))) target.server_name = '';
  }
  if (key === 'server_name') {
    const k = data.servers.find(s => s.server_name === value && s.server_mode === target.server_mode);
    if (k) { target.map = k.map; if (k.cluster_name) target.cluster_name = k.cluster_name; }
  }
}

/* ---------------- vault ---------------- */
function renderVault() {
  const t = data.tribe.tribe; const scope = prefs.vaultScope;
  let list = scope === 'solo' ? data.mine : data.tribeItems;
  const f = vaultFilters; const q = f.q.trim().toLowerCase();
  list = list.filter(i =>
    (f.type === 'all' || i.type === f.type) && (!f.server || i.server_name === f.server) && (!f.map || i.map === f.map) && envMatch(i.server_mode, f.mode) && (!f.cluster || clusterKey(i.cluster_name) === clusterKey(f.cluster)) &&
    (!f.tier || i.quality_tier === f.tier) && (!f.vis || i.visibility === f.vis) &&
    (!q || [itemTitle(i), i.nickname, i.server_name, i.cluster_name, i.map, i.owner_handle, (i.traits || []).join(' '), i.quality_tier].join(' ').toLowerCase().includes(q)));
  const clusters = !f.mode || f.mode === 'unofficial' ? clusterNames([scope === 'solo' ? data.mine : data.tribeItems]) : [];
  const mine = data.mine;
  const counts = { dino: mine.filter(i => i.type === 'dino').length, bp: mine.filter(i => i.type === 'blueprint').length, servers: new Set(mine.map(i => i.server_name)).size };
  const total = (scope === 'solo' ? data.mine : data.tribeItems).length;
  const empty = scope === 'tribe' && !t ? `<div class="empty">You're not in a tribe yet. <a class="btn sm" href="#tribe">Create or join one</a></div>`
    : !total ? `<div class="empty"><p><b>Your vault is empty.</b> Scan your first dino or blueprint.</p><a class="btn primary" href="#scan">📷 Scan / Add</a> <button class="btn ghost" type="button" data-action="seed">Load Sample Items</button></div>`
    : `<div class="empty">No items match these filters. <button class="btn sm" type="button" data-action="clear-filters">Clear filters</button></div>`;
  return `
  <div class="page-head"><div><div class="eyebrow">My Vault</div><h1>${scope === 'solo' ? 'Solo Vault' : 'Tribe Vault' + (t ? ' · ' + esc(t.name) : '')}</h1>
    <p>${counts.dino} dinos · ${counts.bp} blueprints · across ${counts.servers} servers</p></div>
    <div class="row"><div class="seg"><button type="button" data-action="scope" data-scope="solo" class="${scope === 'solo' ? 'active' : ''}">Solo</button><button type="button" data-action="scope" data-scope="tribe" class="${scope === 'tribe' ? 'active' : ''}">Tribe</button></div>
    <a class="btn primary" href="#scan">📷 Scan / Add</a></div></div>
  <div class="filters">
    <div class="search"><input type="text" placeholder="Search species, nickname, server, trait…" value="${esc(f.q)}" data-filter="q" data-scope-filter="vault"></div>
    <select data-filter="type" data-scope-filter="vault">${opt('all','All types',f.type)}${opt('dino','Dinos',f.type)}${opt('blueprint','Blueprints',f.type)}</select>
    <select data-filter="server" data-scope-filter="vault">${opt('','All servers',f.server)}${[...new Set(knownServers().map(s => s.server_name))].map(n => opt(n, n, f.server)).join('')}</select>
    <select data-filter="map" data-scope-filter="vault">${opt('','All maps',f.map)}${MAPS.map(m => opt(m, m, f.map)).join('')}</select>
    <select data-filter="mode" data-scope-filter="vault">${ENV_FILTERS.map(([k, v]) => opt(k, v, f.mode)).join('')}</select>
    ${clusters.length ? `<select data-filter="cluster" data-scope-filter="vault">${opt('','All clusters',f.cluster)}${clusters.map(c => opt(c, 'Cluster: ' + c, f.cluster)).join('')}</select>` : ''}
    <select data-filter="tier" data-scope-filter="vault">${opt('','Any quality tier',f.tier)}${TIERS.map(x => opt(x, x, f.tier)).join('')}</select>
    <select data-filter="vis" data-scope-filter="vault">${opt('','Any visibility',f.vis)}${opt('private','Private',f.vis)}${opt('tribe','Tribe',f.vis)}${opt('public','Public',f.vis)}</select>
  </div>
  <div class="legend">${TIERS.map(x => `<span style="color:var(--t-${tierKey(x)})">${x}</span>`).join('')}</div>
  <div class="row small muted" style="margin-bottom:10px">${list.length} item${list.length === 1 ? '' : 's'} shown ${scope === 'tribe' ? '· tribe view shows tribe/public items plus your own' : ''}</div>
  ${list.length ? `<div class="cards">${list.map(itemCard).join('')}</div>` : empty}`;
}

/* ---------------- scan / edit ---------------- */
const freshScan = () => ({ image:null, imageName:'', imageId:null, scanId:null, hint:'', manual:true, draft:null, original:null, lowConf:[], confirmed:new Set(), warnings:[], message:'', scanning:false, saving:false, editing:null });
let scan = freshScan();

function activeServerBar() {
  const a = prefs.activeServer;
  return `<div class="active-server">
    <div class="as-title"><span>📌 Active Server</span><span class="spacer"></span>${modePill(a.server_mode)}<span class="faint" style="letter-spacing:0;text-transform:none;font-weight:600">remembered on this device</span></div>
    <div class="as-grid">
      <label class="f">Environment<select data-active="server_mode">${Object.entries(MODES).map(([k, v]) => opt(k, v, a.server_mode)).join('')}</select></label>
      ${isUnofficial(a.server_mode) ? `<label class="f">Cluster name (optional)<input type="text" list="cluster-list-active" maxlength="60" value="${esc(a.cluster_name)}" data-active="cluster_name" placeholder="e.g. Passaro Cluster">${clusterList('cluster-list-active')}</label>` : ''}
      <label class="f">${a.server_mode === 'single_player' ? 'World name (optional)' : 'Server name'}<input type="text" list="server-list-active" value="${esc(a.server_name)}" data-active="server_name" placeholder="${a.server_mode === 'single_player' ? 'Single Player' : 'e.g. NA-PVE-TheIsland5042'}">${serverList('server-list-active', a.server_mode, a.cluster_name)}</label>
      <label class="f">Map<select data-active="map">${MAPS.map(m => opt(m, m, a.map)).join('')}</select></label>
    </div></div>`;
}

function renderScan() {
  let body = '';
  const info = data.scanInfo;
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
        ${scan.image ? `<div class="preview"><img src="${scan.image}" alt="Selected scan preview"><span class="pill ver-verified_scan tag">Preview · ${esc(scan.imageName || 'image')}</span>${scan.scanning ? '<div class="scanline"></div><div class="scanning">ANALYZING STAT SCREEN…</div>' : ''}</div>` : ''}
        <div class="row" style="margin-top:12px">
          <select data-scan-hint style="width:auto">${opt('','Auto-detect',scan.hint)}${opt('dino','Dino',scan.hint)}${opt('blueprint','Blueprint',scan.hint)}</select>
          <button class="btn success" type="button" data-action="run-scan" ${(!scan.image || scan.scanning) ? 'disabled' : ''}>✨ Scan with AI</button>
        </div>
        <hr class="sep">
        <div class="row"><span class="small muted">Or enter stats by hand:</span><span class="spacer"></span>
          <button class="btn sm" type="button" data-action="manual" data-type="dino">✍️ Manual Dino</button>
          <button class="btn sm" type="button" data-action="manual" data-type="blueprint">✍️ Manual Blueprint</button></div>
      </div>
      <div class="panel">
        <div class="section-title" style="margin-top:0">How verification works</div>
        <div class="row" style="margin-bottom:6px">${verPill('verified_scan')}<span class="small muted">saved exactly as the AI read it</span></div>
        <div class="row" style="margin-bottom:6px">${verPill('edited_scan')}<span class="small muted">any scanned stat changed by hand</span></div>
        <div class="row" style="margin-bottom:6px">${verPill('manual')}<span class="small muted">typed by hand, with or without a photo (not ranked)</span></div>
        <hr class="sep">
        <p class="small muted" style="margin:0">${!info ? '' : info.configured ? 'AI reader: ' + esc(info.label) + '.' : 'AI reading is not set up yet; photos can still be attached to hand-entered stats.'} Photos are resized in your browser before upload.</p>
      </div>
    </div>`;
  }
  return `<div class="page-head"><div><div class="eyebrow">${scan.editing ? 'Edit Item' : 'Scan / Add Item'}</div><h1>${scan.editing ? 'Edit stats' : 'Scan a Dino or Blueprint'}</h1><p>Confirm &amp; edit before saving</p></div></div>
  ${scan.editing ? '' : activeServerBar()}${body}`;
}

function lowTag(field) {
  if (!scan.lowConf.includes(field)) return '';
  const ok = scan.confirmed.has(field);
  return `<span class="lowconf-tag ${ok ? 'ok' : ''}" data-action="confirm-field" data-field="${esc(field)}">${ok ? '✓ Confirmed' : '⚠ Low confidence · tap to verify'}</span>`;
}
function fld(label, field, inputHtml) {
  const low = scan.lowConf.includes(field) && !scan.confirmed.has(field);
  return `<label class="f ${low ? 'lowconf' : ''}" style="${low ? 'border:1px solid;border-radius:12px;padding:6px' : ''}"><span class="row" style="justify-content:space-between"><span>${label}</span>${lowTag(field)}</span>${inputHtml}</label>`;
}

function saveLabel() {
  if (scan.editing) return scan.editing.verification === 'manual' ? 'MANUAL' : (scan.editing.verification === 'edited_scan' || scan.draft.server_mode !== scan.editing.server_mode || scanEdited()) ? 'EDITED SCAN' : 'VERIFIED SCAN';
  return scan.manual ? 'MANUAL' : scanEdited() ? 'EDITED SCAN' : 'VERIFIED SCAN';
}

function confirmCard() {
  const d = scan.draft; const isDino = d.type === 'dino'; const own = !scan.editing || isMine(scan.editing);
  const common = `
    <div class="section-title">Location &amp; sharing</div>
    <div class="grid-form">
      <label class="f">Environment<select data-draft="server_mode">${Object.entries(MODES).map(([k, v]) => opt(k, v, d.server_mode)).join('')}</select></label>
      ${isUnofficial(d.server_mode) ? `<label class="f">Cluster name (optional)<input type="text" list="cluster-list" maxlength="60" value="${esc(d.cluster_name || '')}" data-draft="cluster_name">${clusterList('cluster-list')}</label>` : ''}
      ${fld(d.server_mode === 'single_player' ? 'World name (optional)' : 'Server name', 'server_name', `<input type="text" list="server-list" value="${esc(d.server_name)}" data-draft="server_name" placeholder="${d.server_mode === 'single_player' ? 'Single Player' : ''}">`)}${serverList('server-list', d.server_mode, d.cluster_name)}
      <label class="f">Map<select data-draft="map">${MAPS.map(m => opt(m, m, d.map)).join('')}</select></label>
      ${own ? `<label class="f">Visibility<select data-draft="visibility">${opt('private','🔒 Private',d.visibility)}${opt('tribe','🛡️ Tribe',d.visibility)}${opt('public','🌐 Public',d.visibility)}</select></label>
      <label class="check full"><input type="checkbox" data-draft="show_server_publicly" ${d.show_server_publicly ? 'checked' : ''}> Show server name on public showcase/leaderboard cards <span class="faint small">(off by default)</span></label>` : ''}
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
    <div class="section-title">Traits (comma separated, optional)</div><input type="text" value="${esc([].concat(d.traits || []).join(', '))}" data-draft="traits" placeholder="e.g. Mutable Melee +2, Vampiric">`;
  } else {
    specific = `<div class="section-title">Blueprint</div><div class="grid-form">
      ${fld('Item name', 'item_name', `<input type="text" value="${esc(d.item_name)}" data-draft="item_name">`)}
      <label class="f">Category<select data-draft="category">${Object.entries(CATS).map(([k, v]) => opt(k, v, d.category)).join('')}</select></label>
      ${fld('Quality tier', 'quality_tier', `<select data-draft="quality_tier">${TIERS.map(x => opt(x, x, d.quality_tier)).join('')}</select>`)}
    </div>
    <div class="section-title">Item stats</div><div class="grid-form">
      ${(BP_STATS_BY_CAT[d.category] || []).map(k => fld(BP_STAT_LABELS[k], 'stat:' + k, `<input type="number" step="any" value="${esc((d.stats || {})[k] ?? '')}" data-draft="stats.${k}">`)).join('')}
    </div>
    <div class="section-title">Crafting costs (optional)</div>
    <div class="grid-form">
      <label class="f full">One per line, e.g. “Hide: 18420”<textarea rows="3" data-draft="crafting_costs_text">${esc(d.crafting_costs_text ?? Object.entries(d.crafting_costs || {}).map(([k, v]) => `${k}: ${v}`).join('\n'))}</textarea></label>
      <label class="check full"><input type="checkbox" data-draft="clipped_tooltip" ${d.clipped_tooltip ? 'checked' : ''}> Clipped tooltip (cost list was cut off in the screenshot)</label>
    </div>`;
  }
  const todo = scan.lowConf.filter(f => !scan.confirmed.has(f)).length;
  return `<div class="panel">
    <div class="row"><div><div class="eyebrow">Confirm &amp; Edit Card</div><h2 style="margin:2px 0 0;font-size:20px">${scan.editing ? esc(itemTitle(scan.editing)) : scan.manual ? 'Manual entry' : 'Review extracted stats'}</h2></div><span class="spacer"></span>
      ${scan.editing ? '' : `<div class="seg"><button type="button" data-action="draft-type" data-type="dino" class="${isDino ? 'active' : ''}">Dino</button><button type="button" data-action="draft-type" data-type="blueprint" class="${!isDino ? 'active' : ''}">Blueprint</button></div>`}</div>
    ${scan.editing && d.server_mode !== scan.editing.server_mode ? `<div class="note" style="margin-top:10px">⚠️ <span>Items can't transfer between environments in-game, so change this only to fix a data entry mistake. An entry whose environment was changed does not rank on Official leaderboards.</span></div>` : ''}
    ${scan.message ? `<div class="note info" style="margin-top:10px">ℹ️ <span>${esc(scan.message)}</span></div>` : ''}
    ${scan.warnings.map(w => `<div class="note" style="margin-top:8px">⚠️ <span>${esc(w)}</span></div>`).join('')}
    <div class="row" style="margin-top:10px"><span class="pill neutral">Will save as: ${saveLabel()}</span>${modePill(d.server_mode)}
      ${scan.lowConf.length ? `<span class="pill locked">${todo ? todo + ' low-confidence field' + (todo > 1 ? 's' : '') + ' to verify' : 'All flagged fields confirmed'}</span>` : ''}</div>
    ${scan.image ? `<div class="preview" style="max-width:420px"><img src="${scan.image}" alt="Scan proof"><span class="pill ver-verified_scan tag">Proof photo</span></div>` : ''}
    ${specific}${common}
    <div class="row" style="margin-top:16px"><button class="btn success" type="button" data-action="save-draft" ${scan.saving ? 'disabled' : ''}>💾 ${scan.saving ? 'Saving…' : scan.editing ? 'Save changes' : 'Save to Vault'}</button><button class="btn ghost" type="button" data-action="discard-draft">${scan.editing ? 'Cancel' : 'Discard'}</button></div>
  </div>`;
}

function scanEdited() {
  const d = scan.draft, o = scan.original;
  if (!d || !o) return false;
  if (['species','level','item_name','quality_tier','category'].some(k => String(d[k] ?? '').toLowerCase() !== String(o[k] ?? '').toLowerCase())) return true;
  if (d.type === 'dino') return DSTATS.some(([k]) => Number(d.final_stats[k]) !== Number(o.final_stats[k]));
  return (BP_STATS_BY_CAT[d.category] || []).some(k => Number((d.stats || {})[k]) !== Number((o.stats || {})[k]));
}

function blankDraft(type) {
  const base = { type, ...prefs.activeServer, visibility:'private', show_server_publicly:false };
  return type === 'dino'
    ? { ...base, species:'', nickname:'', level:'', sex:'F', imprint_pct:0, capture_source:'inventory', final_stats:{hp:'',stamina:'',oxygen:'',food:'',weight:'',melee:''}, traits:[] }
    : { ...base, item_name:'', category:'saddle', quality_tier:'Journeyman', stats:{}, crafting_costs:null, clipped_tooltip:false };
}

async function runScan() {
  if (!scan.image || scan.scanning) return;
  const current = scan;
  scan.scanning = true; render();
  try {
    const r = await api('/api/scan', { method:'POST', body:{ dataUrl: current.image, hintType: current.hint || undefined } });
    if (scan !== current) return;
    scan.confirmed = new Set();
    if (r.ok) {
      scan.draft = { ...blankDraft(r.item_type), ...r.draft, type: r.item_type };
      scan.original = clone(scan.draft); scan.scanId = r.scan_id; scan.manual = false;
      scan.lowConf = r.low_confidence || []; scan.warnings = r.warnings || []; scan.message = '';
    } else {
      scan.draft = blankDraft(current.hint || 'dino'); scan.original = null; scan.scanId = null; scan.manual = true;
      scan.lowConf = []; scan.warnings = []; scan.message = r.message;
    }
  } catch (e) { toast(e.message); }
  if (scan === current) { scan.scanning = false; if (route.view === 'scan') render(); }
}

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      let out = '';
      for (const [max, q] of [[1600, 0.82], [1280, 0.75], [1000, 0.65]]) {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
        out = c.toDataURL('image/jpeg', q);
        if (out.length < 900000) break;
      }
      URL.revokeObjectURL(url);
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read image')); };
    img.src = url;
  });
}
async function handleFile(file) {
  if (!authUser || !file || !file.type.startsWith('image/')) { toast('Please choose an image'); return; }
  try {
    const image = await compressImage(file);
    scan = { ...freshScan(), hint: scan.hint, image, imageName: file.name || 'photo.jpg' };
    render(); toast('Image ready — tap Scan with AI');
  } catch (e) { toast(e.message); }
}

function parseCosts(text) {
  const costs = {};
  String(text).split('\n').forEach(l => { const at = l.lastIndexOf(':'); if (at > 0 && l.slice(0, at).trim()) costs[l.slice(0, at).trim()] = Number(l.slice(at + 1).replace(/[^\d.]/g, '')) || 0; });
  return Object.keys(costs).length ? costs : null;
}
async function saveDraft() {
  const current = scan, d = current.draft;
  if (current.saving) return;
  if (d.type === 'dino' && !String(d.species).trim()) { toast('Species is required'); return; }
  if (d.type === 'blueprint' && !String(d.item_name).trim()) { toast('Item name is required'); return; }
  if (d.server_mode !== 'single_player' && !String(d.server_name).trim()) { toast('Server name is required'); return; }
  const body = d.type === 'dino'
    ? Object.fromEntries(['species','nickname','level','sex','imprint_pct','capture_source','final_stats','stat_points','traits'].map(k => [k, d[k]]))
    : { item_name:d.item_name, category:d.category, quality_tier:d.quality_tier, stats:d.stats, clipped_tooltip:d.clipped_tooltip,
        crafting_costs: typeof d.crafting_costs_text === 'string' ? parseCosts(d.crafting_costs_text) : d.crafting_costs };
  Object.assign(body, { server_name:d.server_name, map:d.map, server_mode:d.server_mode, cluster_name: isUnofficial(d.server_mode) ? d.cluster_name || '' : '' });
  if (current.editing) body.action = 'edit';
  if (!current.editing || isMine(current.editing)) Object.assign(body, { visibility:d.visibility, show_server_publicly: !!d.show_server_publicly });
  current.saving = true; render();
  try {
    let saved;
    if (current.editing) saved = (await api('/api/items/' + current.editing.id, { method:'PATCH', body })).item;
    else {
      if (current.image && !current.imageId) current.imageId = (await api('/api/images', { method:'POST', body:{ dataUrl: current.image } })).id;
      saved = (await api('/api/items', { method:'POST', body:{ ...body, item_type:d.type, image_id: current.imageId, scan_id: current.scanId } })).item;
      prefs.activeServer = { server_name: saved.server_name, map: saved.map, server_mode: saved.server_mode, cluster_name: saved.cluster_name || '' }; savePrefs();
    }
    scan = freshScan();
    toast('Saved · ' + VERIF[saved.verification]);
    go('vault');
  } catch (e) { current.saving = false; toast(e.message); render(); }
}
function editItem(id) {
  const i = findItem(id); if (!i || !canEdit(i)) return;
  scan = { ...freshScan(), editing: i, draft: clone(i), original: clone(i), manual: i.verification === 'manual' };
  closeModal(); go('scan');
}

/* ---------------- showcase ---------------- */
function renderShowcase() {
  const f = showcaseFilters; const q = f.q.trim().toLowerCase();
  const list = data.showcase.filter(i => (f.type === 'all' || i.type === f.type) && envMatch(i.server_mode, f.mode) && (!f.cluster || clusterKey(i.cluster_name) === clusterKey(f.cluster)) && (!f.map || i.map === f.map) &&
    (!q || [itemTitle(i), i.nickname, i.cluster_name, i.map, i.owner_handle, i.tribe_name, i.quality_tier].join(' ').toLowerCase().includes(q)));
  if (route.arg) list.sort((a, b) => (b.id === route.arg) - (a.id === route.arg));
  return `<div class="page-head"><div><div class="eyebrow">Community Showcase</div><h1>Public Stat Cards</h1><p>Cards from public vaults. Server names stay hidden unless the owner opts in.</p></div></div>
  <div class="filters">
    <div class="search"><input type="text" placeholder="Search showcase…" value="${esc(f.q)}" data-filter="q" data-scope-filter="showcase"></div>
    <select data-filter="type" data-scope-filter="showcase">${opt('all','All types',f.type)}${opt('dino','Dinos',f.type)}${opt('blueprint','Blueprints',f.type)}</select>
    <select data-filter="mode" data-scope-filter="showcase">${ENV_FILTERS.map(([k, v]) => opt(k, v, f.mode)).join('')}</select>
    ${(!f.mode || f.mode === 'unofficial') && clusterNames([data.showcase]).length ? `<select data-filter="cluster" data-scope-filter="showcase">${opt('','All clusters',f.cluster)}${clusterNames([data.showcase]).map(c => opt(c, 'Cluster: ' + c, f.cluster)).join('')}</select>` : ''}
    <select data-filter="map" data-scope-filter="showcase">${opt('','All maps',f.map)}${MAPS.map(m => opt(m, m, f.map)).join('')}</select>
  </div>
  ${list.length ? `<div class="cards two">${list.map(shareCard).join('')}</div>` : '<div class="empty">No public items yet. Set one of your vault items to <b>Public</b> to feature it here.</div>'}`;
}

/* ---------------- leaderboards ---------------- */
function renderLeaderboards() {
  const mode = prefs.lbTab, type = prefs.lbType;
  const lb = data.lb && data.lb.mode === mode && data.lb.item_type === type ? data.lb : { rows:[], subjects:[], stats:[], subject:'', stat:'' };
  const unit = statUnit(type, lb.stat);
  return `<div class="page-head"><div><div class="eyebrow">Leaderboards · Official Only</div><h1>${esc(MODES[mode])} Rankings</h1><p>Top scanned ${type === 'dino' ? 'dinos' : 'blueprints'} on Official servers</p></div></div>
  <div class="tabs"><button type="button" class="pve ${mode === 'official_pve' ? 'active' : ''}" data-action="lb-tab" data-tab="official_pve">🟢 OFFICIAL PVE</button><button type="button" class="pvp ${mode === 'official_pvp' ? 'active' : ''}" data-action="lb-tab" data-tab="official_pvp">🔴 OFFICIAL PVP</button></div>
  <div class="filters" style="grid-template-columns:repeat(3,minmax(0,1fr))">
    <div class="seg" style="grid-column:1/-1;justify-self:start"><button type="button" data-action="lb-type" data-type="dino" class="${type === 'dino' ? 'active' : ''}">Dinos</button><button type="button" data-action="lb-type" data-type="blueprint" class="${type === 'blueprint' ? 'active' : ''}">Blueprints</button></div>
    <label class="f">${type === 'dino' ? 'Species' : 'Blueprint item'}<select data-lb="lbSubject">${lb.subjects.map(s => opt(s, s, lb.subject)).join('')}</select></label>
    <label class="f">Stat<select data-lb="lbStat">${lb.stats.map(k => opt(k, statLabel(type, k), lb.stat)).join('')}</select></label>
  </div>
  <div class="note">⚖️ <span><b>Official servers only.</b> Entries must be public, AI-scanned and have a proof photo. Unofficial, Single Player and manual entries never rank.</span></div>
  ${lb.rows.length ? `<div style="overflow-x:auto"><table class="lb"><thead><tr><th>Rank</th><th>${esc(statLabel(type, lb.stat))}</th><th>${type === 'dino' ? 'Species' : 'Item'}</th><th class="hide-sm">Player / Tribe</th><th class="hide-sm">Verification</th><th>Proof</th><th></th></tr></thead><tbody>
    ${lb.rows.map((r, n) => `<tr class="${n < 3 ? 'top' + (n + 1) : ''} ${isMine(r) ? 'mine' : ''}">
      <td class="rank">#${n + 1}</td>
      <td class="val">${fmtNum(statValue(r, lb.stat))}${unit}</td>
      <td><b>${esc(itemTitle(r))}</b>${r.nickname ? ` <span class="muted small">“${esc(r.nickname)}”</span>` : ''}${r.type === 'dino' ? ` <span class="muted small">Lv. ${esc(r.level)}</span>` : ` ${tierPill(r.quality_tier)}`} ${samplePill(r)}<div class="small muted">🗺️ ${esc(r.map)}${r.show_server_publicly && r.server_name ? ' · ' + esc(r.server_name) : ''}</div><div class="small muted">${esc(r.owner_handle)}${r.tribe_name ? ' · ' + esc(r.tribe_name) : ''}</div><div class="only-mobile" style="margin-top:4px">${verPill(r.verification)}</div></td>
      <td class="hide-sm">${esc(r.owner_handle)}<div class="small muted">${esc(r.tribe_name || 'Solo')}</div></td>
      <td class="hide-sm">${verPill(r.verification)}</td>
      <td><button class="btn sm" type="button" data-action="proof" data-id="${esc(r.id)}">🖼️ View</button></td>
      <td>${flagButton(r)}</td>
    </tr>`).join('')}
  </tbody></table></div>` : '<div class="empty">No ranked entries yet. Public, AI-scanned Official items show up here.</div>'}`;
}

/* ---------------- tribe ---------------- */
function renderTribe() {
  const { tribe: t, members, invites } = data.tribe;
  if (!t) return `<div class="page-head"><div><div class="eyebrow">Tribe Workspace</div><h1>🛡️ Your tribe</h1><p>Create one, or join with an invite link</p></div></div>
  <div class="scan-layout">
    <div class="panel"><div class="section-title" style="margin-top:0">Create a tribe</div>
      <div class="invite"><input type="text" id="tribe-name" maxlength="40" placeholder="Tribe name"><button class="btn sm primary" type="button" data-action="tribe-save">Create</button></div></div>
    <div class="panel"><div class="section-title" style="margin-top:0">Join a tribe</div>
      <div class="invite"><input type="text" id="join-code" maxlength="80" placeholder="Invite code or link"><button class="btn sm primary" type="button" data-action="tribe-join">Join</button></div></div>
  </div>`;
  const manager = t.my_role === 'Owner' || t.my_role === 'Admin';
  const shared = data.tribeItems.filter(i => i.visibility !== 'private');
  return `<div class="page-head"><div><div class="eyebrow">Tribe Workspace</div><h1>🛡️ ${esc(t.name)}</h1><p>${members.length} member${members.length === 1 ? '' : 's'} · ${shared.length} shared items · you are ${esc(t.my_role)}</p></div></div>
  <div class="scan-layout">
    <div class="panel">${manager ? `<div class="section-title" style="margin-top:0">Invite links <span class="pill locked">14 days · 25 uses</span></div>
      ${invites.map(v => `<div class="invite" style="margin-bottom:8px"><input type="text" readonly value="${esc(v.link)}"><button class="btn sm primary" type="button" data-action="copy-invite" data-link="${esc(v.link)}">Copy</button><button class="btn sm ghost" type="button" data-action="revoke-invite" data-code="${esc(v.code)}">Revoke</button></div>`).join('')}
      <button class="btn sm" type="button" data-action="new-invite">+ New invite link</button>
      <p class="small muted">Friends must also be on the beta allowlist to sign in (unless sign-ups are open).</p>` : ''}
      <div class="section-title">Members</div>
      <div class="members">${members.map(m => `<div class="member">${m.avatarUrl ? `<img class="avatar" src="${esc(m.avatarUrl)}" alt="" referrerpolicy="no-referrer">` : `<span class="avatar">${esc(m.name.charAt(0))}</span>`}<div><b>${esc(m.name)}</b> <span class="muted small">${esc(m.handle)}</span></div><span class="spacer"></span>
        ${manager && m.role !== 'Owner' && m.user_id !== ME.owner_id ? `<select data-member-role="${esc(m.user_id)}" style="width:auto">${opt('Member','Member',m.role)}${opt('Admin','Admin',m.role)}</select><button class="btn sm danger" type="button" data-action="remove-member" data-id="${esc(m.user_id)}">Remove</button>` : `<span class="pill ${m.role === 'Owner' ? 'rank' : 'neutral'}">${esc(m.role)}</span>`}</div>`).join('')}</div>
      <hr class="sep"><button class="btn sm danger" type="button" data-action="leave-tribe">Leave tribe</button>
    </div>
    <div class="panel">${t.my_role === 'Owner' ? `<div class="section-title" style="margin-top:0">Tribe name</div><div class="invite"><input type="text" id="tribe-name" maxlength="40" value="${esc(t.name)}"><button class="btn sm" type="button" data-action="tribe-save">Rename</button></div><hr class="sep">` : ''}
      <div class="small muted"><b>Owner</b> manages the tribe and can delete shared items · <b>Admin</b> can invite, manage members and edit shared items · <b>Member</b> can add and view tribe items.</div>
      <hr class="sep"><div class="small muted">Items marked <span class="pill vis-tribe">🛡️ Tribe</span> or <span class="pill vis-public">🌐 Public</span> appear in the shared Tribe Vault. Private items stay in each member's Solo Vault.</div></div>
  </div>
  <div class="section-title">Shared Tribe Vault</div>
  ${shared.length ? `<div class="cards">${shared.map(itemCard).join('')}</div>` : '<div class="empty">No shared tribe items yet.</div>'}`;
}

/* ---------------- account ---------------- */
function adminCard() {
  const a = data.admin; if (!a) return '';
  const open = a.open_signup || a.env_open_signup;
  const extra = a.env_ids.filter(id => !a.entries.some(e => e.discord_id === id));
  return `<div class="panel admin-card">
    <div class="section-title" style="margin-top:0">Beta Allowlist &amp; Access</div>
    <label class="switch-row"><span><b>Open Sign-Ups</b><br><span class="small muted">${open ? 'Open to All Discord Users' : 'Private Beta'}</span></span>
      <span class="switch"><input type="checkbox" data-open-signup ${open ? 'checked' : ''} ${a.env_open_signup ? 'disabled' : ''}><i></i></span></label>
    ${a.env_open_signup ? '<p class="small muted">Forced open by the ALLOW_OPEN_SIGNUP server setting.</p>' : ''}
    <hr class="sep">
    <label class="f">Discord User ID<input type="text" id="allow-id" inputmode="numeric" maxlength="20" placeholder="17–20 digits"></label>
    <label class="f">Label<input type="text" id="allow-note" maxlength="80" placeholder="Jake (Tribemate)"></label>
    <button class="btn primary block" type="button" data-action="allow-add" style="margin-top:8px">Add to Allowlist</button>
    <div class="members" style="margin-top:12px">${a.entries.map(e => `<div class="member"><div><b>${esc(e.note || e.username || 'Unnamed')}</b><div class="small faint"><code>${esc(e.discord_id)}</code>${e.username ? ' · @' + esc(e.username) : ' · not signed in yet'}</div></div><span class="spacer"></span>${e.discord_id === a.owner_id ? '<span class="pill rank">Owner</span>' : `<button class="btn sm danger" type="button" data-action="allow-remove" data-id="${esc(e.discord_id)}">Remove</button>`}</div>`).join('')}
    ${extra.map(id => `<div class="member"><div><b>Server setting</b><div class="small faint"><code>${esc(id)}</code> · ALLOWED_DISCORD_IDS</div></div></div>`).join('')}</div>
  </div>`;
}
function renderAccount() {
  const mine = data.mine; const samples = mine.filter(i => i.sample).length; const t = data.tribe.tribe;
  return `<div class="page-head"><div><div class="eyebrow">Account</div><h1>${ME.isOwner ? 'Owner Account' : 'Your Account'}</h1><p>Discord sign-in</p></div></div>
  <div class="scan-layout">
    <div class="panel">
      <div class="account-hero">${avatarHtml()}<div><div style="font-size:20px;font-weight:900">${esc(ME.name)} <span class="muted" style="font-weight:600">${esc(ME.owner_handle)}</span></div><div class="row" style="margin-top:4px"><span class="pill rank">${esc(ME.role)}</span><span class="pill ver-verified_scan">✓ Signed in with Discord</span></div></div></div>
      <hr class="sep">
      <dl class="kv">
        <dt>Discord ID</dt><dd><code>${esc(ME.owner_id)}</code></dd>
        <dt>Tribe</dt><dd>${esc(t ? t.name : '—')}</dd>
        <dt>Your items</dt><dd>${mine.length} (${mine.filter(i => i.type === 'dino').length} dinos, ${mine.filter(i => i.type === 'blueprint').length} blueprints)${samples ? ' · ' + samples + ' sample' : ''}</dd>
        <dt>AI reader</dt><dd>${esc(data.scanInfo ? data.scanInfo.label || 'Not set up' : '—')}</dd>
      </dl>
      <hr class="sep">
      <div class="row"><button class="btn sm" type="button" data-action="seed">Load Sample Items</button>${samples ? '<button class="btn sm ghost" type="button" data-action="unseed">Remove Sample Items</button>' : ''}<span class="spacer"></span><button class="btn sm danger" type="button" data-action="signout">Sign Out</button></div>
    </div>
    ${ME.isOwner ? adminCard() : ''}
  </div>`;
}

/* ---------------- modals ---------------- */
function openModal(title, body) {
  $('#modal-root').innerHTML = `<div class="modal-backdrop" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>${title}</h2><button class="icon-btn" type="button" data-action="close-modal-btn" aria-label="Close">✕</button></div><div class="modal-body">${body}</div></div></div>`;
  document.body.style.overflow = 'hidden';
}
function closeModal() { $('#modal-root').innerHTML = ''; document.body.style.overflow = ''; }

function detailModal(id) {
  const i = findItem(id); if (!i) return;
  openModal(i.type === 'dino' ? 'Dino Details' : 'Blueprint Details', `
    <div class="row">${i.type === 'blueprint' ? tierPill(i.quality_tier) : ''}${modePill(i.server_mode)}${clusterPill(i)}${verPill(i.verification)}${visPill(i.visibility)}${typePill(i)}${samplePill(i)}</div>
    ${i.env_changed && i.server_mode.startsWith('official_') ? '<div class="note" style="margin-top:10px">⚠️ <span>Not ranked: the environment was changed after this entry was added.</span></div>' : ''}
    <div style="margin-top:10px">${headHtml(i)}</div>
    <dl class="kv" style="margin-top:12px">
      <dt>Server</dt><dd>${i.server_name ? esc(i.server_name) : 'Hidden'} <span class="pill neutral">${i.show_server_publicly ? 'shown publicly' : 'hidden on public cards'}</span></dd>
      ${i.cluster_name ? `<dt>Cluster</dt><dd>${esc(i.cluster_name)}</dd>` : ''}
      <dt>Map</dt><dd>${esc(i.map)}</dd>
      <dt>Owner</dt><dd>${esc(i.owner_handle)}</dd>
      <dt>Tribe</dt><dd>${esc(i.tribe_name || '—')}</dd>
    </dl>
    <div class="section-title">${i.type === 'dino' ? 'Final stats' : 'Item stats'}</div>${i.type === 'dino' ? dinoStatsHtml(i) + traitsHtml(i) : bpStatsHtml(i)}
    ${i.type === 'blueprint' && i.crafting_costs ? `<div class="section-title">Crafting costs${i.clipped_tooltip ? ' · clipped tooltip' : ''}</div>${costRows(i.crafting_costs)}` : ''}
    ${isMine(i) ? `<label class="check" style="margin-top:12px"><input type="checkbox" data-show-server="${esc(i.id)}" ${i.show_server_publicly ? 'checked' : ''}> Show server name publicly</label>` : ''}
    <div class="section-title">Proof photo</div>
    ${i.source_image_url ? `<img class="proof-full" src="${esc(i.source_image_url)}" alt="Original scan proof">` : '<div class="empty">No photo attached.</div>'}
    <div class="row" style="margin-top:14px">
      ${canEdit(i) ? `<button class="btn sm" type="button" data-action="edit" data-id="${esc(i.id)}">✎ Edit</button><button class="btn sm" type="button" data-action="move" data-id="${esc(i.id)}">⇄ Move Server</button>` : ''}
      <button class="btn sm" type="button" data-action="share" data-id="${esc(i.id)}">🔗 Copy Share Card</button>
      <span class="spacer"></span>
      ${canDelete(i) ? `<button class="btn sm danger" type="button" data-action="delete" data-id="${esc(i.id)}">Delete</button>` : ''}
    </div>`);
}
function proofModal(id) {
  const i = findItem(id); if (!i || !i.source_image_url) return;
  openModal('Scan Proof', `<div class="row" style="margin-bottom:10px">${verPill(i.verification)}${modePill(i.server_mode)}<span class="small muted">${esc(itemTitle(i))} · ${esc(i.owner_handle)}</span></div><img class="proof-full" src="${esc(i.source_image_url)}" alt="Original scan proof">`);
}
function moveModal(id) {
  const i = findItem(id); if (!i || !canEdit(i)) return;
  const targets = moveTargets(i);
  openModal('Move to Server', `<p class="small muted" style="margin-top:0"><b>${esc(itemTitle(i))}</b> is currently on <b>${esc(i.server_name)}</b> (${esc(i.map)}).</p>
    <div class="row" style="margin-bottom:6px">🔒 ${modePill(i.server_mode)}${clusterPill(i)}</div>
    <p class="small muted">Locked: items can't transfer between environments${isUnofficial(i.server_mode) ? ' or clusters' : ''}. Choose a destination inside ${i.cluster_name ? 'this cluster' : 'this environment'}.</p>
    <div class="section-title">Quick move</div>
    <div class="members">${targets.map((s, n) => `<button type="button" class="member" style="text-align:left;width:100%" data-action="move-to" data-id="${esc(i.id)}" data-index="${n}"><span>🖥️</span><div><b>${esc(s.server_name)}</b><div class="small muted">${esc(s.map)}</div></div></button>`).join('') || '<p class="small muted">No other servers here yet.</p>'}</div>
    <div class="section-title">Or enter a destination</div>
    <div class="grid-form">
      <label class="f full">${i.server_mode === 'single_player' ? 'World name (optional)' : 'Server name'}<input type="text" id="mv-name" value="${i.server_mode === 'single_player' ? esc(i.server_name) : ''}" placeholder="${i.server_mode === 'single_player' ? 'Single Player' : 'Destination server'}"></label>
      <label class="f">Map<select id="mv-map">${MAPS.map(m => opt(m, m, i.map)).join('')}</select></label>
    </div>
    <div class="row" style="margin-top:12px"><button class="btn success" type="button" data-action="move-new" data-id="${esc(i.id)}">Move</button></div>`);
}
const moveTargets = (i) => data.servers.filter(s => s.server_mode === i.server_mode && clusterKey(s.cluster_name) === clusterKey(i.cluster_name) && (s.server_name !== i.server_name || s.map !== i.map));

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
  if (!authUser) return;
  parseHash();
  const views = { vault: renderVault, scan: renderScan, showcase: renderShowcase, leaderboards: renderLeaderboards, tribe: renderTribe, account: renderAccount };
  $('#app').innerHTML = data.loaded.has(route.view) || (route.view === 'scan' && scan.draft) ? views[route.view]() : '<div class="empty">Loading…</div>';
  renderChrome();
}

/* ---------------- actions ---------------- */
const patchItem = (id, body, msg) => run(async () => { await api('/api/items/' + id, { method:'PATCH', body }); toast(msg); await refresh(); });
const moveItem = (id, srv) => { closeModal(); return patchItem(id, { action:'move', ...srv }, 'Moved to ' + (srv.server_name || 'Single Player') + ' · ' + srv.map); };
const tribeCall = (path, method, body, msg) => run(async () => { await api(path, { method, body }); toast(msg); await refresh(); });
const adminCall = (method, body, msg) => run(async () => { data.admin = await api('/api/admin/allowlist', { method, body }); toast(msg); render(); });

/* ---------------- events ---------------- */
function setDraftField(path, value) {
  const d = scan.draft; if (!d) return;
  const parts = path.split('.');
  if (parts.length === 2) { d[parts[0]] = d[parts[0]] || {}; d[parts[0]][parts[1]] = value; }
  else d[path] = value;
  const key = parts.length === 2 ? 'stat:' + parts[1] : path;
  if (scan.lowConf.includes(key)) scan.confirmed.add(key);
}

const actions = {
  'detail': (el, id) => detailModal(id),
  'proof': (el, id) => proofModal(id),
  'edit': (el, id) => editItem(id),
  'move': (el, id) => moveModal(id),
  'move-to': (el, id) => { const i = findItem(id); const s = i && moveTargets(i)[Number(el.dataset.index)]; if (s) moveItem(id, { server_name:s.server_name, map:s.map }); },
  'move-new': (el, id) => { const i = findItem(id); const name = $('#mv-name').value.trim(); if (!i || (!name && i.server_mode !== 'single_player')) { toast('Enter a server name'); return; } moveItem(id, { server_name: name, map: $('#mv-map').value }); },
  'vis': (el, id) => patchItem(id, { visibility: el.dataset.vis }, 'Visibility: ' + el.dataset.vis + (el.dataset.vis === 'public' ? ' · now in Showcase' : '')),
  'delete': (el, id) => { if (confirm('Delete this item and its photo?')) run(async () => { await api('/api/items/' + id, { method:'DELETE' }); closeModal(); toast('Deleted'); await refresh(); }); },
  'share': (el, id) => { const i = findItem(id); if (i) copyText(shareText(i), 'Share card text + link copied'); },
  'scope': (el) => { prefs.vaultScope = el.dataset.scope; savePrefs(); render(); },
  'clear-filters': () => { Object.assign(vaultFilters, { q:'', type:'all', server:'', map:'', mode:'', cluster:'', tier:'', vis:'' }); render(); },
  'camera': () => $('#file-camera').click(),
  'upload': () => $('#file-upload').click(),
  'run-scan': () => runScan(),
  'manual': (el) => { scan.manual = true; scan.scanId = null; scan.draft = blankDraft(el.dataset.type); scan.original = null; scan.lowConf = []; scan.warnings = []; scan.message = ''; render(); },
  'draft-type': (el) => {
    const t = el.dataset.type; const d = scan.draft; if (!d || d.type === t) return;
    const keep = { server_name: d.server_name, cluster_name: d.cluster_name, map: d.map, server_mode: d.server_mode, visibility: d.visibility, show_server_publicly: d.show_server_publicly };
    Object.assign(scan, { draft: { ...blankDraft(t), ...keep }, original: null, scanId: null, manual: true, lowConf: [], warnings: [] }); render();
  },
  'confirm-field': (el) => { scan.confirmed.add(el.dataset.field); render(); },
  'save-draft': () => saveDraft(),
  'discard-draft': () => { scan = freshScan(); render(); },
  'lb-tab': (el) => { prefs.lbTab = el.dataset.tab; savePrefs(); render(); refresh(); },
  'lb-type': (el) => { prefs.lbType = el.dataset.type; prefs.lbSubject = ''; prefs.lbStat = ''; savePrefs(); render(); refresh(); },
  'flag': (el, id) => run(async () => {
    const i = findItem(id); const mine = el.textContent.includes('Flagged');
    let reason = '';
    if (!mine) { reason = prompt('Why are you flagging this entry?', 'Suspicious stats'); if (reason === null || !i) return; }
    await api('/api/flags', { method: mine ? 'DELETE' : 'POST', body:{ item_id:id, reason } });
    toast(mine ? 'Flag removed' : 'Entry flagged for review'); await refresh();
  }),
  'seed': () => run(async () => { const r = await api('/api/seed', { method:'POST', body:{} }); toast(r.added ? r.added + ' sample items added' : r.message); await refresh(); }),
  'unseed': () => run(async () => { const r = await api('/api/seed', { method:'DELETE' }); toast(r.removed + ' sample items removed'); await refresh(); }),
  'tribe-save': () => { const name = $('#tribe-name').value.trim(); if (name.length < 2) { toast('Enter a tribe name'); return; } tribeCall('/api/tribes', 'POST', { name }, 'Tribe saved'); },
  'tribe-join': () => { const code = $('#join-code').value.trim().split('#join=').pop(); if (!code) { toast('Enter an invite code'); return; } tribeCall('/api/tribes/join', 'POST', { code }, 'Joined tribe'); },
  'new-invite': () => tribeCall('/api/tribes/invite', 'POST', {}, 'New invite link created'),
  'revoke-invite': (el) => tribeCall('/api/tribes/invite', 'DELETE', { code: el.dataset.code }, 'Invite revoked'),
  'copy-invite': (el) => copyText(el.dataset.link, 'Invite link copied'),
  'remove-member': (el, id) => { if (confirm('Remove this member from the tribe?')) tribeCall('/api/tribes/members', 'DELETE', { user_id:id }, 'Member removed'); },
  'leave-tribe': () => { if (confirm('Leave this tribe? Your items go with you.')) tribeCall('/api/tribes/members', 'DELETE', {}, 'You left the tribe'); },
  'allow-add': () => { const discord_id = $('#allow-id').value.trim(); if (!/^\d{17,20}$/.test(discord_id)) { toast('A Discord User ID is 17–20 digits'); return; } adminCall('POST', { discord_id, note: $('#allow-note').value.trim() }, 'Added to allowlist'); },
  'allow-remove': (el, id) => { if (confirm('Remove this person from the allowlist?')) adminCall('DELETE', { discord_id:id }, 'Removed'); },
  'install': () => installApp(),
  'signout': () => { data = emptyData(); scan = freshScan(); signOut(); },
  'copy-pending-id': (el) => copyPendingId(el),
  'switch-account': () => switchAccount(),
};

document.addEventListener('click', (e) => {
  if (e.target.closest('.topbar-user')) { go('account'); return; }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  if (a === 'close-modal') { if (e.target === el) closeModal(); return; }
  if (a === 'close-modal-btn') { closeModal(); return; }
  if (Object.prototype.hasOwnProperty.call(actions, a)) { if (a === 'confirm-field') e.preventDefault(); actions[a](el, el.dataset.id); }
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.filter && t.tagName === 'INPUT') {
    const f = t.dataset.scopeFilter === 'vault' ? vaultFilters : showcaseFilters;
    f[t.dataset.filter] = t.value; const pos = t.selectionStart; render();
    const again = $(`[data-filter="${t.dataset.filter}"][data-scope-filter="${t.dataset.scopeFilter}"]`); if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch {} }
    return;
  }
  if (t.dataset.draft && scan.draft && ((t.tagName === 'INPUT' && t.type !== 'checkbox') || t.tagName === 'TEXTAREA')) setDraftField(t.dataset.draft, t.value);
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.filter && t.tagName === 'SELECT') { const f = t.dataset.scopeFilter === 'vault' ? vaultFilters : showcaseFilters; f[t.dataset.filter] = t.value; if (t.dataset.filter === 'mode') f.cluster = ''; render(); return; }
  if (t.dataset.active) {
    const a = prefs.activeServer; applyLocationChange(a, t.dataset.active, t.value.trim());
    savePrefs();
    if (scan.draft && !scan.editing) Object.assign(scan.draft, a);
    render(); return;
  }
  if (t.dataset.lb) { prefs[t.dataset.lb] = t.value; savePrefs(); refresh(); return; }
  if (t.dataset.scanHint !== undefined) { scan.hint = t.value; return; }
  if (t.dataset.showServer) { patchItem(t.dataset.showServer, { show_server_publicly: t.checked }, t.checked ? 'Server name will show publicly' : 'Server name hidden publicly'); return; }
  if (t.dataset.memberRole) { tribeCall('/api/tribes/members', 'PATCH', { user_id: t.dataset.memberRole, role: t.value }, 'Role updated'); return; }
  if (t.dataset.openSignup !== undefined) {
    if (t.checked && !confirm('Open Ark Manager to ANY Discord user?')) { t.checked = false; return; }
    adminCall('PATCH', { open_signup: t.checked }, t.checked ? 'Sign-ups are open' : 'Back to private beta'); return;
  }
  if (t.dataset.draft && scan.draft) {
    if (['server_mode','server_name'].includes(t.dataset.draft)) applyLocationChange(scan.draft, t.dataset.draft, t.value);
    else setDraftField(t.dataset.draft, t.type === 'checkbox' ? t.checked : t.value);
    if (t.dataset.draft === 'category') { const s = {}; BP_STATS_BY_CAT[t.value].forEach(k => s[k] = (scan.draft.stats || {})[k] ?? ''); scan.draft.stats = s; }
    if (t.tagName === 'SELECT') { render(); return; }
    // Re-render on the next tick so a click on Save right after typing is not swallowed.
    setTimeout(() => { if (route.view === 'scan' && !(document.activeElement && document.activeElement.dataset.draft)) render(); else updateSaveLabel(); }, 150);
  }
});
function updateSaveLabel() { const el = $('#app .panel .pill.neutral'); if (el && scan.draft) el.textContent = 'Will save as: ' + saveLabel(); }

['file-camera','file-upload'].forEach(id => $('#' + id).addEventListener('change', (e) => { handleFile(e.target.files[0]); e.target.value = ''; }));
document.addEventListener('dragover', (e) => { const dz = e.target.closest && e.target.closest('#dropzone'); if (dz) { e.preventDefault(); dz.classList.add('over'); } });
document.addEventListener('dragleave', (e) => { const dz = e.target.closest && e.target.closest('#dropzone'); if (dz) dz.classList.remove('over'); });
document.addEventListener('drop', (e) => { const dz = e.target.closest && e.target.closest('#dropzone'); if (dz) { e.preventDefault(); dz.classList.remove('over'); handleFile(e.dataTransfer.files[0]); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
window.addEventListener('hashchange', () => {
  const joining = captureJoin();
  if (!authUser) return;
  closeModal(); parseHash(); render(); window.scrollTo(0, 0);
  (joining ? processJoin() : Promise.resolve()).then(refresh);
});

/* ---------------- install as an app ---------------- */
let installPrompt = null;
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isMobile = () => isIos() || /android|mobile/i.test(navigator.userAgent);
const canOfferInstall = () => !isStandalone() && (!!installPrompt || isMobile());
function updateInstallButtons() {
  const btn = document.getElementById('install-btn');
  if (btn) btn.hidden = !canOfferInstall();
}
async function installApp() {
  if (installPrompt) {
    const p = installPrompt; installPrompt = null;
    p.prompt();
    try { await p.userChoice; } catch {}
    updateInstallButtons();
    return;
  }
  const steps = isIos()
    ? ['Open this page in <b>Safari</b>.', 'Tap the <b>Share</b> button (square with an up arrow).', 'Choose <b>Add to Home Screen</b>, then tap <b>Add</b>.']
    : ['Open your browser menu (<b>⋮</b> or <b>≡</b>).', 'Choose <b>Install app</b> or <b>Add to Home screen</b>.', 'Confirm, then open Ark Manager from your home screen.'];
  openModal('Install Ark Manager', `<ol class="install-steps">${steps.map(s => `<li>${s}</li>`).join('')}</ol><button class="btn primary block" type="button" data-action="close-modal-btn">Close</button>`);
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; updateInstallButtons(); });
window.addEventListener('appinstalled', () => { installPrompt = null; const b = document.getElementById('install-btn'); if (b) b.hidden = true; toast('Ark Manager installed'); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('service worker', e));
updateInstallButtons();

boot();
})();
