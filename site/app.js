/* Ark Manager — ASA dino & blueprint tracker (vanilla JS front end for /api/*) */
(() => {
'use strict';

const ME = { owner_id:null, owner_handle:'', name:'', username:'', role:'Member', isOwner:false, avatarUrl:null };

/* ---------------- AI daily-cap pause (v20261225-15) ---------------- */
// The server pauses Workers AI screenshot scanning until 00:00 UTC when the free daily limit is hit.
let aiQuota = { paused: false };
let aiQuotaTimer = null;
const aiPaused = () => !!(aiQuota && aiQuota.paused && (!aiQuota.resets_at || Date.parse(aiQuota.resets_at) > Date.now()));
function aiResetLabel(iso) {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return 'the daily reset';
  try { return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(d); } catch { return d.toLocaleTimeString(); }
}
function setAiQuota(q) {
  const before = aiPaused();
  aiQuota = q && typeof q === 'object' ? q : { paused: false };
  if (aiQuotaTimer) { clearTimeout(aiQuotaTimer); aiQuotaTimer = null; }
  if (aiPaused()) {
    const ms = Date.parse(aiQuota.resets_at) - Date.now();
    if (Number.isFinite(ms) && ms > 0) aiQuotaTimer = setTimeout(() => { aiQuotaTimer = null; refreshAiQuota(); }, Math.min(ms + 5000, 2147483000));
  }
  return before !== aiPaused();
}
async function refreshAiQuota() {
  const me = await fetchMe();
  if (!me || !me.authenticated) return;
  if (setAiQuota(me.ai_quota) && authUser) { render(); if (!aiPaused()) maybeAutoScanQueue(); }
}
function aiQuotaBanner(opts = {}) {
  if (!aiPaused()) return '';
  return '<div class="ai-quota-banner" role="status" data-ai-quota-banner><span class="ai-quota-icon" aria-hidden="true">⏸️</span>' +
    '<div class="ai-quota-text"><b>AI screenshot scanning is temporarily paused</b> — our free daily scan limit was reached and resets at <b>' + esc(aiResetLabel(aiQuota.resets_at)) + '</b>. ' +
    (opts.note || 'PC Dino Export (.ini) imports (Steam & Xbox/Game Pass) still work, and you can still add or edit items manually.') + '</div>' +
    (opts.manual === false ? '' : '<button class="btn sm" type="button" data-action="ai-quota-manual">+ Add manually</button>') + '</div>';
}
const aiOff = () => aiPaused() ? ' disabled aria-disabled="true" title="AI scanning is paused until the daily limit resets"' : '';

/* ---------------- Discord auth ---------------- */
let authUser = null;
const APP_VERSION = '20261225-36';
const REQUEST_SENT_MSG = 'Request sent — waiting for tribe owner approval';
const DISCORD_INVITE_URL = 'https://discord.gg/AykRTQhrcF';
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
  if (user.default_public !== undefined) { prefs.defaultPublic = !!user.default_public; savePrefs(); }
  if (user.hide_showcase_owner !== undefined) { prefs.hideShowcaseOwner = !!user.hide_showcase_owner; savePrefs(); }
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
function renderPendingCard(u, inGuild) {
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
      <p class="small pending-help"><b>✓ Access request sent to Brian automatically.</b> Once approved, tap <b>Try Signing In Again</b> below.</p>
      <div class="pending-actions">
        <a class="btn discord block" href="/api/auth/login">${DISCORD_ICON}<span>Try Signing In Again</span></a>
        ${inGuild === true ? '' : `<div class="pending-discord"><p class="small pending-discord-note">Join our Discord so our bot can ping you the moment you're approved.</p><a class="btn block ghost" href="${DISCORD_INVITE_URL}" target="_blank" rel="noopener">💬 Join Discord</a></div>`}
        <button class="btn block ghost" type="button" data-action="switch-account">Switch Account</button>
      </div>
    </div>
  </div>`;
}
function showPending(u, inGuild) {
  setDiscordMembership(null);
  authUser = null;
  closeModal();
  setChromeVisible(false);
  $('#app').innerHTML = renderPendingCard(u, inGuild);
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
      <a class="btn block ghost" href="${DISCORD_INVITE_URL}" target="_blank" rel="noopener" style="margin-top:10px">💬 Join Ark Manager Discord</a>
      ${canOfferInstall() ? '<button class="btn block ghost" type="button" data-action="install" style="margin-top:10px">📲 Install App</button>' : ''}
    </div>
  </div>`;
}
function showSignIn(errKey) {
  setDiscordMembership(null);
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
  initWatchFolder();
  consumeSharedFiles();
}
async function fetchMe(refreshDiscord) {
  try {
    const res = await fetch('/api/auth/me' + (refreshDiscord === true ? '?refresh=1' : ''), { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return null;
    return await res.json();
  } catch { return null; }
}
async function boot() {
  refreshVersionPills();
  captureJoin();
  const params = new URLSearchParams(location.search);
  const errKey = params.get('auth_error');
  if (errKey) { params.delete('auth_error'); const q = params.toString(); history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); }
  const me = await fetchMe();
  if (me && me.authenticated && me.user && me.user.id) { setAiQuota(me.ai_quota); adoptUser(me.user); setDiscordMembership(me.in_discord_guild); showApp(); }
  else if (me && !me.authenticated && me.pendingApproval && me.pendingUser && me.pendingUser.id) showPending(me.pendingUser, me.in_discord_guild);
  else showSignIn(errKey);
}
async function signOut() {
  try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin', cache: 'no-store' }); } catch {}
  showSignIn(null);
  toast('Signed out');
}

const MAPS = [
  'The Island','Scorched Earth','The Center','Aberration','Extinction',
  'Astraeos','Ragnarok','Valguero','Lost Colony','Genesis: Part 1',
  'Dragontopia','Club ARK',
  'Svartalfheim','Forglar','The Volcano','Appalachia','Lost City','Althemia',
];
const isOfficial = (m) => m === 'official_pve' || m === 'official_pvp';
const allMaps = (cur) => [...new Set([...MAPS, ...(data.officialMaps || []), ...(cur ? [cur] : [])])];
const MODES = { official_pve:'Official PvE', official_pvp:'Official PvP', unofficial_pve:'Unofficial PvE', unofficial_pvp:'Unofficial PvP', single_player:'Single Player' };
const ENV_FILTERS = [['','All environments'],['official_pve','Official PvE'],['official_pvp','Official PvP'],['unofficial','Unofficial'],['single_player','Single Player']];
const isUnofficial = (m) => m === 'unofficial_pve' || m === 'unofficial_pvp';
const envMatch = (mode, f) => !f || (f === 'unofficial' ? isUnofficial(mode) : mode === f);
const clusterKey = (v) => String(v || '').trim().toLowerCase();
const TIERS = ['Primitive','Ramshackle','Apprentice','Journeyman','Mastercraft','Ascendant'];
const VERIF = { verified_scan:'Verified Scan', edited_scan:'Edited Scan', manual:'Manual' };
const CAPTURE = { inventory:'Inventory', tek_binoculars:'Tek Binoculars', gene_scanner:'Gene Scanner', cryopod:'Cryopod', dino_export:'Dino Export' };
/* ---------------- stacked verification (v20261225-17) ---------------- */
const SOURCE_SHORT = { photo:'Photo', dino_export:'Export' };
const SOURCE_LONG = { photo:'Photo scan', dino_export:'PC Dino Export' };
// Older rows carry no source list: a verified scan was always a photo.
const sourcesOf = (i) => i.verification !== 'verified_scan' ? [] : (i.verification_sources && i.verification_sources.length ? i.verification_sources : ['photo']);
const hasSource = (i, s) => sourcesOf(i).includes(s);
function verLabel(i) {
  const s = sourcesOf(i);
  if (s.length) return '✓'.repeat(s.length) + ' ' + s.map(x => SOURCE_SHORT[x] || x).join(' + ');
  return i.verification === 'edited_scan' ? '✎ Modified' : '✍ Manual';
}
const DINO_EXPORT_NAME_RE = /\.ini$/i;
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
const prefs = Object.assign({ activeServer: { server_name:'', map:'The Island', server_mode:'official_pve' }, vaultScope:'solo', vaultServer:'', lbTab:'official_pve', lbType:'dino', lbSubject:'', lbStat:'melee', defaultPublic:false, hideShowcaseOwner:false },
  (() => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; } })());
prefs.activeServer = { cluster_name:'', ...prefs.activeServer };
if (!MODES[prefs.activeServer.server_mode]) prefs.activeServer.server_mode = 'unofficial_pve';
function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch {} }

/* ---------------- server data ---------------- */
const emptyData = () => ({ verified:[], chibi:null, mine:[], tribeItems:[], servers:[], userServers:[], officialServers:[], officialByName:new Map(), officialMaps:[], officialLoaded:false, showcase:[], lb:null, tribes:[], characters:[], tribeCharacters:[], progression:null, admin:null, feedback:[], feedbackFilter:"all", scanInfo:null, loaded:new Set() });
let data = emptyData();
let pending = 0, loadSeq = 0;

function setStatus(text, kind = 'ok') {
  const el = $('#sync-status'); if (!el) return;
  el.textContent = text; el.dataset.kind = kind;
}
async function api(path, { method = 'GET', body, signal } = {}) {
  pending++; setStatus(method === 'GET' ? 'Syncing…' : 'Saving…', 'busy');
  let failed = false;
  try {
    const res = await fetch(path, { method, credentials:'same-origin', cache:'no-store', signal, headers: body ? { 'Content-Type':'application/json', accept:'application/json' } : { accept:'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const out = await res.json().catch(() => null);
    if (res.status === 401) { data = emptyData(); showSignIn(null); throw new Error('Please sign in again'); }
    if (!res.ok || !out) { const err = new Error((out && out.error) || 'Request failed (' + res.status + ')'); err.status = res.status; err.code = out && out.code; err.data = out; throw err; }
    return out;
  } catch (e) { failed = e.code !== 'ai_quota_exhausted'; throw e; }
  finally { pending--; if (failed) setStatus('Could not sync', 'err'); else if (!pending) setStatus('Synced to your account'); }
}
const run = async (fn) => { try { await fn(); } catch (e) { console.warn(e); toast(e.message || 'Something went wrong'); } };

function mountOfficialLists() {
  const ensure = (id, items) => {
    let el = document.getElementById(id);
    if (!el) { el = document.createElement('datalist'); el.id = id; document.body.appendChild(el); }
    el.innerHTML = items.map(s => `<option value="${esc(s.n)}">${esc(s.m)}${s.c ? ' · ' + esc(s.c) : ''}</option>`).join('');
  };
  ensure('official-pve-list', data.officialServers.filter(s => s.p === 1));
  ensure('official-pvp-list', data.officialServers.filter(s => s.p === 0));
  let ml = document.getElementById('all-maps-list');
  if (!ml) { ml = document.createElement('datalist'); ml.id = 'all-maps-list'; document.body.appendChild(ml); }
  ml.innerHTML = allMaps().map(m => `<option value="${esc(m)}">`).join('');
}
let officialPromise = null;
const loadOfficialServers = () => {
  if (data.officialLoaded) return Promise.resolve();
  if (officialPromise) return officialPromise;
  officialPromise = fetch('/api/official-servers', { credentials: 'same-origin' })
    .then(r => r.ok ? r.json() : null)
    .then(r => {
      if (!r || !Array.isArray(r.servers)) return;
      data.officialServers = r.servers;
      data.officialByName = new Map(r.servers.map(x => [x.n.toLowerCase(), x]));
      data.officialMaps = Array.isArray(r.maps) ? r.maps : [];
      data.officialLoaded = true;
      mountOfficialLists();
    })
    .catch(() => {})
    .finally(() => { officialPromise = null; });
  return officialPromise;
};
const officialServerFor = (name) => name ? data.officialByName.get(String(name).trim().toLowerCase()) || null : null;
const loadUserServers = async () => { try { const r = await api('/api/servers'); if (r && Array.isArray(r.servers)) data.userServers = r.servers; } catch {} };
const recordUsedServer = (s) => {
  if (!s || !s.server_mode) return;
  const name = String(s.server_name || '').trim() || (s.server_mode === 'single_player' ? 'Single Player' : '');
  if (!name) return;
  api('/api/servers', { method: 'POST', body: { server_mode: s.server_mode, cluster_name: s.cluster_name || '', server_name: name, map: s.map || 'The Island' } })
    .then(r => { if (r && Array.isArray(r.servers)) data.userServers = r.servers; })
    .catch(() => {});
};
const loadSolo = async () => { loadOfficialServers(); const [r] = await Promise.all([api('/api/items?scope=solo'), loadUserServers()]); data.mine = r.items; data.servers = r.knownServers; };
const myTribes = () => data.tribes || [];
const tribeById = (id) => myTribes().find(t => t.id === id) || null;
const loadCharacters = async () => {
  const [c, p] = await Promise.all([api('/api/characters?include_tribe=1'), data.progression ? null : api('/api/progression')]);
  data.characters = c.characters; data.tribeCharacters = c.tribe_characters || [];
  if (p) data.progression = p;
};
const loadTribe = async () => {
  const t = await api('/api/tribes');
  data.tribes = (t.tribes || []).map(x => ({ ...x.tribe, members: x.members, invites: x.invites }));
  await loadDirectInvites();
  if (prefs.vaultTribe && !tribeById(prefs.vaultTribe)) prefs.vaultTribe = '';
  const items = await api('/api/items?scope=tribe');
  data.tribeItems = items.items;
  items.knownServers.forEach(s => { if (!data.servers.some(x => x.server_name === s.server_name)) data.servers.push(s); });
};
const loaders = {
  vault: async () => { await Promise.all([loadSolo(), loadChibis()]); await loadTribe(); },
  scan: async () => { const [, info] = await Promise.all([loadSolo(), loadTribe(), api('/api/scan'), data.progression ? null : api('/api/progression').then(p => { data.progression = p; }), loadChibis()]); data.scanInfo = info; if (info && info.ai_quota) setAiQuota(info.ai_quota); },
  showcase: async () => { const [r] = await Promise.all([api('/api/showcase'), loadSolo()]); data.showcase = r.items; },
  leaderboards: async () => {
    const q = new URLSearchParams({ mode: prefs.lbTab, item_type: prefs.lbType, subject: prefs.lbSubject || '', stat: prefs.lbStat || '' });
    const [r] = await Promise.all([api('/api/leaderboards?' + q), loadSolo()]);
    data.lb = r; prefs.lbSubject = r.subject; prefs.lbStat = r.stat; savePrefs();
  },
  servers: async () => { await Promise.all([loadSolo(), loadTribe()]); },
  characters: async () => { await Promise.all([loadSolo(), loadTribe(), loadCharacters()]); },
  account: async () => {
    await loadSolo(); await loadTribe();
    const [admin, info, fb] = await Promise.all([ME.isOwner ? api('/api/admin/allowlist') : null, api('/api/scan'), api('/api/feedback'), loadVerified()]);
    data.admin = admin; data.scanInfo = info; if (info && info.ai_quota) setAiQuota(info.ai_quota); data.feedback = (fb && fb.items) || [];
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
const tribeRole = (i) => { const t = i.tribe_id && tribeById(i.tribe_id); return t && i.visibility !== 'private' && !i.sample ? t.my_role : null; };
const canEdit = (i) => isMine(i) || ['Owner','Admin'].includes(tribeRole(i));
const canDelete = (i) => isMine(i) || tribeRole(i) === 'Owner';
const itemTitle = (i) => i.type === 'dino' ? i.species : i.type === 'chibi' ? i.chibi_name : i.item_name;

/* ---------------- chibis ---------------- */
const CHIBI_RARITIES = ['Common','Uncommon','Rare','Very Rare','Legendary'];
const CHIBI_XP = [0, 30000, 135000, 540000, 1005000, 2025000]; // total XP at levels 1-6
const rarityKey = (r) => String(r || '').toLowerCase().replace(/ /g, '_');
const rarityLabel = (k) => CHIBI_RARITIES.find(r => rarityKey(r) === k) || 'New · TBD';
const rarityPill = (r) => `<span class="pill rar-${esc(rarityKey(r))}">${esc(rarityLabel(rarityKey(r)))}</span>`;
const chibiKey = (n) => String(n || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w && w !== 'chibi' && w !== 'pet').join('');
const chibiCatalog = () => data.chibi ? data.chibi.chibis : [];
const chibiByName = (n) => chibiCatalog().find(c => chibiKey(c.name) === chibiKey(n)) || null;
const chibiEvents = () => [...new Set(chibiCatalog().flatMap(c => c.events || []))].sort();
const vaultChibiKeys = () => new Set(data.mine.filter(i => i.type === 'chibi' && !i.sample).map(i => chibiKey(i.chibi_name)));
async function loadChibis() {
  try { const r = await api('/api/chibis/checklist'); data.chibi = { chibis: r.chibis, owned: new Set(r.owned) }; } catch (e) { console.warn(e); }
}
async function toggleChibiOwned(id) {
  const c = data.chibi; if (!c) return;
  const owned = !c.owned.has(id);
  const apply = (on) => { if (on) c.owned.add(id); else c.owned.delete(id); render(); };
  apply(owned);
  try { await api('/api/chibis/checklist', { method: 'POST', body: { chibi_id: id, owned } }); }
  catch (e) { apply(!owned); toast(e.message); }
}
function chibiStatsHtml(i) {
  const lv = Number(i.level) || 1;
  const next = lv < 6 ? CHIBI_XP[lv] : null;
  const stat = (k, v, pct) => `<div class="stat"><div class="k"><span>${k}</span></div><div class="v">${v}</div>${pct === undefined ? '' : `<div class="bar"><i style="width:${pct}%;--barc:#22d3ee"></i></div>`}</div>`;
  return `<div class="statgrid">${stat('Level', 'Lv ' + lv + '/6', Math.round(lv / 6 * 100))}${i.xp === null || i.xp === undefined ? '' : stat('XP', fmtNum(i.xp) + (next ? `<small class="faint"> / ${fmtNum(next)}</small>` : ''))}${stat('Quantity', '×' + fmtNum(i.quantity || 1))}</div>
    ${i.event_source || i.colors ? `<div class="traits">${i.event_source ? `<span class="trait">🎉 ${esc(i.event_source)}</span>` : ''}${i.colors ? `<span class="trait">🎨 ${esc(i.colors)}</span>` : ''}</div>` : ''}`;
}
const qtyPill = (i) => i.type === 'chibi' && i.quantity > 1 ? `<span class="pill neutral">×${esc(i.quantity)}</span>` : '';
const leadPill = (i) => i.type === 'blueprint' ? tierPill(i.quality_tier) : i.type === 'chibi' ? rarityPill(i.rarity) + qtyPill(i) : '';
const bodyStats = (i) => i.type === 'dino' ? dinoStatsHtml(i) + traitsHtml(i) : i.type === 'chibi' ? chibiStatsHtml(i) : bpStatsHtml(i);
const statsTitle = (i) => i.type === 'dino' ? 'Final stats' : i.type === 'chibi' ? 'Chibi-Pet' : 'Item stats';
const typeName = (i) => i.type === 'dino' ? 'Dino' : i.type === 'chibi' ? 'Chibi' : 'Blueprint';
const typePills = (scope, cur) => `<div class="seg type-pills">${[['all','All'],['dino','Dinos'],['blueprint','Blueprints'],['chibi','Chibis']].map(([k, l]) => `<button type="button" data-action="type-filter" data-scope-filter="${scope}" data-type="${k}" class="${cur === k ? 'active' : ''}">${l}</button>`).join('')}</div>`;

function chibiProgress() {
  const inVault = vaultChibiKeys(); const owned = data.chibi ? data.chibi.owned : new Set();
  const rows = chibiCatalog().map(c => { const vault = inVault.has(chibiKey(c.name)); const manual = owned.has(c.id); return { ...c, vault, manual, have: vault || manual }; });
  const have = rows.filter(r => r.have).length;
  return { rows, have, total: rows.length, pct: rows.length ? Math.round(have / rows.length * 100) : 0 };
}
function renderChecklist(p) {
  if (!p.total) return '<div class="empty">Could not load the Chibi list. Reload to try again.</div>';
  const f = checkFilters; const q = f.q.trim().toLowerCase();
  const list = p.rows.filter(c => (f.status === 'all' || (f.status === 'owned') === c.have) && (!f.rarity || c.rarity === f.rarity)
    && (!f.event || (f.event === 'none' ? !(c.events || []).length : (c.events || []).includes(f.event))) && (!q || c.name.toLowerCase().includes(q)));
  return `<div class="panel chk-progress"><div class="row" style="justify-content:space-between"><b>${p.have} / ${p.total} unique Chibis collected</b><span class="muted">${p.pct}%</span></div>
      <div class="lvl-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${p.total}" aria-valuenow="${p.have}"><i style="width:${p.pct}%"></i></div>
      <div class="small muted" style="margin-top:8px">Chibis in your vault count automatically. Tap any Chibi to tick it as Owned; ticks sync to your account.</div></div>
    <div class="chk-filters">
      <div class="search"><input type="text" placeholder="Search Chibis…" value="${esc(f.q)}" data-filter="q" data-scope-filter="check"></div>
      <div class="seg">${[['all','All'],['owned','Owned'],['missing','Missing']].map(([k, l]) => `<button type="button" data-action="check-status" data-status="${k}" class="${f.status === k ? 'active' : ''}">${l}</button>`).join('')}</div>
      <select data-filter="rarity" data-scope-filter="check" aria-label="Rarity">${opt('','Any rarity',f.rarity)}${CHIBI_RARITIES.map(r => opt(rarityKey(r), r, f.rarity)).join('')}${opt('unverified','New · TBD',f.rarity)}</select>
      <select data-filter="event" data-scope-filter="check" aria-label="Event">${opt('','Any event',f.event)}${chibiEvents().map(e => opt(e, e, f.event)).join('')}${opt('none','No event listed',f.event)}</select>
    </div>
    <div class="row small muted" style="margin-bottom:10px">${list.length} shown</div>
    ${list.length ? `<div class="chk-grid">${list.map(c => `<button type="button" class="chk ${c.have ? 'have' : ''}" data-action="chibi-own" data-id="${esc(c.id)}" aria-pressed="${c.manual}" title="${c.manual ? 'Remove the Owned tick' : 'Tick as Owned'}">
      <span class="chk-name">${esc(c.name)}</span>
      <span class="row">${rarityPill(c.rarity)}${c.vault ? '<span class="pill vis-public">In Vault</span>' : ''}${c.manual ? '<span class="pill ver-verified_scan">✓ Owned</span>' : ''}</span>
      ${(c.events || []).length ? `<span class="small faint">${esc(c.events.join(' · '))}</span>` : ''}
    </button>`).join('')}</div>` : '<div class="empty">No Chibis match these filters.</div>'}`;
}

/* ---------------- badges ---------------- */
const clusterNames = (lists) => [...new Map(lists.flat().filter(x => x && x.cluster_name).map(x => [clusterKey(x.cluster_name), x.cluster_name])).values()].sort();
const clusterPill = (i) => i.cluster_name ? `<span class="pill cluster">🔗 ${esc(i.cluster_name)}</span>` : '';
const myClusters = () => clusterNames([data.servers, data.mine, data.tribeItems]);
const clusterList = (id) => `<datalist id="${id}">${myClusters().map(c => `<option value="${esc(c)}">`).join('')}</datalist>`;
const serverListId = (id, mode) => mode === 'official_pve' ? 'official-pve-list' : mode === 'official_pvp' ? 'official-pvp-list' : id;
const serverList = (id, mode, cluster) => isOfficial(mode) ? '' : `<datalist id="${id}">${[...new Set(data.servers.filter(s => s.server_mode === mode && (!cluster || clusterKey(s.cluster_name) === clusterKey(cluster))).map(s => s.server_name))].map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;

function trackedServersFor(mode, cluster) {
  const map = new Map();
  const add = (s, fav) => {
    if (!s || !s.server_name || s.server_mode !== mode) return;
    if (isUnofficial(mode) && cluster && clusterKey(s.cluster_name) !== clusterKey(cluster)) return;
    const key = s.server_name.trim().toLowerCase();
    const cur = map.get(key);
    if (!cur) map.set(key, { ...s, is_favorite: !!fav });
    else if (fav) cur.is_favorite = true;
  };
  (data.userServers || []).forEach(s => add(s, s.is_favorite));
  (data.servers || []).forEach(s => add(s, false));
  return [...map.values()].sort((a, b) => (b.is_favorite - a.is_favorite) || a.server_name.localeCompare(b.server_name));
}

function serverSelectHtml(attr, mode, cluster, value, ctx) {
  const list = trackedServersFor(mode, cluster);
  const favs = list.filter(s => s.is_favorite);
  const used = list.filter(s => !s.is_favorite);
  const val = String(value || '').trim();
  const hasVal = val && list.some(s => s.server_name.toLowerCase() === val.toLowerCase());
  const emptyLabel = mode === 'single_player' ? 'Select world…' : (list.length ? 'Select your server…' : 'No saved servers yet…');
  let html = `<select ${attr} data-server-ctx="${esc(ctx || '')}">`;
  html += `<option value="" ${!val ? 'selected' : ''}>${emptyLabel}</option>`;
  if (val && !hasVal) html += `<option value="${esc(val)}" selected>${esc(val)}</option>`;
  if (favs.length) {
    html += `<optgroup label="⭐ Favorites">` + favs.map(s => `<option value="${esc(s.server_name)}" ${val.toLowerCase() === s.server_name.toLowerCase() ? 'selected' : ''}>⭐ ${esc(s.server_name)}${s.map ? ' · ' + esc(s.map) : ''}</option>`).join('') + `</optgroup>`;
  }
  if (used.length) {
    html += `<optgroup label="🕒 Recently used">` + used.map(s => `<option value="${esc(s.server_name)}" ${val.toLowerCase() === s.server_name.toLowerCase() ? 'selected' : ''}>${esc(s.server_name)}${s.map ? ' · ' + esc(s.map) : ''}</option>`).join('') + `</optgroup>`;
  }
  html += `<optgroup label="Manage"><option value="__add_fav__">＋ Add favorite server…</option></optgroup>`;
  html += `</select>`;
  return html;
}

let favModalCtx = null;
function openAddFavoriteModal(ctx, preset) {
  loadOfficialServers();
  const a = prefs.activeServer;
  const mode = (preset && preset.server_mode) || a.server_mode || 'official_pve';
  const cluster = (preset && preset.cluster_name !== undefined) ? preset.cluster_name : (isUnofficial(mode) ? (a.cluster_name || '') : '');
  const mapVal = (preset && preset.map) || a.map || 'The Island';
  favModalCtx = { ctx, mode, cluster, map: mapVal };
  const modeLocked = !!(preset && preset.lockMode);
  openModal('⭐ Add Favorite Server', `
    <p class="small muted" style="margin-top:0">Save a server you play on so it appears right at the top of your server selections across all devices.</p>
    <div class="grid-form">
      <label class="f">Environment<select id="fav-mode" ${modeLocked ? 'disabled' : ''}>${Object.entries(MODES).map(([k, v]) => opt(k, v, mode)).join('')}</select></label>
      <label class="f" id="fav-cluster-wrap" style="${isUnofficial(mode) ? '' : 'display:none'}">Cluster name (optional)<input type="text" id="fav-cluster" list="cluster-list-fav" maxlength="60" value="${esc(cluster)}" placeholder="e.g. Passaro Cluster">${clusterList('cluster-list-fav')}</label>
      <label class="f full" id="fav-name-label">${mode === 'single_player' ? 'World name' : isOfficial(mode) ? 'Official server (search by name or #)' : 'Server name'}<input type="text" id="fav-name" list="${serverListId('server-list-fav', mode)}" maxlength="80" placeholder="${mode === 'single_player' ? 'Single Player' : isOfficial(mode) ? 'e.g. NA-PVE-TheIsland5042' : 'Type server name…'}"></label>
      <label class="f full">Map${mapInputHtml('id="fav-map"', mapVal, mode)}</label>
    </div>
    <div class="row" style="margin-top:14px">
      <button class="btn primary" type="button" data-action="save-fav-server">⭐ Save &amp; Select</button>
      <button class="btn ghost" type="button" data-action="close-modal-btn">Cancel</button>
    </div>`);
  const inp = $('#fav-name'); if (inp) inp.focus();
}
const mapInputHtml = (attr, cur, mode) => isOfficial(mode)
  ? `<select ${attr}>${allMaps(cur).map(m => opt(m, m, cur)).join('')}</select>`
  : `<input type="text" list="all-maps-list" maxlength="60" value="${esc(cur || '')}" ${attr} placeholder="Pick or type a mod map">`;
const modePill = (m) => `<span class="pill mode-${esc(m)}">${esc(MODES[m] || m)}</span>`;
const verPill = (i) => {
  const v = i.verification, s = sourcesOf(i);
  let ico = '✍', label = 'Manual', tip = 'Manual: entered by hand, not read from a scan or export', extra = '';
  if (s.length) {
    ico = '✓'.repeat(s.length);
    label = s.map(x => SOURCE_SHORT[x] || x).join(' + ');
    tip = 'Verified by ' + s.length + ' source' + (s.length > 1 ? 's' : '') + ': ' + s.map(x => SOURCE_LONG[x] || x).join(' + ');
    if (s.length > 1) extra = ' ver-multi';
  } else if (v === 'edited_scan') {
    const prior = (i.prior_sources || []).map(x => SOURCE_LONG[x] || x).join(' + ');
    ico = '✎'; label = 'Modified';
    tip = 'Modified: values were changed by hand after verification' + (prior ? ' (previously verified by ' + prior + ')' : '') + '. Re-verify or import a matching proof to earn the checkmark again.';
  }
  return `<span class="pill ver-badge ver-${esc(v)}${extra}" data-ver-sources="${esc(s.join(' '))}" title="${esc(tip)}" aria-label="${esc(tip)}"><span class="ver-ico" aria-hidden="true">${ico}</span>${esc(label)}</span>`;
};
const tierPill = (t) => `<span class="pill tier-${esc(tierKey(t))}">${esc(t)}</span>`;
const visPill = (v) => `<span class="pill vis-${esc(v)}">${VIS_ICON[v] || ''} ${esc(v)}</span>`;
const itemScope = (i) => i.tribe_id ? 'tribe' : 'private';
const visPills = (i) => visPill(itemScope(i)) + (i.visibility === 'public' ? visPill('public') : '');
const samplePill = (i) => i.sample ? '<span class="pill locked">Sample</span>' : '';
const typePill = (i) => i.type === 'chibi' ? '<span class="pill neutral">Chibi-Pet</span>' : i.type === 'dino'
  ? `<span class="pill neutral">Dino · ${esc(CAPTURE[i.capture_source] || 'Inventory')}</span>`
  : `<span class="pill neutral">Blueprint · ${esc(CATS[i.category])}</span>`;
const accentFor = (i) => i.type === 'chibi' ? `var(--r-${rarityKey(i.rarity)})` : i.type === 'blueprint' ? `var(--t-${tierKey(i.quality_tier)})` : i.server_mode.endsWith('_pvp') ? 'var(--red)' : 'var(--green)';


/* ---------------- blueprint crafting materials (v20261225-16) ---------------- */
// Mirrors functions/api/_items.js: turns legacy cost text into [{ material, amount }] rows.
const matAmount = (v) => { const t = String(v ?? '').replace(/[^\d.,]/g, '').replace(/,/g, ''); const n = Number(t); return t && Number.isFinite(n) ? Math.min(10000000, Math.max(0, Math.round(n * 10) / 10)) : 0; };
const matName = (v) => String(v ?? '').trim().slice(0, 60).replace(/^[\s:x×\-–—=]+|[\s:×\-–—=]+$/gi, '').replace(/\s+/g, ' ').trim();
const MAT_NUM = '\\d[\\d,]*(?:\\.\\d+)?';
function parseCostEntry(part) {
  const t = String(part || '').replace(/\u00a0/g, ' ').trim(); if (!t) return null;
  let m;
  if ((m = t.match(new RegExp('^(' + MAT_NUM + ')\\s*[x×*]?\\s*(.+)$', 'i'))) && /[a-z]/i.test(m[2]) && matName(m[2])) return { material: matName(m[2]), amount: matAmount(m[1]) };
  if ((m = t.match(new RegExp('^(.+?)\\s*[:\\-–—=]?\\s*(?:[x×*]\\s*)?(' + MAT_NUM + ')\\s*(?:x|pcs?)?\\.?$', 'i'))) && /[a-z]/i.test(m[1]) && matName(m[1])) return { material: matName(m[1]), amount: matAmount(m[2]) };
  return null;
}
function parseCraftingText(text) {
  const rows = [];
  for (const chunk of String(text || '').split(/[\n\r;|•]+|,(?!\d{3}(?!\d))/)) {
    const c = chunk.trim(); if (!c) continue;
    const one = parseCostEntry(c);
    if (one && !/\d|\s[x×]\s*\d/i.test(one.material)) { rows.push(one); continue; }
    const re = new RegExp('(' + MAT_NUM + ')\\s*[x×*]?\\s*([A-Za-z][A-Za-z\\s\\-\'()]*?)(?=\\s+' + MAT_NUM + '|$)|([A-Za-z][A-Za-z\\s\\-\'()]*?)\\s*[:\\-]?\\s*(?:[x×*]\\s*)?(' + MAT_NUM + ')(?=\\s|$|\\s+[A-Za-z])', 'g');
    let m; while ((m = re.exec(c))) { const name = matName(m[2] ?? m[3]); if (name) rows.push({ material: name, amount: matAmount(m[1] ?? m[4]) }); }
  }
  return rows;
}
function mergeMatRows(rows) {
  const out = [];
  for (const r of rows) {
    if (!r || !r.material) continue;
    const hit = out.find(o => o.material.toLowerCase() === r.material.toLowerCase());
    if (hit) hit.amount = Math.round((hit.amount + r.amount) * 10) / 10; else out.push({ material: r.material, amount: r.amount });
  }
  return out;
}
// Rows for any blueprint-shaped object: structured rows, the stored cost object, or legacy text.
function bpMaterials(b) {
  if (!b) return [];
  if (Array.isArray(b.crafting_materials) && b.crafting_materials.length) {
    return mergeMatRows(b.crafting_materials.flatMap(e => typeof e === 'string' ? parseCraftingText(e) : e && typeof e === 'object' ? [{ material: matName(e.material ?? e.name), amount: matAmount(e.amount ?? e.quantity ?? e.qty) }] : []));
  }
  const c = b.crafting_costs;
  if (c && typeof c === 'object' && !Array.isArray(c) && Object.keys(c).length) return mergeMatRows(Object.entries(c).map(([k, v]) => ({ material: matName(k), amount: matAmount(v) })));
  if (typeof c === 'string') return mergeMatRows(parseCraftingText(c));
  if (typeof b.crafting_cost === 'string') return mergeMatRows(parseCraftingText(b.crafting_cost));
  return [];
}
const bpTotalCost = (b) => bpMaterials(b).reduce((s, r) => s + r.amount, 0);
const bpMaterialCost = (b, name) => { const hit = bpMaterials(b).find(r => r.material.toLowerCase() === String(name).toLowerCase()); return hit ? hit.amount : null; };
const shortMat = (m) => m.replace(/\s+Ingot$/i, '');

function matChipsHtml(i) {
  if (i.type !== 'blueprint') return '';
  const rows = bpMaterials(i); if (!rows.length) return '';
  const shown = rows.slice(0, 4), more = rows.length - shown.length;
  const total = rows.reduce((s, r) => s + r.amount, 0);
  return `<div class="mat-chips" data-mat-chips title="${esc(rows.map(r => r.material + ' ' + fmtNum(r.amount)).join(' · '))}"><span class="mat-chips-label">Crafting</span>${shown.map(r => `<span class="mat-chip"><span>${esc(shortMat(r.material))}</span> <b>${fmtNum(r.amount)}</b></span>`).join('')}${more > 0 ? `<span class="mat-chip more">+${more} more</span>` : ''}<span class="mat-chip total">${rows.length} material${rows.length === 1 ? '' : 's'} · ${fmtNum(total)} total</span></div>`;
}
function costTableHtml(i) {
  const rows = bpMaterials(i); if (!rows.length) return '';
  const total = rows.reduce((s, r) => s + r.amount, 0);
  return `<table class="cost-table" data-cost-table><thead><tr><th scope="col">Material</th><th scope="col" class="num">Qty</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.material)}</td><td class="num">${fmtNum(r.amount)}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total materials <span class="faint">(${rows.length})</span></td><td class="num">${fmtNum(total)}</td></tr></tfoot></table>`;
}

// Editor rows live on the draft as mat_rows (strings while typing); saved as crafting_materials.
function draftMatRows(d) {
  if (!Array.isArray(d.mat_rows)) d.mat_rows = bpMaterials(d).map(r => ({ material: r.material, amount: String(r.amount) }));
  return d.mat_rows;
}
const draftMaterials = (d) => mergeMatRows(draftMatRows(d).map(r => ({ material: matName(r.material), amount: matAmount(r.amount) })));
function matEditorHtml(d) {
  const rows = draftMatRows(d);
  const total = rows.reduce((s, r) => s + matAmount(r.amount), 0);
  return `<div class="mat-editor" data-mat-editor>
    <div class="mat-edit-head"><span>Material</span><span>Qty</span><span></span></div>
    ${rows.length ? rows.map((r, n) => `<div class="mat-edit-row" data-mat-row="${n}">
      <input type="text" maxlength="60" value="${esc(r.material)}" data-mat-name="${n}" placeholder="e.g. Hide" aria-label="Material ${n + 1} name" list="mat-names">
      <input type="number" min="0" step="any" inputmode="decimal" value="${esc(r.amount)}" data-mat-qty="${n}" placeholder="0" aria-label="Material ${n + 1} quantity">
      <button type="button" class="btn sm ghost mat-remove" data-action="mat-remove" data-idx="${n}" title="Remove ${esc(r.material || 'material')}" aria-label="Remove material ${n + 1}">✕</button>
    </div>`).join('') : '<div class="small muted" style="padding:4px 0">No crafting materials yet.</div>'}
    <datalist id="mat-names">${['Hide','Fiber','Wood','Stone','Thatch','Flint','Metal Ingot','Polymer','Cementing Paste','Crystal','Chitin','Keratin','Silica Pearls','Black Pearl','Oil','Obsidian','Electronics','Element','Pelt','Silk','Organic Polymer','Metal','Paste'].map(m => `<option value="${m}">`).join('')}</datalist>
    <div class="row mat-edit-foot"><button type="button" class="btn sm" data-action="mat-add">+ Add material</button><span class="spacer"></span><span class="small muted" data-mat-total>${rows.length} material${rows.length === 1 ? '' : 's'} · ${fmtNum(total)} total</span></div>
    <details class="mat-paste"><summary class="small">Paste a cost list instead</summary>
      <textarea rows="2" data-mat-paste placeholder="e.g. Hide x4200, Fiber x2100, Metal Ingot x850 — or one per line"></textarea>
      <button type="button" class="btn sm" data-action="mat-parse">Split into rows</button></details>
  </div>`;
}
function refreshMatTotal() {
  const el = $('[data-mat-total]'); if (!el || !scan.draft) return;
  const rows = draftMatRows(scan.draft);
  el.textContent = rows.length + ' material' + (rows.length === 1 ? '' : 's') + ' · ' + fmtNum(rows.reduce((s, r) => s + matAmount(r.amount), 0)) + ' total';
}

/* Best Value: primary stat per unit of total material cost, compared within the same item name. */
const bpNameKey = (i) => String(i.item_name || '').trim().toLowerCase();
function bpPrimaryStat(i) {
  const st = i.stats || {};
  const order = i.category === 'weapon' || i.category === 'tool' ? [['damage', 'Damage'], ['durability', 'Durability'], ['armor', 'Armor']] : [['armor', 'Armor'], ['damage', 'Damage'], ['durability', 'Durability']];
  for (const [k, label] of order) if (Number(st[k]) > 0) return { key: k, label, value: Number(st[k]) };
  return null;
}
function bpValueScore(i) {
  if (i.type !== 'blueprint') return null;
  const total = bpTotalCost(i), p = bpPrimaryStat(i);
  return total > 0 && p ? { score: p.value / total, ...p, total } : null;
}
// Map of item id -> tooltip for winners. Needs 2+ blueprints with the same name, each with costs and a primary stat.
function bestValueWinners(list) {
  const groups = new Map();
  for (const i of list) if (i.type === 'blueprint') { const k = bpNameKey(i); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); }
  const winners = new Map();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const scored = group.map(i => [i, bpValueScore(i)]).filter(x => x[1]);
    if (scored.length < 2) continue;
    const best = Math.max(...scored.map(x => x[1].score));
    for (const [i, s] of scored) if (Math.abs(s.score - best) < 1e-12) {
      const name = String(i.item_name).trim();
      winners.set(i.id, `Best ${s.label} per material cost among ${scored.length} ${name} blueprints (${fmtNum(s.value)}${s.key === 'damage' ? '%' : ''} ${s.label} for ${fmtNum(s.total)} total materials)`);
    }
  }
  return winners;
}
let vaultBestValue = new Map();
const bestValuePill = (i) => vaultBestValue.has(i.id) ? `<span class="pill best-value" data-best-value title="${esc(vaultBestValue.get(i.id))}">⭐ Best Value</span>` : '';

const BP_SORTS = [['', 'Newest first'], ['oldest', 'Oldest first'], ['name', 'Name A–Z'], ['cost_asc', 'Lowest total cost'], ['armor', 'Best Armor'], ['damage', 'Best Damage'], ['durability', 'Best Durability'], ['value', 'Best Value'], ['material', 'Lowest cost of…']];
function sortBlueprints(list, f) {
  const stat = (i, k) => Number((i.stats || {})[k]) || 0;
  const byStat = (k) => (a, b) => stat(b, k) - stat(a, k);
  const missingLast = (val, dir) => (a, b) => { const x = val(a), y = val(b); if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return dir * (x - y); };
  const s = f.bpSort;
  if (s === 'oldest') return list.slice().reverse();
  if (s === 'name') return list.slice().sort((a, b) => String(a.item_name || a.species || a.chibi_name).localeCompare(String(b.item_name || b.species || b.chibi_name)));
  if (s === 'cost_asc') return list.slice().sort(missingLast(i => bpTotalCost(i) || null, 1));
  if (s === 'armor' || s === 'damage' || s === 'durability') return list.slice().sort(byStat(s));
  if (s === 'value') return list.slice().sort(missingLast(i => { const v = bpValueScore(i); return v ? v.score : null; }, -1));
  if (s === 'material' && f.bpMaterial) return list.slice().sort(missingLast(i => i.type === 'blueprint' ? bpMaterialCost(i, f.bpMaterial) : null, 1));
  return list;
}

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
const headHtml = (i) => i.type === 'chibi'
  ? `<h3>${esc(i.chibi_name)} <small>Chibi-Pet · Lv ${esc(i.level)}/6</small></h3>`
  : i.type === 'dino'
  ? `<h3>${esc(i.species)}<small>Lv. ${esc(i.level)} · ${i.sex === 'F' ? 'Female' : 'Male'} · ${esc(i.imprint_pct ?? 0)}% Imprint</small></h3>${i.nickname ? `<div class="nick">“${esc(i.nickname)}”</div>` : ''}`
  : `<h3>${esc(i.item_name)}<small>Blueprint · ${esc(CATS[i.category])}</small></h3>`;

const deceasedPill = (i) => i.type === 'dino' && i.deceased ? '<span class="pill deceased">💀 Deceased</span>' : '';

function itemCard(i) {
  const dead = i.type === 'dino' && !!i.deceased;
  return `<article class="item${dead ? ' deceased' : ''}" style="--accent:${accentFor(i)}">
    <div class="item-body" data-action="detail" data-id="${esc(i.id)}">
      <div class="item-top">${deceasedPill(i)}${leadPill(i)}${modePill(i.server_mode)}${clusterPill(i)}${verPill(i)}${visPills(i)}${samplePill(i)}${bestValuePill(i)}${tagPills(i)}</div>
      ${headHtml(i)}
      <div class="meta">${i.server_name ? `<span>🖥️ <b>${esc(i.server_name)}</b></span>` : ''}<span>🗺️ <b>${esc(i.map)}</b></span><span>${esc(i.owner_handle)}${i.tribe_name ? ' · ' + esc(i.tribe_name) : ''}</span></div>
      ${bodyStats(i)}
      ${matChipsHtml(i)}
      ${i.notes ? `<div class="item-note">📝 ${esc(i.notes)}</div>` : ''}
    </div>
    <div class="item-actions">
      ${isMine(i) ? `<div class="vis-toggle" title="Vault access">${['tribe','private'].map(sc => `<button type="button" data-action="item-scope" data-id="${esc(i.id)}" data-scope="${sc}" class="${itemScope(i) === sc ? 'on ' + sc : ''}">${VIS_ICON[sc]} ${sc[0].toUpperCase() + sc.slice(1)}</button>`).join('')}</div><div class="vis-toggle" title="Show in public Showcase &amp; Official Leaderboards"><button type="button" data-action="item-public" data-id="${esc(i.id)}" class="${i.visibility === 'public' ? 'on public' : ''}">🌐 Public</button></div>` : ''}
      <span class="spacer"></span>
      ${canEdit(i) && i.type === 'dino' ? `<button class="btn sm ghost" type="button" data-action="item-deceased" data-id="${esc(i.id)}" title="${dead ? 'Mark as alive' : 'Mark deceased (keeps in vault, greyed out)'}">${dead ? '♻️ Alive' : '💀 Deceased'}</button>` : ''}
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
  if (i.verification === 'verified_scan' && !hasSource(i, 'photo')) return ['Photo attached', 'Stats verified by Dino Export'];
  if (i.verification === 'verified_scan') return ['Scan proof attached', 'AI-read · 0 manual edits'];
  if (i.verification === 'edited_scan') return ['Scan proof attached', 'AI-read · edited by hand'];
  return ['Photo attached', 'Stats entered by hand'];
}
function proofThumb(i) {
  if (!i.source_image_url && (hasSource(i, 'dino_export') || (i.prior_sources || []).includes('dino_export'))) return `<div class="proof-thumb"><div class="ph">.ini</div><div><div class="small"><b>PC Dino Export</b></div><div class="small muted">${hasSource(i, 'dino_export') ? 'Read from the game’s export file' : 'Values edited after import'}</div></div></div>`;
  if (!i.source_image_url) return `<div class="proof-thumb"><div class="ph">No scan</div><div><div class="small"><b>Manual entry</b></div><div class="small muted">No photo attached</div></div></div>`;
  const [a, b] = proofNote(i);
  return `<button type="button" class="proof-thumb" data-action="proof-zoom" data-src="${esc(i.source_image_url)}" data-id="${esc(i.id)}"><img src="${esc(i.source_image_url)}" alt="Original scan proof" loading="lazy"><div><div class="small"><b>${a}</b></div><div class="small muted">${b} · 🔍 click to enlarge</div></div></button>`;
}
const flagButton = (i) => isMine(i) ? '' : `<button class="btn sm ${i.flagged_by_me ? 'danger' : 'ghost'}" type="button" data-action="flag" data-id="${esc(i.id)}">${i.flagged_by_me ? '⚑ Flagged' : '⚐ Flag'}${i.flag_count ? ' (' + esc(i.flag_count) + ')' : ''}</button>`;

function shareCard(i) {
  // v20261225-31: public Showcase uses the My Vault card style. No Manage button (manage items in My Vault), no map or server.
  const dead = i.type === 'dino' && !!i.deceased;
  const owner = i.owner_handle ? `<span>${esc(i.owner_handle)}${i.owner_hidden_from_others ? ' <span class="faint">(hidden from others)</span>' : ''}</span>` : '';
  const tribe = i.tribe_name ? `<span>🛡️ ${esc(i.tribe_name)}${i.tribe_hidden_from_others ? ' <span class="faint">(hidden from others)</span>' : ''}</span>` : '';
  return `<article class="item showcase-card${dead ? ' deceased' : ''}" style="--accent:${accentFor(i)}">
    <div class="item-body">
      <div class="item-top">${deceasedPill(i)}${leadPill(i)}${modePill(i.server_mode)}${clusterPill(i)}${verPill(i)}${typePill(i)}${samplePill(i)}${bestValuePill(i)}${tagPills(i)}${i.rank ? `<span class="pill rank">#${esc(i.rank.position)} ${esc(MODES[i.rank.mode])} · ${esc(statLabel(i.type, i.rank.stat))}</span>` : ''}</div>
      ${headHtml(i)}
      ${owner || tribe ? `<div class="meta showcase-by">${owner}${tribe}</div>` : ''}
      ${bodyStats(i)}
      ${matChipsHtml(i)}
      ${i.type === 'blueprint' && i.crafting_costs ? `<div class="section-title">Crafting Costs${i.clipped_tooltip ? ' · Clipped tooltip' : ''}</div><div class="panel" style="padding:8px 10px">${costRows(i.crafting_costs)}</div>` : ''}
      <div class="showcase-proof">${proofThumb(i)}</div>
    </div>
    <div class="item-actions showcase-actions"><button class="btn sm primary" type="button" data-action="share" data-id="${esc(i.id)}">🔗 Copy Share Card Text / Link</button><span class="spacer"></span>${isMine(i) ? '' : flagButton(i)}</div>
  </article>`;
}

function shareText(i) {
  const lines = [`🦖 Ark Manager · ${typeName(i)} Card${i.sample ? ' (sample)' : ''}`];
  if (i.type === 'chibi') {
    lines.push(`${i.chibi_name} · ${i.rarity} · Lv ${i.level}/6${i.xp === null ? '' : ` · ${fmtNum(i.xp)} XP`}${i.quantity > 1 ? ` · ×${i.quantity}` : ''}`);
    if (i.event_source || i.colors) lines.push([i.event_source, i.colors].filter(Boolean).join(' · '));
  } else if (i.type === 'dino') {
    lines.push(`${i.species}${i.nickname ? ` “${i.nickname}”` : ''} · Lv. ${i.level} · ${i.sex === 'F' ? 'Female' : 'Male'} · ${i.imprint_pct ?? 0}% Imprint`);
    lines.push(DSTATS.map(([k, l]) => `${l}: ${fmtNum(i.final_stats[k])}${k === 'melee' ? '%' : ''}`).join(' | '));
    if (i.traits && i.traits.length) lines.push('Traits: ' + i.traits.join(', '));
  } else {
    lines.push(`${i.item_name} Blueprint · ${i.quality_tier} · ${CATS[i.category]}`);
    lines.push(BP_STATS_BY_CAT[i.category].map(k => `${BP_STAT_LABELS[k]}: ${fmtNum(i.stats[k])}${k === 'damage' ? '%' : ''}`).join(' | '));
  }
  lines.push(`${MODES[i.server_mode]}${i.show_server_publicly && i.cluster_name ? ' · Cluster ' + i.cluster_name : ''} · ${verLabel(i)}`);
  lines.push(`${i.owner_handle}${i.tribe_name ? ' · ' + i.tribe_name : ''}`);
  lines.push(`${location.origin}/#showcase/${i.id}`);
  return lines.join('\n');
}

/* ---------------- routing ---------------- */
let route = { view: 'vault', arg: null };
function parseHash() {
  const [view, arg] = (location.hash || '#vault').slice(1).split('?')[0].split('/');
  const views = ['vault','scan','showcase','leaderboards','servers','account','characters'];
  // Old #tribe / #tribes bookmarks and links land on Servers.
  if (view === 'tribe' || view === 'tribes') { history.replaceState(null, '', '/#servers'); route = { view: 'servers', arg: null }; return; }
  route = { view: views.includes(view) ? view : 'vault', arg: arg || null };
}
function go(v) { if (location.hash === '#' + v) { render(); refresh(); } else location.hash = '#' + v; }
function captureJoin() {
  // v20261225-29: also accept ?invite=CODE (or ?join=CODE) links.
  const params = new URLSearchParams(location.search);
  const q = params.get('invite') || params.get('join') || '';
  const m = /^#(?:join|invite)=([A-Za-z0-9]{4,16})/.exec(location.hash) || /^\/join\/([A-Za-z0-9]{4,16})\/?$/.exec(location.pathname) || (/^[A-Za-z0-9]{4,16}$/.test(q) ? [null, q] : null);
  if (!m) return false;
  const code = m[1].toUpperCase();
  try { sessionStorage.setItem(JOIN_KEY, code); } catch {}
  try { localStorage.setItem(JOIN_KEY, code); } catch {}
  if (q) { params.delete('invite'); params.delete('join'); }
  const qs = q ? (params.toString() ? '?' + params.toString() : '') : location.search;
  history.replaceState(null, '', '/' + qs + '#servers');
  return true;
}
async function processJoin() {
  let code = null;
  try { code = sessionStorage.getItem(JOIN_KEY); sessionStorage.removeItem(JOIN_KEY); } catch {}
  try { if (!code) code = localStorage.getItem(JOIN_KEY); localStorage.removeItem(JOIN_KEY); } catch {}
  if (!code) return;
  await run(async () => {
    const r = await api('/api/tribes/join', { method:'POST', body:{ code } });
    if (r.pending_approval) { toast(REQUEST_SENT_MSG); await refresh(); return; }
    const joined = (r.tribes || []).find(t => t.id === r.joined_id); toast(r.alreadyMember ? 'You are already in this tribe' : 'Joined ' + (joined ? joined.name : 'tribe'));
    await offerTribeServers(r.joined_id);
  });
}

/* ---------------- filters ---------------- */
const checkFilters = { q:'', status:'all', rarity:'', event:'' };
let chibiView = 'mine'; // 'mine' | 'checklist', shown when the Chibis filter is on
const vaultFilters = { bpSort:'', bpMaterial:'', q:'', rarity:'', type:'all', server:'', map:'', mode:'', cluster:'', tier:'', vis:'', hideDeceased:false, origin:'', gear:'' };
const showcaseFilters = { q:'', type:'all', mode:'', cluster:'', map:'' };
function opt(v, label, cur) { return `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(label)}</option>`; }
const knownServers = () => data.servers;

// Switching environment drops a server name that belongs elsewhere; picking a known server fills map and cluster.
function autoFillOfficialMap(target, name, modeKey) {
  const m = modeKey ? target[modeKey] : (target.server_mode || target.environment);
  if (!isOfficial(m)) return false;
  const hit = officialServerFor(name);
  if (hit && hit.m) { target.map = hit.m; return true; }
  return false;
}
function applyLocationChange(target, key, value) {
  target[key] = value;
  if (key === 'server_mode') {
    if (!isUnofficial(value)) target.cluster_name = '';
    const here = data.servers.some(s => s.server_name === target.server_name && s.server_mode === value);
    const elsewhere = data.servers.some(s => s.server_name === target.server_name && s.server_mode !== value);
    if (target.server_name === 'Single Player' || (elsewhere && !here && !(target === scan.draft && scan.editing))) target.server_name = '';
  }
  if (key === 'server_name') {
    const k = trackedServersFor(target.server_mode, target.cluster_name).find(s => s.server_name.toLowerCase() === String(value || '').toLowerCase());
    if (k) { target.map = k.map; if (k.cluster_name) target.cluster_name = k.cluster_name; }
    else autoFillOfficialMap(target, value, 'server_mode');
  }
  if (target === scan.draft) syncDraftSharing(target);
}

/* ---------------- servers: identity + the tribe you play with on each ---------------- */
const slugKey = (v) => { const raw = String(v || '').trim().slice(0, 80).toLowerCase(); if (!raw) return ''; return raw.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100).replace(/-+$/, '') || 'u-' + encodeURIComponent(raw).slice(0, 90); };
// Same key as serverKeyFor() on the API.
const serverKeyFor = (mode, cluster, name) => { const base = slugKey(name); const c = base && isUnofficial(mode) ? slugKey(cluster) : ''; return c ? c + '~' + base : base; };
const serverRef = (s) => s.server_mode + '|' + serverKeyFor(s.server_mode, s.cluster_name, s.server_name);
const serverByRef = (ref) => (data.userServers || []).find(s => serverRef(s) === ref) || null;
const linkFor = (mode, cluster, name) => { if (mode === 'single_player' || !name) return null; const s = serverByRef(serverRef({ server_mode: mode, cluster_name: cluster, server_name: name })); return (s && s.tribe) || null; };
const sameServer = (a, b) => serverRef(a) === serverRef(b);
// The tribe an item draft can be shared with: its current tag while it stays put, else the server's tribe.
function shareTribeFor(d) {
  const e = scan.editing;
  if (e && e.tribe_id && sameServer(e, d) && tribeById(e.tribe_id)) return { id: e.tribe_id, name: tribeById(e.tribe_id).name };
  return linkFor(d.server_mode, d.cluster_name, d.server_name);
}
// A draft that changed server picks up that server's access default: Tribe when you have one there, else Private.
function syncDraftSharing(d) {
  if (!d || d.type === 'server_info' || d.type === 'implant') return;
  const ref = serverRef({ server_mode: d.server_mode, cluster_name: d.cluster_name, server_name: d.server_name });
  if (d.share_ref === ref) return;
  const t = shareTribeFor(d);
  d.share_ref = ref; d.access = t ? 'tribe' : 'private'; d.tribe_id = t ? t.id : '';
}

const vaultServers = () => (data.userServers || []).slice().sort((a, b) => (b.is_favorite - a.is_favorite) || a.server_name.localeCompare(b.server_name));
function vaultView() {
  const tribes = myTribes();
  if (prefs.vaultServer && prefs.vaultServer !== 'solo' && !serverByRef(prefs.vaultServer)) prefs.vaultServer = '';
  const server = prefs.vaultServer && prefs.vaultServer !== 'solo' ? serverByRef(prefs.vaultServer) : null;
  const link = server ? server.tribe : null;
  const canTribe = server ? !!link : prefs.vaultServer !== 'solo' && tribes.length > 0;
  const scope = canTribe && prefs.vaultScope === 'tribe' ? 'tribe' : 'solo';
  const shared = data.tribeItems.filter(i => i.tribe_id && i.visibility !== 'private');
  let base;
  if (server) base = (scope === 'tribe' ? shared.filter(i => i.tribe_id === link.id) : data.mine).filter(i => serverRef(i) === prefs.vaultServer);
  else if (prefs.vaultServer === 'solo') base = data.mine.filter(i => !i.tribe_id);
  else base = scope === 'tribe' ? shared.filter(i => !prefs.vaultTribe || i.tribe_id === prefs.vaultTribe) : data.mine;
  const tribeName = link ? link.name : (tribeById(prefs.vaultTribe) || {}).name;
  const where = server ? server.server_name : prefs.vaultServer === 'solo' ? 'Solo Only' : 'All Servers';
  const title = scope === 'tribe' ? 'Tribe Vault · ' + (tribeName || 'All my tribes') + (server ? ' · ' + where : '') : (server ? where : prefs.vaultServer === 'solo' ? 'Solo Vault' : 'My Vault');
  return { tribes, server, link, scope, base, title };
}
const vaultCounts = (list) => ({
  dino: list.filter(i => i.type === 'dino').length, deceased: list.filter(i => i.type === 'dino' && i.deceased).length,
  bp: list.filter(i => i.type === 'blueprint').length, chibi: list.filter(i => i.type === 'chibi').length,
  servers: new Set(list.filter(i => i.server_name).map(serverRef)).size,
});

/* ---------------- vault ---------------- */
function renderVault() {
  const { tribes, server, link, scope, base, title } = vaultView();
  const servers = vaultServers();
  const switcher = '<div class="vault-switch"><label class="f">Server<select data-vault-server>' + opt('', 'All servers', prefs.vaultServer) + opt('solo', 'Solo only (not shared with a tribe)', prefs.vaultServer) +
    servers.map(s => opt(serverRef(s), s.server_name + ' · ' + MODES[s.server_mode] + (s.tribe ? ' · 🛡️ ' + s.tribe.name : ''), prefs.vaultServer)).join('') + '</select></label>' +
    ((server ? link : prefs.vaultServer !== 'solo' && tribes.length) ? '<div class="seg"><button type="button" data-action="scope" data-scope="solo" class="' + (scope === 'solo' ? 'active' : '') + '">My Items</button><button type="button" data-action="scope" data-scope="tribe" class="' + (scope === 'tribe' ? 'active' : '') + '">Tribe Vault</button></div>' : '') + '</div>' +
    (scope === 'tribe' && !server && tribes.length > 1 ? '<div class="workspace-bar">' + [{ id:'', name:'All my tribes' }, ...tribes].map(x => '<button type="button" data-action="workspace" data-tribe="' + esc(x.id) + '" class="' + (prefs.vaultTribe === x.id ? 'active' : '') + '">🛡️ ' + esc(x.name) + '</button>').join('') + '</div>' : '');
  let list = base.slice();
  const f = vaultFilters; const q = f.q.trim().toLowerCase();
  const scopeDeceased = list.filter(i => i.type === 'dino' && i.deceased).length;
  list = list.filter(i =>
    !(f.hideDeceased && i.type === 'dino' && i.deceased) &&
    (f.type === 'all' || i.type === f.type) && (!f.map || i.map === f.map) && envMatch(i.server_mode, f.mode) && (!f.cluster || clusterKey(i.cluster_name) === clusterKey(f.cluster)) &&
    (!f.tier || i.quality_tier === f.tier) && (!f.rarity || i.rarity === f.rarity) && (!f.vis || (f.vis === 'public' ? i.visibility === 'public' : itemScope(i) === f.vis)) &&
    originMatch(i, f.origin) && gearMatch(i, f.gear) &&
    (!q || [itemTitle(i), i.nickname, i.notes, i.server_name, i.cluster_name, i.map, i.owner_handle, (i.traits || []).join(' '), i.quality_tier, i.rarity, i.event_source, i.colors].join(' ').toLowerCase().includes(q)));
  list.sort((a, b) => Number(!!(a.type === 'dino' && a.deceased)) - Number(!!(b.type === 'dino' && b.deceased)));
  const bpView = f.type === 'blueprint';
  const bpMaterialsHere = bpView ? [...new Map(list.filter(i => i.type === 'blueprint').flatMap(bpMaterials).map(r => [r.material.toLowerCase(), r.material])).values()].sort((a, b) => a.localeCompare(b)) : [];
  if (bpView && f.bpMaterial && !bpMaterialsHere.some(m => m.toLowerCase() === f.bpMaterial.toLowerCase())) f.bpMaterial = '';
  if (bpView) list = sortBlueprints(list, f);
  vaultBestValue = bestValueWinners(list);
  const clusters = !f.mode || f.mode === 'unofficial' ? clusterNames([base]) : [];
  const counts = vaultCounts(base);
  const empty = scope === 'tribe' && !base.length ? `<div class="empty">Nothing is shared with your tribe here yet.</div>`
    : !base.length && prefs.vaultServer ? `<div class="empty">No items on this server yet. <a class="btn sm" href="#scan">📷 Scan / Add</a></div>`
    : !base.length ? `<div class="empty"><p><b>Your vault is empty.</b> Scan your first dino, blueprint or Chibi.</p><a class="btn primary" href="#scan">📷 Scan / Add</a> <button class="btn ghost" type="button" data-action="seed">Load Sample Items</button></div>`
    : `<div class="empty">No items match these filters. <button class="btn sm" type="button" data-action="clear-filters">Clear filters</button></div>`;
  const chibiMode = f.type === 'chibi';
  const progress = chibiMode ? chibiProgress() : null;
  const chibiToggle = chibiMode ? `<div class="seg type-pills"><button type="button" data-action="chibi-view" data-view="mine" class="${chibiView === 'mine' ? 'active' : ''}">My Chibis</button><button type="button" data-action="chibi-view" data-view="checklist" class="${chibiView === 'checklist' ? 'active' : ''}">Collection Checklist (${progress.have} / ${progress.total})</button></div>` : '';
  const head = `
  <div class="page-head"><div><div class="eyebrow">My Vault</div><h1>${esc(title)}</h1>
    <p class="vault-counts">${counts.dino} dino${counts.dino === 1 ? '' : 's'}${counts.deceased ? ` (${counts.deceased} deceased)` : ''} · ${counts.bp} blueprint${counts.bp === 1 ? '' : 's'} · ${counts.chibi} chibi${counts.chibi === 1 ? '' : 's'} · across ${counts.servers} server${counts.servers === 1 ? '' : 's'}</p></div>
    <div class="row"><a class="btn ghost" href="#servers">🖥️ Servers</a><a class="btn primary" href="#scan">📷 Scan / Add</a></div></div>
  ${switcher}
  ${typePills('vault', f.type)}
  ${chibiToggle}`;
  if (chibiMode && chibiView === 'checklist') return head + renderChecklist(progress);
  return head + `
  <div class="filters">
    <div class="search"><input type="text" placeholder="Search species, nickname, notes, server, trait…"value="${esc(f.q)}" data-filter="q" data-scope-filter="vault"></div>
    <select data-filter="map" data-scope-filter="vault">${opt('','All maps',f.map)}${allMaps(f.map).map(m => opt(m, m, f.map)).join('')}</select>
    <select data-filter="mode" data-scope-filter="vault">${ENV_FILTERS.map(([k, v]) => opt(k, v, f.mode)).join('')}</select>
    ${clusters.length ? `<select data-filter="cluster" data-scope-filter="vault">${opt('','All clusters',f.cluster)}${clusters.map(c => opt(c, 'Cluster: ' + c, f.cluster)).join('')}</select>` : ''}
    ${chibiMode ? `<select data-filter="rarity" data-scope-filter="vault">${opt('','Any rarity',f.rarity)}${CHIBI_RARITIES.map(x => opt(x, x, f.rarity)).join('')}</select>` : `<select data-filter="tier" data-scope-filter="vault">${opt('','Any quality tier',f.tier)}${TIERS.map(x => opt(x, x, f.tier)).join('')}</select>`}
    <select data-filter="vis" data-scope-filter="vault">${opt('','Any access',f.vis)}${opt('tribe','Tribe',f.vis)}${opt('private','Private',f.vis)}${opt('public','Public',f.vis)}</select>
    ${bpView ? `<select data-bp-sort aria-label="Sort blueprints">${BP_SORTS.map(([k, l]) => opt(k, k ? 'Sort: ' + l : l, f.bpSort)).join('')}</select>` : ''}
    ${bpView && f.bpSort === 'material' ? `<select data-bp-material aria-label="Material to sort by">${opt('', bpMaterialsHere.length ? 'Pick a material' : 'No materials recorded', f.bpMaterial)}${bpMaterialsHere.map(m => opt(m, 'Lowest cost of ' + m, f.bpMaterial)).join('')}</select>` : ''}
        ${(f.type === 'all' || f.type === 'dino') ? `<select data-filter="origin" data-scope-filter="vault" aria-label="Dino origin">${opt('', 'Any origin', f.origin)}${opt('tamed', 'Tamed', f.origin)}${opt('bred', 'Bred', f.origin)}${opt('cloned', 'Cloned', f.origin)}${opt('neutered', 'Neutered', f.origin)}${opt('unspecified', 'Origin not set', f.origin)}</select>` : ''}
    ${(f.type === 'all' || f.type === 'blueprint') ? `<select data-filter="gear" data-scope-filter="vault" aria-label="Gear source">${opt('', 'Any gear source', f.gear)}${opt('blueprint', 'Blueprint', f.gear)}${opt('crafted', 'Crafted', f.gear)}${opt('looted', 'Looted', f.gear)}${opt('bonus', 'Has craft bonus', f.gear)}${opt('unspecified', 'Gear source not set', f.gear)}</select>` : ''}
    ${scopeDeceased ? `<button type="button" class="btn sm ${f.hideDeceased ? 'primary' : 'ghost'}" data-action="toggle-hide-deceased">${f.hideDeceased ? `👁️ Show Deceased (${scopeDeceased})` : `💀 Hide Deceased (${scopeDeceased})`}</button>` : ''}
  </div>
  <div class="legend">${chibiMode ? CHIBI_RARITIES.map(x => `<span style="color:var(--r-${rarityKey(x)})">${x}</span>`).join('') : TIERS.map(x => `<span style="color:var(--t-${tierKey(x)})">${x}</span>`).join('')}</div>
  <div class="row small muted" style="margin-bottom:10px">${list.length} item${list.length === 1 ? '' : 's'} shown ${scope === 'tribe' ? '· items shared with your tribe' : ''}</div>
  ${list.length ? `<div class="cards">${list.map(itemCard).join('')}</div>` : empty}`;
}

/* ---------------- scan / edit ---------------- */
const freshScan = () => ({ exportText:'', exportData:null, failed:false, image:null, imageName:'', imageId:null, scanId:null, hint:'', manual:true, draft:null, original:null, lowConf:[], confirmed:new Set(), warnings:[], message:'', scanning:false, saving:false, editing:null });
let scan = freshScan();

function activeServerBar() {
  const a = prefs.activeServer;
  return `<div class="active-server">
    <div class="as-title"><span>📌 Active Server</span><span class="spacer"></span>${modePill(a.server_mode)}<span class="faint" style="letter-spacing:0;text-transform:none;font-weight:600">remembered on this device</span></div>
    <div class="as-grid">
      <label class="f">Environment<select data-active="server_mode">${Object.entries(MODES).map(([k, v]) => opt(k, v, a.server_mode)).join('')}</select></label>
      ${isUnofficial(a.server_mode) ? `<label class="f">Cluster name (optional)<input type="text" list="cluster-list-active" maxlength="60" value="${esc(a.cluster_name)}" data-active="cluster_name" placeholder="e.g. Passaro Cluster">${clusterList('cluster-list-active')}</label>` : ''}
      <label class="f">${a.server_mode === 'single_player' ? 'World' : 'Server'}${serverSelectHtml('data-active="server_name"', a.server_mode, a.cluster_name, a.server_name, 'active')}</label>
      <label class="f">Map${mapInputHtml('data-active="map"', a.map, a.server_mode)}</label>
    </div></div>`;
}

const loadVerified = async () => { try { const r = await api('/api/servers/verified'); data.verified = r.servers || []; } catch (e) { console.warn(e); } };
const helpButton = (tab, label = '❓ Help Guide') => `<button class="btn sm ghost" type="button" data-action="open-help" data-tab="${tab}">${label}</button>`;
const inviteLink = `<a href="${DISCORD_INVITE_URL}" target="_blank" rel="noopener">Join the Ark Manager Discord &nearr;</a>`;

function verifyResultHtml(d, r) {
  const ch = '#' + esc(r.channelName);
  if (r.discordStatus === 'unlocked') return `<div class="note info verify-result">✓ Verified <b>${esc(d.server_name)}</b> and unlocked <b>${ch}</b> in Discord</div>
    <div class="row" style="margin-top:12px"><a class="btn primary" href="${esc(r.channelUrl)}" target="_blank" rel="noopener">Open ${ch} &nearr;</a>`;
  if (r.discordStatus === 'not_in_guild') return `<div class="note info verify-result">✓ Verified <b>${esc(d.server_name)}</b>! Join the Ark Manager Discord and click <b>Sync Discord Channels</b> to unlock <b>${ch}</b>.</div>
    <div class="row" style="margin-top:12px"><a class="btn primary" href="${DISCORD_INVITE_URL}" target="_blank" rel="noopener">Join Discord &nearr;</a><button class="btn" type="button" data-action="discord-sync">🔄 Sync Discord Channels</button>`;
  return `<div class="note verify-result">✓ Verified <b>${esc(d.server_name)}</b>. ${esc(r.message || 'Discord access could not be updated. Try Sync again shortly.')}</div>
    <div class="row" style="margin-top:12px"><button class="btn primary" type="button" data-action="discord-sync">🔄 Sync Discord Channels</button>`;
}
function serverConfirmCard() {
  const d = scan.draft;
  const keyOf = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const existing = !scan.result && d.server_key ? (data.verified || []).find(v => v.server_key === d.server_key || keyOf(v.server_name) === d.server_key) : null;
  const facts = [['Server Name', d.server_name], ['Mode', d.mode], ['Environment', d.environment], ['Map', d.map_name || 'Not shown']];
  return `<div class="panel verify-panel">
    <div class="row" style="align-items:center"><div class="section-title" style="margin-top:0">🛡️ ${scan.result ? 'Server verified' : '2 · Confirm your server'}</div><span class="spacer"></span>${scanClearBtn(scan.result ? '✕ Done / Clear' : undefined)}</div>
    ${existing ? `<div class="note info already-verified" role="status" style="margin-bottom:10px"><span><b>✓ Already verified</b> — You've already verified this server — no duplicate will be created.${existing.channel_url ? ` Your Discord channel: <a href="${esc(existing.channel_url)}" target="_blank" rel="noopener">#${esc(existing.discord_channel_name || 'server channel')} &nearr;</a>` : ''}</span></div>` : ''}
    ${scan.image ? `<div class="preview proof-preview" style="max-width:420px">${proofZoomHtml(scan.image, 'Server Info proof photo')}<span class="pill ver-verified_scan tag">Proof photo</span></div>` : ''}
    <dl class="kv">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    ${scan.result ? verifyResultHtml(d, scan.result) + `<button class="btn ghost" type="button" data-action="discard-draft">Done</button><a class="btn ghost" href="#account">View verified servers</a></div>`
      : `<p class="small muted">Read from your screenshot and locked. If something is wrong, scan a sharper picture.</p>
      <div class="row"><button class="btn success" type="button" data-action="verify-server" ${scan.saving ? 'disabled' : ''}>${scan.saving ? 'Verifying…' : existing ? '🛡️ Update Verification Proof' : '🛡️ Verify &amp; Unlock Discord Channel'}</button><button class="btn ghost" type="button" data-action="discard-draft">${existing ? 'Done / Clear' : 'Cancel'}</button>${existing ? '' : scanClearBtn()}</div>`}
  </div>`;
}
const verifyServer = () => run(async () => {
  const current = scan;
  if (current.saving || !current.draft) return;
  current.saving = true; render();
  try {
    const r = await api('/api/servers/verified', { method:'POST', body:{ scan_id: current.scanId, dataUrl: current.image } });
    data.verified = r.servers || [];
    current.result = r;
    await loadUserServers();
  } finally { current.saving = false; if (scan === current) render(); }
});
const syncDiscord = () => run(async () => {
  const r = await api('/api/servers/discord-sync', { method:'POST', body:{} });
  data.verified = r.servers || [];
  if (scan.result) scan.result = r.results.find(x => x.serverKey === scan.draft.server_key) || scan.result;
  render();
  if (!r.total) toast('Verify a server first');
  else if (!r.inGuild) toast('Join the Ark Manager Discord first, then Sync again');
  else if (r.errors) toast(`Unlocked ${r.unlocked} of ${r.total} channels. Try Sync again for the rest.`);
  else toast(`✓ ${r.unlocked} Discord channel${r.unlocked === 1 ? '' : 's'} unlocked`);
});
const removeVerified = (key) => {
  const v = data.verified.find(x => x.server_key === key);
  if (!v || !confirm(`Remove ${v.server_name}? This also removes your access to its private Discord channel. It stays in My Servers.`)) return;
  run(async () => {
    const r = await api('/api/servers/verified?key=' + encodeURIComponent(key), { method:'DELETE' });
    data.verified = r.servers || [];
    toast('Verified server removed'); render();
  });
};
function verifiedServersCard() {
  const list = data.verified || [];
  return aiQuotaBanner({ note: 'Server Info verification uses AI scanning.', manual: false }) + `<div class="panel" style="margin-top:16px">
    <div class="row"><div class="section-title" style="margin:0">🛡️ Verified Servers &amp; Discord Channels <span class="faint">(${list.length})</span></div><span class="spacer"></span><button class="btn sm primary" type="button" data-action="start-verify"${aiPaused() ? ' disabled title="AI scanning is paused until the daily limit resets"' : ''}>🛡️ Verify Server</button></div>
    <p class="small muted" style="margin:6px 0 10px">Scan the in-game Server Info box to unlock that server's private Discord channel. <button type="button" class="linklike" data-action="open-help" data-tab="discord">How it works</button></p>
    ${list.length ? `<div class="members">${list.map(v => `<div class="member verified-server">
      <div style="min-width:0;flex:1"><b>${esc(v.server_name)}</b>
        <div class="row" style="margin-top:4px;gap:6px"><span class="pill ver-badge ver-verified_scan">✓ Verified</span><span class="pill ${v.environment === 'Unofficial' ? 'neutral' : 'mode-official_' + esc(v.mode.toLowerCase())}">${esc(v.environment)}${v.environment === 'Unofficial' ? ' ' + esc(v.mode) : ''}</span>${v.map_name ? `<span class="pill neutral">${esc(v.map_name)}</span>` : ''}</div>
        ${v.channel_url ? `<div class="small" style="margin-top:4px"><a href="${esc(v.channel_url)}" target="_blank" rel="noopener">#${esc(v.discord_channel_name)} &nearr;</a></div>` : '<div class="small muted" style="margin-top:4px">Channel not created yet. Use Sync.</div>'}
      </div>
      <button type="button" class="btn sm ghost" data-action="remove-verified" data-id="${esc(v.server_key)}">Remove</button>
    </div>`).join('')}</div>
    <div class="row" style="margin-top:10px"><button class="btn sm" type="button" data-action="discord-sync">🔄 Sync Discord Channels</button><span class="small muted">Not in the Discord yet? ${inviteLink}</span></div>` : '<p class="small muted" style="margin:0">No verified servers yet.</p>'}
  </div>`;
}

/* ---------------- help guide ---------------- */
const HELP_TABS = [['start','Quick Start'],['scanning','Scanning'],['discord','Discord'],['vault','Servers, Tribes & Vault'],['characters','Characters & Badges']];
const helpList = (items, tag = 'ul') => `<${tag}>${items.map(i => `<li>${i}</li>`).join('')}</${tag}>`;
const helpCard = (title, html) => `<section class="whatsnew-release"><h3>${title}</h3>${html}</section>`;
const HELP = {
  start: () => helpCard('Set up in 3 steps', helpList([
    '<b>Scan your Survivor Implant.</b> Open your inventory in game and hover the implant so the whole tooltip shows (Sample #, bosses, Chibi levels, Explorer Notes). Scan it on the <b>Characters</b> tab.',
    '<b>Scan Server Info.</b> Press <kbd>Esc</kbd> in game so the Server Info box shows, then scan it with <b>Scan → Server Info</b> or <b>Account → Verified Servers</b>. This adds your server and unlocks its private Discord channel.',
    '<b>Build your Vault.</b> Scan dinos, blueprints and Chibis on the <b>Scan</b> tab.',
  ], 'ol')),
  scanning: () => helpCard('Dinos: which screen is best?', helpList([
    '<b>Tek Binoculars: best for breeders and leaderboards.</b> The most detail in one view (stats, levels, mutations, imprint, color IDs). Wild/mutated points are saved when the screenshot shows them.',
    '<b>Cryopod tooltip: best for fast bulk vaulting.</b> Level, sex, stat totals and mutations without releasing the dino, usually with less breakdown than Tek Binoculars.',
    '<b>Inventory screen:</b> a good fallback when you have neither.',
  ])) + helpCard('Everything else', helpList([
    '<b>Blueprints and gear:</b> hover the item so the whole tooltip is clear (quality, armor or damage %, durability, crafting materials).',
    '<b>Chibis:</b> hover the Chibi so its name, level and XP bar show. It goes to your Vault and is ticked off your 162-Chibi Collection Checklist.',
    '<b>Duplicates:</b> the Scan tab warns when a screenshot or matching stats are already in your vault, or your tribe vault on that server. Skip it, update the saved entry, or keep both.',
    '<b>Server Info:</b> press <kbd>Esc</kbd> and capture the full box, including <i>ARK Server Name</i>, PvE/PvP and the map line.',
    '<b>Watch Folder (PC):</b> in desktop Brave, Edge or Chrome, click <b>Watch Folder</b> on the Scan tab and pick your Xbox Game Bar Captures, Steam screenshots or Windows Screenshots folder. Use <b>+ Add folder</b> to watch several folders at the same time, for example Xbox Game Bar <b>Captures</b> and the PC <b>DinoExports</b> folder (Steam or Xbox/Game Pass). Files already there are ignored; each new one lands in the shared <b>New Captures Queue</b> (tagged with the folder it came from) for a 1-click Scan, or turn on <b>Auto-scan new images</b>. Each screenshot folder has its own <b>ARK filenames only</b> switch to skip captures from other games (Xbox Game Bar puts "ARK" in the name), and screenshots of the Ark Manager window itself are always skipped; Dino Export .ini files are always picked up. Use <b>✂️ Crop &amp; Scan</b> on a queued image to crop it in the crop box before scanning, or turn on <b>Auto-crop Watch Folder images</b> to crop every queued image to your saved crop or a layout preset (Center Tooltip, Left / Right Inventory, Cryopod) automatically, which sends fewer pixels and uses fewer AI Neurons. A <b>DinoExports</b> folder shows <b>🔄 Rescan</b> instead: it checks the .ini exports already in the folder, skips any dino (by its Dino ID) already in your Vault or queue, and queues the rest. Adding a DinoExports folder runs the same check once automatically. Each folder can be paused, resumed or removed on its own, and <b>Stop all</b> / <b>Resume all</b> handle every folder at once. Folders are remembered, so next time it is one click on <b>Resume all</b>.',
  ])) + helpCard('PC Dino Export (Steam & Xbox/Game Pass) (.ini), no AI scan needed', helpList([
    'In game, open your tamed dino’s radial menu and choose <b>Export</b>. This works on PC in both the Steam and the Xbox / Game Pass versions of ASA. The file lands in <code>ShooterGame\\Saved\\DinoExports</code> inside your ARK install.',
    '<b>Steam:</b> <code>...\\ARK Survival Ascended\\ShooterGame\\Saved\\DinoExports</code>',
    '<b>Xbox / Game Pass PC:</b> <code>C:\\XboxGames\\ARK- Survival Ascended\\Content\\ShooterGame\\Saved\\DinoExports</code> (or <code>D:\\XboxGames\\...</code> if installed on another drive)',
    'On Windows, click <b>Import DinoExports Folder</b> and pick that folder to import every <code>.ini</code> export in it at once.',
    'Drop the <code>.ini</code> on the Scan tab or click <b>Import Dino .ini</b>. It is read on your device, so it works even while AI screenshot scanning is paused.',
    'Already scanned that dino from a photo? Choose <b>Update existing</b> and it carries both checkmarks: <b>✓✓ Photo + Export</b>.',
    'Watch Folder picks up new exports too, and you can add <code>DinoExports</code> with <b>+ Add folder</b> alongside your screenshots folder. Exports already in <code>DinoExports</code> are picked up when you add it, and <b>🔄 Rescan</b> checks again anytime; dinos already in your Vault are skipped automatically. Chrome, Edge and Brave will not open folders under <code>Program Files</code>, so if Steam is installed there, upload or drag the file instead (or use a Steam library outside Program Files).',
    'An empty (0 KB) export is a known ASA bug: export the dino again.',
  ])) + helpCard('Tip: paste instead of saving files', '<p class="small" style="margin:6px 0 0">On Windows, press <kbd>Win</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> to snip the tooltip, then <kbd>Ctrl</kbd>+<kbd>V</kbd> on the Scan tab. Check the result before saving.</p>'),
  discord: () => helpCard('Private server channels', helpList([
    'A Server Info scan verifies your server and unlocks a channel only verified players of that server are given.',
    `Joined Discord after verifying? Open <b>Account</b> and click <b>Sync Discord Channels</b>. ${inviteLink}`,
    'Removing a verified server takes away your access to its channel. Scan again to get it back.',
  ])),
  vault: () => helpCard('Servers first', helpList([
    'The <b>Servers</b> tab lists every server you play on: favorite it, verify it with a Server Info scan and open its Discord channel.',
    'On each server you are <b>Solo</b> or in one <b>Tribe</b>. You can be in different tribes on different servers, and one tribe can be on several servers (<b>Attach Existing Tribe</b>).',
    '<b>Leave / Switch Tribe</b> on a server makes your items there that were shared with that tribe <b>Private</b>. Nothing is deleted and other servers are not touched.',
    'In <b>My Vault</b>, pick All servers, one server or Solo only, then switch between <b>My Items</b> and the <b>Tribe Vault</b>.',
    'Discord channel access comes from verifying the server, not from your tribe.',
  ])) + helpCard('Who can see your items', helpList([
    'A new item is shared with your <b>Tribe</b> when you have one on that server, otherwise it is <b>Private</b>. You can switch any time.',
    'Turn on <b>Public</b> to show an item in <b>Showcase</b>. Set your default under <b>Account → Item Preferences</b>.',
    '<b>Leaderboards</b> rank public Official PvE and PvP dinos and blueprints that were scanned and still have their proof picture. Manual entries are not ranked.',
  ])) + helpCard('Keeping it tidy', helpList([
    'Mark a dino <b>Deceased</b> to keep it, greyed out, in your Vault. A ranked dino stays on the leaderboard with a Deceased tag.',
    '<b>Move Server</b> moves an item within the same environment (and cluster, for Unofficial). Its old tribe is removed; share it with your tribe on the new server or keep it Private.',
  ])),
  characters: () => helpCard('Level bar', '<p class="small" style="margin:6px 0 0">Shows three levels: your <b>current</b> level, your <b>unlocked cap</b>, and the <b>game max</b> (260).</p>' + helpList([
    '<b>Re-scan Current Photo</b> reads the saved implant picture again.',
    '<b>Upload Updated Photo</b> adds a newer picture after you unlock more.',
    'Set <b>Platform</b> on a character (Steam, Xbox / Windows, PlayStation 5 or Epic Games Store) when you add or edit it, or on the Scan tab when you confirm a Survivor Implant. Xbox Series X|S and the Windows Xbox / Microsoft Store version share characters, so they are one platform.',
    'Each character shows its platform as a badge on the Characters tab and in its details. Use the <b>Platform</b> filter to show only characters from one platform, or <b>Not set</b> to find characters that still need one.',
    'Your <b>Survivor ID</b> is read from the implant and locked. One ID belongs to one character, so make sure <i>Sample #</i> is sharp. If it was read wrong, delete the character and scan again.',
  ])) + helpCard('Verification badges', helpList([
    '<b>✓ Verified:</b> matches the scanned screenshot.',
    '<b>✎ User Modified:</b> changed after scanning. <b>Re-verify Proof</b> checks it against the saved screenshot.',
    '<b>✍ Manual:</b> typed in by hand.',
  ])),
};
function openHelpGuide(tab) {
  const active = HELP[tab] ? tab : 'start';
  openModal('❓ Help Guide', `<div class="help-tabs" role="tablist">${HELP_TABS.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === active}" class="btn sm ${k === active ? 'primary' : 'ghost'}" data-action="open-help" data-tab="${k}">${l}</button>`).join('')}</div>
    <div class="whatsnew-list help-body">${HELP[active]()}</div>`);
}


/* ---------------- Watch Folder (PC: Brave / Edge / Chrome) ---------------- */
// Watches one or more folders the user picks with the File System Access API (v20261225-21).
// Files already in a folder when watching starts or resumes are ignored; only new images and
// Dino Export .ini files are queued (or auto-scanned) into one shared queue.
const WATCH_DB = 'ark_manager_watch_db';
const WATCH_STORE = 'handles';
const WATCH_HANDLE_KEY = 'watch_dir';            // legacy single-folder handle (pre v20261225-21)
const WATCH_ARK_ONLY_KEY = 'ark_manager_watch_ark_only'; // legacy single-folder ARK filter
const WATCH_FOLDER_PREFIX = 'watch_folder:';     // IndexedDB key per folder id
const WATCH_FOLDERS_KEY = 'ark_manager_watch_folders';   // localStorage [{ id, name, arkOnly, enabled }]
const WATCH_AUTOSCAN_KEY = 'ark_manager_watch_autoscan';
const WATCH_POLL_MS = 2500;
const WATCH_IMAGE_RE = /\.(png|jpe?g|webp)$/i;
// v20261225-33: ARK filenames only, but never screenshots of the Ark Manager window.
const arkWatchNameOk = (name) => /ark/i.test(String(name || '')) && !/^ark\s*manager/i.test(String(name || ''));
const WATCH_EMPTY_TICKS = 4; // ~10 s: an export still empty by then hit the ASA 0-byte bug
const watchSupported = () => typeof window.showDirectoryPicker === 'function';
const watchPref = (key) => { try { return localStorage.getItem(key) === '1'; } catch { return false; } };
const setWatchPref = (key, on) => { try { localStorage.setItem(key, on ? '1' : '0'); } catch {} };
const watch = {
  supported: watchSupported(),
  isBrave: false,
  folders: [],       // [{ id, name, handle, arkOnly, enabled, active, starting, needsPermission, error, seen, pending, empty }]
  timer: null,
  polling: false,
  queue: [],         // [{ id, name, ini, file, url, lastModified, detectedAt, folderId, folderName }]
  autoScan: watchPref(WATCH_AUTOSCAN_KEY),  // default off: queue for 1-click scan
  error: '',
  highlightId: '',
  seq: 0,
  idSeq: 0,
};
// Legacy single-folder fields kept as read-only views for anything that still looks at them.
Object.defineProperties(watch, {
  handle: { get() { const f = watch.folders[0]; return f ? f.handle : null; } },
  folderName: { get() { const f = watch.folders[0]; return f ? f.name : ''; } },
  active: { get() { return watch.folders.some(f => f.active); } },
  arkOnly: { get() { const f = watch.folders[0]; return f ? f.arkOnly : watchPref(WATCH_ARK_ONLY_KEY); } },
});

function watchDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(WATCH_DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(WATCH_STORE)) req.result.createObjectStore(WATCH_STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function watchDbOp(mode, fn) {
  const db = await watchDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(WATCH_STORE, mode);
      const req = fn(tx.objectStore(WATCH_STORE));
      tx.oncomplete = () => resolve(req && req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}
const loadWatchHandle = async () => { try { return (await watchDbOp('readonly', s => s.get(WATCH_HANDLE_KEY))) || null; } catch { return null; } };
const loadFolderHandle = async (id) => { try { return (await watchDbOp('readonly', s => s.get(WATCH_FOLDER_PREFIX + id))) || null; } catch { return null; } };
const saveFolderHandle = async (id, h) => { try { await watchDbOp('readwrite', s => s.put(h, WATCH_FOLDER_PREFIX + id)); return true; } catch (e) { console.warn(e); return false; } };
const deleteFolderHandle = async (id) => { try { await watchDbOp('readwrite', s => s.delete(WATCH_FOLDER_PREFIX + id)); } catch (e) { console.warn(e); } };

function readFolderMeta() {
  try { const v = JSON.parse(localStorage.getItem(WATCH_FOLDERS_KEY) || 'null'); return Array.isArray(v) ? v : null; } catch { return null; }
}
function saveFolderMeta() {
  try { localStorage.setItem(WATCH_FOLDERS_KEY, JSON.stringify(watch.folders.map(f => ({ id: f.id, name: f.name, arkOnly: !!f.arkOnly, enabled: !!f.enabled })))); } catch {}
}
const newFolderId = () => 'wf_' + Date.now().toString(36) + '_' + (++watch.idSeq).toString(36);

function makeFolder({ id, name, handle, arkOnly, enabled }) {
  return {
    id: id || newFolderId(), name: name || (handle && handle.name) || 'folder', handle,
    arkOnly: !!arkOnly, enabled: enabled !== false,
    active: false, starting: false, needsPermission: false, error: '',
    seen: new Set(), pending: new Map(), empty: new Map(), emptyQueued: new Set(),
  };
}

// Smart default for a newly added folder: Steam DinoExports and Steam screenshot folders use
// date-based or export names without "ARK", so the ARK filter starts off there. Captures
// (Xbox Game Bar) and unknown folders start with it on, or inherit the first folder's choice.
function defaultArkOnly(name) {
  const n = String(name || '');
  if (/dinoexport/i.test(n)) return false;
  if (/screenshot/i.test(n) && !/capture/i.test(n)) return false;
  if (/capture/i.test(n)) return true;
  return watch.folders.length ? !!watch.folders[0].arkOnly : true;
}

async function sameFolder(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (typeof a.isSameEntry === 'function') { try { return await a.isSameEntry(b); } catch {} }
  return false;
}

const watchSig = (name, f) => name + '|' + f.lastModified + '|' + f.size;

// Lists screenshots in the watched folder, plus Dino Export .ini files there or one folder down
// (the game can sort exports into a per-player subfolder).
async function listWatchImages(handle, prefix = '') {
  const out = [];
  for await (const [name, h] of handle.entries()) {
    if (h && h.kind === 'directory' && !prefix) { try { out.push(...await listWatchImages(h, name + '/')); } catch {} continue; }
    const ini = DINO_EXPORT_NAME_RE.test(name);
    if (!h || h.kind !== 'file' || !(ini || (!prefix && WATCH_IMAGE_RE.test(name)))) continue;
    try { const f = await h.getFile(); out.push({ name: prefix + name, handle: h, file: f, ini }); } catch {}
  }
  return out;
}

async function snapshotFolder(f) {
  const files = await listWatchImages(f.handle);
  f.seen = new Set(files.filter(x => !(x.ini && x.file.size === 0)).map(x => watchSig(x.name, x.file)));
  f.pending = new Map();
}

function syncWatchTimer() {
  const any = watch.folders.some(f => f.active);
  if (any && !watch.timer) watch.timer = setInterval(() => { pollWatchFolders(); }, WATCH_POLL_MS);
  if (!any && watch.timer) { clearInterval(watch.timer); watch.timer = null; }
}
function stopWatchTimer() { if (watch.timer) { clearInterval(watch.timer); watch.timer = null; } }

async function folderPermission(f, ask) {
  const h = f.handle;
  if (!h) return 'denied';
  try {
    let perm = h.queryPermission ? await h.queryPermission({ mode: 'read' }) : 'granted';
    if (perm !== 'granted' && ask && h.requestPermission) perm = await h.requestPermission({ mode: 'read' });
    return perm;
  } catch (e) { console.warn(e); return 'granted'; }
}

async function beginFolder(f, { quiet = false } = {}) {
  f.starting = true; f.error = '';
  refreshWatchUi();
  try {
    await snapshotFolder(f);
  } catch (e) {
    f.starting = false; f.active = false;
    f.error = 'Could not read ' + f.name + '. Click Resume to allow access again.';
    refreshWatchUi();
    return false;
  }
  f.starting = false; f.active = true; f.enabled = true; f.needsPermission = false;
  saveFolderMeta();
  syncWatchTimer();
  refreshWatchUi();
  if (!quiet) toast('Watching ' + f.name + ' for new screenshots and Dino Exports');
  return true;
}

function pauseFolder(f) {
  f.active = false; f.starting = false; f.enabled = false; f.pending = new Map();
  saveFolderMeta();
  syncWatchTimer();
}

async function pollFolder(f) {
  try {
    const files = await listWatchImages(f.handle);
    const present = new Set();
    const ready = [];
    for (const x of files) {
      present.add(x.name);
      const sig = watchSig(x.name, x.file);
      if (f.seen.has(sig)) { f.pending.delete(x.name); continue; }
      // Skip empty or still-being-written files: accept only once size and time match on the next tick.
      // An export that stays empty is reported so the player knows to export again.
      // A 0-byte .ini is still being written by ASA (or hit the ASA empty-export bug): never mark it
      // seen and never queue it, so the next poll retries it once file.size > 0.
      if (x.ini && x.file.size === 0) {
        const ticks = (f.empty.get(sig) || 0) + 1;
        f.empty.set(sig, ticks);
        // Still empty after ~10 s: the ASA empty-export bug. Tell the player once, but keep it
        // out of seen so a late write (or a re-export) is still picked up.
        if (ticks >= WATCH_EMPTY_TICKS && f.active && !f.emptyQueued.has(sig)) {
          f.emptyQueued.add(sig);
          watch.queue.push({ id: 'wq_' + (++watch.seq), name: x.name, ini: true, file: x.file, url: '', lastModified: x.file.lastModified, detectedAt: Date.now(), folderId: f.id, folderName: f.name });
          refreshWatchUi();
          maybeAutoScanQueue();
        }
        continue;
      } else if (!(x.file.size > 0) || f.pending.get(x.name) !== sig) { f.pending.set(x.name, sig); continue; }
      f.pending.delete(x.name);
      f.seen.add(sig);
      ready.push(x);
    }
    for (const name of [...f.pending.keys()]) if (!present.has(name)) f.pending.delete(name);
    if (!ready.length || !f.active) return;
    ready.sort((a, b) => a.file.lastModified - b.file.lastModified);
    for (const x of ready) {
      // The ARK filter only applies to image filenames; Dino Export .ini files always pass through.
      // v20261225-33: also skip Game Bar screenshots of the Ark Manager window itself ("Ark Manager · ASA Dino & Blueprint Tracker ...").
      if (f.arkOnly && !x.ini && !arkWatchNameOk(x.name)) continue;
      let url = '';
      if (!x.ini) { try { url = URL.createObjectURL(x.file); } catch {} }
      // A re-export overwrites its file: keep only the newest copy queued (per folder).
      if (x.ini) watch.queue.filter(q => q.ini && q.name === x.name && q.folderId === f.id).forEach(q => removeQueued(q.id));
      watch.queue.push({ id: 'wq_' + (++watch.seq), name: x.name, ini: x.ini, file: x.file, url, lastModified: x.file.lastModified, detectedAt: Date.now(), folderId: f.id, folderName: f.name });
    }
    refreshWatchUi();
    maybeAutoScanQueue();
  } catch (e) {
    console.warn(e);
    f.active = false; f.starting = false; f.pending = new Map();
    f.error = 'Lost access to ' + (f.name || 'the folder') + '. Click Resume to reconnect.';
    syncWatchTimer();
    refreshWatchUi();
  }
}

async function pollWatchFolders() {
  if (watch.polling) return;
  watch.polling = true;
  try {
    for (const f of [...watch.folders]) if (f.active && !f.rescanning) await pollFolder(f);
  } finally { watch.polling = false; }
}

// Idle = nothing scanning, no unsaved draft, no loaded picture waiting, not editing an item.
const scanIdle = () => !scan.scanning && !scan.draft && !scan.image && !scan.saving && !scan.editing;

function removeQueued(id) {
  const i = watch.queue.findIndex(q => q.id === id);
  if (i < 0) return null;
  const [q] = watch.queue.splice(i, 1);
  if (q.url) { try { URL.revokeObjectURL(q.url); } catch {} }
  return q;
}

async function scanQueued(id, { auto = false } = {}) {
  const q = watch.queue.find(x => x.id === id);
  if (!q) return;
  if (q.ini) {
    if (scan.scanning || scan.saving) { if (!auto) toast('Wait for the current scan to finish'); return; }
    if (!auto && scan.draft && !confirm('Replace the unsaved entry you are reviewing with ' + q.name + '?')) return;
    removeQueued(id);
    // Picking a queued export always starts a new entry, never overwrites an item being edited.
    watch.opening = true;
    scan = freshScan();
    if (route.view !== 'scan') location.hash = '#scan';
    try { await handleIni(q.file); } finally { watch.opening = false; }
    refreshWatchUi();
    return;
  }
  if (aiPaused()) { if (!auto) toast('AI scanning is paused until the daily limit resets — ' + q.name + ' stays in the queue'); return; }
  if (scan.scanning || scan.saving) { if (!auto) toast('Wait for the current scan to finish'); return; }
  if (!auto && scan.draft && !confirm('Replace the unsaved scan you are reviewing with ' + q.name + '?')) return;
  // v20261225-33: optional auto-crop before the image is sent to the AI scan.
  let scanFile = q.file;
  if (watchAutoCropOn()) {
    try { scanFile = await applyWatchAutoCrop(q.file, activeWatchCropRect()); }
    catch (e) { console.warn(e); if (!auto) toast('Could not auto-crop ' + q.name + '; scanning the full image'); scanFile = q.file; }
  }
  removeQueued(id);
  refreshWatchUi();
  if (route.view !== 'scan') { location.hash = '#scan'; }
  try {
    const image = await compressImage(scanFile);
    scan = { ...freshScan(), hint: scan.hint === 'server_info' ? '' : scan.hint, image, imageName: q.name };
    render();
    await runScan();
  } catch (e) { toast('Could not read ' + q.name); render(); }
}

function maybeAutoScanQueue() {
  if (!watch.queue.length || !authUser || watch.opening || !scanIdle()) return;
  // Exports cost nothing to read, so they open on their own while the Scan tab is showing.
  const ini = (location.hash || '').startsWith('#scan') && route.view === 'scan' && watch.queue.find(q => q.ini);
  if (ini) { scanQueued(ini.id, { auto: true }); return; }
  if (aiPaused() || !watch.autoScan) return; // keep captures queued until AI scanning resumes
  const next = watch.queue.find(q => !q.ini);
  if (next) scanQueued(next.id, { auto: true });
}
// Called after a scan finishes or a draft is saved/cleared so a waiting capture can auto-scan.
function watchAfterScanChange() { setTimeout(maybeAutoScanQueue, 0); }


/* ---- v20261225-23: DinoExports Rescan with DinoID dedupe (read locally, zero AI cost) ---- */
const isDinoExportFolder = (f) => /dinoexport/i.test(String((f && f.name) || ''));

/* ---- v20261225-28: Watch Folder is screenshot-only on Windows ----
   Windows Chromium hides .ini files from showDirectoryPicker() handles, so a watched DinoExports
   folder can never see exports there. Import DinoExports Folder / Import Dino .ini still work. */
function isWindowsClient() {
  try {
    if (typeof window.__arkTestPlatform === 'string') return /win/i.test(window.__arkTestPlatform);
    const p = navigator.userAgentData && navigator.userAgentData.platform;
    if (p) return /windows/i.test(String(p));
    return /windows|win32|win64|wow64/i.test(String(navigator.userAgent || '')) || /^win/i.test(String(navigator.platform || ''));
  } catch { return false; }
}
const WINDOWS_DINO_WATCH_NOTE = 'Windows browsers (Brave, Chrome, Edge) block live folder watching for DinoExports .ini files, so DinoExports was not added to Watch Folder. Use Import DinoExports Folder under Capture instead; dinos already in your Vault or queue are skipped.';
const dinoIdKey = (d) => (d && d.dino_id_1 && d.dino_id_2 ? String(d.dino_id_1) + ':' + String(d.dino_id_2) : '');
const rescanPlural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

async function parseIniKey(file) {
  try {
    if (!file || !(file.size > 0) || file.size > 500000) return { ok: false, key: '' };
    const res = ArkDinoExport.parse(await file.arrayBuffer());
    return res && res.ok ? { ok: true, key: dinoIdKey(res.data) } : { ok: false, key: '' };
  } catch { return { ok: false, key: '' }; }
}

// DinoIDs already known: the user's own Vault dinos (including deceased), queued .ini exports,
// and the export currently open in the Scan editor.
async function knownDinoKeys() {
  try { await loadSolo(); } catch (e) { console.warn(e); }
  const vault = new Set(), queued = new Set();
  for (const i of data.mine || []) if (i && i.type === 'dino') { const k = dinoIdKey(i); if (k) vault.add(k); }
  for (const d of [scan.exportData, scan.draft && scan.draft.type === 'dino' ? scan.draft : null]) { const k = dinoIdKey(d); if (k) queued.add(k); }
  for (const q of watch.queue) {
    if (!q.ini) continue;
    if (q.dinoKey === undefined) q.dinoKey = (await parseIniKey(q.file)).key;
    if (q.dinoKey) queued.add(q.dinoKey);
  }
  return { vault, queued };
}

function rescanSummary(name, r) {
  if (!r.total) return 'No .ini exports found in ' + name;
  const parts = [];
  if (r.vaultSkipped) parts.push(r.vaultSkipped + ' already in Vault skipped');
  if (r.queueSkipped) parts.push(r.queueSkipped + ' already queued skipped');
  if (r.unreadable) parts.push(rescanPlural(r.unreadable, 'unreadable file') + ' skipped');
  if (r.empty) parts.push(rescanPlural(r.empty, 'empty file') + ' skipped');
  const tail = parts.length ? ' (' + parts.join(', ') + ')' : '';
  if (r.queued) return 'Queued ' + r.queued + ' new export' + (r.queued === 1 ? '' : 's') + tail;
  const readable = r.total - r.empty - r.unreadable;
  if (readable > 0 && r.vaultSkipped === readable) return 'All ' + readable + ' export' + (readable === 1 ? ' is' : 's are') + ' already in your Vault';
  if (readable > 0 && r.vaultSkipped + r.queueSkipped === readable) return 'All ' + readable + ' export' + (readable === 1 ? ' is' : 's are') + ' already in your Vault or queue';
  return 'No new exports queued' + tail;
}

async function rescanDinoFolder(id, { initial = false } = {}) {
  const f = watch.folders.find(x => x.id === id);
  if (!f || f.rescanning) return;
  if (!initial) {
    const perm = await folderPermission(f, true);
    if (perm !== 'granted') {
      f.needsPermission = true; f.active = false;
      f.error = 'Access to ' + f.name + ' was not allowed. Click Re-authorize and choose Allow.';
      syncWatchTimer(); refreshWatchUi();
      return;
    }
    f.needsPermission = false;
  } else if (f.needsPermission) return;
  f.rescanning = true;
  f.rescanStatus = 'Rescanning ' + f.name + '…';
  refreshWatchUi();
  const r = { total: 0, queued: 0, vaultSkipped: 0, queueSkipped: 0, unreadable: 0, empty: 0 };
  try {
    const files = (await listWatchImages(f.handle)).filter(x => x.ini);
    r.total = files.length;
    const known = await knownDinoKeys();
    files.sort((a, b) => a.file.lastModified - b.file.lastModified);
    for (const x of files) {
      if (!(x.file.size > 0)) { r.empty++; continue; } // retried by the next poll once written
      const sig = watchSig(x.name, x.file);
      const parsed = await parseIniKey(x.file);
      if (!parsed.ok) { r.unreadable++; f.seen.add(sig); continue; }
      const key = parsed.key;
      const sameFileQueued = watch.queue.some(q => q.ini && q.name === x.name && q.folderId === f.id);
      if (key && known.vault.has(key)) { r.vaultSkipped++; f.seen.add(sig); continue; }
      if ((key && known.queued.has(key)) || sameFileQueued) { r.queueSkipped++; f.seen.add(sig); continue; }
      watch.queue.push({ id: 'wq_' + (++watch.seq), name: x.name, ini: true, file: x.file, url: '', lastModified: x.file.lastModified, detectedAt: Date.now(), folderId: f.id, folderName: f.name, dinoKey: key });
      if (key) known.queued.add(key);
      f.seen.add(sig);
      r.queued++;
    }
    f.rescanStatus = rescanSummary(f.name, r);
    f.iniWatchEmpty = r.total === 0;
    f.iniImported = false;
  } catch (e) {
    console.warn(e);
    f.iniWatchEmpty = false;
    f.rescanStatus = 'Could not read ' + f.name + '. Click Re-authorize or Resume and try again.';
  } finally {
    f.rescanning = false;
  }
  refreshWatchUi();
  // Exports cost nothing to read: open the first queued one for review, like the poller does.
  if (r.queued) maybeAutoScanQueue();
}

/* ---- v20261225-26: Windows DinoExports folder import + multi-file .ini import with DinoID dedupe ----
   Windows Chromium (Brave, Chrome, Edge) hides .ini files from showDirectoryPicker() folder handles
   (crbug.com/380857453), so <input webkitdirectory>, the multi-file picker and drag-and-drop are used
   instead. All three share the Rescan DinoID dedupe against Vault + queue + open Scan editor. */
let dinoImportStatus = '';
let dinoImportBusy = false;
const WINDOWS_INI_NOTE = 'Windows browsers (Brave, Chrome, Edge) block live folder-watch access to .ini files. Use Import DinoExports Folder to bring them in; dinos already in your Vault or queue are skipped.';

// Same dedupe rules as rescanDinoFolder(), for plain File objects (no folder handle needed).
async function dedupeIniFiles(list, folderName) {
  const r = { total: 0, queued: 0, vaultSkipped: 0, queueSkipped: 0, unreadable: 0, empty: 0 };
  const files = [...(list || [])].filter(f => f && DINO_EXPORT_NAME_RE.test(f.name || ''));
  r.total = files.length;
  const known = await knownDinoKeys();
  files.sort((a, b) => (a.lastModified || 0) - (b.lastModified || 0) || String(a.name).localeCompare(String(b.name)));
  for (const file of files) {
    if (!(file.size > 0)) { r.empty++; continue; }
    const parsed = await parseIniKey(file);
    if (!parsed.ok) { r.unreadable++; continue; }
    const key = parsed.key;
    const sameFileQueued = watch.queue.some(q => q.ini && q.name === file.name && q.lastModified === file.lastModified);
    if (key && known.vault.has(key)) { r.vaultSkipped++; continue; }
    if ((key && known.queued.has(key)) || sameFileQueued) { r.queueSkipped++; continue; }
    watch.queue.push({ id: 'wq_' + (++watch.seq), name: file.name, ini: true, file, url: '', lastModified: file.lastModified, detectedAt: Date.now(), folderName, dinoKey: key });
    if (key) known.queued.add(key);
    r.queued++;
  }
  return r;
}

function showDinoImportStatus(msg) {
  dinoImportStatus = msg;
  const el = $('#dino-import-status');
  if (el) { el.textContent = msg; el.hidden = !msg; }
  if (msg) toast(msg);
}

// files: FileList from the folder picker, the multi-file picker, or a drop. label names the source.
async function importDinoIniFiles(files, { folder = false } = {}) {
  if (!authUser) return;
  if (dinoImportBusy) return;
  const all = [...(files || [])];
  if (!all.length) return;
  const rel = folder ? String(all[0].webkitRelativePath || '') : '';
  const folderName = folder ? (rel.includes('/') ? rel.split('/')[0] : 'DinoExports') : 'Dino Exports';
  dinoImportBusy = true;
  let r;
  try { r = await dedupeIniFiles(all, folderName); }
  catch (e) { console.warn(e); dinoImportBusy = false; showDinoImportStatus('Could not read the selected .ini files. Try again.'); return; }
  dinoImportBusy = false;
  const summary = rescanSummary(folderName, r);
  // Mirror the result onto a watched DinoExports row with the same name, if there is one.
  if (folder) {
    const row = watch.folders.find(f => isDinoExportFolder(f) && String(f.name).toLowerCase() === folderName.toLowerCase());
    if (row) { row.rescanStatus = summary; row.iniWatchEmpty = false; row.iniImported = true; }
  }
  showDinoImportStatus(summary);
  refreshWatchUi();
  if (r.queued) maybeAutoScanQueue();
}

function pickDinoFolder() {
  implantTarget = null;
  const inp = $('#file-dino-folder');
  if (inp) inp.click();
}

function highlightFolder(id) {
  watch.highlightId = id;
  refreshWatchUi();
  setTimeout(() => { if (watch.highlightId === id) { watch.highlightId = ''; refreshWatchUi(); } }, 2500);
}

// Picks a folder and adds it to the list (the first pick, or "+ Add folder").
async function pickWatchFolder() {
  if (!watchSupported()) return;
  let handle;
  try { handle = await window.showDirectoryPicker({ id: 'ark-manager-watch', mode: 'read', startIn: 'pictures' }); }
  catch (e) {
    if (!e || e.name === 'AbortError') return;
    if (e.name === 'SecurityError') {
      watch.error = 'The browser would not open that folder. Chrome, Edge and Brave block folders under Program Files, so pick a folder outside it (or drag the files onto the Scan tab instead).';
      refreshWatchUi();
    } else toast('Could not open the folder picker');
    return;
  }
  if (!handle) return;
  watch.error = '';
  if (isWindowsClient() && /dinoexport/i.test(String(handle.name || ''))) {
    watch.error = WINDOWS_DINO_WATCH_NOTE;
    refreshWatchUi();
    toast(WINDOWS_DINO_WATCH_NOTE);
    return;
  }
  for (const f of watch.folders) {
    if (await sameFolder(f.handle, handle)) {
      highlightFolder(f.id);
      if (f.active) { toast(f.name + ' is already being watched'); return; }
      const ok = await beginFolder(f, { quiet: true });
      toast(ok ? f.name + ' is already in your list — watching it again' : f.name + ' is already in your list');
      return;
    }
  }
  const f = makeFolder({ name: handle.name || 'folder', handle, arkOnly: defaultArkOnly(handle.name), enabled: true });
  await saveFolderHandle(f.id, handle);
  watch.folders.push(f);
  saveFolderMeta();
  const ok = await beginFolder(f);
  if (ok && isDinoExportFolder(f)) await rescanDinoFolder(f.id, { initial: true });
}

async function resumeFolder(id) {
  const f = watch.folders.find(x => x.id === id);
  if (!f) return pickWatchFolder();
  const perm = await folderPermission(f, true);
  if (perm !== 'granted') {
    f.needsPermission = true;
    f.error = 'Access to ' + f.name + ' was not allowed. Click Re-authorize and choose Allow.';
    refreshWatchUi();
    return;
  }
  f.error = '';
  await beginFolder(f);
}
async function resumeWatchFolder() {
  const f = watch.folders.find(x => !x.active);
  if (!f) return watch.folders.length ? undefined : pickWatchFolder();
  return resumeFolder(f.id);
}

async function resumeAllFolders() {
  const todo = watch.folders.filter(f => !f.active);
  let started = 0;
  for (const f of todo) {
    const perm = await folderPermission(f, true);
    if (perm !== 'granted') { f.needsPermission = true; f.error = 'Access to ' + f.name + ' was not allowed. Click Re-authorize and choose Allow.'; continue; }
    f.error = '';
    if (await beginFolder(f, { quiet: true })) started++;
  }
  refreshWatchUi();
  if (started) toast('Watching ' + watch.folders.filter(f => f.active).length + ' folder' + (watch.folders.filter(f => f.active).length === 1 ? '' : 's'));
}

function stopAllFolders(msg) {
  for (const f of watch.folders) if (f.active || f.starting) pauseFolder(f);
  syncWatchTimer();
  refreshWatchUi();
  if (msg) toast(msg);
}
function stopWatching(msg) { stopAllFolders(msg); }

function pauseFolderById(id) {
  const f = watch.folders.find(x => x.id === id);
  if (!f) return;
  pauseFolder(f);
  refreshWatchUi();
  toast('Paused ' + f.name);
}

async function removeFolderById(id) {
  const i = watch.folders.findIndex(x => x.id === id);
  if (i < 0) return;
  const [f] = watch.folders.splice(i, 1);
  f.active = false;
  await deleteFolderHandle(f.id);
  saveFolderMeta();
  watch.queue.filter(q => q.folderId === f.id).forEach(q => removeQueued(q.id));
  syncWatchTimer();
  refreshWatchUi();
  toast('Removed ' + f.name + ' from Watch Folder');
}

async function detectBrave() {
  if (watch.supported) return;
  try {
    if (navigator.brave && typeof navigator.brave.isBrave === 'function' && await navigator.brave.isBrave()) { watch.isBrave = true; refreshWatchUi(); if (route.view === 'scan') render(); }
  } catch (e) { console.warn(e); }
}
const BRAVE_FLAG_URL = 'brave://flags/#file-system-access-api';
async function copyBraveFlag(btn) {
  let ok = false;
  try { await navigator.clipboard.writeText(BRAVE_FLAG_URL); ok = true; } catch {}
  if (!ok) {
    try { const ta = document.createElement('textarea'); ta.value = BRAVE_FLAG_URL; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch {}
  }
  if (btn) { btn.textContent = ok ? '✓ Copied!' : 'Copy failed — select the URL'; setTimeout(() => { btn.textContent = '📋 Copy flag URL'; }, 2000); }
  if (!ok) toast('Copy failed. Select and copy: ' + BRAVE_FLAG_URL);
}

async function initWatchFolder() {
  if (!watch.supported) { detectBrave(); return; }
  const meta = readFolderMeta();
  const folders = [];
  if (meta && meta.length) {
    for (const m of meta) {
      if (!m || !m.id) continue;
      const h = await loadFolderHandle(m.id);
      if (h && typeof h.entries === 'function') folders.push(makeFolder({ id: m.id, name: m.name || h.name, handle: h, arkOnly: m.arkOnly, enabled: m.enabled }));
    }
  }
  // Upgrade from the single-folder Watch Folder: carry the remembered folder (and its
  // "ARK filenames only" choice) into the new list. The legacy key is left in place as a backup.
  if (!meta) {
    const legacy = await loadWatchHandle();
    if (legacy && typeof legacy.entries === 'function') {
      const f = makeFolder({ name: legacy.name || 'folder', handle: legacy, arkOnly: watchPref(WATCH_ARK_ONLY_KEY), enabled: true });
      if (await saveFolderHandle(f.id, legacy)) folders.push(f);
    }
  }
  if (isWindowsClient()) {
    const keep = [];
    for (const f of folders) {
      if (isDinoExportFolder(f) || /dinoexport/i.test(String((f.handle && f.handle.name) || ''))) await deleteFolderHandle(f.id);
      else keep.push(f);
    }
    if (keep.length !== folders.length) {
      folders.length = 0;
      folders.push(...keep);
      try {
        const legacy = await loadWatchHandle();
        if (legacy && /dinoexport/i.test(String(legacy.name || ''))) await watchDbOp('readwrite', s => s.delete(WATCH_HANDLE_KEY));
      } catch {}
    }
    // Drop stale metadata entries whose handle is gone only if they were DinoExports.
    if (meta && meta.some(m => m && /dinoexport/i.test(String(m.name || '')))) {
      try { localStorage.setItem(WATCH_FOLDERS_KEY, JSON.stringify(keep.map(f => ({ id: f.id, name: f.name, arkOnly: !!f.arkOnly, enabled: !!f.enabled })))); } catch {}
    }
  }
  watch.folders = folders;
  if (folders.length || !meta) saveFolderMeta();
  for (const f of folders) {
    const perm = await folderPermission(f, false);
    f.needsPermission = perm !== 'granted';
  }
  refreshWatchUi();
}

const watchTime = (ms) => { try { return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }); } catch { return ''; } };

function watchQueueHtml() {
  if (!watch.queue.length) return '';
  const busy = scan.scanning || scan.saving;
  const multi = watch.folders.length > 1 || watch.queue.some(q => q.folderName && !watch.folders.some(f => f.id === q.folderId));
  return '<div class="watch-queue" id="watch-queue">' +
    '<div class="watch-queue-head"><b>📥 New Captures Queue</b><span class="pill neutral">' + watch.queue.length + '</span><span class="spacer"></span>' +
    '<button class="btn sm ghost" type="button" data-action="watch-clear">Clear queue</button></div>' +
    (aiPaused() ? '<p class="small muted watch-wait">AI scanning is paused until the daily limit resets at ' + esc(aiResetLabel(aiQuota.resets_at)) + '. New screenshots stay in this queue and can be scanned after the reset; Dino Export .ini files can still be reviewed now.</p>' : watch.autoScan && !scanIdle() ? '<p class="small muted watch-wait">Auto-scan is on. The next capture scans once you save or clear the current one.</p>' : '') +
    '<ul class="watch-list">' + watch.queue.map(q => '<li class="watch-item" data-watch-id="' + esc(q.id) + '"' + (q.folderId ? ' data-folder-id="' + esc(q.folderId) + '"' : '') + '>' +
      (q.url ? '<img class="watch-thumb" src="' + esc(q.url) + '" alt="">' : '<span class="watch-thumb">' + (q.ini ? '📄' : '') + '</span>') +
      '<div class="watch-meta"><div class="watch-name" title="' + esc(q.name) + '">' + esc(q.name) + '</div><div class="small faint watch-sub">' +
      (q.folderName && (multi || watch.folders.length > 1) ? '<span class="watch-src" title="From watched folder ' + esc(q.folderName) + '">📁 ' + esc(q.folderName) + '</span>' : '') +
      '<span>' + esc(watchTime(q.lastModified)) + '</span></div></div>' +
      '<div class="watch-actions"><button class="btn sm success" type="button" data-action="watch-scan" data-id="' + esc(q.id) + '"' + (busy || (aiPaused() && !q.ini) ? ' disabled' : '') + '>' + (q.ini ? '📄 Review' : '✨ Scan') + '</button>' +
      (q.ini ? '' : '<button class="btn sm" type="button" data-action="watch-crop-scan" data-id="' + esc(q.id) + '" title="Crop this capture to just the stats or tooltip, then scan only that area (uses fewer AI Neurons)"' + (busy || aiPaused() ? ' disabled' : '') + '>✂️ Crop &amp; Scan</button>') +
      '<button class="btn sm ghost" type="button" data-action="watch-dismiss" data-id="' + esc(q.id) + '" aria-label="Dismiss ' + esc(q.name) + '">Dismiss</button></div>' +
    '</li>').join('') + '</ul></div>';
}

function folderState(f) {
  if (f.starting) return 'starting';
  if (f.active) return 'watching';
  if (f.needsPermission) return 'needs';
  return 'paused';
}

function folderRowHtml(f) {
  const st = folderState(f);
  const id = esc(f.id);
  const label = st === 'watching' ? 'Watching' : st === 'starting' ? 'Starting…' : st === 'needs' ? 'Needs permission' : 'Paused';
  const icon = st === 'watching' ? '🟢' : st === 'needs' ? '🟡' : st === 'starting' ? '🟢' : '⏸';
  let btn = '';
  if (st === 'watching' || st === 'starting') btn = '<button class="btn sm" type="button" data-action="watch-folder-pause" data-id="' + id + '" aria-label="Pause watching ' + esc(f.name) + '">⏸ Pause</button>';
  else if (st === 'needs') btn = '<button class="btn sm primary" type="button" data-action="watch-folder-resume" data-id="' + id + '" aria-label="Re-authorize ' + esc(f.name) + '">🔑 Re-authorize</button>';
  else btn = '<button class="btn sm primary" type="button" data-action="watch-folder-resume" data-id="' + id + '" aria-label="Resume watching ' + esc(f.name) + '">▶ Resume</button>';
  const dino = isDinoExportFolder(f) && !isWindowsClient();
  const rescanBtn = !dino ? '' : st === 'needs'
    ? '<button class="btn sm watch-folder-rescan" type="button" disabled aria-disabled="true" title="Re-authorize ' + esc(f.name) + ' first, then Rescan" aria-label="Rescan ' + esc(f.name) + ' (re-authorize first)">🔄 Rescan</button>'
    : '<button class="btn sm watch-folder-rescan" type="button" data-action="watch-folder-rescan" data-id="' + id + '"' + (f.rescanning || f.starting ? ' disabled' : '') + ' title="Rescan ' + esc(f.name) + ': queue .ini exports that are not already in your Vault or queue (no AI scan used)" aria-label="Rescan ' + esc(f.name) + ' for Dino Exports not already in your Vault">🔄 Rescan</button>';
  return '<li class="watch-folder' + (dino ? ' dino-exports' : '') + (watch.highlightId === f.id ? ' highlight' : '') + '" data-folder-id="' + id + '" data-state="' + st + '">' +
    '<div class="watch-folder-main"><span class="watch-folder-name" title="' + esc(f.name) + '"><span class="watch-folder-icon" aria-hidden="true">' + icon + '</span> <b>' + esc(f.name) + '</b></span>' +
    '<span class="watch-folder-state ' + st + '">' + label + '</span></div>' +
    (dino ? '' : '<label class="watch-opt watch-folder-ark" title="Only queue images whose filename contains &quot;ARK&quot; (great for Xbox Game Bar Captures). Leave off for Steam screenshots, which are named by date. Dino Export .ini files are always picked up."><input type="checkbox" data-watch-opt="arkOnly" data-folder-id="' + id + '"' + (f.arkOnly ? ' checked' : '') + '> <span>ARK filenames only</span></label>') +
    '<div class="watch-folder-actions">' + rescanBtn + btn + '<button class="btn sm ghost watch-folder-remove" type="button" data-action="watch-folder-remove" data-id="' + id + '" aria-label="Remove ' + esc(f.name) + '" title="Remove ' + esc(f.name) + '">×</button></div>' +
    (f.error ? '<div class="note watch-folder-error">⚠️ <span>' + esc(f.error) + '</span></div>' : '') +
    (dino && f.rescanStatus ? '<div class="small watch-folder-rescan-status" role="status" data-rescan-status>' + esc(f.rescanStatus) + '</div>' : '') +
    (dino && f.iniWatchEmpty ? '<div class="small watch-folder-ini-fallback" data-ini-fallback><span>' + esc(WINDOWS_INI_NOTE) + '</span> <button class="btn sm primary" type="button" data-action="import-dino-folder" title="Pick your DinoExports folder to import every .ini export in it (works in Windows Brave, Chrome and Edge)">📁 Import DinoExports Folder</button></div>' : '') +
  '</li>';
}

function watchSummary() {
  const n = watch.folders.length;
  const act = watch.folders.filter(f => f.active);
  if (!n) return '<span class="watch-status">' + (isWindowsClient() ? 'Watch one or more screenshot folders, like Xbox Game Bar Captures; new captures show up here.' : 'Watch one or more folders, like Xbox Game Bar Captures and PC DinoExports (Steam or Xbox/Game Pass); new captures and exports show up here.') + '</span>';
  if (watch.folders.some(f => f.starting) && !act.length) return '<span class="watch-status on"><span class="watch-dot" aria-hidden="true"></span>Starting…</span>';
  if (act.length === 1 && n === 1) return '<span class="watch-status on"><span class="watch-dot" aria-hidden="true"></span>Watching <b>' + esc(act[0].name) + '</b></span>';
  if (act.length >= 1) return '<span class="watch-status on"><span class="watch-dot" aria-hidden="true"></span>Watching ' + act.length + ' folder' + (act.length === 1 ? '' : 's') + (act.length < n ? ' <span class="faint">· ' + (n - act.length) + ' not watching</span>' : '') + '</span>';
  const needs = watch.folders.filter(f => f.needsPermission).length;
  return '<span class="watch-status">' + n + ' folder' + (n === 1 ? '' : 's') + ' · not watching' + (needs ? ' · ' + needs + ' need' + (needs === 1 ? 's' : '') + ' permission' : '') + '</span>';
}

function watchFolderHtml() {
  if (isMobileDevice()) return ''; // v20261225-32: Watch Folder is desktop-only
  if (!watch.supported && watch.isBrave) {
    return '<div class="watch-panel watch-brave" id="watch-root"><div class="watch-title"><span class="eyebrow">📁 Watch Folder (PC)</span></div>' +
      '<div class="note info brave-help" style="margin-top:8px"><span><b>Brave disables folder access by default.</b> Turn on the File System Access API to let Watch Folder pick up new screenshots automatically:' +
      '<span class="brave-flag-row"><code class="brave-flag">' + BRAVE_FLAG_URL + '</code> <button class="btn sm" type="button" data-action="copy-brave-flag">📋 Copy flag URL</button></span>' +
      '<ol class="brave-steps"><li>Paste into the Brave address bar</li><li>Set <b>File System Access API</b> to <b>Enabled</b></li><li>Relaunch Brave</li></ol>' +
      '<span class="small muted">Edge and Chrome work out of the box without any flag.</span></span></div></div>';
  }
  if (!watch.supported) {
    return '<div class="watch-panel watch-unsupported" id="watch-root"><span class="small faint">📁 Watch Folder (auto-pick up new screenshots) is available on desktop in Brave, Edge and Chrome.</span></div>';
  }
  const n = watch.folders.length;
  const anyActive = watch.folders.some(f => f.active || f.starting);
  const anyIdle = watch.folders.some(f => !f.active && !f.starting);
  let controls = '';
  if (!n) {
    controls = '<button class="btn sm primary" type="button" data-action="watch-pick">📁 Watch Folder</button>';
  } else {
    controls = '<button class="btn sm primary" type="button" data-action="watch-add">+ Add folder</button>' +
      (anyActive ? '<button class="btn sm" type="button" data-action="watch-stop">⏸ Stop all</button>' : '') +
      (anyIdle ? '<button class="btn sm' + (anyActive ? '' : ' primary') + '" type="button" data-action="watch-resume-all">▶ Resume all</button>' : '');
  }
  return '<div class="watch-panel" id="watch-root">' +
    '<div class="watch-bar"><div class="watch-title"><span class="eyebrow">📁 Watch Folder <span class="faint" style="letter-spacing:0;text-transform:none">(PC)</span></span>' + watchSummary() + '</div>' +
    '<div class="row watch-controls">' + controls + '</div></div>' +
    (watch.error ? '<div class="note" style="margin:8px 0 0">⚠️ <span>' + esc(watch.error) + '</span></div>' : '') +
    (n ? '<ul class="watch-folders">' + watch.folders.map(folderRowHtml).join('') + '</ul>' : '') +
    '<div class="watch-opts">' +
      '<label class="watch-opt" title="When off, new screenshots wait in the queue for a 1-click Scan, so nothing uses a scan until you choose. Dino Export .ini files are always read right away, even while AI scans are paused."><input type="checkbox" data-watch-opt="autoScan"' + (watch.autoScan ? ' checked' : '') + (aiPaused() ? ' disabled' : '') + '> <span>Auto-scan new images</span><small>' + (aiPaused() ? 'Paused until the daily AI limit resets at ' + esc(aiResetLabel(aiQuota.resets_at)) + '; captures stay queued' : watch.autoScan ? 'New captures scan automatically when the Scan tab is idle' : 'Off: new captures wait in the queue for 1-click Scan') + '</small></label>' +
      '<label class="watch-opt" title="Crop queued Watch Folder images to the chosen region before scanning, so only that area is sent and fewer AI Neurons are used. Dino Export .ini files are never cropped."><input type="checkbox" data-watch-opt="autoCrop"' + (watchAutoCropOn() ? ' checked' : '') + '> <span>✂️ Auto-crop Watch Folder images</span><small>' + (watchAutoCropOn() ? 'On: Scan and Auto-scan crop images to ' + esc(watchCropPresetLabel()) + ' (' + esc(cropRectSummary(activeWatchCropRect())) + ')' : 'Off: queued images scan in full unless you use ✂️ Crop &amp; Scan') + '</small></label>' +
    '</div>' +
    (watchAutoCropOn() ? watchCropPresetsHtml() : '') +
    (anyActive ? '<p class="small faint watch-hint">Files already in a screenshot folder are ignored when watching starts.' + (isWindowsClient() ? '' : ' A <b>DinoExports</b> folder is checked when added, and <b>🔄 Rescan</b> checks it again anytime: .ini exports already in your Vault or queue are skipped, and new ones are queued (no AI scan used).') + ' Keep this Ark Manager tab or app window open while you play.</p>' : n ? '<p class="small faint watch-hint">Your folders are remembered. Click Resume (or Resume all) to start watching again.</p>' : '') +
    watchQueueHtml() +
  '</div>';
}

function updateWatchBadge() {
  const n = watch.queue.length;
  const live = watch.folders.some(f => f.active);
  document.querySelectorAll('[data-nav="scan"]').forEach(a => {
    let b = a.querySelector('.watch-badge');
    if (!b) { b = document.createElement('span'); b.className = 'watch-badge'; b.setAttribute('aria-hidden', 'true'); a.appendChild(b); }
    const show = n > 0 || live;
    b.hidden = !show;
    b.classList.toggle('count', n > 0);
    b.classList.toggle('live', n === 0 && live);
    b.textContent = n > 0 ? String(n) : '';
    a.classList.toggle('watch-live', live);
  });
}

function refreshWatchUi() {
  updateWatchBadge();
  const root = $('#watch-root');
  if (!root || route.view !== 'scan') return;
  const tmp = document.createElement('div');
  tmp.innerHTML = watchFolderHtml();
  if (tmp.firstElementChild) root.replaceWith(tmp.firstElementChild);
}

function renderScan() {
  let body = '';
  const info = data.scanInfo;
  const verifying = (scan.draft ? scan.draft.type : scan.hint) === 'server_info';
  const mobile = isMobileDevice();
  if (scan.draft) body = scan.draft.type === 'server_info' ? serverConfirmCard() : scan.draft.type === 'implant' ? implantConfirmCard() : confirmCard();
  else {
    body = `<div class="scan-layout">
      <div class="panel">
        <div class="section-title" style="margin-top:0">1 · Capture</div>
        <div class="drop" id="dropzone">
          <div class="big">📸</div>
          <p style="margin:6px 0 12px"><b>${verifying ? 'Snap the in-game Server Info box' : 'Snap the ASA stat screen or pause-menu Server Info'}</b><br><span class="small muted">${verifying ? 'Press Esc in game, then drop, upload or paste (Ctrl+V) the screenshot' : 'or drop or paste (Ctrl+V) a screenshot here. PC (Steam & Xbox/Game Pass): drop a Dino Export .ini too'}</span></p>
          <div class="row scan-capture-actions" data-device="${mobile ? 'mobile' : 'desktop'}" style="justify-content:center">
            ${mobile ? '<button class="btn primary" type="button" data-action="camera">📷 Take Photo</button>' : ''}
            ${mobile ? '<button class="btn" type="button" data-action="guided-camera" title="Frame just the stats or tooltip with the live camera, like a QR scanner">🎯 Guided Camera</button>' : ''}
            ${!mobile && canCaptureScreen() ? '<button class="btn primary" type="button" data-action="capture-screen" title="Grab your ARK window or screen, then crop just the stat box before scanning">✂️ Capture &amp; Crop Screen</button>' : ''}
            <button class="btn" type="button" data-action="upload">🖼️ Upload Screenshot</button>
            ${verifying ? '' : '<button class="btn" type="button" data-action="upload-ini" title="PC (Steam & Xbox/Game Pass): ShooterGame\\Saved\\DinoExports">📄 Import Dino .ini</button>'}
            ${verifying || mobile ? '' : '<button class="btn" type="button" data-action="import-dino-folder" title="PC (Steam & Xbox/Game Pass): pick ShooterGame\\Saved\\DinoExports to import every .ini export in it at once">📁 Import DinoExports Folder</button>'}
          </div>
          ${mobile ? '' : '<p class="small muted snip-tip" data-snip-tip style="margin:10px 0 0">Tip: Press Win+Shift+S to snip just the stat box, then Ctrl+V here to save scan tokens.</p>'}
        </div>
        ${scan.image ? `<div class="preview">${proofZoomHtml(scan.image, 'Selected scan preview')}<span class="pill ver-verified_scan tag">Preview · ${esc(scan.imageName || 'image')}</span>${scan.scanning ? '<div class="scanline"></div><div class="scanning">ANALYZING STAT SCREEN…</div>' : ''}</div>` : ''}
        ${scan.image && !scan.draft && !scan.scanning ? dupeSlotHtml() : ''}
        ${scan.image || scan.failed || scan.message ? `<div class="row scan-escape" style="margin-top:10px">${scanClearBtn()}<span class="small muted">${scan.scanning ? 'Taking too long? Cancel and pick another screenshot.' : 'Clear this picture to start over or scan the next queued capture.'}</span></div>` : ''}
        <div class="row" style="margin-top:12px">
          <select data-scan-hint style="width:auto">${opt('','Auto-detect',scan.hint)}${opt('dino','Dino',scan.hint)}${opt('blueprint','Blueprint',scan.hint)}${opt('chibi','Chibi-Pet',scan.hint)}${opt('implant','Survivor Implant (character)',scan.hint)}${opt('server_info','Server Info (verify server)',scan.hint)}</select>
          <button class="btn success" type="button" data-action="run-scan" ${(!scan.image || scan.scanning || aiPaused()) ? 'disabled' : ''}>${aiPaused() ? '⏸️ AI Scan Paused' : '✨ Scan with AI'}</button>
        </div>
        ${scan.message ? `<div class="note ${scan.failed ? 'scan-failed' : ''}" style="margin-top:10px">${scan.failed ? '⚠️ ' : ''}<span>${esc(scan.message)}</span></div>` : ''}
        ${scan.failed && scan.image && scan.hint !== 'server_info' ? `<div class="row" style="margin-top:8px"><button class="btn sm" type="button" data-action="retry-server-info" ${scan.scanning || aiPaused() ? 'disabled' : ''}>🛡️ Try as Server Info</button><span class="small muted">Reads the pause-menu (Esc) SERVER INFO panel</span></div>` : ''}
        ${verifying ? '' : '<div class="row" style="margin-top:10px"><button class="btn sm" type="button" data-action="start-verify"' + (aiPaused() ? ' disabled' : '') + '>🛡️ Verify Server</button><span class="small muted">Unlock its private Discord channel</span></div>'}
        <hr class="sep">
        <div class="row"><span class="small muted">Or enter stats by hand:</span><span class="spacer"></span>
          <button class="btn sm" type="button" data-action="manual" data-type="dino">✍️ Manual Dino</button>
          <button class="btn sm" type="button" data-action="manual" data-type="blueprint">✍️ Manual Blueprint</button>
          <button class="btn sm" type="button" data-action="manual" data-type="chibi">✍️ Manual Chibi</button>
          <button class="btn sm" type="button" data-action="new-character-implant"${aiOff()}>🧬 Scan Survivor Implant</button></div>
      </div>
      <div class="panel">
        <div class="section-title" style="margin-top:0">How verification works</div>
        <div class="row" style="margin-bottom:6px">${verPill({ verification:'verified_scan', verification_sources:['photo'] })}<span class="small muted">saved exactly as the AI read your screenshot</span></div>
        <div class="row" style="margin-bottom:6px">${verPill({ verification:'verified_scan', verification_sources:['dino_export'] })}<span class="small muted">matches a PC Dino Export .ini (no AI scan used)</span></div>
        <div class="row" style="margin-bottom:6px">${verPill({ verification:'verified_scan', verification_sources:['photo', 'dino_export'] })}<span class="small muted">both proofs for the same dino; ranks ahead of one</span></div>
        <div class="row" style="margin-bottom:6px">${verPill({ verification:'edited_scan' })}<span class="small muted">a verified stat changed by hand</span></div>
        <div class="row" style="margin-bottom:6px">${verPill({ verification:'manual' })}<span class="small muted">typed by hand, with or without a photo (not ranked)</span></div>
        <hr class="sep">
        <p class="small muted" style="margin:0">${!info ? '' : info.configured ? 'AI reader: ' + esc(info.label) + '.' : 'AI reading is not set up yet; photos can still be attached to hand-entered stats.'} Photos are resized in your browser before upload.</p>
      </div>
    </div>`;
  }
  return aiQuotaBanner() + `<div class="page-head"><div><div class="eyebrow">${scan.editing ? 'Edit Item' : 'Scan / Add Item'}</div><h1>${scan.editing ? 'Edit stats' : 'Scan a Dino, Blueprint, Chibi, Survivor Implant or Server Info'}</h1><p>Confirm &amp; edit before saving</p></div>${helpButton('start')}</div>
  ${scan.editing || verifying ? '' : activeServerBar()}${watchFolderHtml()}${verifying ? '' : `<div class="small dino-import-status" id="dino-import-status" role="status" data-dino-import-status${dinoImportStatus ? '' : ' hidden'}>${esc(dinoImportStatus)}</div>`}${body}`;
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

// Did the user change anything the export file states?
function exportEdited() {
  const d = scan.draft, o = scan.exportData;
  if (!d || !o) return false;
  if (['species', 'level', 'sex', 'imprint_pct'].some(k => String(d[k] ?? '').toLowerCase() !== String(o[k] ?? '').toLowerCase())) return true;
  return DSTATS.some(([k]) => Math.abs(Number(d.final_stats[k]) - Number(o.final_stats[k])) > 0.05);
}
function saveLabel() {
  const e = scan.editing, d = scan.draft;
  const stacks = (other) => !!e && hasSource(e, other) && ArkDupes.closeStats(e, d);
  if (scan.exportText) return exportEdited() ? 'EDITED' : stacks('photo') ? 'VERIFIED · PHOTO + EXPORT' : 'VERIFIED · EXPORT';
  if (scan.scanId && stacks('dino_export')) return 'VERIFIED · PHOTO + EXPORT';
  if (scan.editing && !scan.scanId) return scan.editing.verification === 'manual' ? 'MANUAL' : (scan.editing.verification === 'edited_scan' || scan.draft.server_mode !== scan.editing.server_mode || scanEdited()) ? 'EDITED SCAN' : 'VERIFIED SCAN';
  return scan.manual ? 'MANUAL' : scanEdited() ? 'EDITED SCAN' : 'VERIFIED SCAN';
}

/* ---------------- duplicate detection ---------------- */
// Warns, never blocks. Match rules live in dupes.js (shared with the leaderboard).
const saveBtnText = (found) => '💾 ' + (scan.saving ? 'Saving…' : scan.editing ? 'Save changes' : found.length ? 'Save anyway (keep both)' : 'Save to Vault');
const discardBtnText = (found) => scan.editing ? 'Cancel' : found.length ? 'Skip / Discard' : 'Discard';

// SHA-256 of the picture being scanned: the same bytes the server hashes into images.sha256.
function scanImageSha() {
  const s = scan;
  if (!s.image) return '';
  if (s.shaFor !== s.image) {
    const src = s.image;
    s.shaFor = src; s.sha = '';
    const bytes = Uint8Array.from(atob(src.slice(src.indexOf(',') + 1)), c => c.charCodeAt(0));
    crypto.subtle.digest('SHA-256', bytes).then(d => {
      if (s.shaFor !== src) return;
      s.sha = [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
      if (scan === s) updateDupes();
    }).catch(e => console.warn(e));
  }
  return s.sha;
}

function findDuplicates() {
  if (scan.editing) return [];
  const d = scan.draft;
  if (d && !['dino', 'blueprint', 'chibi'].includes(d.type)) return [];
  const sha = scanImageSha();
  const where = d || prefs.activeServer;
  const ref = where.server_mode === 'single_player' || !where.server_name ? '' : serverRef(where);
  const here = (i) => d && d.server_mode === 'single_player' ? i.server_mode === 'single_player' : !!ref && serverRef(i) === ref;
  const tribe = data.tribeItems.filter(i => !isMine(i) && ref && serverRef(i) === ref);
  return [...data.mine, ...tribe].filter(i => !i.sample).map(i => ({
    item: i, mine: isMine(i), here: here(i),
    exact: !!sha && i.image_sha256 === sha,
    sameId: !!d && !!ArkDupes.dinoKey(d) && ArkDupes.dinoKey(d) === ArkDupes.dinoKey(i),
    stats: !!d && ArkDupes.sameItem(d, i),
  })).filter(m => m.exact || m.sameId || m.stats).sort((a, b) => (b.sameId - a.sameId) || (b.exact - a.exact) || (b.here - a.here) || (b.mine - a.mine));
}

function dupeStats(i) {
  if (i.type === 'chibi') return i.rarity + ' · Lv ' + i.level + '/6' + (i.quantity > 1 ? ' · ×' + i.quantity : '');
  if (i.type === 'dino') return ['Lv ' + i.level, i.sex === 'F' ? 'Female' : 'Male', ...DSTATS.map(([k, l]) => l + ' ' + fmtNum(i.final_stats[k]) + (k === 'melee' ? '%' : ''))].join(' · ');
  return [i.quality_tier, ...(BP_STATS_BY_CAT[i.category] || []).map(k => BP_STAT_LABELS[k] + ' ' + fmtNum((i.stats || {})[k]) + (k === 'damage' ? '%' : ''))].join(' · ');
}

function dupeBannerHtml(found) {
  if (!found.length) return '';
  const d = scan.draft;
  const exact = found.filter(m => m.exact);
  const vault = (list) => list.some(m => m.mine) ? 'your vault' : 'your tribe vault';
  const sameId = found.filter(m => m.sameId);
  const title = sameId.length ? '⚠️ Exact duplicate: this dino (same Dino ID) is already in ' + vault(sameId) : exact.length ? '⚠️ Exact same screenshot already in ' + vault(exact) : '⚠️ Possible duplicate in ' + vault(found);
  const rows = found.slice(0, 5).map(m => {
    const i = m.item;
    const server = i.server_mode === 'single_player' ? 'Single Player' : (i.server_name || 'Unknown server');
    const note = d && d.type === 'chibi' && i.type === 'chibi' && Number(d.level) !== Number(i.level) ? 'Level differs: this scan Lv ' + d.level + ', saved Lv ' + i.level : '';
    return '<li class="dupe-item" data-dupe-id="' + esc(i.id) + '">' +
      '<div class="dupe-info"><div><b>' + esc(itemTitle(i)) + '</b>' + (i.nickname ? ' <span class="muted">“' + esc(i.nickname) + '”</span>' : '') +
      ' <span class="pill neutral">' + (m.mine ? 'In your vault' : 'In tribe vault · ' + esc(i.owner_handle)) + '</span>' +
      ' <span class="pill locked">' + (m.sameId ? 'Same Dino ID' : m.exact ? 'Same screenshot' : i.type === 'chibi' ? 'Same Chibi' : 'Matching stats') + '</span></div>' +
      '<div class="small muted">' + esc(dupeStats(i)) + '</div>' +
      '<div class="small">🖥️ ' + (!d ? '' : m.here ? '<b>Same server</b> · ' : '<b>Other server</b> · ') + esc(server) + ' · 🗺️ ' + esc(i.map) + '</div>' +
      (note ? '<div class="small dupe-note">' + esc(note) + '</div>' : '') + '</div>' +
      '<div class="dupe-actions"><button class="btn sm" type="button" data-action="dupe-view" data-id="' + esc(i.id) + '">👁 View existing</button>' +
      (d && d.type === i.type && canEdit(i) ? '<button class="btn sm primary" type="button" data-action="dupe-update" data-id="' + esc(i.id) + '"' + (scan.saving ? ' disabled' : '') + '>♻️ Update existing</button>' : '') +
      '</div></li>';
  }).join('');
  return '<div class="dupe-banner" role="alert"><div class="dupe-title">' + title + '</div><ul class="dupe-list">' + rows + '</ul>' +
    (found.length > 5 ? '<div class="small muted">+ ' + (found.length - 5) + ' more matching</div>' : '') +
    '<div class="dupe-footer"><button class="btn sm ghost" type="button" data-action="discard-draft">✕ Skip / Discard</button>' +
    (d ? '<button class="btn sm success" type="button" data-action="save-draft"' + (scan.saving ? ' disabled' : '') + '>💾 Save anyway (keep both)</button>' : '<span class="small muted">You can still scan it and keep both.</span>') +
    '</div></div>';
}
const dupeSlotHtml = (found = findDuplicates()) => '<div id="dupe-slot">' + dupeBannerHtml(found) + '</div>';

// Re-check in place while the user types, without re-rendering the form.
function updateDupes() {
  const slot = $('#dupe-slot');
  if (!slot || route.view !== 'scan' || scan.editing) return;
  const found = findDuplicates();
  const next = document.createElement('div'); next.innerHTML = dupeBannerHtml(found);
  if (slot.innerHTML !== next.innerHTML) slot.innerHTML = next.innerHTML;
  const save = $('#save-draft-btn'), discard = $('#discard-draft-btn');
  if (save) save.textContent = saveBtnText(found);
  if (discard) discard.textContent = discardBtnText(found);
}

// The vault may have changed since the tab loaded (a tribemate, another device).
const recheckDupes = () => loadSolo().then(loadTribe).then(updateDupes).catch(e => console.warn(e));

// Read-only preview: nothing here can replace or lose the scan draft.
function dupePreview(id) {
  const i = findItem(id); if (!i) return;
  openModal('Existing ' + typeName(i), '<div class="row">' + leadPill(i) + modePill(i.server_mode) + verPill(i) + visPills(i) + '</div>' +
    '<div style="margin-top:10px">' + headHtml(i) + '</div>' +
    '<dl class="kv" style="margin-top:12px"><dt>Server</dt><dd>' + esc(i.server_name || 'Hidden') + '</dd><dt>Map</dt><dd>' + esc(i.map) + '</dd><dt>Owner</dt><dd>' + esc(i.owner_handle) + '</dd><dt>Tribe</dt><dd>' + esc(i.tribe_name || '—') + '</dd></dl>' +
    '<div class="section-title">' + statsTitle(i) + '</div>' + bodyStats(i) +
    '<div class="section-title">Proof photo</div>' + (i.source_image_url ? proofZoomHtml(i.source_image_url, 'Original scan proof') : '<div class="empty">No photo attached.</div>') +
    '<div class="row" style="margin-top:14px"><button class="btn primary block" type="button" data-action="close-modal-btn">Back to my scan</button></div>');
}

// Overwrite the matched item's stats and proof with this scan; its server, sharing and notes stay.
async function updateExisting(id) {
  const current = scan, d = current.draft, item = findItem(id);
  if (!d || !item || item.type !== d.type || !canEdit(item) || current.saving) return;
  if (d.type === 'dino' && !String(d.species).trim()) { toast('Species is required'); return; }
  if (d.type === 'blueprint' && !String(d.item_name).trim()) { toast('Item name is required'); return; }
  const fromIni = !!current.exportText;
  if (!confirm('Update "' + itemTitle(item) + '" on ' + (item.server_name || 'Single Player') + (fromIni
    ? ' from this Dino Export? Its stats are updated and it gets the Export checkmark. Proof photo, server, sharing and notes stay as they are.'
    : ' with this scan? Its stats and proof photo are replaced. Server, sharing and notes stay as they are.'))) return;
  const pick = (keys) => Object.fromEntries(keys.map(k => [k, d[k]]));
  const filled = (keys) => Object.fromEntries(keys.filter(k => d[k] != null && d[k] !== '' && !(Array.isArray(d[k]) && !d[k].length)).map(k => [k, d[k]]));
  const body = d.type === 'chibi' ? { ...pick(['chibi_name', 'rarity', 'level']), ...filled(['xp', 'colors', 'event_source']) }
    : d.type === 'dino' ? { ...pick(['species', 'level', 'sex', 'imprint_pct', 'capture_source', 'final_stats']), ...filled(['nickname', 'stat_points', 'traits', 'dino_origin']), ...(d.is_neutered ? { is_neutered: true } : {}) }
    : { ...pick(['item_name', 'category', 'quality_tier', 'stats', 'clipped_tooltip']), ...filled(['gear_source', 'crafting_bonus', 'crafted_by']) };
  if (d.type === 'blueprint') {
    body.crafting_materials = draftMaterials(d);
  }
  if (d.notes && !item.notes) body.notes = d.notes;
  if (fromIni) {
    body.export_ini = current.exportText;
    // Points read before a level-up no longer describe this creature.
    if (!d.stat_points && !ArkDupes.closeStats(item, d)) body.stat_points = null;
  }
  body.action = 'edit';
  current.saving = true; render();
  try {
    if (current.image) {
      if (!current.imageId) current.imageId = (await api('/api/images', { method: 'POST', body: { dataUrl: current.image } })).id;
      body.image_id = current.imageId;
      if (current.scanId) body.scan_id = current.scanId;
    }
    const saved = (await api('/api/items/' + item.id, { method: 'PATCH', body })).item;
    if (scan !== current) return;
    scan = freshScan();
    toast('Updated existing · ' + verLabel(saved));
    go('vault');
    watchAfterScanChange();
  } catch (e) { current.saving = false; toast(e.message); if (scan === current) render(); }
}

function confirmCard() {
  const d = scan.draft; const isDino = d.type === 'dino'; const isChibi = d.type === 'chibi'; const own = !scan.editing || isMine(scan.editing);
  const rescanBar = scan.editing ? `<div class="note info" style="margin-bottom:12px;align-items:center;flex-wrap:wrap;gap:8px"><span>🔄 <b>Re-scan with AI</b> — upload a clearer screenshot to re-read stats &amp; refresh scan proof (keeps your server, tribe &amp; notes).</span><span class="spacer"></span><button class="btn sm" type="button" data-action="camera" ${scan.scanning || aiPaused() ? 'disabled' : ''}>📷 Re-scan Photo</button><button class="btn sm" type="button" data-action="upload" ${scan.scanning || aiPaused() ? 'disabled' : ''}>🖼️ Upload Screenshot</button>${scan.editing.type === 'dino' ? '<button class="btn sm" type="button" data-action="upload-ini">📄 Import Dino .ini</button>' : ''}${scan.editing.source_image_url && !hasSource(scan.editing, 'photo') ? `<button class="btn sm primary" type="button" data-action="reverify-item" data-id="${esc(scan.editing.id)}"${aiOff()}>🔍 Re-verify Saved Proof</button>` : ''}${scan.scanning ? '<span class="small muted">Analyzing…</span>' : ''}</div>` : '';
  const common = `
    <div class="section-title">Personal notes (optional)</div>
    <div class="grid-form">
      <label class="f full"><textarea rows="3" maxlength="1000" data-draft="notes" placeholder="Breeding line, cryo fridge, saddle needed, how it died…">${esc(d.notes || '')}</textarea><span class="faint small">Private to your vault — never shown on public Showcase or Leaderboards.</span></label>
    </div>
    <div class="section-title">Location &amp; sharing</div>
    <div class="grid-form">
      <label class="f">Environment<select data-draft="server_mode">${Object.entries(MODES).map(([k, v]) => opt(k, v, d.server_mode)).join('')}</select></label>
      ${isUnofficial(d.server_mode) ? `<label class="f">Cluster name (optional)<input type="text" list="cluster-list" maxlength="60" value="${esc(d.cluster_name || '')}" data-draft="cluster_name">${clusterList('cluster-list')}</label>` : ''}
      ${fld(d.server_mode === 'single_player' ? 'World' : 'Server', 'server_name', serverSelectHtml('data-draft="server_name"', d.server_mode, d.cluster_name, d.server_name, 'draft'))}
      <label class="f">Map${mapInputHtml('data-draft="map"', d.map, d.server_mode)}</label>
      ${own ? `<label class="f">Vault access<select data-draft="access">${opt('tribe','🛡️ Tribe',d.access)}${opt('private','🔒 Private',d.access)}</select></label>
      ${own && d.access === 'tribe' && d.server_mode !== 'single_player' ? tribeSelectHtml(d) : ''}
      <label class="check full"><input type="checkbox" data-draft="is_public" ${d.is_public ? 'checked' : ''}> 🌐 Public <span class="faint small">(share in Showcase &amp; Official Leaderboards)</span></label>
      ${d.is_public ? `<label class="check full"><input type="checkbox" data-draft="show_server_publicly" ${d.show_server_publicly ? 'checked' : ''}> Show server name on public showcase/leaderboard cards <span class="faint small">(off by default)</span></label>` : ''}` : ''}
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
      <label class="f">Origin<select data-draft="dino_origin" data-origin-select>${opt('', 'Unspecified', d.dino_origin || '')}${opt('tamed', 'Tamed', d.dino_origin)}${opt('bred', 'Bred', d.dino_origin)}${opt('cloned', 'Cloned', d.dino_origin)}</select></label>
      <label class="check"><input type="checkbox" data-draft="is_neutered" ${d.is_neutered ? 'checked' : ''}> ✂️ Neutered / Spayed</label>
    </div>
    <div class="section-title">Final stats</div><div class="grid-form" style="grid-template-columns:repeat(3,minmax(0,1fr))">
      ${DSTATS.map(([k, l]) => fld(l, 'stat:' + k, `<input type="number" step="any" value="${esc(d.final_stats[k])}" data-draft="final_stats.${k}">`)).join('')}
    </div>
    <div class="section-title">Traits (comma separated, optional)</div><input type="text" value="${esc([].concat(d.traits || []).join(', '))}" data-draft="traits" placeholder="e.g. Mutable Melee +2, Vampiric">
    <label class="check" style="margin-top:10px"><input type="checkbox" data-draft="deceased" ${d.deceased ? 'checked' : ''}> 💀 Deceased <span class="faint small">(keep in vault, greyed out)</span></label>`;
  } else if (isChibi) {
    const known = chibiByName(d.chibi_name);
    specific = `<div class="section-title">Chibi-Pet</div><div class="grid-form">
      ${fld('Chibi name', 'chibi_name', `<input type="text" list="chibi-names" maxlength="80" value="${esc(d.chibi_name)}" data-draft="chibi_name" placeholder="e.g. Chibi-Rex"><datalist id="chibi-names">${chibiCatalog().map(c => `<option value="${esc(c.name)}">`).join('')}</datalist>`)}
      ${fld('Rarity', 'rarity', `<select data-draft="rarity">${CHIBI_RARITIES.map(x => opt(x, x, d.rarity)).join('')}</select>`)}
      ${fld('Level (1–6)', 'level', `<select data-draft="level">${[1,2,3,4,5,6].map(n => opt(n, 'Lv ' + n, d.level)).join('')}</select>`)}
      ${fld('XP (optional)', 'xp', `<input type="number" min="0" step="1" value="${esc(d.xp ?? '')}" data-draft="xp">`)}
      <label class="f">Quantity<input type="number" min="1" step="1" value="${esc(d.quantity)}" data-draft="quantity"></label>
      <label class="f">Event (optional)<input type="text" list="chibi-events" maxlength="60" value="${esc(d.event_source || '')}" data-draft="event_source" placeholder="${esc(known && known.events.length ? known.events.join(', ') : 'e.g. Winter Wonderland')}"><datalist id="chibi-events">${[...chibiEvents(), 'Base'].map(e => `<option value="${esc(e)}">`).join('')}</datalist></label>
      <label class="f full">Colors (optional)<input type="text" maxlength="120" value="${esc(d.colors || '')}" data-draft="colors"></label>
    </div>`;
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
      <div class="f full">${matEditorHtml(d)}</div>
      <label class="check full"><input type="checkbox" data-draft="clipped_tooltip" ${d.clipped_tooltip ? 'checked' : ''}> Clipped tooltip (cost list was cut off in the screenshot)</label>
    </div>
    <div class="section-title">Gear source (optional)</div>
    <div class="grid-form">
      <label class="f">Gear Source<select data-draft="gear_source">${opt('', 'Unspecified', d.gear_source || '')}${opt('blueprint', 'Blueprint', d.gear_source)}${opt('crafted', 'Crafted', d.gear_source)}${opt('looted', 'Looted', d.gear_source)}</select></label>
      <label class="f">Crafting Bonus %<input type="number" step="0.1" min="0" value="${esc(d.crafting_bonus ?? '')}" data-draft="crafting_bonus" placeholder="e.g. 42.5"></label>
      <label class="f">Crafted By<input type="text" maxlength="60" value="${esc(d.crafted_by || '')}" data-draft="crafted_by" placeholder="optional"></label>
    </div>`;
  }
  const todo = scan.lowConf.filter(f => !scan.confirmed.has(f)).length;
  const found = scan.editing ? [] : findDuplicates();
  return `<div class="panel">${rescanBar}${scan.editing ? '' : dupeSlotHtml(found)}
    <div class="row"><div><div class="eyebrow">Confirm &amp; Edit Card</div><h2 style="margin:2px 0 0;font-size:20px">${scan.editing ? esc(itemTitle(scan.editing)) : scan.manual ? 'Manual entry' : scan.exportText ? 'Review Dino Export' : 'Review extracted stats'}</h2></div><span class="spacer"></span>${scan.editing ? '' : scanClearBtn()}
      ${scan.editing || scan.exportText ? '' : `<div class="seg"><button type="button" data-action="draft-type" data-type="dino" class="${isDino ? 'active' : ''}">Dino</button><button type="button" data-action="draft-type" data-type="blueprint" class="${d.type === 'blueprint' ? 'active' : ''}">Blueprint</button><button type="button" data-action="draft-type" data-type="chibi" class="${isChibi ? 'active' : ''}">Chibi</button></div>`}</div>
    ${scan.editing && d.server_mode !== scan.editing.server_mode ? `<div class="note" style="margin-top:10px">⚠️ <span>Items can't transfer between environments in-game, so change this only to fix a data entry mistake. An entry whose environment was changed does not rank on Official leaderboards.</span></div>` : ''}
    ${scan.message ? `<div class="note info" style="margin-top:10px">ℹ️ <span>${esc(scan.message)}</span></div>` : ''}
    ${scan.warnings.map(w => `<div class="note" style="margin-top:8px">⚠️ <span>${esc(w)}</span></div>`).join('')}
    <div class="row" style="margin-top:10px"><span class="pill neutral" id="will-save">Will save as: ${saveLabel()}</span>${modePill(d.server_mode)}
      ${scan.lowConf.length ? `<span class="pill locked">${todo ? todo + ' low-confidence field' + (todo > 1 ? 's' : '') + ' to verify' : 'All flagged fields confirmed'}</span>` : ''}</div>
    ${scan.image ? `<div class="preview proof-preview" style="max-width:420px">${proofZoomHtml(scan.image, 'Scan proof')}<span class="pill ver-verified_scan tag">Proof photo</span></div>` : (scan.editing && scan.editing.source_image_url ? `<div class="preview proof-preview" style="max-width:420px">${proofZoomHtml(scan.editing.source_image_url, 'Scan proof')}<span class="pill ver-verified_scan tag">Proof photo</span></div>` : '')}
    ${scan.exportText ? exportFactsHtml(d, true) : ''}
    ${specific}${common}
    <div class="row" style="margin-top:16px"><button class="btn success" type="button" id="save-draft-btn" data-action="save-draft" ${scan.saving ? 'disabled' : ''}>${saveBtnText(found)}</button><button class="btn ghost" type="button" id="discard-draft-btn" data-action="discard-draft">${discardBtnText(found)}</button>${scan.editing ? '' : scanClearBtn()}</div>
  </div>`;
}

function scanEdited() {
  const d = scan.draft, o = scan.original;
  if (!d || !o) return false;
  if (['species','level','item_name','quality_tier','category','chibi_name','rarity','xp'].some(k => String(d[k] ?? '').toLowerCase() !== String(o[k] ?? '').toLowerCase())) return true;
  if (d.type === 'chibi') return false;
  if (d.type === 'dino') return DSTATS.some(([k]) => Number(d.final_stats[k]) !== Number(o.final_stats[k]));
  return (BP_STATS_BY_CAT[d.category] || []).some(k => Number((d.stats || {})[k]) !== Number((o.stats || {})[k]));
}

function blankDraft(type) {
  const p = prefs.activeServer;
  const link = linkFor(p.server_mode, p.cluster_name, p.server_name);
  const base = { type, ...p, access: link ? 'tribe' : 'private', is_public: !!prefs.defaultPublic, tribe_id: link ? link.id : '', share_ref: serverRef(p), show_server_publicly: false, notes: '' };
  if (type === 'chibi') return { ...base, chibi_name:'', rarity:'Common', level:1, xp:'', quantity:1, event_source:'', colors:'' };
  return type === 'dino'
    ? { ...base, species:'', nickname:'', level:'', sex:'F', imprint_pct:0, capture_source:'inventory', final_stats:{hp:'',stamina:'',oxygen:'',food:'',weight:'',melee:''}, traits:[], deceased:false, dino_origin:'', is_neutered:false }
    : { ...base, item_name:'', category:'saddle', quality_tier:'Journeyman', stats:{}, crafting_costs:null, clipped_tooltip:false, gear_source:'', crafting_bonus:'', crafted_by:'' };
}

// v20261225-28: Dino ID read by the AI from an inventory screenshot. Same validity rules as the
// Steam Dino Export parser; anything invalid (or only half an ID) is dropped so it never matches.
function cleanScanDraftDinoIds(d) {
  if (!d || typeof d !== 'object') return d;
  const part = (v) => { const t = String(v ?? '').trim(); return /^-?\d{1,20}$/.test(t) && !/^-?0$/.test(t) ? t : ''; };
  const a = part(d.dino_id_1), b = part(d.dino_id_2);
  const out = { ...d };
  if (a && b) { out.dino_id_1 = a; out.dino_id_2 = b; }
  else { delete out.dino_id_1; delete out.dino_id_2; }
  return out;
}

async function runScan() {
  if (!scan.image || scan.scanning) return;
  if (aiPaused()) { toast('AI scanning is paused until the daily limit resets at ' + aiResetLabel(aiQuota.resets_at) + '. You can enter the stats by hand.'); return; }
  const current = scan;
  const ctrl = new AbortController();
  scanCtrl = ctrl;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, SCAN_TIMEOUT_MS);
  scan.scanning = true; render();
  try {
    const r = await api('/api/scan', { method:'POST', body:{ dataUrl: current.image, hintType: current.hint || undefined }, signal: ctrl.signal });
    if (scan !== current || ctrl.cancelled) return;
    scan.confirmed = new Set();
    if (current.hint === 'server_info' || (r.ok && r.item_type === 'server_info')) {
      if (r.ok) { scan.draft = { ...r.draft, type:'server_info' }; scan.scanId = r.scan_id; scan.result = null; scan.message = ''; scan.failed = false; }
      else { scan.message = r.message || 'No Server Info panel was recognised.'; scan.failed = true; }
    } else if (r.ok && r.item_type === 'implant' && !r.draft.sample_id) {
      scan.message = NO_SAMPLE_ID; toast(NO_SAMPLE_ID);
    } else if (r.ok && r.item_type === 'implant') {
      if (!data.loaded.has('characters')) await loadCharacters();
      if (scan !== current) return;
      scan.draft = implantDraftFrom(r); scan.original = null; scan.scanId = r.scan_id; scan.manual = false;
      scan.lowConf = r.low_confidence || []; scan.warnings = r.warnings || []; scan.message = '';
    } else if (r.ok) {
      if (scan.editing && scan.draft) {
        const keep = { server_name: scan.draft.server_name, map: scan.draft.map, server_mode: scan.draft.server_mode, cluster_name: scan.draft.cluster_name, access: scan.draft.access, share_ref: scan.draft.share_ref, is_public: scan.draft.is_public, tribe_id: scan.draft.tribe_id, show_server_publicly: scan.draft.show_server_publicly, notes: scan.draft.notes || '', deceased: !!scan.draft.deceased };
        if (scan.editing.type === 'chibi') Object.assign(keep, { quantity: scan.draft.quantity, event_source: scan.draft.event_source, colors: r.draft.colors || scan.draft.colors, xp: r.draft.xp ?? scan.draft.xp });
        scan.draft = { ...scan.draft, ...cleanScanDraftDinoIds(r.draft), ...keep, type: scan.editing.type };
        scan.original = clone(scan.draft); scan.scanId = r.scan_id; scan.manual = false;
        scan.lowConf = r.low_confidence || []; scan.warnings = r.warnings || [];
        scan.message = 'Re-scanned with AI — review the updated stats below, then Save changes.';
      } else {
        scan.draft = withOriginDefault({ ...blankDraft(r.item_type), ...cleanScanDraftDinoIds(r.draft), type: r.item_type });
        scan.original = clone(scan.draft); scan.scanId = r.scan_id; scan.manual = false;
        scan.lowConf = r.low_confidence || []; scan.warnings = r.warnings || []; scan.message = '';
      }
    } else {
      scan.lowConf = []; scan.warnings = []; scan.failed = true;
      scan.message = r.message || 'The AI could not read that picture. Try a sharper screenshot, pick the scan type, or enter the stats by hand.';
      if (current.hint === 'implant') {
        scan.draft = implantDraftFrom(null); scan.original = null; scan.scanId = null; scan.manual = true;
      } else if (!current.editing) {
        // Stay on the capture step and explain what happened instead of opening a blank manual Dino form.
        scan.draft = null; scan.original = null; scan.scanId = null;
      } else {
        scan.draft = current.draft; scan.manual = true;
      }
    }
  } catch (e) {
    if (scan !== current || ctrl.cancelled) return;
    if (e.code === 'ai_quota_exhausted') { setAiQuota((e.data && e.data.ai_quota) || { paused: true, resets_at: e.data && e.data.resets_at }); scan.failed = false; scan.message = ''; }
    else if (timedOut) { scan.failed = true; scan.message = 'The scan took too long and was stopped. Try again, or tap ✕ Cancel / Clear to start over.'; }
    else toast(e.name === 'AbortError' ? 'Scan cancelled' : e.message);
  } finally {
    clearTimeout(timer);
    if (scanCtrl === ctrl) scanCtrl = null;
    if (scan === current && scan.draft && !scan.editing && ['dino', 'blueprint', 'chibi'].includes(scan.draft.type)) recheckDupes();
    if (scan === current && !ctrl.cancelled) { scan.scanning = false; if (route.view === 'scan') { render(); if (scan.draft) window.scrollTo(0, 0); } else refreshWatchUi(); watchAfterScanChange(); }
  }
}
// Workers AI plus the Tek Binoculars card re-read can take up to 2 minutes; the ✕ Cancel scan button can stop it sooner.
const SCAN_TIMEOUT_MS = 150000;
let scanCtrl = null;
// ✕ Cancel / Clear: abort any running scan and reset the Scan tab so the next picture (or queued capture) can load.
function clearScanState() {
  if (scanCtrl) { scanCtrl.cancelled = true; try { scanCtrl.abort(); } catch {} scanCtrl = null; }
  scan = freshScan();
  implantTarget = null;
  render();
  watchAfterScanChange();
}
const scanClearBtn = (label) => '<button class="btn sm scan-clear" type="button" data-action="scan-clear" title="Clear this scan and go back to an empty Scan tab">' + (label || (scan.scanning ? '✕ Cancel scan' : '✕ Cancel / Clear')) + '</button>';

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      let out = '';
      for (const [max, q] of [[1920, 0.84], [1600, 0.8], [1280, 0.75], [1000, 0.65]]) {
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
// Dino ID, mutation counters and colour regions read from the export.
function exportFactsHtml(d, review) {
  const rows = [];
  if (d.dino_id_1) rows.push(['Dino ID', esc(d.dino_id_1 + ' · ' + d.dino_id_2)]);
  if (d.mutations_male != null || d.mutations_female != null) rows.push(['Mutations', '♂ ' + esc(d.mutations_male || 0) + ' · ♀ ' + esc(d.mutations_female || 0)]);
  if (d.color_regions && d.color_regions.some(c => c !== null)) rows.push(['Colors', '<span class="color-regions">' + d.color_regions.map((c, n) => c === null ? '' : '<span class="color-region" title="Region ' + n + '">' + (String(c).startsWith('#') ? '<i style="background:' + esc(c) + '"></i>' : '') + '<small>' + n + (String(c).startsWith('#') ? '' : ': ' + esc(c)) + '</small></span>').join('') + '</span>']);
  if (!rows.length && !review) return '';
  return '<div class="export-facts" data-export-facts><div class="section-title">📄 PC Dino Export</div>' +
    (review ? '<p class="small muted">Read on this device, no AI scan used. Check the server below (the file does not say which one).</p>' : '') +
    '<dl class="kv">' + rows.map(r => '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>').join('') + '</dl></div>';
}

// ASA Export Dino file: parsed in the browser, so it works while AI scanning is paused.
async function handleIni(file) {
  if (!authUser || !file) return;
  if (scan.saving) { toast('Wait for the save to finish'); return; }
  let res;
  try { res = file.size > 500000 ? { ok: false, message: ArkDinoExport.INVALID_MESSAGE } : ArkDinoExport.parse(await file.arrayBuffer()); }
  catch { res = { ok: false, message: 'Could not read ' + file.name + '.' }; }
  const editing = scan.editing && scan.draft && scan.editing.type === 'dino';
  if (!res.ok) {
    if (editing) { scan.message = res.message; } else { if (scanCtrl) clearScanState(); scan = { ...freshScan(), failed: true, message: res.message }; }
    toast(res.message); if (route.view === 'scan') render(); return;
  }
  const d = res.data, exportText = ArkDinoExport.compact(ArkDinoExport.decode(await file.arrayBuffer()));
  const filled = Object.fromEntries(Object.entries(d).filter(([k, v]) => !(k === 'nickname' && !v) && !(k === 'stat_points' && !v) && !(k === 'traits' && !v.length)));
  if (editing) {
    const other = (scan.editing.species || '').toLowerCase() !== d.species.toLowerCase() || (ArkDupes.dinoKey(scan.editing) && ArkDupes.dinoKey(scan.editing) !== ArkDupes.dinoKey({ type: 'dino', ...d }));
    scan.draft = { ...scan.draft, ...filled, type: 'dino' };
    Object.assign(scan, { exportText, exportData: d, scanId: null, image: null, imageId: null, imageName: '', original: clone(scan.draft), manual: false, lowConf: [], warnings: other ? ['This export looks like a different creature than the entry you are editing.'] : [], message: 'Imported ' + file.name + ' — review, then Save changes.' });
    render(); return;
  }
  if (scanCtrl) clearScanState();
  const draft = withOriginDefault({ ...blankDraft('dino'), ...d, type: 'dino' });
  scan = { ...freshScan(), draft, original: clone(draft), manual: false, exportText, exportData: d, imageName: file.name };
  if (route.view === 'scan') { render(); window.scrollTo(0, 0); } else location.hash = '#scan';
  recheckDupes();
}

async function handleFile(file) {
  if (file && DINO_EXPORT_NAME_RE.test(file.name || '')) return handleIni(file);
  if (!authUser || !file || !file.type.startsWith('image/')) { toast('Please choose an image or a Dino Export .ini'); return; }
  try {
    const image = await compressImage(file);
    if (scan.editing && scan.draft) {
      scan.image = image; scan.imageName = file.name || 'rescan.jpg'; scan.imageId = null; scan.hint = scan.editing.type;
      scan.exportText = ''; scan.exportData = null;
      render(); if (!aiPaused()) await runScan(); return;
    }
    scan = { ...freshScan(), hint: scan.hint, image, imageName: file.name || 'photo.jpg' };
    render();
    if (scan.hint === 'server_info' && !aiPaused()) await runScan();
    else toast('Image ready — tap Scan with AI');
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
  if (d.type === 'chibi' && !String(d.chibi_name).trim()) { toast('Chibi name is required'); return; }
  if (d.server_mode !== 'single_player' && !String(d.server_name).trim()) { toast('Server name is required'); return; }
  const body = d.type === 'chibi'
    ? Object.fromEntries(['chibi_name','rarity','level','xp','quantity','event_source','colors','notes'].map(k => [k, d[k]]))
    : d.type === 'dino'
    ? Object.fromEntries(['species','nickname','level','sex','imprint_pct','capture_source','final_stats','stat_points','traits','deceased','notes','dino_origin','is_neutered'].map(k => [k, d[k]]))
    : { item_name:d.item_name, category:d.category, quality_tier:d.quality_tier, stats:d.stats, clipped_tooltip:d.clipped_tooltip, notes: d.notes || '', gear_source: d.gear_source || '', crafting_bonus: d.crafting_bonus ?? '', crafted_by: d.crafted_by || '',
        crafting_materials: draftMaterials(d) };
  Object.assign(body, { server_name:d.server_name, map:d.map, server_mode:d.server_mode, cluster_name: isUnofficial(d.server_mode) ? d.cluster_name || '' : '' });
  if (current.exportText && d.type === 'dino') body.export_ini = current.exportText;
  if (current.editing) body.action = 'edit';
  if (!current.editing || isMine(current.editing)) {
    const wantTribe = d.access === 'tribe' && d.server_mode !== 'single_player';
    const isPublic = !!d.is_public;
    const share = wantTribe ? shareTribeFor(d) : null;
    const tribeId = share ? share.id : '';
    if (wantTribe && !share) toast('You are Solo on this server, so access is Private');
    const visibility = isPublic ? 'public' : (tribeId ? 'tribe' : 'private');
    Object.assign(body, { visibility, tribe_id: tribeId, show_server_publicly: isPublic && !!d.show_server_publicly });
  }
  current.saving = true; render();
  try {
    let saved;
    if (current.editing) {
      if (current.image && !current.imageId) current.imageId = (await api('/api/images', { method:'POST', body:{ dataUrl: current.image } })).id;
      if (current.imageId) body.image_id = current.imageId;
      if (current.scanId) body.scan_id = current.scanId;
      saved = (await api('/api/items/' + current.editing.id, { method:'PATCH', body })).item;
    }
    else {
      if (current.image && !current.imageId) current.imageId = (await api('/api/images', { method:'POST', body:{ dataUrl: current.image } })).id;
      saved = (await api('/api/items', { method:'POST', body:{ ...body, item_type:d.type, image_id: current.imageId, scan_id: current.scanId } })).item;
      prefs.activeServer = { server_name: saved.server_name, map: saved.map, server_mode: saved.server_mode, cluster_name: saved.cluster_name || '' }; savePrefs(); recordUsedServer(prefs.activeServer);
      data.mine = [{ ...saved, image_sha256: current.sha || undefined }, ...data.mine.filter(i => i.id !== saved.id)];
    }
    scan = freshScan();
    toast('Saved · ' + verLabel(saved));
    go('vault');
    watchAfterScanChange();
  } catch (e) { current.saving = false; toast(e.message); render(); }
}
function editItem(id) {
  const i = findItem(id); if (!i || !canEdit(i)) return;
  const dr = { ...clone(i), access: itemScope(i), is_public: i.visibility === 'public', share_ref: serverRef(i) };
  scan = { ...freshScan(), editing: i, draft: dr, original: clone(i), manual: i.verification === 'manual' };
  closeModal(); go('scan');
}

/* ---------------- showcase ---------------- */
function renderShowcase() {
  const f = showcaseFilters; const q = f.q.trim().toLowerCase();
  const list = data.showcase.filter(i => (f.type === 'all' || i.type === f.type) && envMatch(i.server_mode, f.mode) && (!f.cluster || clusterKey(i.cluster_name) === clusterKey(f.cluster)) &&
    (!q || [itemTitle(i), i.nickname, i.cluster_name, i.owner_handle, i.tribe_name, i.quality_tier, i.rarity, i.event_source].join(' ').toLowerCase().includes(q)));
  if (route.arg) list.sort((a, b) => (b.id === route.arg) - (a.id === route.arg));
  return `<div class="page-head"><div><div class="eyebrow">Community Showcase</div><h1>Public Stat Cards</h1><p>Cards from public vaults. Manage your own items in My Vault.</p></div></div>
  ${typePills('showcase', f.type)}
  <div class="filters">
    <div class="search"><input type="text" placeholder="Search showcase…" value="${esc(f.q)}" data-filter="q" data-scope-filter="showcase"></div>
    <select data-filter="mode" data-scope-filter="showcase">${ENV_FILTERS.map(([k, v]) => opt(k, v, f.mode)).join('')}</select>
    ${(!f.mode || f.mode === 'unofficial') && clusterNames([data.showcase]).length ? `<select data-filter="cluster" data-scope-filter="showcase">${opt('','All clusters',f.cluster)}${clusterNames([data.showcase]).map(c => opt(c, 'Cluster: ' + c, f.cluster)).join('')}</select>` : ''}
  </div>
  ${list.length ? `<div class="cards">${list.map(shareCard).join('')}</div>` : '<div class="empty">No public items yet. Set one of your vault items to <b>Public</b> to feature it here.</div>'}`;
}

/* ---------------- leaderboards ---------------- */
function renderLeaderboards() {
  const mode = prefs.lbTab, type = prefs.lbType;
  const lb = data.lb && data.lb.mode === mode && data.lb.item_type === type ? data.lb : { rows:[], subjects:[], stats:[], subject:'', stat:'' };
  const unit = statUnit(type, lb.stat);
  return `<div class="page-head"><div><div class="eyebrow">Leaderboards · Official Only</div><h1>${esc(MODES[mode])} Rankings</h1><p>Top verified ${type === 'dino' ? 'dinos' : 'blueprints'} on Official servers</p></div></div>
  <div class="tabs"><button type="button" class="pve ${mode === 'official_pve' ? 'active' : ''}" data-action="lb-tab" data-tab="official_pve">🟢 OFFICIAL PVE</button><button type="button" class="pvp ${mode === 'official_pvp' ? 'active' : ''}" data-action="lb-tab" data-tab="official_pvp">🔴 OFFICIAL PVP</button></div>
  <div class="filters" style="grid-template-columns:repeat(3,minmax(0,1fr))">
    <div class="seg" style="grid-column:1/-1;justify-self:start"><button type="button" data-action="lb-type" data-type="dino" class="${type === 'dino' ? 'active' : ''}">Dinos</button><button type="button" data-action="lb-type" data-type="blueprint" class="${type === 'blueprint' ? 'active' : ''}">Blueprints</button></div>
    <label class="f">${type === 'dino' ? 'Species' : 'Blueprint item'}<select data-lb="lbSubject">${lb.subjects.map(s => opt(s, s, lb.subject)).join('')}</select></label>
    <label class="f">Stat<select data-lb="lbStat">${lb.stats.map(k => opt(k, statLabel(type, k), lb.stat)).join('')}</select></label>
  </div>
  <div class="note">⚖️ <span><b>Official servers only.</b> Entries must be public and backed by an AI scan with a proof photo or by a PC Dino Export (Steam & Xbox/Game Pass). Unofficial, Single Player and manual entries never rank. Re-uploads of the same screenshot, Dino ID or creature count once; more checkmarks win ties.</span></div>
  ${lb.rows.length ? `<div style="overflow-x:auto"><table class="lb"><thead><tr><th>Rank</th><th>${esc(statLabel(type, lb.stat))}</th><th>${type === 'dino' ? 'Species' : 'Item'}</th><th class="hide-sm">Player / Tribe</th><th class="hide-sm">Verification</th><th>Proof</th><th></th></tr></thead><tbody>
    ${lb.rows.map((r, n) => `<tr class="${n < 3 ? 'top' + (n + 1) : ''} ${isMine(r) ? 'mine' : ''}">
      <td class="rank">#${n + 1}</td>
      <td class="val">${fmtNum(statValue(r, lb.stat))}${unit}</td>
      <td><b>${esc(itemTitle(r))}</b>${r.nickname ? ` <span class="muted small">“${esc(r.nickname)}”</span>` : ''}${r.type === 'dino' ? ` <span class="muted small">Lv. ${esc(r.level)}</span>` : ` ${tierPill(r.quality_tier)}`} ${deceasedPill(r)}${samplePill(r)}<div class="small muted">🗺️ ${esc(r.map)}${r.show_server_publicly && r.server_name ? ' · ' + esc(r.server_name) : ''}</div><div class="small muted">${esc(r.owner_handle)}${r.tribe_name ? ' · ' + esc(r.tribe_name) : ''}</div><div class="only-mobile" style="margin-top:4px">${verPill(r)}</div></td>
      <td class="hide-sm">${esc(r.owner_handle)}<div class="small muted">${esc(r.tribe_name || 'Solo')}</div></td>
      <td class="hide-sm">${verPill(r)}</td>
      <td>${r.source_image_url ? `<button class="btn sm" type="button" data-action="proof" data-id="${esc(r.id)}">🖼️ View</button>` : `<button class="btn sm" type="button" data-action="detail" data-id="${esc(r.id)}">📄 Export</button>`}</td>
      <td>${flagButton(r)}</td>
    </tr>`).join('')}
  </tbody></table></div>` : '<div class="empty">No ranked entries yet. Public, verified Official items show up here.</div>'}`;
}

/* ---------------- account ---------------- */
const FB_STATUS_LABELS = { open: 'Open', planned: 'Planned', done: 'Done', dismissed: 'Dismissed' };
function fmtShortDate(iso) {
  if (!iso) return '';
  try { return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch { return ''; }
}
/* ---- v20261225-29: beta approval notification status ---- */
const approvalNotify = {}; // discord_id -> notify result from the last approval in this session
const APPROVAL_INVITE_MSG = "You're approved for the Ark Manager beta! Open https://arkmanager.app and sign in with Discord to get started.";
function approvalNotifyText(n) {
  if (!n) return '';
  if (n.status === 'dm_sent') return 'Approved — Discord DM sent' + (n.role_assigned ? ' · Beta Tester role granted' : '');
  if (n.status === 'channel_pinged') return 'Approved — DMs closed, pinged in #' + (n.channel_name || 'general') + (n.role_assigned ? ' · Beta Tester role granted' : '');
  if (n.status === 'not_in_discord') return "Approved — Not in Discord (couldn't DM)";
  if (n.status === 'skipped' && n.detail === 'Already on the allowlist') return 'Already on the allowlist';
  return "Approved — Discord notification couldn't be sent";
}
function approvalNotifyHtml(id) {
  const n = approvalNotify[id]; if (!n) return '';
  const bad = n.status === 'not_in_discord' || n.status === 'failed' || n.status === 'skipped';
  return `<div class="approval-notify small" data-notify-status="${esc(n.status)}" data-id="${esc(id)}"><span class="pill ${bad ? 'ver-edited_scan' : 'ver-verified_scan'}">${esc(approvalNotifyText(n))}</span>${bad && n.detail !== 'Already on the allowlist' ? ` <button class="btn sm" type="button" data-action="copy-approval-msg">📋 Copy invite message</button>` : ''}</div>`;
}
function adminCard() {
  const a = data.admin; if (!a) return '';
  const open = a.open_signup || a.env_open_signup;
  const extra = a.env_ids.filter(id => !a.entries.some(e => e.discord_id === id));
  const pendingReqs = a.pending_requests || [];
  const deniedReqs = a.denied_requests || [];
  return `<div class="panel admin-card">
    <div class="section-title" style="margin-top:0">Pending Login Approvals ${pendingReqs.length ? '<span class="pill ver-manual">' + pendingReqs.length + ' waiting</span>' : '<span class="small muted">0 waiting</span>'}</div>
    ${pendingReqs.length ? `<div class="members">${pendingReqs.map(r => `<div class="member pending-req">
      ${r.avatar_url ? `<img class="avatar sm" src="${esc(r.avatar_url)}" alt="" referrerpolicy="no-referrer">` : ''}
      <div><b>${esc(r.display_name || r.username)}</b> <span class="small muted">@${esc(r.username)}</span>
      <div class="small faint"><code>${esc(r.discord_id)}</code> · ${esc(fmtShortDate(r.last_requested_at))}${r.request_count > 1 ? ' · ' + r.request_count + ' tries' : ''}</div></div>
      <span class="spacer"></span>
      <button class="btn sm success" type="button" data-action="allow-approve" data-id="${esc(r.discord_id)}" data-name="${esc(r.display_name || r.username)}">✓ Approve</button>
      <button class="btn sm ghost" type="button" data-action="allow-deny" data-id="${esc(r.discord_id)}">✕ Deny</button>
    </div>`).join('')}</div>` : '<p class="small muted" style="margin:4px 0 0">When someone new signs in with Discord, they show up right here for one-click approval.</p>'}
    ${deniedReqs.length ? `<details style="margin-top:10px"><summary class="small muted" style="cursor:pointer">Denied requests (${deniedReqs.length})</summary><div class="members" style="margin-top:8px">${deniedReqs.map(r => `<div class="member"><div><b>${esc(r.display_name || r.username)}</b> <span class="small muted">@${esc(r.username)}</span><div class="small faint"><code>${esc(r.discord_id)}</code></div></div><span class="spacer"></span><button class="btn sm" type="button" data-action="allow-approve" data-id="${esc(r.discord_id)}" data-name="${esc(r.display_name || r.username)}">Approve</button></div>`).join('')}</div></details>` : ''}
    <hr class="sep">
    <div class="section-title" style="margin-top:0">Beta Allowlist &amp; Access</div>
    <label class="switch-row"><span><b>Open Sign-Ups</b><br><span class="small muted">${open ? 'Open to All Discord Users' : 'Private Beta'}</span></span>
      <span class="switch"><input type="checkbox" data-open-signup ${open ? 'checked' : ''} ${a.env_open_signup ? 'disabled' : ''}><i></i></span></label>
    ${a.env_open_signup ? '<p class="small muted">Forced open by the ALLOW_OPEN_SIGNUP server setting.</p>' : ''}
    <hr class="sep">
    <label class="f">Discord User ID<input type="text" id="allow-id" inputmode="numeric" maxlength="20" placeholder="17–20 digits"></label>
    <label class="f">Label<input type="text" id="allow-note" maxlength="80" placeholder="Jake (Tribemate)"></label>
    <button class="btn primary block" type="button" data-action="allow-add" style="margin-top:8px">Add to Allowlist</button>
    <div class="members" style="margin-top:12px">${a.entries.map(e => `<div class="member"><div><b>${esc(e.note || e.display_name || e.username || 'Unnamed')}</b><div class="small faint"><code>${esc(e.discord_id)}</code>${e.username ? ' · @' + esc(e.username) : ' · not signed in yet'}</div></div><span class="spacer"></span>${e.discord_id === a.owner_id ? '<span class="pill rank">Owner</span>' : `<button class="btn sm danger" type="button" data-action="allow-remove" data-id="${esc(e.discord_id)}">Remove</button>`}</div>${approvalNotifyHtml(e.discord_id)}`).join('')}
    ${extra.map(id => `<div class="member"><div><b>Server setting</b><div class="small faint"><code>${esc(id)}</code> · ALLOWED_DISCORD_IDS</div></div></div>`).join('')}</div>
  </div>`;
}
function notifyCard() {
  const a = data.admin; if (!a) return '';
  const n = a.notify || {};
  return `<div class="panel admin-card" style="margin-top:16px">
    <div class="row" style="justify-content:space-between;align-items:center">
      <div class="section-title" style="margin:0">Grok Bot / Webhook Alerts</div>
      ${n.configured ? '<span class="pill ver-verified_scan">✓ Connected</span>' : '<span class="pill">Not configured</span>'}
    </div>
    <p class="small muted" style="margin:6px 0 10px">Get pinged in Grok Bot (or a Discord webhook) whenever someone requests access or submits feedback.</p>
    ${n.discord_admin_configured ? '<p class="small" style="margin:0 0 10px"><span class="pill ver-verified_scan">✓ Discord #admin-alerts connected</span></p>' : ''}
    <label class="f">Webhook URL<input type="url" id="notify-url" maxlength="500" placeholder="${esc(n.url_preview || 'https://api2.cursor.sh/automations/webhook/...')}" autocomplete="off"></label>
    <label class="f">Webhook Key <span class="small muted">(for Grok Bot webhooks; leave blank for Discord)</span><input type="password" id="notify-key" maxlength="500" placeholder="${n.has_key ? 'Saved — leave blank to keep current key' : 'Paste sender key from Grok Bot routine'}" autocomplete="new-password"></label>
    <div class="row" style="gap:16px;margin:8px 0">
      <label class="check"><input type="checkbox" id="notify-access" ${n.notify_on_access !== false ? 'checked' : ''}> New login requests</label>
      <label class="check"><input type="checkbox" id="notify-feedback" ${n.notify_on_feedback !== false ? 'checked' : ''}> New suggestions &amp; bugs</label>
    </div>
    <div class="row" style="margin-top:8px">
      <button class="btn primary sm" type="button" data-action="notify-save">Save Alert Settings</button>
      ${(n.configured || n.discord_admin_configured) ? '<button class="btn sm" type="button" data-action="notify-test">🔔 Send Test Alert</button>' : ''}
    </div>
  </div>`;
}
function feedbackCard() {
  const all = data.feedback || [];
  const openCount = all.filter(f => f.status === 'open').length;
  const cur = data.feedbackFilter || 'all';
  const shown = cur === 'all' ? all : all.filter(f => f.status === cur);
  const filters = ['all', 'open', 'planned', 'done', 'dismissed'];
  return `<div class="panel" style="margin-top:16px">
    <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <div class="section-title" style="margin:0">${ME.isOwner ? 'Feedback Inbox' : 'Your Suggestions &amp; Issues'} ${openCount ? '<span class="pill ver-manual">' + openCount + ' open</span>' : ''}</div>
      <button class="btn sm primary" type="button" data-action="open-feedback">+ Send Feedback</button>
    </div>
    ${ME.isOwner && all.length ? `<div class="workspace-bar" style="margin-top:10px">${filters.map(k => `<button type="button" data-action="fb-filter" data-filter-val="${k}" class="${cur === k ? 'active' : ''}">${k === 'all' ? 'All (' + all.length + ')' : FB_STATUS_LABELS[k] + ' (' + all.filter(x => x.status === k).length + ')'}</button>`).join('')}</div>` : ''}
    ${shown.length ? `<div class="fb-list" style="margin-top:10px">${shown.map(f => `<div class="fb-item">
      <div class="row" style="justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
        <div>
          <span class="pill ${f.kind === 'bug' ? 'mode-official_pvp' : 'mode-official_pve'}">${f.kind === 'bug' ? '🐛 Bug' : '💡 Suggestion'}</span>
          <b style="margin-left:6px">${esc(f.title)}</b>
          <div class="small faint" style="margin-top:2px">@${esc(f.username)} · ${esc(fmtShortDate(f.created_at))}${f.page_tab ? ' · ' + esc(f.page_tab) : ''}${f.environment ? ' · ' + esc(MODES[f.environment] || f.environment) : ''}${f.app_version ? ' · v' + esc(f.app_version) : ''}</div>
        </div>
        <div class="row" style="gap:6px">
          ${ME.isOwner
            ? `<select class="fb-status" data-fb-status="${esc(f.id)}">${['open','planned','done','dismissed'].map(s => opt(s, FB_STATUS_LABELS[s], f.status)).join('')}</select>`
            : `<span class="pill ${f.status === 'done' ? 'ver-verified_scan' : ''}">${esc(FB_STATUS_LABELS[f.status] || f.status)}</span>`}
          <button class="btn sm ghost" type="button" data-action="fb-delete" data-id="${esc(f.id)}" title="Delete">✕</button>
        </div>
      </div>
      <p class="small" style="margin:6px 0 0;white-space:pre-wrap">${esc(f.details)}</p>
      ${f.admin_note ? `<div class="small muted" style="margin-top:4px"><b>Note:</b> ${esc(f.admin_note)}</div>` : ''}
    </div>`).join('')}</div>` : '<p class="small muted" style="margin:10px 0 0">No feedback items here yet. Use <b>💬 Feedback</b> anytime to suggest a feature or report a bug.</p>'}
  </div>`;
}
function myServersCard() {
  const n = (data.userServers || []).length;
  return `<div class="panel" style="margin-top:16px"><div class="row"><div class="section-title" style="margin:0">🖥️ My Servers <span class="faint">(${n})</span></div><span class="spacer"></span><a class="btn sm primary" href="#servers">Open Servers</a></div>
    <p class="small muted" style="margin:6px 0 0">Favorites, verification, Discord channels and your tribe on each server are on the Servers tab.</p></div>`;
}
function renderAccount() {
  const mine = data.mine; const samples = mine.filter(i => i.sample).length + data.characters.filter(c => c.sample).length;
  return `<div class="page-head"><div><div class="eyebrow">Account</div><h1>${ME.isOwner ? 'Owner Account' : 'Your Account'}</h1><p>Discord sign-in</p></div>${helpButton('start')}</div>
  <div class="scan-layout">
    <div>
      <div class="panel">
        <div class="account-hero">${avatarHtml()}<div><div style="font-size:20px;font-weight:900">${esc(ME.name)} <span class="muted" style="font-weight:600">${esc(ME.owner_handle)}</span></div><div class="row" style="margin-top:4px"><span class="pill rank">${esc(ME.role)}</span><span class="pill ver-verified_scan">✓ Signed in with Discord</span></div></div></div>
        <hr class="sep">
        <dl class="kv">
          <dt>Discord ID</dt><dd><code>${esc(ME.owner_id)}</code></dd>
          <dt>Tribes</dt><dd>${myTribes().length ? myTribes().map(x => esc(x.name) + ' <span class="faint">(' + esc(MODES[x.environment]) + ')</span>').join(', ') : '—'}</dd>
          <dt>Your items</dt><dd>${mine.length} (${mine.filter(i => i.type === 'dino').length} dinos, ${mine.filter(i => i.type === 'blueprint').length} blueprints, ${mine.filter(i => i.type === 'chibi').length} chibis)${samples ? ' · ' + samples + ' sample' : ''}</dd>
          <dt>AI reader</dt><dd>${esc(data.scanInfo ? data.scanInfo.label || 'Not set up' : '—')}</dd>
          <dt>Community</dt><dd><a href="${DISCORD_INVITE_URL}" target="_blank" rel="noopener">Join Ark Manager Discord &nearr;</a></dd>
        </dl>
        <hr class="sep">
        <div class="section-title" style="margin-top:0">Item Preferences</div>
        <label class="check"><input type="checkbox" data-pref="defaultPublic" ${prefs.defaultPublic ? 'checked' : ''}> 🌐 Default new items to Public <span class="faint small">(pre-checks Public on Scan &amp; Add; you can still toggle per item)</span></label>
        <label class="check"><input type="checkbox" data-pref="hideShowcaseOwner" ${prefs.hideShowcaseOwner ? 'checked' : ''}> 🙈 Hide my @handle on public Showcase cards <span class="faint small">(only you can change this; other players won't see your @handle)</span></label>
        <hr class="sep">
        <div class="row"><button class="version-pill account-version" type="button" data-action="open-whats-new" title="What's New" aria-haspopup="dialog"><span class="vn-spark" aria-hidden="true">✨</span><span class="vn-label">What's New</span><span class="vn-ver">v${esc(APP_VERSION)}</span><span class="vn-new" hidden>New</span></button><button class="btn sm" type="button" data-action="check-update">🔄 Check for Updates</button><button class="btn sm" type="button" data-action="seed">Load Sample Items</button>${samples ? '<button class="btn sm ghost" type="button" data-action="unseed">Remove Sample Items</button>' : ''}<span class="spacer"></span><button class="btn sm danger" type="button" data-action="signout">Sign Out</button></div>
      </div>
      ${verifiedServersCard()}
      ${myServersCard()}
      ${feedbackCard()}
    </div>
    <div>
      ${ME.isOwner ? adminCard() + notifyCard() : ''}
    </div>
  </div>`;
}
/* ---------------- Feature Requests board inside Feedback (v20261225-21) ---------------- */
const frBoard = { view: 'board', tab: 'open', items: { open: null, shipped: null }, counts: { open: 0, shipped: 0 }, loading: false, error: '', notice: '', draft: { kind: 'suggestion', title: '', details: '' }, busy: new Set() };
function frModalOpen() { return !!($('#modal-root') && $('#modal-root .fr-modal')); }
function frSaveDraft() {
  if (!$('#fb-title')) return;
  frBoard.draft = { kind: ($('#fb-kind') && $('#fb-kind').value) || 'suggestion', title: $('#fb-title').value, details: ($('#fb-details') && $('#fb-details').value) || '' };
}
function frScore(n) { n = Number(n) || 0; return n > 0 ? '+' + n : String(n).replace('-', '\u2212'); }
function frStatusPill(s) {
  if (s === 'done') return '<span class="pill fr-st fr-st-shipped">\u2713 Shipped</span>';
  if (s === 'planned') return '<span class="pill fr-st fr-st-planned">Planned</span>';
  return '<span class="pill fr-st fr-st-open">Open</span>';
}
function frCard(f, shipped) {
  const mine = Number(f.my_vote) || 0;
  const busy = frBoard.busy.has(f.id);
  const vote = shipped
    ? `<div class="fr-vote fr-vote-closed" title="Voting is closed for shipped requests"><span class="fr-score" aria-label="Net score ${esc(frScore(f.score))}">${esc(frScore(f.score))}</span><span class="fr-vsplit small faint">\u25b2${Number(f.upvotes) || 0} \u25bc${Number(f.downvotes) || 0}</span></div>`
    : `<div class="fr-vote" role="group" aria-label="Vote on ${esc(f.title)}">
        <button type="button" class="fr-vbtn fr-up${mine === 1 ? ' active' : ''}" data-action="fr-vote" data-id="${esc(f.id)}" data-vote="1" aria-pressed="${mine === 1}" aria-label="Upvote" title="${mine === 1 ? 'Remove your upvote' : 'Upvote'}"${busy ? ' disabled' : ''}>\u25b2</button>
        <span class="fr-score${f.score > 0 ? ' pos' : f.score < 0 ? ' neg' : ''}" aria-live="polite" aria-label="Net score">${esc(frScore(f.score))}</span>
        <button type="button" class="fr-vbtn fr-down${mine === -1 ? ' active' : ''}" data-action="fr-vote" data-id="${esc(f.id)}" data-vote="-1" aria-pressed="${mine === -1}" aria-label="Downvote" title="${mine === -1 ? 'Remove your downvote' : 'Downvote'}"${busy ? ' disabled' : ''}>\u25bc</button>
      </div>`;
  return `<div class="fr-card" data-fr-id="${esc(f.id)}">${vote}
    <div class="fr-body">
      <div class="fr-title">${esc(f.title)}</div>
      ${f.details ? `<p class="fr-details small">${esc(f.details)}</p>` : ''}
      <div class="fr-meta small faint">${frStatusPill(f.status)}<span>@${esc(f.author_handle || f.author)}</span><span>${esc(fmtShortDate(f.created_at))}</span>${f.mine ? '<span class="fr-you">You</span>' : ''}</div>
      ${f.admin_note ? `<div class="fr-note small"><b>${shipped ? 'Shipped note:' : 'Note:'}</b> ${esc(f.admin_note)}</div>` : ''}
    </div></div>`;
}
function frBoardHtml() {
  const tab = frBoard.tab;
  const list = frBoard.items[tab];
  const c = frBoard.counts;
  let body;
  if (frBoard.error) body = `<p class="small fr-error">${esc(frBoard.error)}</p>`;
  else if (!list) body = '<p class="small muted">Loading feature requests\u2026</p>';
  else if (!list.length) body = tab === 'shipped'
    ? '<p class="small muted fr-empty">No shipped feature requests yet.</p>'
    : '<p class="small muted fr-empty">No open feature requests yet. Be the first to suggest one!</p>';
  else body = `<div class="fr-list">${list.map(f => frCard(f, tab === 'shipped')).join('')}</div>`;
  return `${frBoard.notice ? `<div class="fr-notice" role="status">${esc(frBoard.notice)}</div>` : ''}
    <div class="fr-toolbar">
      <div class="workspace-bar fr-pills" role="tablist" aria-label="Feature request filter">
        <button type="button" role="tab" data-action="fr-tab" data-tab="open" aria-selected="${tab === 'open'}" class="${tab === 'open' ? 'active' : ''}">Open (${c.open})</button>
        <button type="button" role="tab" data-action="fr-tab" data-tab="shipped" aria-selected="${tab === 'shipped'}" class="${tab === 'shipped' ? 'active' : ''}">Shipped (${c.shipped})</button>
      </div>
      <button class="btn sm primary" type="button" data-action="fr-view" data-view="submit" data-kind="suggestion">+ Suggest a feature</button>
    </div>
    <p class="small muted fr-hint">Vote \u25b2 or \u25bc to help prioritize. Bug reports stay private.</p>
    ${body}`;
}
function frSubmitHtml() {
  const tab = route.view || 'vault';
  const env = (prefs.activeServer && prefs.activeServer.server_mode) || '';
  const d = frBoard.draft;
  return `${frBoard.notice ? `<div class="fr-notice" role="status">${esc(frBoard.notice)}</div>` : ''}
    <label class="f">Type
      <select id="fb-kind">
        <option value="suggestion"${d.kind !== 'bug' ? ' selected' : ''}>\ud83d\udca1 Suggestion / Feature Idea</option>
        <option value="bug"${d.kind === 'bug' ? ' selected' : ''}>\ud83d\udc1b Bug / Issue</option>
      </select>
    </label>
    <label class="f">Short title<input type="text" id="fb-title" maxlength="120" placeholder="e.g. Add search by dino nickname" value="${esc(d.title)}"></label>
    <label class="f">Details<textarea id="fb-details" rows="4" maxlength="2000" placeholder="What happened, or what would make Ark Manager better?">${esc(d.details)}</textarea></label>
    <p class="small faint fr-privacy" style="margin:6px 0 0">Feature ideas are posted to the Feature Requests board for everyone to vote on. Bug reports stay private.</p>
    <p class="small faint" style="margin:4px 0 0">Includes context: ${esc(tab)} \u00b7 ${esc(MODES[env] || env || 'none')} \u00b7 v${esc(APP_VERSION)} \u00b7 <a href="${DISCORD_INVITE_URL}" target="_blank" rel="noopener">Join Discord &nearr;</a></p>
    <div class="row" style="margin-top:14px">
      <button class="btn primary" type="button" data-action="submit-feedback">Submit</button>
      <button class="btn ghost" type="button" data-action="fr-view" data-view="board">Back to board</button>
    </div>`;
}
function frRender() {
  const root = $('#modal-root');
  if (!root) return;
  const scroll = root.querySelector('.modal') ? root.querySelector('.modal').scrollTop : 0;
  const v = frBoard.view;
  root.innerHTML = `<div class="modal-backdrop" data-action="close-modal"><div class="modal fr-modal" role="dialog" aria-modal="true" aria-label="Feedback"><div class="modal-head"><h2>\ud83d\udcac Feedback</h2><button class="icon-btn" type="button" data-action="close-modal-btn" aria-label="Close">\u2715</button></div>
    <div class="fr-tabs" role="tablist" aria-label="Feedback sections">
      <button type="button" role="tab" data-action="fr-view" data-view="board" aria-selected="${v === 'board'}" class="fr-tab${v === 'board' ? ' active' : ''}">\ud83d\uddf3\ufe0f Feature Requests</button>
      <button type="button" role="tab" data-action="fr-view" data-view="submit" aria-selected="${v === 'submit'}" class="fr-tab${v === 'submit' ? ' active' : ''}">\u270d\ufe0f Submit Feedback</button>
    </div>
    <div class="modal-body">${v === 'board' ? frBoardHtml() : frSubmitHtml()}</div></div></div>`;
  const m = root.querySelector('.modal'); if (m) m.scrollTop = scroll;
}
async function frLoad(tab = frBoard.tab) {
  frBoard.loading = true;
  try {
    const r = await api('/api/feedback/features?tab=' + encodeURIComponent(tab));
    frBoard.items[tab] = (r && r.items) || [];
    if (r && r.counts) frBoard.counts = { open: Number(r.counts.open) || 0, shipped: Number(r.counts.shipped) || 0 };
    frBoard.error = '';
  } catch (e) {
    frBoard.error = e.message || 'Could not load feature requests';
  } finally { frBoard.loading = false; }
  if (frModalOpen() && frBoard.view === 'board') frRender();
}
function feedbackModal() {
  frBoard.view = 'board'; frBoard.tab = 'open'; frBoard.notice = ''; frBoard.error = '';
  frBoard.items = { open: null, shipped: null };
  frBoard.draft = { kind: 'suggestion', title: '', details: '' };
  frRender();
  frLoad('open');
}
function frFind(id) {
  for (const t of ['open', 'shipped']) { const f = (frBoard.items[t] || []).find(x => x.id === id); if (f) return f; }
  return null;
}
function frSort(list) {
  return list.sort((a, b) => (b.score - a.score) || (b.upvotes - a.upvotes) || String(b.created_at).localeCompare(String(a.created_at)));
}

/* ---------------- What's New / changelog ---------------- */
const SEEN_VERSION_KEY = 'ark_manager_seen_version';
const CHANGELOG_FALLBACK = [
  { version: APP_VERSION, date: 'December 25, 2026', title: 'Servers first', highlights: [
    'Tribes is now Servers: one card per server with verification, Discord channel and your tribe there.',
    'Be Solo or in a different tribe on each server, and use one tribe on several servers.',
  ] },
];
let changelogCache = null;
function seenVersion() { try { return localStorage.getItem(SEEN_VERSION_KEY) || ''; } catch { return ''; } }
function hasUnseenChanges() { const seen = seenVersion(); return !seen || seen < APP_VERSION; }
function refreshVersionPills() {
  const unseen = hasUnseenChanges();
  document.querySelectorAll('.version-pill, #version-pill').forEach((b) => {
    b.classList.toggle('has-new', unseen);
    const tag = b.querySelector('.vn-new'); if (tag) tag.hidden = !unseen;
    b.setAttribute('aria-label', "What's New, version " + APP_VERSION + (unseen ? ' (new updates)' : ''));
  });
}
function markVersionSeen() { try { localStorage.setItem(SEEN_VERSION_KEY, APP_VERSION); } catch {} refreshVersionPills(); }
async function loadChangelog() {
  if (changelogCache) return changelogCache;
  try {
    const res = await fetch('/changelog.json?v=' + encodeURIComponent(APP_VERSION) + '&t=' + Date.now(), { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.releases) && data.releases.length) { changelogCache = data.releases; return changelogCache; }
    }
  } catch {}
  return CHANGELOG_FALLBACK;
}
function changelogHtml(releases) {
  return '<div class="whatsnew-list">' + releases.map((r, idx) => {
    const items = Array.isArray(r.highlights) ? r.highlights : [];
    return '<section class="whatsnew-release' + (idx === 0 ? ' latest' : '') + '">' +
      '<div class="row whatsnew-meta">' + (idx === 0 ? '<span class="pill whatsnew-latest">Latest</span>' : '') +
      (r.version ? '<span class="whatsnew-ver">v' + esc(r.version) + '</span>' : '') +
      (r.date ? '<span class="small faint">' + esc(r.date) + '</span>' : '') + '</div>' +
      (r.title ? '<h3>' + esc(r.title) + '</h3>' : '') +
      '<ul>' + items.map((h) => '<li>' + esc(h) + '</li>').join('') + '</ul></section>';
  }).join('') + '</div>';
}
async function openWhatsNew() {
  markVersionSeen();
  openModal("✨ What's New", '<div class="whatsnew-current"><span class="small muted">You\'re on version</span> <b>v' + esc(APP_VERSION) + '</b></div><div id="whatsnew-body" class="small muted">Loading recent changes…</div><div class="row" style="margin-top:14px">' + helpButton('start') + '<span class="spacer"></span><button class="btn primary" type="button" data-action="close-modal-btn">Close</button></div>');
  const releases = await loadChangelog();
  const body = document.getElementById('whatsnew-body');
  if (body) { body.className = ''; body.innerHTML = changelogHtml(releases); }
}


/* ---------------- proof photo lightbox ---------------- */
let lightboxZoomed = false;
const proofZoomHtml = (src, alt) => '<button type="button" class="proof-zoom" data-action="proof-zoom" data-src="' + esc(src) + '" aria-label="Enlarge ' + esc(alt || 'proof photo') + '"><img src="' + esc(src) + '" alt="' + esc(alt || 'Proof photo') + '" loading="lazy"><span class="proof-zoom-hint" aria-hidden="true">🔍 Click to enlarge</span></button>';
function openLightbox(src) {
  if (!src) return;
  lightboxZoomed = false;
  let root = $('#lightbox-root');
  if (!root) { root = document.createElement('div'); root.id = 'lightbox-root'; document.body.appendChild(root); }
  root.innerHTML = '<div class="lightbox" role="dialog" aria-modal="true" aria-label="Proof photo">' +
    '<div class="lightbox-bar"><button type="button" class="btn sm" data-lb="zoom" aria-pressed="false">🔍 Zoom 2x</button><span class="small lightbox-tip">Click the photo to zoom in or out · drag to pan</span><span class="spacer"></span>' +
    '<button type="button" class="btn sm lightbox-close" data-lb="close" aria-label="Close">✕ Close</button></div>' +
    '<div class="lightbox-stage"><img class="lightbox-img" src="' + esc(src) + '" alt="Proof photo full size" draggable="false"></div></div>';
  document.body.classList.add('lightbox-open');
  const close = root.querySelector('.lightbox-close'); if (close) close.focus();
}
function closeLightbox() {
  const root = $('#lightbox-root');
  if (root) root.innerHTML = '';
  document.body.classList.remove('lightbox-open');
  lightboxZoomed = false;
}
const lightboxIsOpen = () => { const root = $('#lightbox-root'); return !!(root && root.innerHTML); };
function setLightboxZoom(on) {
  const root = $('#lightbox-root'); if (!root) return;
  lightboxZoomed = on;
  const box = root.querySelector('.lightbox'); const stage = root.querySelector('.lightbox-stage'); const btn = root.querySelector('[data-lb="zoom"]');
  if (box) box.classList.toggle('zoomed', on);
  if (btn) { btn.textContent = on ? '⤢ Fit' : '🔍 Zoom 2x'; btn.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  if (stage && on) { stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2; stage.scrollTop = 0; }
}
document.addEventListener('click', (e) => {
  if (!lightboxIsOpen()) return;
  const lb = e.target.closest('#lightbox-root .lightbox');
  if (!lb) return;
  const ctl = e.target.closest('[data-lb]');
  if (ctl) { if (ctl.dataset.lb === 'close') closeLightbox(); else setLightboxZoom(!lightboxZoomed); return; }
  if (e.target.classList.contains('lightbox-img')) { setLightboxZoom(!lightboxZoomed); return; }
  if (e.target.classList.contains('lightbox-stage') || e.target.classList.contains('lightbox')) closeLightbox();
});

/* ---------------- modals ---------------- */
function openModal(title, body) {
  $('#modal-root').innerHTML = `<div class="modal-backdrop" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>${title}</h2><button class="icon-btn" type="button" data-action="close-modal-btn" aria-label="Close">✕</button></div><div class="modal-body">${body}</div></div></div>`;
  document.body.style.overflow = 'hidden';
}
function closeModal() { $('#modal-root').innerHTML = ''; document.body.style.overflow = ''; }

function detailModal(id) {
  const i = findItem(id); if (!i) return;
  openModal(typeName(i) + ' Details', `
    <div class="row">${deceasedPill(i)}${leadPill(i)}${modePill(i.server_mode)}${clusterPill(i)}${verPill(i)}${visPills(i)}${typePill(i)}${samplePill(i)}${bestValuePill(i)}${tagPills(i)}</div>
    ${i.env_changed && i.server_mode.startsWith('official_') ? '<div class="note" style="margin-top:10px">⚠️ <span>Not ranked: the environment was changed after this entry was added.</span></div>' : ''}
    <div style="margin-top:10px">${headHtml(i)}</div>
    <dl class="kv" style="margin-top:12px">
      <dt>Server</dt><dd>${i.server_name ? esc(i.server_name) : 'Hidden'} <span class="pill neutral">${i.show_server_publicly ? 'shown publicly' : 'hidden on public cards'}</span></dd>
      ${i.cluster_name ? `<dt>Cluster</dt><dd>${esc(i.cluster_name)}</dd>` : ''}
      <dt>Map</dt><dd>${esc(i.map)}</dd>
      <dt>Owner</dt><dd>${esc(i.owner_handle)}</dd>
      <dt>Tribe</dt><dd>${esc(i.tribe_name || '—')}</dd>
    </dl>
    <div class="section-title">${statsTitle(i)}</div>${bodyStats(i)}
    ${i.type === 'blueprint' && bpMaterials(i).length ? `<div class="section-title">Crafting costs${i.clipped_tooltip ? ' · clipped tooltip' : ''}</div>${costTableHtml(i)}` : ''}
    ${i.notes ? `<div class="section-title">Personal notes</div><div class="item-note full">${esc(i.notes)}</div>` : ''}
    ${isMine(i) ? `<label class="check" style="margin-top:12px"><input type="checkbox" data-show-server="${esc(i.id)}" ${i.show_server_publicly ? 'checked' : ''}> Show server name publicly</label>` : ''}
    ${i.type === 'dino' ? exportFactsHtml(i, false) : ''}
    <div class="section-title">Proof photo</div>
    ${i.source_image_url ? proofZoomHtml(i.source_image_url, 'Original scan proof') : '<div class="empty">No photo attached.</div>'}
    <div class="row" style="margin-top:14px">
      ${canEdit(i) ? `<button class="btn sm" type="button" data-action="edit" data-id="${esc(i.id)}">✎ Edit</button>${i.source_image_url && !hasSource(i, 'photo') ? `<button class="btn sm primary" type="button" data-action="reverify-item" data-id="${esc(i.id)}"${aiOff()}>🔍 Re-verify Proof</button>` : ''}${i.type === 'dino' ? `<button class="btn sm" type="button" data-action="item-deceased" data-id="${esc(i.id)}">${i.deceased ? '♻️ Mark Alive' : '💀 Mark Deceased'}</button>` : ''}<button class="btn sm" type="button" data-action="move" data-id="${esc(i.id)}">⇄ Move Server</button>` : ''}
      <button class="btn sm" type="button" data-action="share" data-id="${esc(i.id)}">🔗 Copy Share Card</button>
      <span class="spacer"></span>
      ${canDelete(i) ? `<button class="btn sm danger" type="button" data-action="delete" data-id="${esc(i.id)}">Delete</button>` : ''}
    </div>`);
}
function proofModal(id) {
  const i = findItem(id); if (!i || !i.source_image_url) return;
  openModal('Scan Proof', `<div class="row" style="margin-bottom:10px">${verPill(i)}${modePill(i.server_mode)}<span class="small muted">${esc(itemTitle(i))} · ${esc(i.owner_handle)}</span></div>${proofZoomHtml(i.source_image_url, 'Original scan proof')}`);
}
function moveModal(id) {
  const i = findItem(id); if (!i || !canEdit(i)) return;
  const targets = moveTargets(i);
  openModal('Move to Server', `<p class="small muted" style="margin-top:0"><b>${esc(itemTitle(i))}</b> is currently on <b>${esc(i.server_name)}</b> (${esc(i.map)}).</p>
    <div class="row" style="margin-bottom:6px">🔒 ${modePill(i.server_mode)}${clusterPill(i)}</div>
    <p class="small muted">Locked: items can't transfer between environments${isUnofficial(i.server_mode) ? ' or clusters' : ''}. Choose a destination inside ${i.cluster_name ? 'this cluster' : 'this environment'}.</p>
    ${isMine(i) && i.server_mode !== 'single_player' ? `<label class="f" style="margin-top:8px">Access on the new server<select id="mv-access">${opt('tribe','🛡️ Share with the destination tribe (Private if you are Solo there)', itemScope(i))}${opt('private','🔒 Private', itemScope(i))}</select></label>` : ''}
    <div class="section-title">Quick move</div>
    <div class="members">${targets.map((s, n) => `<button type="button" class="member" style="text-align:left;width:100%" data-action="move-to" data-id="${esc(i.id)}" data-index="${n}"><span>${s.is_favorite ? '⭐' : '🖥️'}</span><div><b>${esc(s.server_name)}</b><div class="small muted">${esc(s.map)} · ${linkFor(i.server_mode, i.cluster_name, s.server_name) ? '🛡️ ' + esc(linkFor(i.server_mode, i.cluster_name, s.server_name).name) : 'Solo'}</div></div></button>`).join('') || '<p class="small muted">No other saved servers in this environment yet.</p>'}</div>
    <div class="section-title">Or enter a destination</div>
    <div class="grid-form">
      <label class="f full">${i.server_mode === 'single_player' ? 'World name (optional)' : isOfficial(i.server_mode) ? 'Official server' : 'Server name'}<input type="text" id="mv-name" list="${serverListId('server-list-mv', i.server_mode)}" data-mv-mode="${esc(i.server_mode)}" value="${i.server_mode === 'single_player' ? esc(i.server_name) : ''}" placeholder="${i.server_mode === 'single_player' ? 'Single Player' : isOfficial(i.server_mode) ? 'Search Official server…' : 'Destination server'}">${serverList('server-list-mv', i.server_mode, i.cluster_name)}</label>
      <label class="f">Map${mapInputHtml('id="mv-map"', i.map, i.server_mode)}</label>
    </div>
    <div class="row" style="margin-top:12px"><button class="btn success" type="button" data-action="move-new" data-id="${esc(i.id)}">Move</button></div>`);
}
const moveTargets = (i) => trackedServersFor(i.server_mode, i.cluster_name).filter(s => s.server_name !== i.server_name || s.map !== i.map);

/* ---------------- render ---------------- */
function renderChrome() {
  const n = (data.characters || []).length;
  document.querySelectorAll('[data-count="characters"]').forEach(el => { el.textContent = n; el.hidden = !n; });
  const pn = (dinv.mine || []).length;
  document.querySelectorAll('[data-count=invites]').forEach(el => { el.textContent = pn; el.hidden = !pn; });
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
  const views = { vault: renderVault, scan: renderScan, characters: renderCharacters, showcase: renderShowcase, leaderboards: renderLeaderboards, servers: renderServers, account: renderAccount };
  vaultBestValue = new Map(); // ⭐ Best Value is computed per Vault view only
  $('#app').innerHTML = data.loaded.has(route.view) || (route.view === 'scan' && scan.draft) ? views[route.view]() : '<div class="empty">Loading…</div>';
  renderChrome();
  updateWatchBadge();
  refreshVersionPills();
}

/* ---------------- actions ---------------- */
const patchItem = (id, body, msg) => run(async () => { await api('/api/items/' + id, { method:'PATCH', body }); toast(msg); await refresh(); });
const moveItem = (id, srv) => {
  const cur = findItem(id); const access = $('#mv-access') ? $('#mv-access').value : 'private';
  const body = { action:'move', ...srv }; let note = '';
  if (cur) {
    const dest = { server_mode: cur.server_mode, cluster_name: cur.cluster_name || '', server_name: srv.server_name || cur.server_name };
    recordUsedServer({ ...dest, map: srv.map });
    if (isMine(cur) && !sameServer(cur, dest)) {
      const link = access === 'tribe' ? linkFor(dest.server_mode, dest.cluster_name, dest.server_name) : null;
      Object.assign(body, link ? { tribe_id: link.id, visibility: cur.visibility === 'public' ? 'public' : 'tribe' } : { visibility: cur.visibility === 'public' ? 'public' : 'private' });
      note = link ? ' · shared with ' + link.name : ' · not shared with a tribe';
    }
  }
  closeModal(); return patchItem(id, body, 'Moved to ' + (srv.server_name || 'Single Player') + ' · ' + srv.map + note);
};
const tribeCall = (path, method, body, msg) => run(async () => { await api(path, { method, body }); toast(msg); await refresh(); });
const adminCall = (method, body, msg) => run(async () => { data.admin = await api('/api/admin/allowlist', { method, body }); toast(msg); render(); });
async function approveBetaUser(id, name) {
  await run(async () => {
    const r = await api('/api/admin/allowlist', { method: 'POST', body: { discord_id: id, note: name || '' } });
    const n = r && r.notify;
    if (r) delete r.notify;
    data.admin = r;
    if (n) approvalNotify[id] = n;
    toast(n ? approvalNotifyText(n) : 'Approved ' + (name || id));
    render();
  });
}

/* ---------------- events ---------------- */
function setDraftField(path, value) {
  const d = scan.draft; if (!d) return;
  const parts = path.split('.');
  if (parts.length === 2) { d[parts[0]] = d[parts[0]] || {}; d[parts[0]][parts[1]] = value; }
  else d[path] = value;
  // v20261225-32: an imprinted dino defaults to Bred unless the origin is already set (e.g. Cloned).
  if (path === 'imprint_pct' && d.type === 'dino' && !d.dino_origin && Number(String(value).replace(/[^\d.]/g, '')) > 0) {
    d.dino_origin = 'bred';
    const sel = document.querySelector('[data-origin-select]'); if (sel) sel.value = 'bred';
  }
  const key = parts.length === 2 ? 'stat:' + parts[1] : path;
  if (scan.lowConf.includes(key)) scan.confirmed.add(key);
}

const filtersFor = (scope) => scope === 'vault' ? vaultFilters : scope === 'check' ? checkFilters : showcaseFilters;

const actions = {
  'mat-add': () => { const d = scan.draft; if (!d) return; const rows = draftMatRows(d); rows.push({ material: '', amount: '' }); render(); const el = $(`[data-mat-name="${rows.length - 1}"]`);; if (el) el.focus(); },
  'mat-remove': (el) => { const d = scan.draft; if (!d) return; draftMatRows(d).splice(Number(el.dataset.idx), 1); render(); },
  'mat-parse': () => {
    const d = scan.draft; if (!d) return;
    const ta = $('[data-mat-paste]'); const parsed = mergeMatRows(parseCraftingText(ta ? ta.value : ''));
    if (!parsed.length) { toast('No materials found in that text'); return; }
    const rows = draftMatRows(d).filter(r => matName(r.material));
    for (const p of parsed) { const hit = rows.find(r => matName(r.material).toLowerCase() === p.material.toLowerCase()); if (hit) hit.amount = String(p.amount); else rows.push({ material: p.material, amount: String(p.amount) }); }
    d.mat_rows = rows; render(); toast(`Added ${parsed.length} material${parsed.length === 1 ? '' : 's'}`);
  },
  'watch-pick': () => pickWatchFolder(),
  'watch-change': () => pickWatchFolder(),
  'watch-add': () => pickWatchFolder(),
  'watch-folder-resume': (el, id) => resumeFolder(id),
  'watch-folder-pause': (el, id) => pauseFolderById(id),
  'watch-folder-remove': (el, id) => removeFolderById(id),
  'watch-folder-rescan': (el, id) => rescanDinoFolder(id),
  'watch-resume-all': () => resumeAllFolders(),
  'watch-resume': () => resumeWatchFolder(),
  'watch-stop': () => stopAllFolders('Stopped watching all folders'),
  'watch-scan': (el, id) => scanQueued(id),
  'watch-crop-scan': (el, id) => cropScanQueued(id),
  'watch-crop-preset': (el) => setWatchCropPreset(el.dataset.preset),
  'watch-dismiss': (el, id) => { removeQueued(id); refreshWatchUi(); },
  'copy-brave-flag': (el) => copyBraveFlag(el),
  'watch-clear': () => { while (watch.queue.length) removeQueued(watch.queue[0].id); refreshWatchUi(); },
  'type-filter': (el) => { const f = filtersFor(el.dataset.scopeFilter); f.type = el.dataset.type; if (el.dataset.scopeFilter === 'vault') { f.tier = ''; f.rarity = ''; } render(); },
  'chibi-view': (el) => { chibiView = el.dataset.view; render(); },
  'check-status': (el) => { checkFilters.status = el.dataset.status; render(); },
  'chibi-own': (el, id) => toggleChibiOwned(id),
  'detail': (el, id) => detailModal(id),
  'proof': (el, id) => proofModal(id),
  'proof-zoom': (el) => openLightbox(el.dataset.src || (el.querySelector('img') || {}).src),
  'edit': (el, id) => editItem(id),
  'reverify-item': (el, id) => {
    const orig = el.textContent; el.disabled = true; el.textContent = '🔍 Verifying…';
    run(async () => {
      try {
        let r;
        try { r = await api('/api/items/' + id + '/reverify', { method: 'POST', body: {} }); }
        catch (e) { if (e.code !== 'ai_quota_exhausted') throw e; setAiQuota((e.data && e.data.ai_quota) || { paused: true, resets_at: e.data && e.data.resets_at }); closeModal(); render(); toast('AI verification is paused until the daily limit resets at ' + aiResetLabel(aiQuota.resets_at) + '.'); return; }
        if (r.verified) {
          toast('✅ Verified against saved proof photo!');
          if (scan.editing && scan.editing.id === id && r.item) { scan.editing = r.item; scan.draft = { ...scan.draft, verification: r.item.verification }; }
          await refresh();
          if ($('#modal-root')?.innerHTML) detailModal(id); else render();
        } else {
          const detail = (r.mismatches || []).map(m => `${m.field}: claimed "${m.claimed}", image shows "${m.seen}"`).join(' · ');
          const msg = detail || r.summary || 'Could not confirm edited values against the saved proof photo.';
          toast('Not verified — ' + msg);
          openModal('Verification Result', `<div class="note" style="margin-bottom:12px">⚠️ <span><b>Could not verify against saved proof photo</b><br>${esc(r.summary || '')}</span></div>${(r.mismatches || []).length ? `<ul style="margin:0 0 12px 18px;padding:0;line-height:1.5">${r.mismatches.map(m => `<li><b>${esc(m.field)}</b>: claimed <code>${esc(m.claimed)}</code>, image shows <code>${esc(m.seen)}</code></li>`).join('')}</ul>` : ''}<p class="small muted">Fix the mismatched field or use <b>Edit → Re-scan with AI</b> to upload a clearer screenshot.</p><div class="row" style="margin-top:12px"><button class="btn sm primary" type="button" data-action="edit" data-id="${esc(id)}">✎ Edit / Re-scan</button><button class="btn sm ghost" type="button" data-action="close-modal">Close</button></div>`);
        }
      } finally { el.disabled = false; el.textContent = orig; }
    });
  },
  'move': (el, id) => moveModal(id),
  'move-to': (el, id) => { const i = findItem(id); const s = i && moveTargets(i)[Number(el.dataset.index)]; if (s) moveItem(id, { server_name:s.server_name, map:s.map }); },
  'move-new': (el, id) => { const i = findItem(id); const name = $('#mv-name').value.trim(); if (!i || (!name && i.server_mode !== 'single_player')) { toast('Enter a server name'); return; } moveItem(id, { server_name: name, map: $('#mv-map').value }); },
  'item-scope': (el, id) => {
    const i = findItem(id); if (!i) return;
    const sc = el.dataset.scope;
    const pub = i.visibility === 'public';
    if (sc === 'private') {
      patchItem(id, { visibility: pub ? 'public' : 'private', tribe_id: '' }, 'Access: Private' + (pub ? ' · still Public' : ''));
    } else {
      if (i.server_mode === 'single_player') { toast('Single Player items are always Private'); return; }
      const link = linkFor(i.server_mode, i.cluster_name, i.server_name);
      const tid = i.tribe_id && tribeById(i.tribe_id) ? i.tribe_id : link && link.id;
      if (!tid) { toast('You are Solo on ' + i.server_name + '. Add a tribe to it on the Servers tab first.'); return; }
      patchItem(id, { visibility: pub ? 'public' : 'tribe', tribe_id: tid }, 'Access: Tribe' + (pub ? ' · still Public' : ''));
    }
  },
  'item-public': (el, id) => {
    const i = findItem(id); if (!i) return;
    const nextPub = i.visibility !== 'public';
    const nextVis = nextPub ? 'public' : (i.tribe_id ? 'tribe' : 'private');
    patchItem(id, { visibility: nextVis }, nextPub ? 'Public · now in Showcase' : 'Public off · ' + (i.tribe_id ? 'Tribe only' : 'Private only'));
  },
  'item-deceased': (el, id) => {
    const i = findItem(id); if (!i || i.type !== 'dino' || !canEdit(i)) return;
    const nextDead = !i.deceased;
    const inModal = !!$('#modal-root').innerHTML;
    run(async () => {
      await api('/api/items/' + id, { method:'PATCH', body:{ deceased: nextDead } });
      toast(nextDead ? 'Marked deceased · kept in vault' : 'Marked alive');
      await refresh();
      if (inModal) detailModal(id);
    });
  },
  'delete': (el, id) => { if (confirm('Delete this item and its photo?')) run(async () => { await api('/api/items/' + id, { method:'DELETE' }); closeModal(); toast('Deleted'); await refresh(); }); },
  'share': (el, id) => { const i = findItem(id); if (i) copyText(shareText(i), 'Share card text + link copied'); },
  'scope': (el) => { prefs.vaultScope = el.dataset.scope; savePrefs(); render(); },
  'clear-filters': () => { Object.assign(vaultFilters, { bpSort:'', bpMaterial:'', q:'', rarity:'', type:'all', server:'', map:'', mode:'', cluster:'', tier:'', vis:'', hideDeceased:false, origin:'', gear:'' }); render(); },
  'toggle-hide-deceased': () => { vaultFilters.hideDeceased = !vaultFilters.hideDeceased; render(); },
  'camera': () => { implantTarget = null; $('#file-camera').click(); },
  'guided-camera': () => openGuidedCamera(),
  'capture-screen': () => openScreenCrop(),
  'upload': () => { implantTarget = null; $('#file-upload').click(); },
  'upload-ini': () => { implantTarget = null; $('#file-ini').click(); },
  'import-dino-folder': () => pickDinoFolder(),
  'run-scan': () => runScan(),
  'ai-quota-manual': () => { closeModal(); if (route.view === 'scan' && scan.editing) { toast('Edit the stats below and save — manual edits work while AI scanning is paused.'); return; } scan = { ...freshScan(), manual: true, draft: blankDraft('dino'), original: null }; if (location.hash !== '#scan') location.hash = '#scan'; render(); window.scrollTo(0, 0); },
  'retry-server-info': () => { scan.hint = 'server_info'; scan.failed = false; scan.message = ''; runScan(); },
  'start-verify': () => { if (aiPaused()) { toast('Server verification scanning is paused until the daily limit resets at ' + aiResetLabel(aiQuota.resets_at) + '.'); return; } scan = { ...freshScan(), hint:'server_info' }; closeModal(); go('scan'); },
  'verify-server': () => verifyServer(),
  'discord-sync': () => syncDiscord(),
  'remove-verified': (el, id) => removeVerified(id),
  'open-help': (el) => openHelpGuide(el.dataset.tab),
  'manual': (el) => { scan.exportText = ''; scan.exportData = null; scan.manual = true; scan.scanId = null; scan.draft = blankDraft(el.dataset.type); scan.original = null; scan.lowConf = []; scan.warnings = []; scan.message = ''; render(); },
  'draft-type': (el) => {
    const t = el.dataset.type; const d = scan.draft; if (!d || d.type === t) return;
    const keep = { server_name: d.server_name, cluster_name: d.cluster_name, map: d.map, server_mode: d.server_mode, access: d.access, share_ref: d.share_ref, is_public: d.is_public, tribe_id: d.tribe_id, show_server_publicly: d.show_server_publicly, notes: d.notes || '' };
    Object.assign(scan, { draft: { ...blankDraft(t), ...keep }, original: null, scanId: null, manual: true, lowConf: [], warnings: [] }); render();
  },
  'confirm-field': (el) => { scan.confirmed.add(el.dataset.field); render(); },
  'save-draft': () => saveDraft(),
  'dupe-view': (el, id) => dupePreview(id),
  'dupe-update': (el, id) => updateExisting(id),
  'discard-draft': () => clearScanState(),
  'scan-clear': () => clearScanState(),
  'lb-tab': (el) => { prefs.lbTab = el.dataset.tab; savePrefs(); render(); refresh(); },
  'lb-type': (el) => { prefs.lbType = el.dataset.type; prefs.lbSubject = ''; prefs.lbStat = ''; savePrefs(); render(); refresh(); },
  'flag': (el, id) => run(async () => {
    const i = findItem(id); const mine = el.textContent.includes('Flagged');
    let reason = '';
    if (!mine) { reason = prompt('Why are you flagging this entry?', 'Suspicious stats'); if (reason === null || !i) return; }
    await api('/api/flags', { method: mine ? 'DELETE' : 'POST', body:{ item_id:id, reason } });
    toast(mine ? 'Flag removed' : 'Entry flagged for review'); await refresh();
  }),
  'seed': () => run(async () => { const r = await api('/api/seed', { method:'POST', body:{} }); toast(r.added || r.characters_added ? (r.added + ' sample items, ' + (r.characters_added || 0) + ' sample characters added') : r.message); await refresh(); }),
  'unseed': () => run(async () => { const r = await api('/api/seed', { method:'DELETE' }); toast(r.removed + ' sample items, ' + (r.characters_removed || 0) + ' sample characters removed'); await refresh(); }),
  'tribe-transfer': (el) => {
    const sel = $('#tribe-transfer-' + el.dataset.tribe); const uid = sel && sel.value; if (!uid) { toast('Choose a tribe member'); return; }
    const name = sel.options[sel.selectedIndex].textContent.trim();
    if (!confirm('Transfer ownership of this tribe to ' + name + '? They become the Owner, and you become a Member.')) return;
    tribeCall('/api/tribes', 'PATCH', { tribe_id: el.dataset.tribe, transfer_owner_to: uid }, 'Ownership transferred to ' + name);
  },
  'tribe-rename': (el) => { const name = $('#tribe-rename-' + el.dataset.tribe).value.trim(); if (name.length < 2) { toast('Enter a tribe name'); return; } tribeCall('/api/tribes', 'PATCH', { tribe_id: el.dataset.tribe, name }, 'Tribe renamed'); },
  'tribe-open': (el) => { openTribeId = openTribeId === el.dataset.id ? '' : el.dataset.id; render(); },
  'workspace': (el) => { prefs.vaultServer = ''; prefs.vaultScope = 'tribe'; prefs.vaultTribe = el.dataset.tribe; savePrefs(); if (route.view !== 'vault') go('vault'); else render(); },
  'tribe-join': () => {
    const raw = $('#join-code').value.trim();
    const m = /(?:#join=|\/join\/)([A-Za-z0-9]{4,16})/i.exec(raw);
    const code = (m ? m[1] : raw).trim().toUpperCase();
    if (!code) { toast('Enter an invite code'); return; }
    run(async () => { const r = await api('/api/tribes/join', { method:'POST', body:{ code } }); if (r.pending_approval) { toast(REQUEST_SENT_MSG); await refresh(); return; } toast(r.alreadyMember ? 'You are already in this tribe' : 'Joined tribe'); await offerTribeServers(r.joined_id); await refresh(); });
  },
  'new-invite': (el) => {
    const tid = el.dataset.tribe;
    const usesEl = document.getElementById('inv-uses-' + tid);
    const daysEl = document.getElementById('inv-days-' + tid);
    tribeCall('/api/tribes/invite', 'POST', {
      tribe_id: tid,
      max_uses: usesEl ? Number(usesEl.value) : 25,
      expires_days: daysEl ? Number(daysEl.value) : 14,
    }, 'Invite link created — ready to share in Discord');
  },
  'jrq-approve': (el) => tribeCall('/api/tribes/join-requests', 'POST', { request_id: el.dataset.id, decision: 'approve' }, (el.dataset.name || 'Player') + ' joined your tribe'),
  'jrq-deny': (el) => tribeCall('/api/tribes/join-requests', 'POST', { request_id: el.dataset.id, decision: 'deny' }, 'Join request from ' + (el.dataset.name || 'player') + ' denied'),
  'revoke-invite': (el) => tribeCall('/api/tribes/invite', 'DELETE', { code: el.dataset.code, tribe_id: el.dataset.tribe }, 'Invite revoked'),
  'copy-invite': (el) => copyText(el.dataset.link, 'Invite link copied — paste in Discord'),
  'dinv-copy': (el) => copyText(el.dataset.link, 'Invite link copied'),
  'dinv-send': (el) => {
    const tid = el.dataset.tribe, id = el.dataset.id;
    const m = ((dinv.search[tid] || {}).results || []).find(x => x.discord_id === id);
    if (!m) return;
    el.disabled = true;
    run(async () => {
      try {
        const r = await api('/api/tribes/' + encodeURIComponent(tid) + '/invite-member', { method: 'POST', body: {
          discord_id: m.discord_id, username: m.username, display_name: m.display_name, avatar_url: m.avatar_url || '', send_dm: dinv.dm[tid] !== false,
        } });
        const who = m.display_name || m.username;
        if (!r.dm_requested) dinv.feedback[tid] = { kind: 'ok', text: 'Invite saved for ' + who + ' — they will see it on their Servers tab.', link: r.invite_url };
        else if (r.dm_sent) dinv.feedback[tid] = { kind: 'ok', text: 'Invite sent to ' + who + ' — Discord DM delivered with the invite link.', link: r.invite_url };
        else dinv.feedback[tid] = { kind: 'warn', text: (r.dm_note || 'Invite saved in-app — the Discord DM could not be sent') + '.', link: r.invite_url };
        toast(r.dm_requested && !r.dm_sent ? 'Invite saved in-app' : 'Invite sent to ' + who);
      } catch (e) { el.disabled = false; throw e; }
      await refresh();
      const s = dinv.search[tid];
      if (s && s.q.trim().length >= 2) dinvRunSearch(tid);
    });
  },
  'dinv-revoke': (el) => run(async () => {
    await api('/api/tribes/' + encodeURIComponent(el.dataset.tribe) + '/direct-invites/' + encodeURIComponent(el.dataset.id), { method: 'DELETE' });
    const tid = el.dataset.tribe;
    if (dinv.feedback[tid]) dinv.feedback[tid] = null;
    toast('Invite revoked');
    await refresh();
    const s = dinv.search[tid];
    if (s && s.q.trim().length >= 2) dinvRunSearch(tid);
  }),
  'dinv-accept': (el) => run(async () => {
    const r = await api('/api/tribe-invites/' + encodeURIComponent(el.dataset.id) + '/accept', { method: 'POST', body: {} });
    toast(r.alreadyMember ? 'You are already in ' + (r.tribe_name || 'this tribe') : 'Joined ' + (r.tribe_name || 'tribe'));
    await refresh();
    await offerTribeServers(r.joined_id);
  }),
  'dinv-decline': (el) => run(async () => {
    await api('/api/tribe-invites/' + encodeURIComponent(el.dataset.id) + '/decline', { method: 'POST', body: {} });
    toast('Invite declined');
    await refresh();
  }),
  'share-invite': (el) => {
    const link = el.dataset.link, name = el.dataset.tribeName || 'our tribe', env = el.dataset.env || '';
    const text = `Join "${name}"${env ? ` (${env})` : ''} on Ark Manager: ${link}`;
    if (navigator.share) navigator.share({ title: `Join "${name}" on Ark Manager`, text, url: link }).catch(() => {});
    else copyText(text, 'Discord invite message copied');
  },
  'remove-member': (el, id) => { if (confirm('Remove this member from the tribe?')) tribeCall('/api/tribes/members', 'DELETE', { user_id:id, tribe_id: el.dataset.tribe }, 'Member removed'); },
  'leave-tribe': (el) => { if (confirm('Leave this tribe on every server? Items you shared with it become Private. Nothing is deleted.')) { openTribeId = null; tribeCall('/api/tribes/members', 'DELETE', { tribe_id: el.dataset.tribe }, 'You left the tribe'); } },
  'allow-add': () => { const discord_id = $('#allow-id').value.trim(); if (!/^\d{17,20}$/.test(discord_id)) { toast('A Discord User ID is 17–20 digits'); return; } approveBetaUser(discord_id, $('#allow-note').value.trim()); },
  'allow-remove': (el, id) => { if (confirm('Remove this person from the allowlist?')) adminCall('DELETE', { discord_id:id }, 'Removed'); },
  'allow-approve': (el, id) => approveBetaUser(id, el.dataset.name || ''),
  'copy-approval-msg': () => copyText(APPROVAL_INVITE_MSG, 'Approval message copied'),
  'discord-banner-dismiss': () => { try { localStorage.setItem(DISCORD_BANNER_KEY, '1'); } catch {} const el = document.getElementById('discord-banner'); if (el) { el.hidden = true; el.innerHTML = ''; delete el.dataset.filled; } },
  'allow-deny': (el, id) => { if (confirm('Deny this access request?')) adminCall('PATCH', { action: 'deny', discord_id: id }, 'Request denied'); },
  'notify-save': () => run(async () => {
    const url = ($('#notify-url') && $('#notify-url').value.trim()) || '';
    const key = ($('#notify-key') && $('#notify-key').value.trim()) || '';
    const body = { action: 'save_notify', notify_on_access: !!($('#notify-access') && $('#notify-access').checked), notify_on_feedback: !!($('#notify-feedback') && $('#notify-feedback').checked) };
    if (url) body.webhook_url = url;
    if (key) body.webhook_key = key;
    data.admin = await api('/api/admin/allowlist', { method: 'PATCH', body });
    toast('Alert settings saved'); render();
  }),
  'notify-test': () => run(async () => {
    const r = await api('/api/admin/allowlist', { method: 'PATCH', body: { action: 'test_notify' } });
    data.admin = r;
    const tr = r.test_result || {};
    toast(tr.ok ? '✓ Test alert sent!' : ('Alert failed: ' + (tr.error || tr.reason || 'check URL/key')));
    render();
  }),
  'open-feedback': () => feedbackModal(),
  'submit-feedback': () => run(async () => {
    const kind = ($('#fb-kind') && $('#fb-kind').value) || 'suggestion';
    const title = ($('#fb-title') && $('#fb-title').value.trim()) || '';
    const details = ($('#fb-details') && $('#fb-details').value.trim()) || '';
    if (title.length < 3) { toast('Please enter a short title'); return; }
    if (details.length < 5) { toast('Please include a few details'); return; }
    const r = await api('/api/feedback', { method: 'POST', body: { kind, title, details, page_tab: route.view || 'vault', environment: (prefs.activeServer && prefs.activeServer.server_mode) || '', app_version: APP_VERSION } });
    if (r && r.feedback) data.feedback = [r.feedback, ...(data.feedback || [])];
    frBoard.draft = { kind: 'suggestion', title: '', details: '' };
    if (kind === 'suggestion' && frModalOpen()) {
      // Show the new request live on the Open board (it starts at +1 from the submitter).
      frBoard.view = 'board'; frBoard.tab = 'open';
      frBoard.notice = 'Thanks — your feature request is on the board with your +1 vote!';
      frRender(); await frLoad('open');
    } else if (kind === 'bug' && frModalOpen()) {
      frBoard.view = 'submit';
      frBoard.notice = '✓ Thanks — your bug report was sent privately to the Ark Manager team.';
      frRender();
    } else {
      closeModal(); toast('Thanks — feedback sent!');
    }
    if (route.view === 'account') render();
  }),
  'fr-view': (el) => {
    frSaveDraft();
    if (el.dataset.kind) frBoard.draft.kind = el.dataset.kind;
    frBoard.view = el.dataset.view === 'submit' ? 'submit' : 'board';
    frBoard.notice = '';
    frRender();
    if (frBoard.view === 'submit') { const t = $('#fb-title'); if (t) t.focus(); }
    else if (!frBoard.items[frBoard.tab]) frLoad(frBoard.tab);
  },
  'fr-tab': (el) => {
    frBoard.tab = el.dataset.tab === 'shipped' ? 'shipped' : 'open';
    frBoard.notice = '';
    frRender();
    frLoad(frBoard.tab);
  },
  'fr-vote': (el, id) => {
    const f = frFind(id); if (!f || frBoard.busy.has(id)) return;
    const want = Number(el.dataset.vote);
    frBoard.busy.add(id);
    run(async () => {
      try {
        const r = await api('/api/feedback/' + encodeURIComponent(id) + '/vote', { method: 'POST', body: { vote: want } });
        Object.assign(f, { upvotes: r.upvotes, downvotes: r.downvotes, score: r.score, my_vote: r.my_vote });
        if (frBoard.items.open) frSort(frBoard.items.open);
      } catch (e) {
        frBoard.busy.delete(id);
        if (frModalOpen()) { frBoard.notice = ''; frRender(); }
        frLoad(frBoard.tab);
        throw e;
      }
      frBoard.busy.delete(id);
      if (frModalOpen() && frBoard.view === 'board') frRender();
    });
  },
  'fb-filter': (el) => { data.feedbackFilter = el.dataset.filterVal || 'all'; render(); },
  'fb-delete': (el, id) => { if (confirm('Delete this feedback item?')) run(async () => { await api('/api/feedback', { method: 'DELETE', body: { id } }); data.feedback = (data.feedback || []).filter(x => x.id !== id); toast('Deleted'); render(); }); },
  'new-character-implant': () => { implantTarget = 'scan'; scan.hint = 'implant'; $('#file-upload').click(); },
  'implant-boss': (el) => { const d = scan.draft; if (!d) return; d.bosses = { ...(d.bosses || {}) }; if (el.dataset.diff === 'none') delete d.bosses[el.dataset.boss]; else d.bosses[el.dataset.boss] = el.dataset.diff; render(); },
  'implant-save': () => run(async () => {
    const d = scan.draft; if (!d || !String(d.name).trim()) { toast('Survivor name is required'); return; }
    let img = null;
    if (scan.image) img = (await api('/api/images', { method: 'POST', body: { dataUrl: scan.image } })).id;
    const tek = [...new Set([...(d.tekgrams || []), ...unlockedTekgramsForBosses(d.bosses)])];
    const targetId = d.update_char_id || '';
    const r = targetId
      ? await api('/api/characters/' + targetId, { method: 'PATCH', body: { ...charBody({ ...d, tekgrams: tek, implant_image_id: img || undefined }) } })
      : await api('/api/characters', { method: 'POST', body: { ...charBody({ ...d, tekgrams: tek, implant_image_id: img }) } });
    scan = freshScan(); toast((targetId ? 'Updated ' : 'Saved ') + r.character.name + ' · Max cap ' + r.character.max_level_cap); go('characters');
    watchAfterScanChange();
  }),
  'implant-edit': () => { const d = scan.draft; if (!d) return; const target = d.update_char_id || null; charEdit = { ...blankCharacter(), ...clone(d), id: target, scanImage: scan.image, lowConf: scan.lowConf, warnings: scan.warnings, message: scan.message, scanning: false }; scan = freshScan(); go('characters/' + (target || 'new')); },
  'char-env': (el) => { charFilters.env = el.dataset.env; render(); },
  'char-platform': (el) => { charFilters.platform = el.value; render(); },
  'char-edit': (el, id) => { charEdit = null; go('characters/' + id); },
  'char-view': (el, id) => go('characters/' + id),
  'char-boss': (el) => { if (!charEdit) return; charEdit.bosses = { ...(charEdit.bosses || {}) }; if (el.dataset.diff === 'none') delete charEdit.bosses[el.dataset.boss]; else charEdit.bosses[el.dataset.boss] = el.dataset.diff;
    const row = el.parentElement; row.querySelectorAll('button').forEach(b => { b.className = b === el ? 'on d-' + el.dataset.diff : ''; }); refreshCap(); },
  'char-chibi': (el) => { if (!charEdit) return; charEdit.chibi_bonus = Math.max(0, Math.min(prog().chibi_max, (Number(charEdit.chibi_bonus) || 0) + Number(el.dataset.delta))); const v = $('#chibi-value'); if (v) v.textContent = charEdit.chibi_bonus; refreshCap(); },
  'char-sync-tek': () => { if (!charEdit) return; const rank = prog().diff_rank || { none:0, gamma:1, beta:2, alpha:3 }; const bs = charEdit.bosses || {};
    const add = prog().tekgrams.filter(t => t.unlocked_by.some(r => { const [id, md] = Array.isArray(r) ? r : [r, 'gamma']; return (rank[bs[id]] || 0) >= (rank[md] || 1); })).map(t => t.id);
    charEdit.tekgrams = [...new Set([...(charEdit.tekgrams || []), ...add])]; render(); toast(add.length + ' Tekgrams synced from beaten bosses'); },
  'char-save': () => saveCharacter(),
  'char-delete': (el, id) => { if (confirm('Delete this character?')) run(async () => { await api('/api/characters/' + id, { method: 'DELETE' }); charEdit = null; toast('Character deleted'); go('characters'); }); },
  'char-move': (el, id) => charMoveModal(id),
  'char-move-to': (el, id) => moveChar(id, el.dataset.server, el.dataset.map),
  'char-move-new': (el, id) => { const name = $('#cmv-name').value.trim(); moveChar(id, name, $('#cmv-map').value); },
  'char-implant-camera': () => { implantTarget = 'editor'; $('#file-camera').click(); },
  'char-implant-upload': () => { implantTarget = 'editor'; $('#file-upload').click(); },
  'char-implant-rescan-current': () => rescanCurrentImplant(),
  'install': () => installApp(),
  'open-whats-new': () => openWhatsNew(),
  'check-update': () => checkForUpdate(true),
  'add-fav-server': () => openAddFavoriteModal('account'),
  'save-fav-server': () => run(async () => {
    const mode = ($('#fav-mode') && $('#fav-mode').value) || 'official_pve';
    const cluster = isUnofficial(mode) && $('#fav-cluster') ? $('#fav-cluster').value.trim() : '';
    const name = ($('#fav-name') && $('#fav-name').value.trim()) || (mode === 'single_player' ? 'Single Player' : '');
    const map = ($('#fav-map') && $('#fav-map').value) || 'The Island';
    if (!name) { toast('Enter a server name'); return; }
    const r = await api('/api/servers', { method: 'POST', body: { server_mode: mode, cluster_name: cluster, server_name: name, map, is_favorite: true } });
    if (r && Array.isArray(r.servers)) data.userServers = r.servers;
    const ctx = favModalCtx && favModalCtx.ctx;
    if (ctx === 'active') {
      prefs.activeServer = { server_mode: mode, cluster_name: cluster, server_name: name, map };
      savePrefs();
      if (scan.draft && !scan.editing) { Object.assign(scan.draft, prefs.activeServer); syncDraftSharing(scan.draft); }
    } else if (ctx === 'draft' && scan.draft) {
      scan.draft.server_mode = mode; scan.draft.cluster_name = cluster; scan.draft.server_name = name; scan.draft.map = map;
    } else if (ctx === 'char' && charEdit) {
      charEdit.environment = mode; charEdit.cluster_name = cluster; charEdit.server_name = name; charEdit.map = map;
    } else if (ctx === 'implant' && scan.draft) {
      scan.draft.environment = mode; scan.draft.cluster_name = cluster; scan.draft.server_name = name; scan.draft.map = map;
    }
    favModalCtx = null;
    closeModal();
    toast('⭐ Saved ' + name + ' to your favorites');
    render();
  }),
  'server-add': () => openAddFavoriteModal('servers', null),
  'server-fav': (el) => run(async () => {
    const s = serverByRef(el.dataset.ref); if (!s) return;
    const r = await api('/api/servers', { method:'POST', body:{ server_mode: s.server_mode, cluster_name: s.cluster_name, server_name: s.server_name, map: s.map, is_favorite: !s.is_favorite } });
    if (r && Array.isArray(r.servers)) data.userServers = r.servers;
    toast(!s.is_favorite ? '⭐ Added to favorites' : 'Removed from favorites'); render();
  }),
  'server-remove': (el, id) => run(async () => { const r = await api('/api/servers?id=' + encodeURIComponent(id), { method:'DELETE' }); if (r && Array.isArray(r.servers)) data.userServers = r.servers; toast('Server removed'); render(); }),
  'server-vault': (el) => { prefs.vaultServer = el.dataset.ref; prefs.vaultScope = 'solo'; savePrefs(); go('vault'); },
  'st-create': (el) => { const s = serverByRef(el.dataset.ref); if (s) createTribeModal(s); },
  'st-attach': (el) => { const s = serverByRef(el.dataset.ref); if (s) attachTribeModal(s); },
  'st-join': (el) => { const s = serverByRef(el.dataset.ref); if (s) joinTribeModal(s); },
  'st-switch': (el) => { const s = serverByRef(el.dataset.ref); if (s && s.tribe) switchTribeModal(s); },
  'st-create-save': (el) => { const s = serverByRef(el.dataset.ref); const name = $('#st-name').value.trim(); if (name.length < 2) { toast('Enter a tribe name'); return; } if (s) serverTribe(s, { action:'create', name }, 'Tribe created'); },
  'st-attach-save': (el) => { const s = serverByRef(el.dataset.ref); const t = tribeById($('#st-tribe').value); if (s && t) serverTribe(s, { action:'attach', tribe_id: t.id }, t.name + ' is now your tribe on ' + s.server_name); },
  'st-join-save': (el) => { const s = serverByRef(el.dataset.ref); const code = $('#st-code').value.trim(); if (!code) { toast('Enter an invite code'); return; } if (s) serverTribe(s, { action:'join', code }, 'Joined on ' + s.server_name); },
  'st-leave': (el) => { const s = serverByRef(el.dataset.ref); if (s && s.tribe) serverTribe(s, { action:'leave' }, 'You are Solo on ' + s.server_name); },
  'tribe-add-server': (el, id) => { const t = tribeById(id); if (t) tribeServerModal(t); },
  'tribe-use-on': (el, id) => { const s = serverByRef(el.dataset.ref); const t = tribeById(id); if (s && t) serverTribe(s, { action:'attach', tribe_id: id }, t.name + ' is now your tribe on ' + s.server_name); },
  'tribe-manage': (el, id) => { openTribeId = id; render(); const card = document.getElementById('tribe-' + id); if (card) card.scrollIntoView({ block:'start' }); },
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
  if (t.dataset && t.dataset.dinvSearch !== undefined) {
    const tid = t.dataset.dinvSearch;
    dinv.search[tid] = { ...(dinv.search[tid] || {}), q: t.value };
    clearTimeout(dinvTimers[tid]);
    dinvTimers[tid] = setTimeout(() => dinvRunSearch(tid), 280);
    return;
  }
  if (t.dataset.char && charEdit && t.tagName !== 'SELECT') { charEdit[t.dataset.char] = t.value; if (t.dataset.char === 'level') refreshCap(); return; }
  if (t.dataset.implant && scan.draft && t.tagName !== 'SELECT') { scan.draft[t.dataset.implant] = t.value; if (t.dataset.implant === 'level') refreshCap(); return; }
  if (t.dataset.filter && t.tagName === 'INPUT') {
    const f = filtersFor(t.dataset.scopeFilter);
    f[t.dataset.filter] = t.value; const pos = t.selectionStart; render();
    const again = $(`[data-filter="${t.dataset.filter}"][data-scope-filter="${t.dataset.scopeFilter}"]`); if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch {} }
    return;
  }
  if (t.dataset.draft && scan.draft && ((t.tagName === 'INPUT' && t.type !== 'checkbox') || t.tagName === 'TEXTAREA')) { setDraftField(t.dataset.draft, t.value); updateDupes(); }
  if (scan.draft && (t.dataset.matName !== undefined || t.dataset.matQty !== undefined)) {
    const rows = draftMatRows(scan.draft);
    const n = Number(t.dataset.matName ?? t.dataset.matQty);
    if (rows[n]) { if (t.dataset.matName !== undefined) rows[n].material = t.value; else rows[n].amount = t.value; }
    refreshMatTotal();
  }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.tribeShowcaseDefault !== undefined) {
    const on = t.checked;
    run(async () => {
      try { await api('/api/tribes', { method: 'PATCH', body: { tribe_id: t.dataset.tribeShowcaseDefault, hide_tribe_on_showcase: on } }); toast(on ? 'Tribe name hidden on public Showcase by default' : 'Tribe name shown on public Showcase by default'); }
      finally { data.loaded.delete('showcase'); await refresh(); }
    });
    return;
  }
  if (t.dataset && t.dataset.tribeShowcaseOverride !== undefined) {
    const v = t.value;
    run(async () => {
      try { await api('/api/tribes', { method: 'PATCH', body: { tribe_id: t.dataset.tribeShowcaseOverride, showcase_tribe_override: v } }); toast(v === 'hide' ? 'Tribe name hidden on your public Showcase items' : v === 'show' ? 'Tribe name shown on your public Showcase items' : 'Your Showcase items follow the tribe default'); }
      finally { data.loaded.delete('showcase'); await refresh(); }
    });
    return;
  }
  if (t.dataset && t.dataset.inviteApproval !== undefined) {
    const on = t.checked;
    run(async () => {
      try { await api('/api/tribes', { method: 'PATCH', body: { tribe_id: t.dataset.inviteApproval, require_invite_approval: on } }); toast(on ? 'Invite links now require your approval' : 'Invite links now auto-join'); }
      finally { await refresh(); }
    });
    return;
  }
  if (t.dataset && t.dataset.dinvDm !== undefined) { dinv.dm[t.dataset.dinvDm] = t.checked; return; }
  if (t.dataset && t.dataset.watchOpt) {
    if (t.dataset.watchOpt === 'arkOnly') {
      const f = watch.folders.find(x => x.id === t.dataset.folderId) || watch.folders[0];
      if (f) { f.arkOnly = t.checked; saveFolderMeta(); }
      return;
    }
    if (t.dataset.watchOpt === 'autoScan') { watch.autoScan = t.checked; setWatchPref(WATCH_AUTOSCAN_KEY, t.checked); }
    if (t.dataset.watchOpt === 'autoCrop') { setWatchPref(WATCH_AUTOCROP_KEY, t.checked); }
    refreshWatchUi();
    if (watch.autoScan) maybeAutoScanQueue();
    return;
  }
  if (t.dataset.vaultServer !== undefined) { prefs.vaultServer = t.value; savePrefs(); render(); return; }
  if (t.dataset.bpSort !== undefined) { vaultFilters.bpSort = t.value; render(); return; }
  if (t.dataset.bpMaterial !== undefined) { vaultFilters.bpMaterial = t.value; render(); return; }
  if (t.dataset.filter && t.tagName === 'SELECT') { const f = filtersFor(t.dataset.scopeFilter); f[t.dataset.filter] = t.value; if (t.dataset.filter === 'mode') f.cluster = ''; render(); return; }
  if (t.id === 'fav-mode') {
    const m = t.value;
    const cw = $('#fav-cluster-wrap'); if (cw) cw.style.display = isUnofficial(m) ? '' : 'none';
    const inp = $('#fav-name');
    if (inp) {
      inp.setAttribute('list', serverListId('server-list-fav', m));
      inp.placeholder = m === 'single_player' ? 'Single Player' : isOfficial(m) ? 'e.g. NA-PVE-TheIsland5042' : 'Type server name…';
    }
    return;
  }
  if (t.id === 'fav-name') {
    const m = $('#fav-mode') ? $('#fav-mode').value : '';
    if (isOfficial(m)) { const hit = officialServerFor(t.value); if (hit && $('#fav-map')) $('#fav-map').value = hit.m; }
    return;
  }
  if (t.value === '__add_fav__' && t.dataset.serverCtx) {
    const ctx = t.dataset.serverCtx;
    const preset = ctx === 'draft' && scan.draft ? { server_mode: scan.draft.server_mode, cluster_name: scan.draft.cluster_name, map: scan.draft.map }
      : ctx === 'char' && charEdit ? { server_mode: charEdit.environment, cluster_name: charEdit.cluster_name, map: charEdit.map }
      : ctx === 'implant' && scan.draft ? { server_mode: scan.draft.environment || prefs.activeServer.server_mode, cluster_name: scan.draft.cluster_name, map: scan.draft.map }
      : { server_mode: prefs.activeServer.server_mode, cluster_name: prefs.activeServer.cluster_name, map: prefs.activeServer.map };
    render();
    openAddFavoriteModal(ctx, preset);
    return;
  }
  if (t.dataset.active) {
    const a = prefs.activeServer; applyLocationChange(a, t.dataset.active, t.value.trim());
    savePrefs();
    if (scan.draft && !scan.editing) { Object.assign(scan.draft, a); syncDraftSharing(scan.draft); }
    render(); return;
  }
  if (t.dataset.lb) { prefs[t.dataset.lb] = t.value; savePrefs(); refresh(); return; }
  if (t.dataset.pref) {
    const val = t.type === 'checkbox' ? t.checked : t.value;
    prefs[t.dataset.pref] = val; savePrefs();
    if (t.dataset.pref === 'hideShowcaseOwner') {
      run(async () => {
        await api('/api/auth/me', { method: 'PATCH', body: { hide_showcase_owner: !!val } });
        toast(val ? 'Your @handle is hidden on public Showcase cards' : 'Your @handle is shown on public Showcase cards');
        data.loaded.delete('showcase');
      });
      return;
    }
    if (t.dataset.pref === 'defaultPublic') {
      run(async () => {
        await api('/api/auth/me', { method: 'PATCH', body: { default_public: !!val } });
        toast(val ? 'New items will default to Public (synced)' : 'New items will default to not Public (synced)');
      });
    } else toast('Preference saved');
    return;
  }
  if (t.dataset.scanHint !== undefined) { scan.hint = t.value; return; }
  if (t.dataset.charNote && charEdit) { charEdit.explorer_notes = { ...(charEdit.explorer_notes || {}) }; if (t.checked) charEdit.explorer_notes[t.dataset.charNote] = true; else delete charEdit.explorer_notes[t.dataset.charNote]; refreshCap(); return; }
  if (t.dataset.charTek && charEdit) { const set = new Set(charEdit.tekgrams || []); if (t.checked) set.add(t.dataset.charTek); else set.delete(t.dataset.charTek); charEdit.tekgrams = [...set]; return; }
  if (t.id === 'mv-name' && isOfficial(t.dataset.mvMode)) { const hit = officialServerFor(t.value); if (hit && $('#mv-map')) $('#mv-map').value = hit.m; return; }
  if (t.id === 'cmv-name' && isOfficial(t.dataset.cmvMode)) { const hit = officialServerFor(t.value); if (hit && $('#cmv-map')) $('#cmv-map').value = hit.m; return; }
  if (t.dataset.char && charEdit) {
    charEdit[t.dataset.char] = t.value;
    if (t.dataset.char === 'server_name') { const l = linkFor(charEdit.environment, charEdit.cluster_name, t.value); charEdit.tribe_id = l ? l.id : ''; const k = trackedServersFor(charEdit.environment, charEdit.cluster_name).find(s => s.server_name.toLowerCase() === t.value.toLowerCase()); if (k && k.map) { charEdit.map = k.map; render(); return; } if (autoFillOfficialMap(charEdit, t.value, 'environment')) { render(); return; } }
    if (t.dataset.char === 'environment') { if (!isUnofficial(t.value)) charEdit.cluster_name = ''; charEdit.tribe_id = ''; }
    if (t.dataset.char === 'server_name') render();
    if (['environment','cluster_name','role','map','tribe_id'].includes(t.dataset.char)) render();
    return;
  }
  if (t.dataset.implant && scan.draft) { scan.draft[t.dataset.implant] = t.value; if (t.dataset.implant === 'server_name') { const env = scan.draft.environment || prefs.activeServer.server_mode; const l = linkFor(env, scan.draft.cluster_name, t.value); scan.draft.tribe_id = l ? l.id : ''; setTimeout(render, 0); const k = trackedServersFor(env, scan.draft.cluster_name).find(s => s.server_name.toLowerCase() === t.value.toLowerCase()); if (k && k.map) { scan.draft.map = k.map; render(); return; } if (autoFillOfficialMap(scan.draft, t.value, 'environment')) { render(); return; } } if (t.dataset.implant === 'environment') { scan.draft.tribe_id = ''; render(); }
    if (t.dataset.implant === 'update_char_id') { const tgt = t.value && findChar(t.value); scan.draft.platform = tgt ? (tgt.platform || '') : ''; render(); }
    return; }
  if (t.dataset.charPlatformFilter !== undefined) { charFilters.platform = t.value; render(); return; }
  if (t.dataset.showServer) { patchItem(t.dataset.showServer, { show_server_publicly: t.checked }, t.checked ? 'Server name will show publicly' : 'Server name hidden publicly'); return; }
  if (t.dataset.memberRole) { tribeCall('/api/tribes/members', 'PATCH', { user_id: t.dataset.memberRole, tribe_id: t.dataset.tribe, role: t.value }, 'Role updated'); return; }
  if (t.dataset.fbStatus) { run(async () => { const r = await api('/api/feedback', { method: 'PATCH', body: { id: t.dataset.fbStatus, status: t.value } }); data.feedback = (data.feedback || []).map(x => x.id === t.dataset.fbStatus ? r.feedback : x); toast('Status updated'); render(); }); return; }
  if (t.dataset.openSignup !== undefined) {
    if (t.checked && !confirm('Open Ark Manager to ANY Discord user?')) { t.checked = false; return; }
    adminCall('PATCH', { open_signup: t.checked }, t.checked ? 'Sign-ups are open' : 'Back to private beta'); return;
  }
  if (t.dataset.draft && scan.draft) {
    if (['server_mode','server_name'].includes(t.dataset.draft)) applyLocationChange(scan.draft, t.dataset.draft, t.value);
    else setDraftField(t.dataset.draft, t.type === 'checkbox' ? t.checked : t.value);
    if (t.dataset.draft === 'category') { const s = {}; BP_STATS_BY_CAT[t.value].forEach(k => s[k] = (scan.draft.stats || {})[k] ?? ''); scan.draft.stats = s; }
    if (t.dataset.draft === 'chibi_name') { const c = chibiByName(t.value); if (c) { scan.draft.chibi_name = c.name; const r = CHIBI_RARITIES.find(x => rarityKey(x) === c.rarity); if (r && scan.manual) scan.draft.rarity = r; t.value = c.name; const sel = $('[data-draft="rarity"]'); if (sel) sel.value = scan.draft.rarity; } }
    if (t.tagName === 'SELECT' || t.type === 'checkbox') { render(); return; }
    // Re-render on the next tick so a click on Save right after typing is not swallowed.
    updateDupes();
    setTimeout(() => { if (route.view === 'scan' && !(document.activeElement && document.activeElement.dataset.draft)) render(); else updateSaveLabel(); }, 150);
  }
});
function updateSaveLabel() { const el = $('#will-save'); if (el && scan.draft) el.textContent = 'Will save as: ' + saveLabel(); }

['file-camera','file-upload','file-ini'].forEach(id => $('#' + id).addEventListener('change', (e) => {
  const picked = [...(e.target.files || [])];
  const f = picked[0]; e.target.value = '';
  if (implantTarget) { const target = implantTarget; implantTarget = null; handleImplantFile(f, target); return; }
  // One .ini behaves as before; two or more run the shared DinoID dedupe + queue flow.
  if (id === 'file-ini' && picked.length > 1) { importDinoIniFiles(picked); return; }
  handleFile(f);
}));
$('#file-dino-folder').addEventListener('change', (e) => {
  const picked = [...(e.target.files || [])]; e.target.value = '';
  importDinoIniFiles(picked, { folder: true });
});
document.addEventListener('dragover', (e) => { const dz = e.target.closest && e.target.closest('#dropzone'); if (dz) { e.preventDefault(); dz.classList.add('over'); } });
document.addEventListener('dragleave', (e) => { const dz = e.target.closest && e.target.closest('#dropzone'); if (dz) dz.classList.remove('over'); });
document.addEventListener('drop', (e) => { const dz = e.target.closest && e.target.closest('#dropzone'); if (dz) { e.preventDefault(); dz.classList.remove('over');
  const dropped = [...((e.dataTransfer && e.dataTransfer.files) || [])];
  const inis = dropped.filter(f => DINO_EXPORT_NAME_RE.test(f.name || ''));
  if (inis.length > 1) { importDinoIniFiles(inis); return; }
  handleFile(dropped[0]); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (lightboxIsOpen()) closeLightbox(); else closeModal(); } });
document.addEventListener('paste', (e) => {
  if (!authUser || route.view !== 'scan' || scan.draft || $('#modal-root').innerHTML) return;
  const item = [...((e.clipboardData && e.clipboardData.items) || [])].find(i => i.type.startsWith('image/'));
  if (!item) return;
  e.preventDefault(); handleFile(item.getAsFile());
});
window.addEventListener('hashchange', () => {
  stopGuidedCamera();
  const joining = captureJoin();
  if (!authUser) return;
  closeModal(); parseHash(); render(); window.scrollTo(0, 0);
  if (route.view === 'scan') watchAfterScanChange(); // exports queued while on another tab open now
  consumeSharedFiles();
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
let swReg = null;
let updatePending = false;
if (location.search.includes('_v=')) {
  try {
    const u = new URL(location.href); u.searchParams.delete('_v');
    history.replaceState(null, '', u.pathname + u.search + u.hash);
  } catch {}
}
async function hardReload(nextVer) {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
    if (swReg) await swReg.update().catch(() => {});
  } catch {}
  const u = new URL(location.href);
  u.searchParams.set('_v', nextVer || String(Date.now()));
  location.replace(u.toString());
}
function showUpdateBanner(nextVer) {
  if (document.getElementById('update-banner')) return;
  const bar = document.createElement('div');
  bar.id = 'update-banner';
  bar.className = 'sync-status';
  bar.style.cssText = 'background:#0c2d3e;border-bottom:1px solid #22d3ee;color:#e0f2fe;display:flex;align-items:center;justify-content:center;gap:10px;padding:8px 12px';
  bar.innerHTML = '<span>✨ New Ark Manager update ready (' + esc(nextVer) + ')</span><button type="button" class="btn sm primary" id="apply-update-btn">Refresh now</button><button type="button" class="btn sm ghost" id="whats-new-banner-btn" data-action="open-whats-new">What\'s New</button>';
  const anchor = document.getElementById('sync-status');
  if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(bar, anchor);
  else document.body.prepend(bar);
  const btn = document.getElementById('apply-update-btn');
  if (btn) btn.addEventListener('click', () => hardReload(nextVer));
}
async function checkForUpdate(manual) {
  if (updatePending && !manual) return;
  try {
    if (swReg) swReg.update().catch(() => {});
    const res = await fetch('/version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return;
    const info = await res.json();
    if (info && info.version && info.version !== APP_VERSION) {
      updatePending = true;
      const busy = !!(scan && scan.draft) || !!charEdit || !!($('#modal-root') && $('#modal-root').innerHTML);
      if (!busy) { await hardReload(info.version); return; }
      showUpdateBanner(info.version);
    } else if (manual) {
      toast('You are on the latest version (' + APP_VERSION + ')');
    }
  } catch {}
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
    .then((reg) => { swReg = reg; })
    .catch((e) => console.warn('service worker', e));
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkForUpdate(false); if (authUser) refreshAiQuota(); recheckDiscordMembership(); } });
window.addEventListener('focus', () => { checkForUpdate(false); recheckDiscordMembership(); });

/* ---------------- Join Discord top-bar button (v20261225-19) ---------------- */
// Shown unless the signed-in user is confirmed to be in the Ark Manager Discord (in_discord_guild === true).
let discordMembership = null;
let discordJoinClickedAt = 0;
let discordRecheckAt = 0;
function setDiscordMembership(v) {
  discordMembership = v === true ? true : v === false ? false : null;
  const b = document.getElementById('discord-join-btn');
  if (b) b.hidden = discordMembership === true;  renderDiscordBanner();
}
/* ---- v20261225-29: dismissible Join Discord banner for approved users not in the Discord server ---- */
const DISCORD_BANNER_KEY = 'am_discord_banner_dismissed';
function discordBannerDismissed() { try { return localStorage.getItem(DISCORD_BANNER_KEY) === '1'; } catch { return false; } }
function renderDiscordBanner() {
  const el = document.getElementById('discord-banner');
  if (!el) return;
  const show = !!authUser && discordMembership === false && !discordBannerDismissed();
  el.hidden = !show;
  if (!show) { el.innerHTML = ''; return; }
  if (el.dataset.filled === '1') return;
  el.dataset.filled = '1';
  el.innerHTML = `<span class="discord-banner-text">💬 <b>Join the Ark Manager Discord</b> for beta updates, tribe invites and support. You'll get the <b>Beta Tester</b> role automatically.</span>` +
    `<a class="btn sm discord" href="${DISCORD_INVITE_URL}" target="_blank" rel="noopener noreferrer" data-discord-banner-join>Join Discord &nearr;</a>` +
    `<button class="discord-banner-x" type="button" data-action="discord-banner-dismiss" aria-label="Dismiss" title="Dismiss">&times;</button>`;
}
async function recheckDiscordMembership() {
  // Only after the user clicked Join Discord, and at most once every 15 seconds.
  if (!authUser || !discordJoinClickedAt || discordMembership === true) return;
  if (Date.now() - discordRecheckAt < 15000) return;
  discordRecheckAt = Date.now();
  // refresh=1 skips the server-side membership cache, so someone who just joined Discord is detected (and gets the Beta Tester role) right away.
  const me = await fetchMe(true);
  if (me && me.authenticated && me.user && authUser && String(me.user.id) === String(authUser.id)) setDiscordMembership(me.in_discord_guild);
}
document.getElementById('discord-join-btn')?.addEventListener('click', () => { discordJoinClickedAt = Date.now(); discordRecheckAt = 0; });
setInterval(() => { if (!document.hidden) checkForUpdate(false); }, 180000);
updateInstallButtons();


/* ---------------- tribes: helpers shared by vault, scan and characters ---------------- */
const tribeFitsLoc = (t, mode, cluster) => t.environment === mode && (!isUnofficial(mode) || clusterKey(t.cluster_name) === clusterKey(cluster));
const fittingTribes = (mode, cluster) => myTribes().filter(t => tribeFitsLoc(t, mode, cluster));
const tribeLabel = (t) => t.name + ' · ' + MODES[t.environment] + (t.cluster_name ? ' · ' + t.cluster_name : '');
const tribePill = (name) => name ? '<span class="pill tribe-pill">🛡️ ' + esc(name) + '</span>' : '';
const charTribePills = (c) => (c.tribes || []).map(t => tribePill(t.name)).join('');

// Item confirm card: which tribe "Tribe" access means on the chosen server.
function tribeSelectHtml(d) {
  const t = shareTribeFor(d);
  return t ? '<div class="small muted full share-with">Shared with <b>🛡️ ' + esc(t.name) + '</b>, your tribe on this server.</div>'
    : '<div class="small muted full share-with">You are Solo on this server, so this saves as Private. Add a tribe to it on the <a href="#servers">Servers</a> tab.</div>';
}


/* ---------------- Discord member search + direct tribe invites (v20261225-18) ---------------- */
const dinv = { search: {}, dm: {}, feedback: {}, pending: {}, mine: [] };
const dinvTimers = {};
const dinvAvatar = (url, name) => url ? '<img class="avatar" src="' + esc(url) + '" alt="" referrerpolicy="no-referrer">' : '<span class="avatar">' + esc(String(name || '?').charAt(0).toUpperCase()) + '</span>';
const dinvServerText = (inv) => inv.server && inv.server.server_name ? ' · 🖥️ ' + esc(inv.server.server_name) : '';
function dinvResultsHtml(tid) {
  const s = dinv.search[tid];
  if (!s) return '';
  if (s.loading) return '<div class="small muted dinv-note">Searching…</div>';
  if (s.error) return '<div class="small dinv-note dinv-error">' + esc(s.error) + '</div>';
  if (s.q.length < 2) return s.q.length ? '<div class="small muted dinv-note">Type at least 2 characters.</div>' : '';
  if (!s.results.length) return '<div class="small muted dinv-note">No Discord members match “' + esc(s.q) + '”.</div>';
  return '<div class="members dinv-results">' + s.results.map(m => {
    const action = m.already_in_tribe ? '<span class="pill neutral">In tribe</span>'
      : m.pending_invite ? '<span class="pill dinv-pill-pending">Invited</span>'
      : '<button class="btn sm primary" type="button" data-action="dinv-send" data-tribe="' + esc(tid) + '" data-id="' + esc(m.discord_id) + '">Invite</button>';
    return '<div class="member dinv-member">' + dinvAvatar(m.avatar_url, m.display_name) +
      '<div class="dinv-who"><b>' + esc(m.display_name) + '</b> <span class="muted small">@' + esc(m.username) + '</span>' + (m.has_account ? '' : ' <span class="pill neutral small" title="Has not signed in to Ark Manager yet">New</span>') + '</div>' +
      '<span class="spacer"></span>' + action + '</div>';
  }).join('') + '</div>';
}
function dinvFeedbackHtml(tid) {
  const f = dinv.feedback[tid];
  if (!f) return '';
  return '<div class="dinv-feedback ' + (f.kind === 'warn' ? 'warn' : 'ok') + '" role="status"><span>' + esc(f.text) + '</span>' +
    (f.link ? '<button class="btn sm" type="button" data-action="dinv-copy" data-link="' + esc(f.link) + '">Copy invite link</button>' : '') + '</div>';
}
function dinvPendingHtml(tid) {
  const list = dinv.pending[tid] || [];
  if (!list.length) return '';
  return '<div class="section-title dinv-sub">Pending invites (' + list.length + ')</div><div class="members dinv-pending">' + list.map(v => {
    const dm = !v.dm_requested ? '<span class="pill neutral">No DM</span>'
      : v.dm_sent ? '<span class="pill dinv-pill-sent">DM sent</span>'
      : '<span class="pill dinv-pill-failed" title="' + (v.dm_error_code === 50007 ? 'Discord DMs are closed for this user' : 'The Discord DM could not be sent') + '">' + (v.dm_error_code === 50007 ? 'DMs closed' : 'DM not sent') + '</span>';
    const exp = new Date(v.expires_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return '<div class="member dinv-member">' + dinvAvatar(v.avatar_url, v.display_name) +
      '<div class="dinv-who"><b>' + esc(v.display_name) + '</b>' + (v.username ? ' <span class="muted small">@' + esc(v.username) + '</span>' : '') + '<div class="small faint">expires ' + esc(exp) + dinvServerText(v) + '</div></div>' +
      '<span class="spacer"></span>' + dm +
      '<button class="btn sm" type="button" data-action="dinv-copy" data-link="' + esc(v.invite_url) + '">Copy link</button>' +
      '<button class="btn sm ghost" type="button" data-action="dinv-revoke" data-tribe="' + esc(tid) + '" data-id="' + esc(v.id) + '">Revoke</button></div>';
  }).join('') + '</div>';
}
function discordInviteSection(t) {
  const s = dinv.search[t.id] || { q: '' };
  const dm = dinv.dm[t.id] !== false;
  return '<div class="dinv-section" data-dinv-tribe="' + esc(t.id) + '"><div class="section-title">Invite from Discord server</div>' +
    '<div class="invite"><input type="text" class="dinv-search" data-dinv-search="' + esc(t.id) + '" maxlength="50" autocomplete="off" placeholder="Search Ark Manager Discord members…" aria-label="Search Ark Manager Discord members" value="' + esc(s.q || '') + '"></div>' +
    '<label class="dinv-dm"><input type="checkbox" data-dinv-dm="' + esc(t.id) + '"' + (dm ? ' checked' : '') + '> Send Discord DM with invite link</label>' +
    '<div class="dinv-results-slot" data-dinv-results="' + esc(t.id) + '">' + dinvResultsHtml(t.id) + '</div>' +
    dinvFeedbackHtml(t.id) + dinvPendingHtml(t.id) + '</div>';
}
function pendingInvitesBanner() {
  const list = dinv.mine || [];
  if (!list.length) return '';
  return '<div class="panel dinv-banner" id="pending-tribe-invites"><div class="section-title" style="margin-top:0">📨 Pending Tribe Invites (' + list.length + ')</div>' + list.map(v =>
    '<div class="member dinv-member"><span class="avatar dinv-shield">🛡️</span><div class="dinv-who"><b>' + esc(v.tribe_name) + '</b>' +
    '<div class="small muted">Invited by ' + esc(v.inviter_name || 'a tribe admin') + dinvServerText(v) + '</div></div><span class="spacer"></span>' +
    '<button class="btn sm primary" type="button" data-action="dinv-accept" data-id="' + esc(v.id) + '">Accept</button>' +
    '<button class="btn sm ghost" type="button" data-action="dinv-decline" data-id="' + esc(v.id) + '">Decline</button></div>').join('') + '</div>';
}
async function loadDirectInvites() {
  try { const r = await api('/api/my/tribe-invites'); dinv.mine = r.invites || []; } catch { dinv.mine = []; }
  const managed = myTribes().filter(t => t.my_role === 'Owner' || t.my_role === 'Admin');
  await Promise.all(managed.map(async t => {
    try { const r = await api('/api/tribes/' + encodeURIComponent(t.id) + '/direct-invites'); dinv.pending[t.id] = r.invites || []; } catch { dinv.pending[t.id] = []; }
  }));
}
function dinvRefreshResults(tid) {
  const slot = document.querySelector('[data-dinv-results="' + CSS.escape(tid) + '"]');
  if (slot) slot.innerHTML = dinvResultsHtml(tid);
}
async function dinvRunSearch(tid) {
  const s = dinv.search[tid];
  if (!s) return;
  const q = s.q.trim();
  if (q.length < 2) { s.loading = false; s.results = []; s.error = ''; dinvRefreshResults(tid); return; }
  const seq = s.seq = (s.seq || 0) + 1;
  s.loading = true; s.error = ''; dinvRefreshResults(tid);
  try {
    const r = await api('/api/discord/members?q=' + encodeURIComponent(q) + '&tribe_id=' + encodeURIComponent(tid));
    if (seq !== s.seq) return;
    s.results = r.members || [];
  } catch (e) {
    if (seq !== s.seq) return;
    s.results = []; s.error = e.message || 'Search failed';
  }
  s.loading = false;
  dinvRefreshResults(tid);
}

/* ---- v20261225-27: per-tribe invite approval mode ---- */
function inviteApprovalHtml(t) {
  const req = !!Number(t.require_invite_approval);
  const mode = '<span class="pill ' + (req ? 'rank' : 'neutral') + ' invite-mode" data-invite-mode="' + esc(t.id) + '">' + (req ? '🔒 Owner approval required' : '✅ Auto-join') + '</span>';
  if (t.my_role !== 'Owner') return '<div class="row invite-approval" style="margin-top:8px"><span class="small muted">Invite link mode:</span>' + mode + '</div>';
  return '<div class="invite-approval" data-approval-tribe="' + esc(t.id) + '" style="margin-top:8px"><label class="switch-row"><span><b>Require approval for invite links</b><br><span class="small muted">' +
    (req ? 'People who use a shareable invite link send a join request that you approve or deny.' : 'People who use a shareable invite link join the tribe right away.') +
    ' Direct Discord member invites always join right away when accepted.</span></span>' +
    '<span class="switch"><input type="checkbox" data-invite-approval="' + esc(t.id) + '" aria-label="Require approval for invite links"' + (req ? ' checked' : '') + '><i></i></span></label>' +
    '<div class="row" style="margin-top:4px"><span class="small muted">Invite link mode:</span>' + mode + '</div></div>';
}
function joinRequestsHtml(t) {
  const list = t.my_role === 'Owner' ? (t.join_requests || []) : [];
  if (!list.length) return '';
  return '<div class="jrq-section" data-join-requests="' + esc(t.id) + '"><div class="section-title">🙋 Pending Join Requests (' + list.length + ')</div>' + list.map(q =>
    '<div class="member jrq-member" data-join-request="' + esc(q.id) + '">' + (q.avatar_url ? '<img class="avatar" src="' + esc(q.avatar_url) + '" alt="" referrerpolicy="no-referrer">' : '<span class="avatar">' + esc((q.name || '?').charAt(0)) + '</span>') +
    '<div><b>' + esc(q.name) + '</b> <span class="muted small">' + esc(q.handle) + '</span><div class="small faint">Asked to join via invite link</div></div><span class="spacer"></span>' +
    '<button class="btn sm primary" type="button" data-action="jrq-approve" data-id="' + esc(q.id) + '" data-name="' + esc(q.name) + '">✓ Approve</button>' +
    '<button class="btn sm ghost" type="button" data-action="jrq-deny" data-id="' + esc(q.id) + '" data-name="' + esc(q.name) + '">✕ Deny</button></div>').join('') + '</div>';
}

/* ---------------- tribes view ---------------- */
let openTribeId = null;
function tribeCard(t) {
  const manager = t.my_role === 'Owner' || t.my_role === 'Admin';
  const open = openTribeId === t.id;
  const on = tribeServers(t);
  const shared = data.tribeItems.filter(i => i.tribe_id === t.id && i.visibility !== 'private');
  const head = '<div class="row"><div><b style="font-size:17px">🛡️ ' + esc(t.name) + '</b><div class="row" style="margin-top:4px">' + modePill(t.environment) + (t.cluster_name ? '<span class="pill cluster">🔗 ' + esc(t.cluster_name) + '</span>' : '') +
    '<span class="pill ' + (t.my_role === 'Owner' ? 'rank' : 'neutral') + '">' + esc(t.my_role) + '</span>' + (t.my_role === 'Owner' && (t.join_requests || []).length ? '<span class="pill rank jrq-pill">🙋 ' + t.join_requests.length + ' pending join request' + (t.join_requests.length === 1 ? '' : 's') + '</span>' : '') + '<span class="small muted">' + t.members.length + ' member' + (t.members.length === 1 ? '' : 's') + ' · ' + shared.length + ' shared</span></div>' +
    '</div><span class="spacer"></span>' +
    '<button class="btn sm" type="button" data-action="tribe-add-server" data-id="' + esc(t.id) + '">＋ Use on a server</button>' +
    '<button class="btn sm" type="button" data-action="tribe-open" data-id="' + esc(t.id) + '">' + (open ? 'Hide' : 'Manage') + '</button>' +
    '<button class="btn sm" type="button" data-action="workspace" data-tribe="' + esc(t.id) + '">Open vault</button></div>';
  // Pending link-join requests stay visible on the collapsed card so the owner can approve or deny in one click.
  if (!open) return '<div class="tribe-card" id="tribe-' + esc(t.id) + '">' + head + joinRequestsHtml(t) + '</div>';
  // v20261225-31: the On: server pills live in the expanded Manage panel, right before Tribe Name.
  const onHtml = '<div class="row tribe-servers tribe-on" style="margin-top:6px">' + (on.length ? '<span class="small muted">On:</span>' + on.map(s => '<span class="pill neutral">🖥️ ' + esc(s.server_name) + '</span>').join('') : '<span class="small muted">Not on any of your servers yet</span>') + '</div>';
  return '<div class="tribe-card open" id="tribe-' + esc(t.id) + '">' + head + '<hr class="sep">' +
    joinRequestsHtml(t) +
    (manager ? discordInviteSection(t) + '<div class="section-title">Discord invite links</div>' +
      t.invites.map(v => {
        const exp = v.expires_at ? new Date(v.expires_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'never';
        return '<div style="margin-bottom:10px"><div class="invite"><input type="text" readonly value="' + esc(v.link) + '"><button class="btn sm primary" type="button" data-action="copy-invite" data-link="' + esc(v.link) + '">Copy</button><button class="btn sm" type="button" data-action="share-invite" data-link="' + esc(v.link) + '" data-tribe-name="' + esc(t.name) + '" data-env="' + esc(MODES[t.environment] || '') + '">Share</button><button class="btn sm ghost" type="button" data-action="revoke-invite" data-code="' + esc(v.code) + '" data-tribe="' + esc(t.id) + '">Revoke</button></div>' +
          '<div class="small faint" style="margin-top:3px">' + esc(v.uses || 0) + '/' + esc(v.max_uses || '∞') + ' used · expires ' + esc(exp) + '</div></div>';
      }).join('') +
      '<div class="row" style="margin-top:8px"><select id="inv-uses-' + esc(t.id) + '" style="width:auto">' + opt(1,'1 use (1 friend)',1) + opt(5,'5 uses',1) + opt(25,'25 uses',1) + '</select>' +
      '<select id="inv-days-' + esc(t.id) + '" style="width:auto">' + opt(1,'Expires in 1 day',7) + opt(7,'Expires in 7 days',7) + opt(14,'Expires in 14 days',7) + opt(30,'Expires in 30 days',7) + '</select>' +
      '<button class="btn sm primary" type="button" data-action="new-invite" data-tribe="' + esc(t.id) + '">+ Create invite link</button></div>' +
      inviteApprovalHtml(t) +
      '<p class="small muted">Drop the link into a Discord DM or tribe channel — Discord shows a tribe invite preview card, and signing in drops your friend straight into the tribe.</p>' : '') +
    '<div class="section-title">Members</div><div class="members">' + t.members.map(m => '<div class="member">' + (m.avatarUrl ? '<img class="avatar" src="' + esc(m.avatarUrl) + '" alt="" referrerpolicy="no-referrer">' : '<span class="avatar">' + esc(m.name.charAt(0)) + '</span>') +
      '<div><b>' + esc(m.name) + '</b> <span class="muted small">' + esc(m.handle) + '</span></div><span class="spacer"></span>' +
      (manager && m.role !== 'Owner' && m.user_id !== ME.owner_id ? '<select data-member-role="' + esc(m.user_id) + '" data-tribe="' + esc(t.id) + '" style="width:auto">' + opt('Member','Member',m.role) + opt('Admin','Admin',m.role) + '</select><button class="btn sm danger" type="button" data-action="remove-member" data-id="' + esc(m.user_id) + '" data-tribe="' + esc(t.id) + '">Remove</button>' : '<span class="pill ' + (m.role === 'Owner' ? 'rank' : 'neutral') + '">' + esc(m.role) + '</span>') + '</div>').join('') + '</div>' +
    '<div class="section-title">Servers</div>' + onHtml +
    showcaseTribePrivacyHtml(t) +
    (t.my_role === 'Owner' ? '<div class="section-title">Tribe name</div><div class="invite"><input type="text" id="tribe-rename-' + esc(t.id) + '" maxlength="40" value="' + esc(t.name) + '"><button class="btn sm" type="button" data-action="tribe-rename" data-tribe="' + esc(t.id) + '">Rename</button></div>' +
      transferOwnershipHtml(t) : '') +
    '<hr class="sep"><button class="btn sm danger" type="button" data-action="leave-tribe" data-tribe="' + esc(t.id) + '">Leave tribe</button>' +
    '</div>';
}

// v20261225-31: tribe Showcase privacy. Owner sets the tribe default; every member can override it for their own items.
function showcaseTribePrivacyHtml(t) {
  const def = Number(t.hide_tribe_on_showcase) ? 1 : 0;
  const ov = t.showcase_tribe_override === null || t.showcase_tribe_override === undefined ? 'default' : Number(t.showcase_tribe_override) ? 'hide' : 'show';
  return '<div class="section-title">Tribe name on public Showcase</div>' +
    (t.my_role === 'Owner' ? '<label class="check"><input type="checkbox" data-tribe-showcase-default="' + esc(t.id) + '" ' + (def ? 'checked' : '') + '> Hide the tribe name on public Showcase cards by default</label>' +
      '<p class="small muted" style="margin:4px 0 6px">Tribe default (Owner only). Any member can still hide or unhide the tribe name on their own Showcase items.</p>' :
      '<p class="small muted" style="margin:4px 0 6px">Tribe default set by the Owner: <b>' + (def ? 'Hidden' : 'Shown') + '</b></p>') +
    '<div class="row"><label class="small" for="tribe-showcase-ov-' + esc(t.id) + '">My items in this tribe</label><select id="tribe-showcase-ov-' + esc(t.id) + '" data-tribe-showcase-override="' + esc(t.id) + '" style="width:auto">' +
      opt('default', 'Use tribe default', ov) + opt('hide', 'Hide tribe name', ov) + opt('show', 'Show tribe name', ov) + '</select></div>';
}
function transferOwnershipHtml(t) {
  const others = t.members.filter(m => m.user_id !== ME.owner_id && m.role !== 'Owner');
  if (!others.length) return '';
  return '<div class="section-title">Transfer ownership</div><div class="invite"><select id="tribe-transfer-' + esc(t.id) + '" aria-label="New tribe Owner" style="width:auto">' +
    others.map(m => opt(m.user_id, m.name + ' ' + m.handle, '')).join('') + '</select><button class="btn sm" type="button" data-action="tribe-transfer" data-tribe="' + esc(t.id) + '">Transfer ownership</button></div>' +
    '<p class="small muted" style="margin:4px 0 0">The chosen member becomes the Owner, and you become a Member.</p>';
}
const tribeServers = (t) => (data.userServers || []).filter(s => s.tribe && s.tribe.id === t.id);
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

function serverTribeHtml(s, ref) {
  // v20261225-31: compact horizontal Server rows. Returns the tribe summary (left side) and the tribe quick actions (right side) separately.
  const at = ' data-ref="' + esc(ref) + '"';
  if (s.server_mode === 'single_player') return { info: '<span class="small muted server-tribe">Single Player is solo-only.</span>', actions: '' };
  const t = s.tribe;
  if (!t) return { info: '<span class="small server-tribe"><b>Solo on this server</b></span>', actions:
    '<button class="btn sm" type="button" data-action="st-create"' + at + '>＋ Create Tribe</button>' +
    (fittingTribes(s.server_mode, s.cluster_name).length ? '<button class="btn sm" type="button" data-action="st-attach"' + at + '>Attach Existing Tribe</button>' : '') +
    '<button class="btn sm ghost" type="button" data-action="st-join"' + at + '>Join via Invite</button>' };
  return { info: '<span class="server-tribe"><b>🛡️ ' + esc(t.name) + '</b><span class="pill ' + (t.role === 'Owner' ? 'rank' : 'neutral') + '">' + esc(t.role) + '</span><span class="small muted">' + plural(t.member_count, 'member') + '</span></span>', actions:
    '<button class="btn sm" type="button" data-action="tribe-manage" data-id="' + esc(t.id) + '">' + (t.role === 'Member' ? 'Members' : 'Members / Invite Link') + '</button>' +
    '<button class="btn sm ghost" type="button" data-action="st-switch"' + at + '>Leave / Switch Tribe</button>' };
}
function serverCard(s) {
  const ref = serverRef(s); const at = ' data-ref="' + esc(ref) + '"'; const v = s.verified;
  const verify = v ? '<span class="pill ver-badge ver-verified_scan">✓ Verified</span>'
    : s.server_mode === 'single_player' ? '' : '<button class="btn sm primary" type="button" data-action="start-verify"' + (aiPaused() ? ' disabled title="AI scanning is paused until the daily limit resets"' : '') + '>🛡️ Scan Server Info to Verify</button>';
  const discord = !v ? '' : v.channel_url
      ? '<a class="btn sm" href="' + esc(v.channel_url) + '" target="_blank" rel="noopener">Open Discord Channel &nearr;</a>'
      : '<button class="btn sm" type="button" data-action="discord-sync">🔄 Sync Discord Channel</button>';
  const tribe = serverTribeHtml(s, ref);
  return '<article class="server-card"' + at + '><div class="server-main"><div class="server-line"><div class="row server-head">' +
    '<button type="button" class="btn sm ghost star" data-action="server-fav"' + at + ' aria-pressed="' + s.is_favorite + '" title="' + (s.is_favorite ? 'Remove from favorites' : 'Add to favorites') + '">' + (s.is_favorite ? '⭐' : '☆') + '</button>' +
    '<h3>' + esc(s.server_name) + '</h3>' + modePill(s.server_mode) + (s.cluster_name ? '<span class="pill cluster">🔗 ' + esc(s.cluster_name) + '</span>' : '') + '<span class="pill neutral">🗺️ ' + esc(s.map) + '</span>' + (s.tribe_shared && !s.tribe ? '<span class="pill tribe-pill tribe-shared" title="A tribemate plays with their tribe on this server">🛡️ ' + esc(s.tribe_shared.name) + ' · tribe server</span>' : '') + '</div>' +
    '</div>' +
    '<div class="row server-meta">' + tribe.info + '<span class="small muted server-counts">' + plural(s.item_count, 'item') + ' · ' + plural(s.character_count, 'character') + '</span></div></div>' +
    '<div class="row server-actions">' + discord + tribe.actions +
    '<button class="btn sm ghost" type="button" data-action="server-vault"' + at + '>Open vault</button>' +
    (s.removable ? '<button class="btn sm ghost" type="button" data-action="server-remove" data-id="' + esc(s.id) + '" title="Remove server">✕ Remove</button>' : '') + '</div>' +
    (verify ? '<div class="server-verify">' + verify + '</div>' : '<div class="server-verify"></div>') + '</article>';
}
function renderServers() {
  const servers = (data.userServers || []).slice().sort((a, b) => (b.is_favorite - a.is_favorite) || (!!b.verified - !!a.verified) || a.server_name.localeCompare(b.server_name));
  const tribes = myTribes();
  return pendingInvitesBanner() + aiQuotaBanner({ note: 'Server Info verification uses AI scanning; you can still add servers and manage tribes.', manual: false }) + '<div class="page-head"><div><div class="eyebrow">Where you play</div><h1>🖥️ Servers</h1><p>' + plural(servers.length, 'server') + ' · ' + plural(tribes.length, 'tribe') + ' · be Solo or in a different tribe on each server</p></div>' +
    '<div class="row"><button class="btn primary" type="button" data-action="server-add">＋ Add Server</button><button class="btn" type="button" data-action="start-verify"' + (aiPaused() ? ' disabled title="AI scanning is paused until the daily limit resets"' : '') + '>🛡️ Verify Server</button>' + helpButton('vault') + '</div></div>' +
    (servers.length ? '<div class="server-grid">' + servers.map(serverCard).join('') + '</div>' : '<div class="empty"><p><b>No servers yet.</b> Add the server you play on, or scan its Server Info to verify it.</p><button class="btn primary" type="button" data-action="server-add">＋ Add Server</button></div>') +
    '<details class="my-tribes" open><summary><span class="section-title">🛡️ My Tribes (' + tribes.length + ')</span></summary>' +
    (tribes.length ? tribes.map(tribeCard).join('') : '<div class="empty">You are not in a tribe yet. Create one on a server above, or join with an invite.</div>') +
    '<div class="panel"><div class="section-title" style="margin-top:0">Join a tribe with an invite</div><div class="invite"><input type="text" id="join-code" maxlength="120" placeholder="Invite code or link"><button class="btn sm primary" type="button" data-action="tribe-join">Join</button></div>' +
    '<p class="small muted" style="margin-bottom:0"><b>Owner</b> manages the tribe and can delete shared items · <b>Admin</b> can invite, manage members and edit shared items · <b>Member</b> can add and view tribe items. One tribe can be on many servers; each server has one tribe or is Solo.</p></div></details>';
}

/* ---------------- server tribe dialogs ---------------- */
const leaveNote = (s) => 'Your items on <b>' + esc(s.server_name) + '</b> that are shared with <b>' + esc(s.tribe.name) + '</b> become Private (public ones leave Showcase too). Nothing is deleted, other servers are not touched, and you stay a member of the tribe.';
const serverTribe = (s, body, msg) => run(async () => {
  const r = await api('/api/servers/tribe', { method:'POST', body:{ ...body, server_mode: s.server_mode, cluster_name: s.cluster_name, server_name: s.server_name, map: s.map } });
  if (r.pending_approval) { closeModal(); toast(REQUEST_SENT_MSG); await refresh(); return; }
  closeModal(); toast(msg + (r.reverted ? ' · ' + plural(r.reverted, 'item') + ' now Private' : '')); await refresh();
});
const stHidden = (s) => '<p class="small muted" style="margin-top:0">🖥️ <b>' + esc(s.server_name) + '</b> · ' + esc(MODES[s.server_mode]) + (s.cluster_name ? ' · ' + esc(s.cluster_name) : '') + '</p>' + (s.tribe ? '<div class="note" style="margin-bottom:10px">⚠️ <span>' + leaveNote(s) + '</span></div>' : '');
function createTribeModal(s) {
  openModal('Create Tribe', stHidden(s) + '<label class="f">Tribe name<input type="text" id="st-name" maxlength="40" placeholder="Tribe name"></label>' +
    '<div class="row" style="margin-top:12px"><button class="btn primary" type="button" data-action="st-create-save" data-ref="' + esc(serverRef(s)) + '">Create tribe</button></div>');
  $('#st-name').focus();
}
function joinTribeModal(s) {
  openModal('Join via Invite', stHidden(s) + '<label class="f">Invite code or link<input type="text" id="st-code" maxlength="120" placeholder="Invite code or link"></label>' +
    '<div class="row" style="margin-top:12px"><button class="btn primary" type="button" data-action="st-join-save" data-ref="' + esc(serverRef(s)) + '">Join on this server</button></div>');
  $('#st-code').focus();
}
const attachOptions = (s) => fittingTribes(s.server_mode, s.cluster_name).filter(t => !s.tribe || t.id !== s.tribe.id);
const attachHtml = (s) => '<div class="invite"><select id="st-tribe" aria-label="Your tribes">' + attachOptions(s).map(t => opt(t.id, t.name, '')).join('') + '</select><button class="btn sm primary" type="button" data-action="st-attach-save" data-ref="' + esc(serverRef(s)) + '">Use on this server</button></div>';
function attachTribeModal(s) { openModal('Use existing tribe on this server', stHidden(s) + attachHtml(s)); }
function switchTribeModal(s) {
  const at = ' data-ref="' + esc(serverRef(s)) + '"';
  openModal('Leave / Switch Tribe', stHidden(s) +
    (attachOptions(s).length ? '<div class="section-title">Switch to another of your tribes</div>' + attachHtml(s) : '') +
    '<div class="row" style="margin-top:12px"><button class="btn sm" type="button" data-action="st-create"' + at + '>Switch to a new tribe</button><button class="btn sm" type="button" data-action="st-join"' + at + '>Switch with an invite</button></div>' +
    '<hr class="sep"><button class="btn danger" type="button" data-action="st-leave"' + at + '>Leave ' + esc(s.tribe.name) + ' on this server (go Solo)</button>');
}
// Pick which of your servers a tribe is played on (after joining, or from My Tribes).
function tribeServerModal(t) {
  const fits = (data.userServers || []).filter(s => s.server_mode !== 'single_player' && tribeFitsLoc(t, s.server_mode, s.cluster_name) && !(s.tribe && s.tribe.id === t.id));
  openModal('Use ' + esc(t.name) + ' on a server', (fits.length ? '<p class="small muted" style="margin-top:0">Pick a server. If you have another tribe there, your items shared with it on that server become Private.</p><div class="members">' +
      fits.map(s => '<div class="member"><div style="min-width:0;flex:1"><b>' + esc(s.server_name) + '</b><div class="small muted">' + esc(s.tribe ? 'Now: ' + s.tribe.name : 'Solo') + '</div></div><button class="btn sm primary" type="button" data-action="tribe-use-on" data-id="' + esc(t.id) + '" data-ref="' + esc(serverRef(s)) + '">Use here</button></div>').join('') + '</div>'
    : '<p class="small muted" style="margin-top:0">None of your other ' + esc(MODES[t.environment]) + ' servers need this tribe. Add the server first, then attach the tribe on its card.</p>') +
    '<div class="row" style="margin-top:12px"><button class="btn sm ghost" type="button" data-action="close-modal-btn">Done</button></div>');
}
// Straight after joining: ask where this tribe is played.
async function offerTribeServers(tribeId) {
  await Promise.all([loadSolo(), loadTribe()]);
  const t = tribeById(tribeId);
  if (t && !tribeServers(t).length) tribeServerModal(t);
}

const charFilters = { env: '', tribe: '', platform: '' };
// Live ASA platforms. Xbox Series X|S and Windows (Xbox app / MS Store) share Play Anywhere characters, so they are one option.
const PLATFORMS = [['steam', 'Steam', 'Steam'], ['xbox', 'Xbox / Windows', 'Xbox / Windows'], ['ps5', 'PlayStation 5', 'PS5'], ['epic', 'Epic Games Store', 'Epic']];
const PLATFORM_FILTERS = [['', 'All Platforms'], ...PLATFORMS.map(([k, label]) => [k, label]), ['none', 'Not set']];
const platformSelect = (attr, v) => '<select ' + attr + '>' + opt('', 'Not set', v || '') + PLATFORMS.map(([k, label]) => opt(k, label, v || '')).join('') + '</select>';
const platformBadge = (c) => { const p = PLATFORMS.find(([k]) => k === c.platform); return p ? '<span class="pill platform p-' + p[0] + '" title="Platform: ' + esc(p[1]) + '">🎮 ' + esc(p[2]) + '</span>' : ''; };
const platformMatch = (c, f) => !f || (f === 'none' ? !c.platform : c.platform === f);
let charEdit = null; // editor state
let showTribeChars = false;
const prog = () => data.progression || { base_level_cap: 105, difficulties: ['none','gamma','beta','alpha'], difficulty_bonus: { none:0, gamma:5, beta:10, alpha:15 }, chibi_max: 5, bosses: [], explorer_note_sets: [], tekgram_groups: [], tekgrams: [], roles: ['Main'] };
const findChar = (id) => data.characters.find(c => c.id === id) || data.tribeCharacters.find(c => c.id === id);

// Mirrors the server's levelCap using the catalog from GET /api/progression.
function computeCap(c) {
  const p = prog(); const lines = [{ label: 'Base level cap', bonus: p.base_level_cap }];
  for (const b of p.bosses) {
    if (b.kind !== 'ascension') continue;
    const d = (c.bosses || {})[b.id];
    if (d && p.difficulty_bonus[d]) lines.push({ label: b.name + ' (' + d[0].toUpperCase() + d.slice(1) + ')', bonus: p.difficulty_bonus[d] });
  }
  if (c.chibi_bonus) lines.push({ label: 'Chibi levels', bonus: Number(c.chibi_bonus) });
  for (const n of p.explorer_note_sets) if ((c.explorer_notes || {})[n.id]) lines.push({ label: n.name, bonus: n.bonus });
  return { max: lines.reduce((s, x) => s + x.bonus, 0), lines };
}
const capBox = (c) => { const cap = computeCap(c); return '<div class="cap-box"><div class="small muted">Max level cap (unlocked)</div><div class="big" id="cap-value">' + cap.max + '</div><div id="cap-bar">' + levelBar(c, { unlocked: cap.max }) + '</div><div class="cap-lines" id="cap-lines">' + cap.lines.map(l => '<span>' + esc(l.label) + ' <b>+' + l.bonus + '</b></span>').join('') + '</div></div>'; };
function unlockedTekgramsForBosses(bosses) {
  const p = prog(); const rank = p.diff_rank || { none:0, gamma:1, beta:2, alpha:3 }; const bs = bosses || {};
  return (p.tekgrams || []).filter(t => (t.unlocked_by || []).some(r => { const [id, md] = Array.isArray(r) ? r : [r, 'gamma']; return (rank[bs[id]] || 0) >= (rank[md] || 1); })).map(t => t.id);
}
// Total levels available in game: base cap + every tracked ascension at Alpha + every tracked bonus source maxed.
// Derived from the /api/progression catalog so new DLC ascensions/bonuses are picked up automatically.
function gameMaxLevel() {
  const p = prog();
  const alpha = Number((p.difficulty_bonus || {}).alpha) || 15;
  let max = Number(p.base_level_cap) || 105;
  for (const b of p.bosses || []) if (b.kind === 'ascension') max += alpha;
  max += Number(p.chibi_max) || 0;
  for (const n of p.explorer_note_sets || []) max += Number(n.bonus) || 0;
  return max;
}
// Three-tier level bar: current level (front, teal), unlocked cap (middle, violet + tick), game max (full track).
function levelBar(c, opts) {
  const level = Math.max(0, Number(c.level) || 0);
  const unlocked = Math.max(1, Number(opts && opts.unlocked) || Number(c.max_level_cap) || computeCap(c).max);
  const gameMax = Math.max(gameMaxLevel(), unlocked);
  const pct = (v) => Math.max(0, Math.min(100, v / gameMax * 100));
  const nowW = pct(level), unlW = pct(unlocked);
  const ofUnlocked = Math.round(level / unlocked * 100);
  const ofGame = Math.round(level / gameMax * 100);
  const over = level - unlocked;
  const tip = 'Level ' + level + ' of ' + unlocked + ' unlocked (' + ofUnlocked + '% of unlocked) · ' + ofGame + '% of the ' + gameMax + ' levels available in game · ' + Math.max(0, unlocked - level) + ' to unlocked cap, ' + Math.max(0, gameMax - unlocked) + ' more unlockable';
  const right = over > 0
    ? '<span class="lvl-over" title="Check Chibi, Explorer Notes, or Ascensions">+' + over + ' over cap</span>'
    : '<span class="lvl-pct" title="' + esc(tip) + '">' + ofUnlocked + '% of unlocked</span>';
  return '<div class="lvl-legend" title="' + esc(tip) + '">' +
      '<span class="lvl-k k-now"><i></i>Lv <b>' + esc(level) + '</b></span>' +
      '<span class="lvl-k k-unl"><i></i>Unlocked <b>' + esc(unlocked) + '</b></span>' +
      '<span class="lvl-k k-game"><i></i>Game max <b>' + esc(gameMax) + '</b></span>' +
      (over > 0 ? '<span class="spacer"></span>' + right : '') +
    '</div>' +
    '<div class="lvl-bar3' + (over > 0 ? ' over' : '') + '" role="img" aria-label="' + esc(tip) + '" title="' + esc(tip) + '">' +
      '<i class="lvl-unl" style="width:' + unlW.toFixed(2) + '%"></i>' +
      '<i class="lvl-now" style="width:' + nowW.toFixed(2) + '%"></i>' +
      '<b class="lvl-tick" style="left:' + unlW.toFixed(2) + '%"></b>' +
    '</div>' +
    '<div class="lvl-foot"><span>' + (over > 0 ? '' : ofUnlocked + '% of unlocked · ') + ofGame + '% of game max</span></div>';
}
function bossBadgesHtml(c) {
  const p = prog(); const chips = [];
  for (const b of p.bosses) {
    const d = (c.bosses || {})[b.id];
    if (d && d !== 'none') chips.push('<span class="boss-chip d-' + esc(d) + '">👑 ' + esc(b.name) + ' · ' + esc(d[0].toUpperCase()) + '</span>');
  }
  return chips.length ? '<div class="char-bosses">' + chips.join('') + '</div>' : '<div class="small faint">No bosses beaten yet</div>';
}
function charCard(c) {
  const tekSet = new Set([...(c.tekgrams || []), ...unlockedTekgramsForBosses(c.bosses)]);
  const tek = Math.max(c.tekgram_count || 0, tekSet.size);
  return '<article class="item char-card" data-action="' + (c.mine ? 'char-edit' : 'char-view') + '" data-id="' + esc(c.id) + '" style="--accent:' + (c.environment.endsWith('_pvp') ? 'var(--red)' : 'var(--green)') + '">' +
    '<div class="char-body">' +
      '<div class="char-head">' + modePill(c.environment) + (c.cluster_name ? '<span class="pill cluster">🔗 ' + esc(c.cluster_name) + '</span>' : '') + '<span class="pill role">' + esc(c.role) + '</span>' + platformBadge(c) + (c.sample ? '<span class="pill locked">Sample</span>' : '') + '<span class="spacer"></span>' + charTribePills(c) + '</div>' +
      '<div><div class="char-title-row"><h3>' + esc(c.name) + '</h3>' + (c.sample_id ? '<span class="small faint" title="Survivor ID (Sample # on the implant)">Survivor ID ' + esc(c.sample_id) + '</span>' : '') + '</div>' + (!c.mine && c.owner_handle ? '<div class="char-sub">' + esc(c.owner_handle) + '</div>' : '') + '</div>' +
      '<div class="lvl-block">' + levelBar(c) + '</div>' +
      bossBadgesHtml(c) +
      '<div class="char-meta"><span>🔷 <b>' + esc(tek) + '</b> Tekgram' + (tek === 1 ? '' : 's') + '</span><span class="faint">' + (c.mine ? 'Tap to edit →' : 'View →') + '</span></div>' +
    '</div></article>';
}
function renderCharacters() {
  if (route.arg) return renderCharacterEditor(route.arg);
  const f = charFilters;
  const list = data.characters.filter(c => envMatch(c.environment, f.env) && platformMatch(c, f.platform));
  const mates = data.tribeCharacters.filter(c => envMatch(c.environment, f.env) && platformMatch(c, f.platform));
  return '<div class="page-head"><div><div class="eyebrow">Character Progress</div><h1>🧬 Characters</h1><p>' + data.characters.length + ' character' + (data.characters.length === 1 ? '' : 's') + ' · levels, ascensions, bonus levels and Tekgrams</p></div>' +
    '<div class="row"><a class="btn primary" href="#characters/new">+ New Character</a></div></div>' +
    '<div class="workspace-bar">' + ENV_FILTERS.map(([k, v]) => '<button type="button" data-action="char-env" data-env="' + k + '" class="' + (f.env === k ? 'active' : '') + '">' + esc(v) + '</button>').join('') + '</div>' +
    '<div class="row platform-filter"><label class="f" for="char-platform-filter">Platform</label><select id="char-platform-filter" data-char-platform-filter aria-label="Filter characters by platform">' + PLATFORM_FILTERS.map(([k, v]) => opt(k, v, f.platform)).join('') + '</select></div>' +
    (list.length ? '<div class="cards">' + list.map(charCard).join('') + '</div>' : (f.platform && data.characters.some(c => envMatch(c.environment, f.env))) ? '<div class="empty"><p><b>No characters on this platform.</b> Pick another platform or <b>All Platforms</b>.</p></div>' : '<div class="empty"><p><b>No characters here yet.</b> Add one by hand or scan a Survivor Implant.</p><a class="btn primary" href="#characters/new">+ New Character</a> <button class="btn ghost" type="button" data-action="seed">Load Sample Items</button></div>') +
    (mates.length ? '<div class="section-title">Tribemates\' characters</div><div class="cards">' + mates.map(charCard).join('') + '</div>' : '');
}

function blankCharacter() {
  const a = prefs.activeServer;
  const link = linkFor(a.server_mode, a.cluster_name, a.server_name);
  return { id: null, name: '', environment: a.server_mode, cluster_name: a.cluster_name || '', server_name: a.server_name || '', map: a.map || 'The Island', tribe_id: link ? link.id : '', role: 'Main', level: 1, chibi_bonus: 0, explorer_notes: {}, bosses: {}, tekgrams: [], implant_image_id: null, notes: '', platform: '' };
}
function renderCharacterEditor(id) {
  if (id !== 'new') {
    const c = findChar(id);
    if (!c) return '<div class="empty">Character not found. <a href="#characters">Back to characters</a></div>';
    if (!c.mine) return '<div class="page-head"><div><div class="eyebrow">Tribemate Character</div><h1>🧬 ' + esc(c.name) + ' ' + platformBadge(c) + '</h1></div><a class="btn" href="#characters">← Back</a></div><div class="cards">' + charCard(c) + '</div>' + capBox(c);
    if (!charEdit || charEdit.id !== id) charEdit = { ...clone(c), scanning: false, scanImage: null, lowConf: [], warnings: [], message: '' };
  } else if (!charEdit || charEdit.id !== null) {
    charEdit = { ...blankCharacter(), scanning: false, scanImage: null, lowConf: [], warnings: [], message: '' };
  }
  const c = charEdit; const p = prog(); const isNew = !c.id;
  const hasImplantPhoto = !!(c.scanImage || c.implant_image_url || c.implant_image_id);
  const fit = fittingTribes(c.environment, c.cluster_name);
  const bossRow = (b) => { const cur = (c.bosses || {})[b.id] || 'none';
    return '<div class="boss-row"><div class="bn"><b>' + esc(b.name) + '</b><small>' + esc(b.map) + ' · ' + (b.kind === 'ascension' ? 'Ascension: +' + p.difficulty_bonus.gamma + ' / +' + p.difficulty_bonus.beta + ' / +' + p.difficulty_bonus.alpha : (b.kind === 'arena' ? 'Arena boss' : 'Guardian') + ' · Tekgrams only') + '</small></div>' +
      '<div class="diff-pills">' + p.difficulties.map(d => '<button type="button" data-action="char-boss" data-boss="' + esc(b.id) + '" data-diff="' + d + '" class="' + (cur === d ? 'on d-' + d : '') + '">' + (d === 'none' ? 'None' : d[0].toUpperCase() + d.slice(1) + (b.kind === 'ascension' ? ' +' + p.difficulty_bonus[d] : '')) + '</button>').join('') + '</div></div>'; };
  const maps = [...new Set(p.bosses.map(b => b.map))];
  return '<div class="page-head"><div><div class="eyebrow">Character Progress</div><h1>🧬 ' + (isNew ? 'New Character' : esc(c.name) + ' ' + platformBadge(findChar(c.id) || c)) + '</h1><p>' + (isNew ? 'Track a survivor\'s level, ascensions and Tekgrams' : 'Edit progress') + '</p></div><a class="btn" href="#characters">← Back</a></div>' +
  '<div class="panel">' +
    '<div class="section-title" style="margin-top:0">Survivor Implant</div>' + aiQuotaBanner({ note: 'You can still enter or edit character progress by hand.', manual: false }) +
    '<div class="row">' + (!isNew && hasImplantPhoto ? '<button class="btn" type="button" data-action="char-implant-rescan-current"' + (c.scanning || aiPaused() ? ' disabled' : '') + '>🔄 Re-scan Current Photo</button>' : '') + '<button class="btn" type="button" data-action="' + (isNew ? 'char-implant-camera' : 'char-implant-upload') + '"' + (c.scanning || aiPaused() ? ' disabled' : '') + '>📷 ' + (isNew ? 'Scan Survivor Implant' : 'Upload Updated Photo') + '</button>' + (isNew ? '<button class="btn" type="button" data-action="char-implant-upload"' + (aiPaused() ? ' disabled' : '') + '>🖼️ Upload Implant Photo</button>' : '') +
      (c.scanning ? '<span class="small muted">Reading implant…</span>' : '') + '</div>' +
    (c.scanImage ? '<div class="preview proof-preview" style="max-width:420px">' + proofZoomHtml(c.scanImage, 'Survivor Implant photo') + '<span class="pill ver-verified_scan tag">Implant photo</span></div>' : (c.implant_image_url ? '<div class="preview proof-preview" style="max-width:420px">' + proofZoomHtml(c.implant_image_url, 'Survivor Implant photo') + '</div>' : '')) +
    (c.message ? '<div class="note info" style="margin-top:10px">ℹ️ <span>' + esc(c.message) + '</span></div>' : '') +
    (c.warnings || []).map(w => '<div class="note" style="margin-top:8px">⚠️ <span>' + esc(w) + '</span></div>').join('') +
    ((c.lowConf || []).length ? '<div class="note" style="margin-top:8px">⚠️ <span>Low confidence: ' + esc(c.lowConf.join(', ')) + ' — please double-check before saving.</span></div>' : '') +
    '<div class="section-title">Survivor</div><div class="grid-form">' +
      '<label class="f">Survivor name<input type="text" maxlength="60" value="' + esc(c.name) + '" data-char="name"></label>' +
      sampleIdField(c.sample_id) +
      '<label class="f">Role<select data-char="role">' + [...new Set([...p.roles, c.role])].map(r => opt(r, r, c.role)).join('') + '</select></label>' +
      '<label class="f">Platform' + platformSelect('data-char="platform"', c.platform) + '</label>' +
      '<label class="f">Level<input type="number" min="1" value="' + esc(c.level) + '" data-char="level"></label>' +
      '<label class="f">Environment<select data-char="environment">' + Object.entries(MODES).map(([k, v]) => opt(k, v, c.environment)).join('') + '</select></label>' +
      (isUnofficial(c.environment) ? '<label class="f">Cluster name (optional)<input type="text" maxlength="60" list="cluster-list-char" value="' + esc(c.cluster_name || '') + '" data-char="cluster_name">' + clusterList('cluster-list-char') + '</label>' : '') +
      '<label class="f">' + (c.environment === 'single_player' ? 'World (optional)' : 'Current server (optional)') + serverSelectHtml('data-char="server_name"', c.environment, c.cluster_name, c.server_name, 'char') + '</label>' +
      '<label class="f">Current map (optional)' + mapInputHtml('data-char="map"', c.map, c.environment) + '</label>' +
      (c.environment !== 'single_player' ? '<label class="f">Share with tribe<select data-char="tribe_id">' + opt('', 'Not shared', c.tribe_id || '') + fit.map(t => opt(t.id, t.name, c.tribe_id || '')).join('') + '</select></label>' : '') +
    '</div>' +
    (isNew ? '' : '<p class="small muted">Environment and cluster can only be corrected here; <b>Move Server</b> keeps a character inside its environment' + (isUnofficial(c.environment) ? ' and cluster' : '') + '.</p>') +
    capBox(c) +
    '<div class="section-title">Bosses &amp; Ascensions</div>' +
    maps.map(m => '<div class="small muted" style="margin:8px 0 4px"><b>' + esc(m) + '</b></div><div class="boss-matrix">' + p.bosses.filter(b => b.map === m).map(bossRow).join('') + '</div>').join('') +
    '<div class="section-title">Bonus Levels</div><div class="row"><span>Chibi levels</span><div class="stepper"><button class="btn sm" type="button" data-action="char-chibi" data-delta="-1">−</button><b id="chibi-value">' + esc(c.chibi_bonus || 0) + '</b><button class="btn sm" type="button" data-action="char-chibi" data-delta="1">+</button><span class="small muted">0–' + p.chibi_max + '</span></div></div>' +
    '<div style="margin-top:8px">' + p.explorer_note_sets.map(n => '<label class="check"><input type="checkbox" data-char-note="' + esc(n.id) + '" ' + ((c.explorer_notes || {})[n.id] ? 'checked' : '') + '> ' + esc(n.name) + ' <span class="small muted">(+' + n.bonus + ')</span></label>').join('') + '</div>' +
    '<div class="section-title">Tekgrams <span class="small muted">' + (c.tekgrams || []).length + ' / ' + p.tekgrams.length + '</span></div>' +
    '<button class="btn sm" type="button" data-action="char-sync-tek">⟳ Sync from Bosses</button>' +
    p.tekgram_groups.map(g => '<div class="small muted" style="margin:8px 0 4px"><b>' + esc(g.name) + '</b></div><div class="tek-grid">' + p.tekgrams.filter(t => t.group === g.id).map(t => '<label class="check"><input type="checkbox" data-char-tek="' + esc(t.id) + '" ' + ((c.tekgrams || []).includes(t.id) ? 'checked' : '') + '> ' + esc(t.name) + '</label>').join('') + '</div>').join('') +
    '<div class="section-title">Notes</div><textarea rows="2" data-char="notes" maxlength="1000">' + esc(c.notes || '') + '</textarea>' +
    '<div class="row" style="margin-top:16px"><button class="btn success" type="button" data-action="char-save">💾 ' + (isNew ? 'Save Character' : 'Save changes') + '</button>' +
      (isNew ? '' : '<button class="btn sm" type="button" data-action="char-move" data-id="' + esc(c.id) + '">⇄ Move Server</button>') +
      '<a class="btn ghost" href="#characters">Cancel</a><span class="spacer"></span>' + (isNew ? '' : '<button class="btn sm danger" type="button" data-action="char-delete" data-id="' + esc(c.id) + '">Delete</button>') + '</div>' +
  '</div>';
}
function refreshCap() {
  if (!charEdit) return;
  const cap = computeCap(charEdit);
  const v = $('#cap-value'); if (v) v.textContent = cap.max;
  const l = $('#cap-lines'); if (l) l.innerHTML = cap.lines.map(x => '<span>' + esc(x.label) + ' <b>+' + x.bonus + '</b></span>').join('');
  const bar = $('#cap-bar'); if (bar) bar.innerHTML = levelBar(charEdit, { unlocked: cap.max });
}
function charBody(c) {
  return { name: c.name, sample_id: String(c.sample_id || '').trim(), environment: c.environment, cluster_name: isUnofficial(c.environment) ? c.cluster_name || '' : '', server_name: c.server_name || '', map: c.map,
    tribe_id: c.environment === 'single_player' ? '' : c.tribe_id || '', platform: c.platform || '', role: c.role, level: Number(c.level) || 1, chibi_bonus: Number(c.chibi_bonus) || 0,
    explorer_notes: c.explorer_notes || {}, bosses: c.bosses || {}, tekgrams: c.tekgrams || [], notes: c.notes || '', ...(c.implant_image_id ? { implant_image_id: c.implant_image_id } : {}) };
}
async function saveCharacter() {
  const c = charEdit; if (!c) return;
  if (!String(c.name).trim()) { toast('Survivor name is required'); return; }
  await run(async () => {
    if (c.scanImage && !c.implant_image_id) c.implant_image_id = (await api('/api/images', { method: 'POST', body: { dataUrl: c.scanImage } })).id;
    const saved = c.id ? (await api('/api/characters/' + c.id, { method: 'PATCH', body: { action: 'edit', ...charBody(c) } })).character
      : (await api('/api/characters', { method: 'POST', body: charBody(c) })).character;
    charEdit = null; toast('Saved ' + saved.name + ' · Max cap ' + saved.max_level_cap);
    go('characters');
  });
}
const NO_SAMPLE_ID = 'Could not read the Survivor ID. Take a clearer implant screenshot showing "Sample #: ..." at the top of the tooltip, then scan again.';
const sampleIdField = (v) => '<label class="f"><span>Survivor ID <span class="pill locked">🔒 Set from implant scan</span></span><input type="text" class="locked-input" readonly value="' + esc(v || '') + '" placeholder="Scan your implant"></label>';
// Applies an implant scan result to the editor (confirm before save). Returns false when nothing was applied.
function applyImplant(c, r) {
  if (r.ok && r.item_type === 'implant') {
    const d = r.draft;
    if (!d.sample_id) { c.message = NO_SAMPLE_ID; return false; }
    const saved = c.id && findChar(c.id);
    if (saved && saved.sample_id && d.sample_id !== saved.sample_id) {
      c.message = 'That implant is Survivor ID ' + d.sample_id + ', but this character is locked to ' + saved.sample_id + '. Nothing was changed.';
      return false;
    }
    if (d.survivor_name) c.name = d.survivor_name;
    if (d.sample_id) c.sample_id = d.sample_id;
    if (d.level) c.level = d.level;
    const rank = prog().diff_rank || { none:0, gamma:1, beta:2, alpha:3 };
    const mergedBosses = { ...(c.bosses || {}) };
    for (const [bk, bv] of Object.entries(d.bosses || {})) {
      if ((rank[bv] || 0) >= (rank[mergedBosses[bk]] || 0)) mergedBosses[bk] = bv;
    }
    c.bosses = mergedBosses;
    c.tekgrams = [...new Set([...(c.tekgrams || []), ...unlockedTekgramsForBosses(mergedBosses)])];
    if (d.chibi_bonus) c.chibi_bonus = Math.max(c.chibi_bonus || 0, d.chibi_bonus);
    c.explorer_notes = { ...(c.explorer_notes || {}), ...(d.explorer_notes || {}) };
    c.lowConf = r.low_confidence || []; c.warnings = r.warnings || []; c.message = 'Implant read — bosses & Tekgrams merged (existing higher clears preserved). Review and save.';
    return true;
  } else if (r.ok) {
    c.message = 'That picture looks like a ' + r.item_type + ' screen, not a Survivor Implant.';
  } else c.message = r.message;
  return false;
}
let implantTarget = null; // 'editor' | 'scan'
async function handleImplantFile(file, target = implantTarget) {
  if (!file || !file.type.startsWith('image/')) { toast('Please choose an image'); return; }
  try {
    const image = await compressImage(file);
    if (target === 'scan') {
      scan = { ...freshScan(), hint: 'implant', image, imageName: file.name || 'implant.jpg' };
      render(); await runScan(); return;
    }
    if (!charEdit) return;
    if (aiPaused()) { toast('AI implant scanning is paused until the daily limit resets at ' + aiResetLabel(aiQuota.resets_at) + '. You can enter progress by hand.'); return; }
    const c = charEdit, prev = { scanImage: c.scanImage, implant_image_id: c.implant_image_id };
    c.scanImage = image; c.scanning = true; c.implant_image_id = null; render();
    let r;
    try { r = await api('/api/scan', { method: 'POST', body: { dataUrl: image, hint: 'implant' } }); }
    catch (e) { if (e.code !== 'ai_quota_exhausted') throw e; setAiQuota((e.data && e.data.ai_quota) || { paused: true, resets_at: e.data && e.data.resets_at }); Object.assign(c, prev); c.scanning = false; render(); return; }
    // A rejected picture is not attached to the character.
    if (!applyImplant(c, r) && (r.item_type === 'implant' || c.id)) { Object.assign(c, prev); toast(c.message); }
    c.scanning = false; render();
  } catch (e) { if (charEdit) charEdit.scanning = false; toast(e.message); render(); }
}
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => { const fr = new FileReader(); fr.onload = () => resolve(fr.result); fr.onerror = () => reject(new Error('Could not read the saved implant photo')); fr.readAsDataURL(blob); });
}
// Summarises what an implant scan changed on the editor, for the confirmation toast.
function implantChangeSummary(before, c) {
  const out = [];
  if ((c.sample_id || '') !== (before.sample_id || '')) out.push('Survivor ID ' + (before.sample_id ? before.sample_id + ' → ' : '') + (c.sample_id || '(cleared)'));
  else if (c.sample_id) out.push('Survivor ID ' + c.sample_id + ' (unchanged)');
  if (String(c.level) !== String(before.level)) out.push('Level ' + before.level + ' → ' + c.level);
  if ((c.name || '') !== (before.name || '')) out.push('Name ' + (c.name || ''));
  const nb = Object.keys(c.bosses || {}).filter(k => (before.bosses || {})[k] !== c.bosses[k]).length;
  if (nb) out.push(nb + ' boss' + (nb === 1 ? '' : 'es') + ' updated');
  if (Number(c.chibi_bonus || 0) !== Number(before.chibi_bonus || 0)) out.push('Chibi levels ' + (c.chibi_bonus || 0));
  const nn = Object.keys(c.explorer_notes || {}).filter(k => !(before.explorer_notes || {})[k]).length;
  if (nn) out.push(nn + ' explorer note set' + (nn === 1 ? '' : 's') + ' added');
  const nt = (c.tekgrams || []).filter(t => !(before.tekgrams || []).includes(t)).length;
  if (nt) out.push(nt + ' Tekgram' + (nt === 1 ? '' : 's') + ' added');
  return out;
}
// Re-runs the AI implant scan on the photo already attached to this character (no upload needed).
async function rescanCurrentImplant() {
  const c = charEdit; if (!c || c.scanning) return;
  if (aiPaused()) { toast('AI implant scanning is paused until the daily limit resets at ' + aiResetLabel(aiQuota.resets_at) + '.'); return; }
  if (!c.scanImage && !c.implant_image_url && !c.implant_image_id) { toast('No saved implant photo to re-scan — use Upload Updated Photo'); return; }
  c.scanning = true; c.message = ''; render();
  try {
    let image = c.scanImage;
    if (!image) {
      const res = await fetch(c.implant_image_url || ('/api/images/' + c.implant_image_id), { credentials: 'same-origin', cache: 'no-store' });
      if (res.status === 401) throw new Error('Please sign in again');
      if (!res.ok) throw new Error('Could not load the saved implant photo (' + res.status + ')');
      image = await blobToDataUrl(await res.blob());
    }
    const before = clone({ sample_id: c.sample_id || '', level: c.level, name: c.name, bosses: c.bosses || {}, chibi_bonus: c.chibi_bonus || 0, explorer_notes: c.explorer_notes || {}, tekgrams: c.tekgrams || [] });
    let r;
    try { r = await api('/api/scan', { method: 'POST', body: { dataUrl: image, hint: 'implant' } }); }
    catch (e) { if (e.code !== 'ai_quota_exhausted') throw e; setAiQuota((e.data && e.data.ai_quota) || { paused: true, resets_at: e.data && e.data.resets_at }); c.scanning = false; render(); return; }
    const applied = applyImplant(c, r);
    c.scanning = false;
    if (applied) {
      const changes = implantChangeSummary(before, c);
      const summary = changes.length ? changes.join(' · ') : 'No changes from the saved values';
      c.message = 'Re-scanned the current implant photo — ' + summary + '. Bosses & Tekgrams merged (existing higher clears preserved). Review and click Save changes.';
      toast('Re-scanned current photo: ' + summary + '. Review and save.');
    } else toast(c.message || 'Could not read the saved implant photo');
    render();
  } catch (e) { c.scanning = false; c.message = e.message || 'Re-scan failed'; toast(c.message); render(); }
}
function implantConfirmCard() {
  const d = scan.draft; const p = prog();
  const env = d.environment || prefs.activeServer.server_mode;
  const fit = fittingTribes(env, d.cluster_name);
  return '<div class="panel"><div class="row"><div><div class="eyebrow">Confirm &amp; Save Character</div><h2 style="margin:2px 0 0;font-size:20px">' + (scan.manual ? 'Manual character entry' : 'Review Survivor Implant') + '</h2></div></div>' +
    (scan.message ? '<div class="note info" style="margin-top:10px">ℹ️ <span>' + esc(scan.message) + '</span></div>' : '') +
    scan.warnings.map(w => '<div class="note" style="margin-top:8px">⚠️ <span>' + esc(w) + '</span></div>').join('') +
    (scan.lowConf.length ? '<div class="note" style="margin-top:8px">⚠️ <span>Low confidence: ' + esc(scan.lowConf.join(', ')) + ' — please double-check.</span></div>' : '') +
    '<div class="row" style="justify-content:flex-end;margin-top:8px">' + scanClearBtn() + '</div>' +
    (scan.image ? '<div class="preview proof-preview" style="max-width:420px">' + proofZoomHtml(scan.image, 'Survivor Implant photo') + '</div>' : '') +
    ((data.characters || []).filter(c => c.mine).length ? '<div style="margin-top:10px"><label class="f">Save as<select data-implant="update_char_id">' + opt('', '＋ Create new character', d.update_char_id || '') + (data.characters || []).filter(c => c.mine && (!c.sample_id || !d.sample_id || c.sample_id === d.sample_id)).map(c => opt(c.id, '🔄 Update existing: ' + c.name + (c.sample_id ? ' · #' + c.sample_id : '') + ' (Lv. ' + c.level + ')', d.update_char_id || '')).join('') + '</select></label></div>' : '') +
    '<div class="grid-form" style="margin-top:10px"><label class="f">Survivor name<input type="text" maxlength="60" value="' + esc(d.name) + '" data-implant="name"></label>' +
    sampleIdField(d.sample_id) +
    '<label class="f">Level<input type="number" min="1" value="' + esc(d.level) + '" data-implant="level"></label>' +
    '<label class="f">Role<select data-implant="role">' + p.roles.map(r => opt(r, r, d.role)).join('') + '</select></label>' +
    '<label class="f">Platform' + platformSelect('data-implant="platform"', d.platform) + '</label>' +
    '<label class="f">Environment<select data-implant="environment">' + Object.entries(MODES).map(([k, v]) => opt(k, v, env)).join('') + '</select></label>' +
    (isUnofficial(env) ? '<label class="f">Cluster name (optional)<input type="text" maxlength="60" value="' + esc(d.cluster_name || '') + '" data-implant="cluster_name"></label>' : '') +
    '<label class="f">' + (env === 'single_player' ? 'World (optional)' : 'Current server (optional)') + serverSelectHtml('data-implant="server_name"', env, d.cluster_name, d.server_name, 'implant') + '</label>' +
    '<label class="f">Map' + mapInputHtml('data-implant="map"', d.map, d.environment) + '</label>' +
    (env !== 'single_player' ? '<label class="f">Share with tribe<select data-implant="tribe_id">' + opt('', 'Not shared', d.tribe_id || '') + fit.map(t => opt(t.id, t.name, d.tribe_id || '')).join('') + '</select></label>' : '') +
    '</div>' + capBox(d) +
    '<div class="section-title">Bosses read from the implant</div><div class="boss-matrix">' + p.bosses.map(b => { const cur = (d.bosses || {})[b.id] || 'none';
      return '<div class="boss-row"><div class="bn"><b>' + esc(b.name) + '</b><small>' + esc(b.map) + '</small></div><div class="diff-pills">' + p.difficulties.map(x => '<button type="button" data-action="implant-boss" data-boss="' + esc(b.id) + '" data-diff="' + x + '" class="' + (cur === x ? 'on d-' + x : '') + '">' + (x === 'none' ? 'None' : x[0].toUpperCase() + x.slice(1)) + '</button>').join('') + '</div></div>'; }).join('') + '</div>' +
    '<div class="row" style="margin-top:16px"><button class="btn success" type="button" data-action="implant-save">💾 Save Character</button><button class="btn" type="button" data-action="implant-edit">🧬 Open full editor</button><button class="btn ghost" type="button" data-action="discard-draft">Discard</button>' + scanClearBtn() + '</div></div>';
}
function implantDraftFrom(r) {
  const a = prefs.activeServer;
  const d = r && r.ok ? r.draft : {};
  const sid = String(d.sample_id || '').trim().toLowerCase();
  const mineChars = (data.characters || []).filter(c => c.mine);
  const match = (sid ? mineChars.find(c => String(c.sample_id || '').trim().toLowerCase() === sid) : null)
    || (d.survivor_name ? mineChars.find(c => !c.sample_id && c.name.trim().toLowerCase() === d.survivor_name.trim().toLowerCase()) : null);
  const rank = prog().diff_rank || { none:0, gamma:1, beta:2, alpha:3 };
  const bosses = { ...(match ? (match.bosses || {}) : {}) };
  for (const [bk, bv] of Object.entries(d.bosses || {})) {
    if ((rank[bv] || 0) >= (rank[bosses[bk]] || 0)) bosses[bk] = bv;
  }
  const tekgrams = [...new Set([...(match ? (match.tekgrams || []) : []), ...unlockedTekgramsForBosses(bosses)])];
  return { type: 'implant', update_char_id: match ? match.id : '', sample_id: d.sample_id || (match ? (match.sample_id || '') : ''), name: d.survivor_name || (match ? match.name : ''), level: d.level || (match ? match.level : 1), role: match ? match.role : 'Main',
    platform: match ? (match.platform || '') : '', environment: match ? match.environment : a.server_mode, cluster_name: match ? (match.cluster_name || '') : (a.cluster_name || ''), server_name: match ? (match.server_name || '') : '', map: match ? (match.map || 'The Island') : (a.map || 'The Island'), tribe_id: match ? (match.tribe_id || '') : ((linkFor(a.server_mode, a.cluster_name, a.server_name) || {}).id || ''),
    bosses, chibi_bonus: Math.max(match ? (match.chibi_bonus || 0) : 0, d.chibi_bonus || 0), explorer_notes: { ...(match ? (match.explorer_notes || {}) : {}), ...(d.explorer_notes || {}) }, tekgrams };
}
function charMoveModal(id) {
  const c = data.characters.find(x => x.id === id); if (!c) return;
  const targets = trackedServersFor(c.environment, c.cluster_name).filter(s => s.server_name !== c.server_name);
  openModal('Move Character to Server', '<p class="small muted" style="margin-top:0"><b>' + esc(c.name) + '</b> is currently on <b>' + esc(c.server_name || 'Single Player') + '</b> (' + esc(c.map) + ').</p>' +
    '<div class="row" style="margin-bottom:6px">🔒 ' + modePill(c.environment) + (c.cluster_name ? '<span class="pill cluster">🔗 ' + esc(c.cluster_name) + '</span>' : '') + '</div>' +
    '<p class="small muted">Locked: characters can\'t transfer between environments' + (isUnofficial(c.environment) ? ' or clusters' : '') + '.</p>' +
    '<div class="members">' + targets.map(s => '<button type="button" class="member" style="text-align:left;width:100%" data-action="char-move-to" data-id="' + esc(c.id) + '" data-server="' + esc(s.server_name) + '" data-map="' + esc(s.map) + '"><span>🖥️</span><div><b>' + esc(s.server_name) + '</b><div class="small muted">' + esc(s.map) + '</div></div></button>').join('') + '</div>' +
    '<div class="grid-form"><label class="f full">' + (isOfficial(c.environment) ? 'Official server' : 'Server name') + '<input type="text" id="cmv-name" list="' + serverListId('server-list-cmv', c.environment) + '" data-cmv-mode="' + esc(c.environment) + '" placeholder="' + (isOfficial(c.environment) ? 'Search Official server…' : 'Destination server') + '">' + serverList('server-list-cmv', c.environment, c.cluster_name) + '</label><label class="f">Map' + mapInputHtml('id="cmv-map"', c.map, c.environment) + '</label></div>' +
    '<div class="row" style="margin-top:12px"><button class="btn success" type="button" data-action="char-move-new" data-id="' + esc(c.id) + '">Move</button></div>');
}
const moveChar = (id, server_name, map) => run(async () => { const r = await api('/api/characters/' + id, { method: 'PATCH', body: { action: 'move', server_name, map } }); recordUsedServer({ server_mode: r.character.environment, cluster_name: r.character.cluster_name || '', server_name: r.character.server_name, map: r.character.map }); closeModal(); charEdit = null; toast('Moved to ' + (r.character.server_name || 'Single Player') + ' · ' + r.character.map); await refresh(); });

/* ---------------- v20261225-31: mobile guided camera viewfinder & auto-crop ---------------- */
// Frame presets as width/height aspect ratios of the guide box.
const GUIDE_PRESETS = {
  tooltip: { label: 'Tooltip / Cryopod', aspect: 0.62, width: 0.78 },
  inventory: { label: 'Dino Inventory', aspect: 1.0, width: 0.9 },
  wide: { label: 'Wide / Full', aspect: 1.7, width: 0.96 },
};
const guided = { stream: null, preset: 'tooltip', root: null, busy: false };

// Maps a guide box drawn over a video shown with object-fit: cover back to source video pixels.
// view: { width, height } of the video element box; video: { width, height } intrinsic frame size;
// box: { left, top, width, height } of the guide relative to the video element box.
function guideCropRect(view, video, box) {
  const scale = Math.max(view.width / video.width, view.height / video.height);
  const offX = (video.width * scale - view.width) / 2;
  const offY = (video.height * scale - view.height) / 2;
  let x = (box.left + offX) / scale;
  let y = (box.top + offY) / scale;
  let w = box.width / scale;
  let h = box.height / scale;
  x = Math.max(0, Math.min(video.width - 1, x));
  y = Math.max(0, Math.min(video.height - 1, y));
  w = Math.max(1, Math.min(video.width - x, w));
  h = Math.max(1, Math.min(video.height - y, h));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}
// Largest guide box of the preset aspect that fits inside the view with margins, centered.
function guideBoxFor(preset, view) {
  const p = GUIDE_PRESETS[preset] || GUIDE_PRESETS.tooltip;
  const maxW = view.width * p.width;
  const maxH = view.height * 0.72;
  let w = maxW, h = w / p.aspect;
  if (h > maxH) { h = maxH; w = h * p.aspect; }
  return { left: (view.width - w) / 2, top: (view.height - h) / 2 - view.height * 0.03, width: w, height: h };
}
window.ArkGuidedCamera = { GUIDE_PRESETS, guideCropRect, guideBoxFor, isOpen: () => !!guided.root, streamActive: () => !!(guided.stream && guided.stream.getTracks().some(t => t.readyState === 'live')) };

function stopGuidedCamera() {
  if (guided.stream) { try { guided.stream.getTracks().forEach(t => t.stop()); } catch {} }
  guided.stream = null;
  if (guided.root) { guided.root.remove(); guided.root = null; document.body.classList.remove('guided-open'); }
}
window.addEventListener('pagehide', stopGuidedCamera);

function layoutGuide() {
  const root = guided.root; if (!root) return;
  const stage = root.querySelector('.guided-stage');
  const view = { width: stage.clientWidth, height: stage.clientHeight };
  const b = guideBoxFor(guided.preset, view);
  const frame = root.querySelector('.guided-frame');
  frame.style.left = b.left + 'px'; frame.style.top = b.top + 'px'; frame.style.width = b.width + 'px'; frame.style.height = b.height + 'px';
  root.querySelectorAll('[data-guide-preset]').forEach(btn => btn.classList.toggle('on', btn.dataset.guidePreset === guided.preset));
}
window.addEventListener('resize', () => { if (guided.root) layoutGuide(); });

async function openGuidedCamera() {
  if (!authUser) return;
  stopGuidedCamera();
  const root = document.createElement('div');
  root.className = 'guided-cam';
  root.id = 'guided-cam';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Guided camera');
  root.innerHTML = '<div class="guided-stage"><video class="guided-video" playsinline muted autoplay></video>' +
    '<div class="guided-frame" aria-hidden="true"><i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i></div>' +
    '<div class="guided-hint">Fit only the stats or tooltip inside the frame</div></div>' +
    '<div class="guided-bar"><div class="guided-presets" role="group" aria-label="Frame shape">' +
    Object.entries(GUIDE_PRESETS).map(([k, p]) => '<button type="button" class="btn sm" data-guide-preset="' + k + '">' + p.label + '</button>').join('') +
    '</div><div class="guided-controls"><button type="button" class="btn" data-guided="cancel">✕ Cancel</button>' +
    '<button type="button" class="guided-shutter" data-guided="capture" aria-label="Capture framed area"></button>' +
    '<button type="button" class="btn" data-guided="picker">🖼️ Photo library</button></div>' +
    '<div class="guided-error" hidden></div></div>';
  document.body.appendChild(root);
  guided.root = root;
  document.body.classList.add('guided-open');
  root.addEventListener('click', async (e) => {
    const pre = e.target.closest('[data-guide-preset]');
    if (pre) { guided.preset = pre.dataset.guidePreset; layoutGuide(); return; }
    const act = e.target.closest('[data-guided]');
    if (!act) return;
    if (act.dataset.guided === 'cancel') { stopGuidedCamera(); return; }
    if (act.dataset.guided === 'picker') { stopGuidedCamera(); $('#file-upload').click(); return; }
    if (act.dataset.guided === 'capture') await captureGuided();
  });
  layoutGuide();
  const fail = (msg) => {
    if (guided.root !== root) return;
    const el = root.querySelector('.guided-error');
    el.hidden = false;
    el.innerHTML = '<p>' + esc(msg) + '</p><button type="button" class="btn primary" data-guided="picker">🖼️ Choose a photo instead</button>';
    root.querySelector('.guided-shutter').disabled = true;
  };
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { fail('Live camera is not available in this browser.'); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    if (guided.root !== root) { stream.getTracks().forEach(t => t.stop()); return; }
    guided.stream = stream;
    const video = root.querySelector('video');
    video.srcObject = stream;
    await video.play().catch(() => {});
    layoutGuide();
  } catch (e) {
    fail(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'Camera permission was denied. You can choose a photo instead.' : 'Could not start the camera. You can choose a photo instead.');
  }
}

async function captureGuided() {
  const root = guided.root; if (!root || guided.busy) return;
  const video = root.querySelector('video');
  if (!video.videoWidth || !video.videoHeight) { toast('Camera is still starting'); return; }
  guided.busy = true;
  try {
    const stage = root.querySelector('.guided-stage').getBoundingClientRect();
    const fr = root.querySelector('.guided-frame').getBoundingClientRect();
    const rect = guideCropRect({ width: stage.width, height: stage.height }, { width: video.videoWidth, height: video.videoHeight },
      { left: fr.left - stage.left, top: fr.top - stage.top, width: fr.width, height: fr.height });
    const max = 1920;
    const s = Math.min(1, max / Math.max(rect.w, rect.h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(rect.w * s)); c.height = Math.max(1, Math.round(rect.h * s));
    c.getContext('2d').drawImage(video, rect.x, rect.y, rect.w, rect.h, 0, 0, c.width, c.height);
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
    stopGuidedCamera();
    if (!blob) { toast('Could not capture the photo'); return; }
    await handleFile(new File([blob], 'guided-scan.jpg', { type: 'image/jpeg' }));
  } finally { guided.busy = false; }
}


/* ---------------- v20261225-32: device-tailored Scan page ---------------- */
// Phones & tablets (Android, iPhone/iPad incl. iPadOS desktop UA) vs. desktop / Windows PCs.
function isMobileDevice() {
  const ua = navigator.userAgent || '';
  if (/android|iphone|ipad|ipod|mobile/i.test(ua)) return true;
  if (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return true;
  if (/windows|cros|linux|macintosh/i.test(ua)) return false;
  try { return matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches; } catch { return false; }
}
const canCaptureScreen = () => !!(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function');

/* ---------------- v20261225-32: Dino Origin & Neutered, Gear Source badges & filters ---------------- */
const ORIGIN_LABEL = { tamed: 'Tamed', bred: 'Bred', cloned: 'Cloned' };
const GEAR_LABEL = { blueprint: 'Blueprint', crafted: 'Crafted', looted: 'Looted' };
function tagPills(i) {
  if (!i) return '';
  let out = '';
  if (i.type === 'dino') {
    if (ORIGIN_LABEL[i.dino_origin]) out += '<span class="pill tag-origin origin-' + esc(i.dino_origin) + '">' + ORIGIN_LABEL[i.dino_origin] + '</span>';
    if (i.is_neutered) out += '<span class="pill tag-neutered">Neutered</span>';
  } else if (i.type === 'blueprint') {
    if (GEAR_LABEL[i.gear_source]) out += '<span class="pill tag-gear gear-' + esc(i.gear_source) + '">' + GEAR_LABEL[i.gear_source] + '</span>';
    if (i.crafting_bonus !== null && i.crafting_bonus !== undefined && i.crafting_bonus !== '') out += '<span class="pill tag-bonus">+' + esc(i.crafting_bonus) + '% Craft Bonus</span>';
    if (i.crafted_by) out += '<span class="pill tag-crafter">Crafted by ' + esc(i.crafted_by) + '</span>';
  }
  return out;
}
function originMatch(i, f) {
  if (!f) return true;
  if (i.type !== 'dino') return false;
  if (f === 'neutered') return !!i.is_neutered;
  if (f === 'unspecified') return !ORIGIN_LABEL[i.dino_origin];
  return i.dino_origin === f;
}
function gearMatch(i, f) {
  if (!f) return true;
  if (i.type !== 'blueprint') return false;
  if (f === 'bonus') return i.crafting_bonus !== null && i.crafting_bonus !== undefined && i.crafting_bonus !== '';
  if (f === 'unspecified') return !GEAR_LABEL[i.gear_source];
  return i.gear_source === f;
}
// An imprinted dino defaults to Bred unless an origin (e.g. Cloned) is already set.
function withOriginDefault(d) {
  if (d && d.type === 'dino' && !d.dino_origin && Number(d.imprint_pct) > 0) d.dino_origin = 'bred';
  return d;
}

/* ---------------- v20261225-32: desktop Capture & Crop Screen ---------------- */
const CROP_KEY = 'ark_screen_crop_v1';
const screenCrop = { root: null, canvas: null, rect: null, stream: null, drag: null, onConfirm: null, fileName: 'screen-crop.jpg' };
function loadCropRect() {
  try {
    const r = JSON.parse(localStorage.getItem(CROP_KEY) || 'null');
    if (r && [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w > 0.02 && r.h > 0.02 && r.x >= 0 && r.y >= 0 && r.x + r.w <= 1.001 && r.y + r.h <= 1.001) return { x: r.x, y: r.y, w: r.w, h: r.h };
  } catch {}
  return { x: 0.2, y: 0.15, w: 0.6, h: 0.7 };
}
function saveCropRect(r) { try { localStorage.setItem(CROP_KEY, JSON.stringify({ x: r.x, y: r.y, w: r.w, h: r.h })); } catch {} }
// Pure crop math: normalized rect -> source pixels, output capped at 1920px without upscaling.
function cropPixels(rect, width, height, max = 1920) {
  const x = Math.max(0, Math.min(width - 1, Math.round(rect.x * width)));
  const y = Math.max(0, Math.min(height - 1, Math.round(rect.y * height)));
  const w = Math.max(1, Math.min(width - x, Math.round(rect.w * width)));
  const h = Math.max(1, Math.min(height - y, Math.round(rect.h * height)));
  const s = Math.min(1, max / Math.max(w, h));
  return { x, y, w, h, outW: Math.max(1, Math.round(w * s)), outH: Math.max(1, Math.round(h * s)) };
}
function stopScreenStream() {
  if (screenCrop.stream) { try { screenCrop.stream.getTracks().forEach(t => t.stop()); } catch {} }
  screenCrop.stream = null;
}
function closeScreenCrop() {
  stopScreenStream();
  if (screenCrop.root) { screenCrop.root.remove(); screenCrop.root = null; document.body.classList.remove('guided-open'); }
  screenCrop.canvas = null; screenCrop.drag = null;
}
window.addEventListener('pagehide', closeScreenCrop);
async function grabScreenFrame() {
  let stream;
  // v20261225-36: keep Ark Manager focused (on top) after the user picks the window to capture.
  // setFocusBehavior must be called BEFORE getDisplayMedia: the browser finalizes the focus
  // decision as the getDisplayMedia promise resolves, so a call after an await is too late.
  let controller = null;
  if (typeof CaptureController === 'function') { try { controller = new CaptureController(); } catch { controller = null; } }
  const applyFocusBehavior = () => {
    if (!controller || typeof controller.setFocusBehavior !== 'function') return;
    try { controller.setFocusBehavior('focus-capturing-application'); }
    catch (e) {
      if (e && (e instanceof TypeError || e.name === 'TypeError')) {
        try { controller.setFocusBehavior('no-focus-change'); } catch {}
      }
    }
  };
  const cancelled = (e) => !!(e && (e.name === 'NotAllowedError' || e.name === 'AbortError'));
  const badController = (e) => !!(e && (e instanceof TypeError || e.name === 'TypeError' || e.name === 'OverconstrainedError'));
  const grab = async (simple) => {
    const opts = simple ? { video: true } : { video: { cursor: 'never' }, audio: false };
    if (controller) opts.controller = controller;
    applyFocusBehavior(); // before the call, so the focus decision is not finalized yet
    try { return await navigator.mediaDevices.getDisplayMedia(opts); }
    catch (e) {
      if (controller && !cancelled(e) && badController(e)) {
        controller = null; // browser rejected the controller option: retry without it
        return await navigator.mediaDevices.getDisplayMedia(simple ? { video: true } : { video: { cursor: 'never' }, audio: false });
      }
      throw e;
    }
  };
  try { stream = await grab(false); }
  catch (e) {
    if (cancelled(e)) throw e;
    stream = await grab(true);
  }
  screenCrop.stream = stream;
  try {
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.srcObject = stream;
    await video.play().catch(() => {});
    const t0 = Date.now();
    while ((!video.videoWidth || video.readyState < 2) && Date.now() - t0 < 4000) await new Promise(r => setTimeout(r, 50));
    if (!video.videoWidth) throw new Error('Could not read the captured screen');
    // Give the browser a moment to paint the first real frame.
    await new Promise(r => setTimeout(r, 150));
    const c = document.createElement('canvas');
    c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0);
    video.srcObject = null;
    return c;
  } finally {
    stopScreenStream(); // stop sharing immediately so the browser's sharing bar disappears
  }
}
// Loads an image File/Blob onto a canvas (createImageBitmap, falling back to <img>).
async function imageFileToCanvas(file) {
  let bmp = null;
  if (typeof createImageBitmap === 'function') { try { bmp = await createImageBitmap(file); } catch {} }
  if (!bmp) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Could not read image')); img.src = url; });
      bmp = img;
    } finally { URL.revokeObjectURL(url); }
  }
  const c = document.createElement('canvas');
  c.width = bmp.width || bmp.naturalWidth; c.height = bmp.height || bmp.naturalHeight;
  c.getContext('2d').drawImage(bmp, 0, 0);
  if (typeof bmp.close === 'function') { try { bmp.close(); } catch {} }
  if (!c.width || !c.height) throw new Error('Could not read image');
  return c;
}
// v20261225-33: the crop modal works for a live screen frame (Capture & Crop Screen) or any
// canvas/image, with an optional confirm callback (Watch Folder Crop & Scan).
// opts: { source?: canvas|image|Blob|File, rect?, title?, hint?, confirmLabel?, fileName?, onConfirm?(file, info) }
async function openScreenCrop(opts = {}) {
  if (opts && (opts.nodeType || opts instanceof Blob)) opts = { source: opts };
  const source = opts.source || null;
  if (!source) {
    if (!authUser || !canCaptureScreen()) { toast('Screen capture is not available in this browser. Use Win+Shift+S, then Ctrl+V here.'); return; }
  } else if (!authUser) return;
  closeScreenCrop();
  let frame;
  try {
    if (!source) frame = await grabScreenFrame();
    else if (source instanceof Blob) frame = await imageFileToCanvas(source);
    else if (source instanceof HTMLCanvasElement) frame = source;
    else {
      frame = document.createElement('canvas');
      frame.width = source.width || source.naturalWidth; frame.height = source.height || source.naturalHeight;
      frame.getContext('2d').drawImage(source, 0, 0);
    }
  }
  catch (e) {
    if (source) { toast('Could not open that image for cropping'); return; }
    if (e && (e.name === 'NotAllowedError' || e.name === 'AbortError')) toast('Screen capture was cancelled');
    else toast('Could not capture the screen. Use Win+Shift+S, then Ctrl+V here.');
    return;
  }
  screenCrop.canvas = frame;
  screenCrop.onConfirm = typeof opts.onConfirm === 'function' ? opts.onConfirm : null;
  screenCrop.fileName = opts.fileName || (source ? 'watch-crop.jpg' : 'screen-crop.jpg');
  const want = opts.rect;
  screenCrop.rect = want && [want.x, want.y, want.w, want.h].every(Number.isFinite) && want.w > 0.02 && want.h > 0.02 ? { x: want.x, y: want.y, w: want.w, h: want.h } : loadCropRect();
  const title = opts.title || 'Crop Screen Capture';
  const root = document.createElement('div');
  root.className = 'crop-screen'; root.id = 'crop-screen';
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', title);
  root.innerHTML = '<div class="crop-head"><b>' + esc(title) + '</b><span class="small muted">' + esc(opts.hint || 'Drag the box around just the stats or tooltip, then scan only that area.') + '</span>' +
    '<span class="crop-dims" data-crop-dims title="Size of the cropped image that will be scanned"></span></div>' +
    '<div class="crop-stage"><div class="crop-holder"><img class="crop-img" alt="Captured screen" draggable="false">' +
    '<div class="crop-box" tabindex="0"><i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i></div></div></div>' +
    '<div class="crop-bar"><button type="button" class="btn" data-crop="cancel">Cancel</button>' +
    '<button type="button" class="btn" data-crop="full">Use Full Frame</button>' +
    '<button type="button" class="btn primary" data-crop="scan">' + esc(opts.confirmLabel || '✂️ Scan Cropped Area') + '</button></div>';
  document.body.appendChild(root);
  screenCrop.root = root;
  document.body.classList.add('guided-open');
  root.querySelector('.crop-img').src = frame.toDataURL('image/png');
  layoutCropBox();
  root.addEventListener('pointerdown', onCropDown);
  root.addEventListener('pointermove', onCropMove);
  root.addEventListener('pointerup', onCropUp);
  root.addEventListener('pointercancel', onCropUp);
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-crop]'); if (!b) return;
    const mode = b.dataset.crop;
    if (mode === 'cancel') { closeScreenCrop(); return; }
    await finishScreenCrop(mode === 'full');
  });
}
function updateCropDims() {
  const root = screenCrop.root, src = screenCrop.canvas; if (!root || !src) return;
  const el = root.querySelector('[data-crop-dims]'); if (!el) return;
  const p = cropPixels(screenCrop.rect, src.width, src.height);
  el.textContent = 'Crop: ' + p.outW + ' × ' + p.outH + ' px · full ' + src.width + ' × ' + src.height;
}
function layoutCropBox() {
  const root = screenCrop.root; if (!root) return;
  const box = root.querySelector('.crop-box'), r = screenCrop.rect;
  box.style.left = (r.x * 100) + '%'; box.style.top = (r.y * 100) + '%';
  box.style.width = (r.w * 100) + '%'; box.style.height = (r.h * 100) + '%';
  updateCropDims();
}
function onCropDown(e) {
  const box = e.target.closest('.crop-box');
  const holder = screenCrop.root && screenCrop.root.querySelector('.crop-holder');
  if (!holder) return;
  const handle = e.target.closest('[data-h]');
  if (!box && !e.target.closest('.crop-stage')) return;
  e.preventDefault();
  const hr = holder.getBoundingClientRect();
  screenCrop.drag = { mode: handle ? handle.dataset.h : box ? 'move' : 'new', sx: e.clientX, sy: e.clientY, start: { ...screenCrop.rect }, hr };
  if (!box && !handle) {
    const x = Math.min(1, Math.max(0, (e.clientX - hr.left) / hr.width)), y = Math.min(1, Math.max(0, (e.clientY - hr.top) / hr.height));
    screenCrop.drag.origin = { x, y };
  }
  try { screenCrop.root.setPointerCapture(e.pointerId); } catch {}
}
function onCropMove(e) {
  const d = screenCrop.drag; if (!d) return;
  const dx = (e.clientX - d.sx) / d.hr.width, dy = (e.clientY - d.sy) / d.hr.height;
  const s = d.start, min = 0.03;
  let r = { ...s };
  if (d.mode === 'move') {
    r.x = Math.min(1 - s.w, Math.max(0, s.x + dx)); r.y = Math.min(1 - s.h, Math.max(0, s.y + dy));
  } else if (d.mode === 'new') {
    const x = Math.min(1, Math.max(0, (e.clientX - d.hr.left) / d.hr.width)), y = Math.min(1, Math.max(0, (e.clientY - d.hr.top) / d.hr.height));
    r = { x: Math.min(x, d.origin.x), y: Math.min(y, d.origin.y), w: Math.abs(x - d.origin.x), h: Math.abs(y - d.origin.y) };
  } else {
    let l = s.x, t = s.y, rt = s.x + s.w, b = s.y + s.h;
    if (d.mode.includes('w')) l = Math.min(rt - min, Math.max(0, s.x + dx));
    if (d.mode.includes('e')) rt = Math.max(l + min, Math.min(1, s.x + s.w + dx));
    if (d.mode.includes('n')) t = Math.min(b - min, Math.max(0, s.y + dy));
    if (d.mode.includes('s')) b = Math.max(t + min, Math.min(1, s.y + s.h + dy));
    r = { x: l, y: t, w: rt - l, h: b - t };
  }
  screenCrop.rect = r;
  layoutCropBox();
}
function onCropUp() {
  const d = screenCrop.drag; if (!d) return;
  screenCrop.drag = null;
  if (d.mode === 'new' && (screenCrop.rect.w < 0.03 || screenCrop.rect.h < 0.03)) { screenCrop.rect = d.start; layoutCropBox(); }
  updateCropDims();
}
async function finishScreenCrop(full) {
  const src = screenCrop.canvas; if (!src) return;
  const rect = full ? { x: 0, y: 0, w: 1, h: 1 } : screenCrop.rect;
  if (!full) saveCropRect(rect);
  const p = cropPixels(rect, src.width, src.height);
  const c = document.createElement('canvas');
  c.width = p.outW; c.height = p.outH;
  c.getContext('2d').drawImage(src, p.x, p.y, p.w, p.h, 0, 0, p.outW, p.outH);
  const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
  const cb = screenCrop.onConfirm, fname = screenCrop.fileName || 'screen-crop.jpg';
  closeScreenCrop();
  if (!blob) { toast('Could not crop the capture'); return; }
  const file = new File([blob], fname, { type: 'image/jpeg' });
  if (cb) { await cb(file, { rect: { ...rect }, full, width: p.outW, height: p.outH, sourceWidth: src.width, sourceHeight: src.height }); return; }
  await handleFile(file);
}

/* ---------------- v20261225-33: Watch Folder Crop & Scan + saved auto-crop region ---------------- */
const WATCH_AUTOCROP_KEY = 'ark_manager_watch_autocrop';
const WATCH_AUTOCROP_PRESET_KEY = 'ark_manager_watch_autocrop_preset';
const WATCH_CROP_PRESETS = [
  { id: 'saved', label: 'Saved Custom' },
  { id: 'tooltip', label: 'Center Tooltip (50%×65%)', rect: { x: 0.25, y: 0.175, w: 0.5, h: 0.65 } },
  { id: 'left', label: 'Left Inventory (45%×80%)', rect: { x: 0, y: 0.1, w: 0.45, h: 0.8 } },
  { id: 'right', label: 'Right Inventory (45%×80%)', rect: { x: 0.55, y: 0.1, w: 0.45, h: 0.8 } },
  { id: 'cryopod', label: 'Cryopod / Center Box (42%×55%)', rect: { x: 0.29, y: 0.225, w: 0.42, h: 0.55 } },
];
const watchAutoCropOn = () => watchPref(WATCH_AUTOCROP_KEY);
function watchCropPresetId() {
  try { const v = localStorage.getItem(WATCH_AUTOCROP_PRESET_KEY); if (WATCH_CROP_PRESETS.some(p => p.id === v)) return v; } catch {}
  return 'saved';
}
function activeWatchCropRect() {
  const p = WATCH_CROP_PRESETS.find(x => x.id === watchCropPresetId());
  return p && p.rect ? { ...p.rect } : loadCropRect();
}
const watchCropPresetLabel = () => (WATCH_CROP_PRESETS.find(x => x.id === watchCropPresetId()) || WATCH_CROP_PRESETS[0]).label;
const cropPct = (n) => Math.round(n * 100) + '%';
const cropRectSummary = (r) => cropPct(r.x) + ',' + cropPct(r.y) + ' · ' + cropPct(r.w) + '×' + cropPct(r.h);
function setWatchCropPreset(id) {
  if (!WATCH_CROP_PRESETS.some(p => p.id === id)) return;
  try { localStorage.setItem(WATCH_AUTOCROP_PRESET_KEY, id); } catch {}
  refreshWatchUi();
}
function watchCropPresetsHtml() {
  const cur = watchCropPresetId(), saved = loadCropRect();
  return '<div class="watch-crop-presets" role="group" aria-label="Auto-crop region"><span class="small faint">Region:</span>' +
    WATCH_CROP_PRESETS.map(p => '<button type="button" class="btn sm watch-crop-preset' + (p.id === cur ? ' active' : '') + '" data-action="watch-crop-preset" data-preset="' + p.id + '" aria-pressed="' + (p.id === cur) + '">' +
      esc(p.label) + (p.id === 'saved' ? ' <span class="faint">' + esc(cropRectSummary(saved)) + '</span>' : '') + '</button>').join('') +
    '<span class="small faint">Saved Custom updates whenever you crop with Capture &amp; Crop Screen or ✂️ Crop &amp; Scan.</span></div>';
}
// Pure-ish helper: crop an image File to a normalized rect (output capped at 1920px) -> new JPEG File.
async function applyWatchAutoCrop(file, rect) {
  const src = await imageFileToCanvas(file);
  const p = cropPixels(rect || { x: 0, y: 0, w: 1, h: 1 }, src.width, src.height, 1920);
  const c = document.createElement('canvas');
  c.width = p.outW; c.height = p.outH;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, p.x, p.y, p.w, p.h, 0, 0, p.outW, p.outH);
  const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
  if (!blob) throw new Error('Could not crop image');
  const base = String(file.name || 'capture').replace(/\.[^.]+$/, '');
  return new File([blob], base + '-crop.jpg', { type: 'image/jpeg' });
}
async function cropScanQueued(id) {
  const q = watch.queue.find(x => x.id === id);
  if (!q || q.ini) return;
  if (aiPaused()) { toast('AI scanning is paused until the daily limit resets — ' + q.name + ' stays in the queue'); return; }
  if (scan.scanning || scan.saving) { toast('Wait for the current scan to finish'); return; }
  if (scan.draft && !confirm('Replace the unsaved scan you are reviewing with ' + q.name + '?')) return;
  let frame;
  try { frame = await imageFileToCanvas(q.file); }
  catch (e) { toast('Could not read ' + q.name); return; }
  await openScreenCrop({
    source: frame, rect: activeWatchCropRect(), title: '✂️ Crop & Scan · ' + q.name,
    hint: 'Drag the box around just the stats or tooltip, then scan only that area.',
    confirmLabel: '✂️ Scan Cropped Area', fileName: 'watch-crop.jpg',
    onConfirm: async (file, info) => {
      removeQueued(id);
      refreshWatchUi();
      if (route.view !== 'scan') location.hash = '#scan';
      await handleFile(file);
      // Crop & Scan scans right away, like the queue's Scan button.
      if (scan.image && !scan.scanning && !aiPaused()) await runScan();
    },
  });
}
window.ArkWatchCrop = { applyWatchAutoCrop, activeWatchCropRect, arkWatchNameOk, presets: WATCH_CROP_PRESETS, cropRectSummary };
window.ArkScreenCrop = { cropPixels, loadCropRect, open: openScreenCrop, isOpen: () => !!screenCrop.root, rect: () => screenCrop.rect && { ...screenCrop.rect }, streamActive: () => !!(screenCrop.stream && screenCrop.stream.getTracks().some(t => t.readyState === 'live')) };

/* ---------------- v20261225-32: Android PWA Share Target ---------------- */
const SHARE_CACHE = 'ark-share-target-v1';
let shareBusy = false;
function stripSharedFlag() {
  if (!/[?&]shared=1/.test(location.hash)) return;
  const h = location.hash.replace(/([?&])shared=1/, '').replace(/\?$/, '');
  history.replaceState(null, '', location.pathname + location.search + h);
}
async function consumeSharedFiles() {
  if (!authUser || shareBusy || !('caches' in window)) return;
  shareBusy = true;
  try {
    const flagged = /[?&]shared=1/.test(location.hash);
    if (!(await caches.has(SHARE_CACHE))) { if (flagged) stripSharedFlag(); return; }
    const cache = await caches.open(SHARE_CACHE);
    const keys = (await cache.keys()).sort((a, b) => a.url.localeCompare(b.url, undefined, { numeric: true }));
    const files = [];
    for (const k of keys) {
      const res = await cache.match(k);
      await cache.delete(k);
      if (!res) continue;
      const blob = await res.blob();
      let name = 'shared';
      try { name = decodeURIComponent(res.headers.get('X-Filename') || 'shared'); } catch {}
      files.push(new File([blob], name, { type: (res.headers.get('Content-Type') || blob.type || '').split(';')[0] }));
    }
    if (flagged) stripSharedFlag();
    if (!files.length) { if (flagged) toast('No shared file was received. Try sharing it again.'); return; }
    if (scan.draft || scan.editing) { scan = freshScan(); }
    if (route.view !== 'scan') { location.hash = '#scan'; parseHash(); }
    const inis = files.filter(f => /\.ini$/i.test(f.name) || (/text\/plain/.test(f.type) && !/\.(png|jpe?g|webp)$/i.test(f.name)));
    const images = files.filter(f => !inis.includes(f) && ((f.type || '').startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(f.name)));
    if (inis.length > 1) await importDinoIniFiles(inis);
    else if (inis.length) await handleIni(inis[0]);
    else if (images.length) { await handleFile(images[0]); toast('Shared file received — tap Scan with AI'); }
    else toast('Shared file is not an image or Dino Export .ini');
    render();
  } catch (e) { console.warn('share target', e); }
  finally { shareBusy = false; }
}

boot();
})();
