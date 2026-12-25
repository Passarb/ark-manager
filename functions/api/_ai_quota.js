// Shared AI daily-cap cooldown (v20261225-15, Gemini fallback v20261225-24).
// When Cloudflare Workers AI reports error 4006 (daily free neuron allocation used up), the flag
// status:ai_quota_exhausted is stored in the IMAGES KV namespace until the next 00:00 UTC.
// v20261225-24: while that flag is set, scans fall back to Google Gemini when GEMINI_API_KEY is configured.
// AI scanning pauses (ai_quota.paused / ai_quota.exhausted = true) ONLY when Workers AI is exhausted AND
// (no GEMINI_API_KEY is configured OR Gemini is also exhausted, status:gemini_quota_exhausted, until the next
// midnight Pacific = 08:00 UTC). Both flags expire by themselves, so no D1 migration or cleanup job is needed.

export const AI_QUOTA_KEY = 'status:ai_quota_exhausted';
export const GEMINI_QUOTA_KEY = 'status:gemini_quota_exhausted';
export const AI_QUOTA_MESSAGE = 'AI screenshot scanning is temporarily paused until the daily limit resets.';

export const geminiConfigured = (env) => !!(env && env.GEMINI_API_KEY && String(env.GEMINI_API_KEY).trim());

// True when Cloudflare Workers AI is the primary vision provider (xAI, if configured, still comes first).
export function workersAiActive(env) {
  return !env.XAI_API_KEY && !!(env.AI || env.__aiMock || env.AI_MOCK);
}

export function isQuotaError(errOrText) {
  if (errOrText === null || errOrText === undefined) return false;
  const parts = [];
  if (typeof errOrText === 'object') {
    for (const k of ['message', 'code', 'status', 'error']) if (errOrText[k] !== undefined) parts.push(typeof errOrText[k] === 'object' ? JSON.stringify(errOrText[k]) : String(errOrText[k]));
    if (errOrText.cause) parts.push(String(errOrText.cause.message || errOrText.cause));
    try { parts.push(JSON.stringify(errOrText)); } catch {}
  } else parts.push(String(errOrText));
  const text = parts.join(' ');
  if (/\b4006\b/.test(text)) return true;
  return /daily free allocation|neuron allocation|allocation of .* neurons|quota (?:has been )?exceeded|exceeded .* quota/i.test(text);
}

export function nextUtcMidnight(from = Date.now()) {
  const d = new Date(from);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
}
export const nextUtcMidnightIso = (from) => new Date(nextUtcMidnight(from)).toISOString();
export const nextUtcMidnightEpoch = (from) => Math.floor(nextUtcMidnight(from) / 1000);

// Next midnight Pacific. Pacific is UTC-8 (PST) or UTC-7 (PDT); compute from the LA wall clock so DST is handled.
export function nextPacificMidnight(from = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(from));
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  const sinceMidnight = ((get('hour') % 24) * 3600 + get('minute') * 60 + get('second')) * 1000 + (from % 1000);
  // Walk forward in 1 h steps from the naive +24h guess is unnecessary: midnight is 24h minus elapsed, but DST
  // days are 23/25 h. Probe the candidate and correct by the wall-clock offset.
  let candidate = from - sinceMidnight + 86400000;
  const p2 = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(candidate));
  const h = Number(p2.find((p) => p.type === 'hour').value) % 24, m = Number(p2.find((p) => p.type === 'minute').value);
  const off = h * 60 + m; // minutes past local midnight at the candidate
  if (off !== 0) candidate += (off <= 720 ? -off : 1440 - off) * 60000;
  return candidate;
}
export const nextPacificMidnightIso = (from) => new Date(nextPacificMidnight(from)).toISOString();

async function readFlag(env, key, defaultResetIso) {
  if (!env || !env.IMAGES) return { exhausted: false };
  let raw = null;
  try { raw = await env.IMAGES.get(key); } catch (e) { console.error('ai quota read failed', String((e && e.message) || e)); }
  if (!raw) return { exhausted: false };
  let v = {};
  try { v = JSON.parse(raw) || {}; } catch {}
  const resets = Date.parse(v.resets_at || '');
  if (Number.isFinite(resets) && resets <= Date.now()) return { exhausted: false };
  return { exhausted: true, resets_at: v.resets_at || defaultResetIso(), exhausted_at: v.exhausted_at || null, reason: 'daily_limit' };
}

// Raw Workers AI flag, independent of any fallback.
export const readWorkersQuota = (env) => readFlag(env, AI_QUOTA_KEY, nextUtcMidnightIso);
// Raw Gemini flag.
export const readGeminiQuota = (env) => readFlag(env, GEMINI_QUOTA_KEY, nextPacificMidnightIso);

// Effective status shown to the app. paused === exhausted (kept for backwards compatibility).
export async function getAiQuotaStatus(env) {
  if (env && env.XAI_API_KEY) return { paused: false, exhausted: false };
  const w = await readWorkersQuota(env);
  const hasWorkers = !!(env && (env.AI || env.__aiMock || env.AI_MOCK));
  const gem = geminiConfigured(env);
  if (!w.exhausted) {
    if (hasWorkers) return { paused: false, exhausted: false, fallback_active: false, provider: 'cloudflare' };
    if (gem) {
      const g = await readGeminiQuota(env);
      if (!g.exhausted) return { paused: false, exhausted: false, fallback_active: false, provider: 'gemini' };
      return { paused: true, exhausted: true, resets_at: g.resets_at, exhausted_at: g.exhausted_at, reason: 'daily_limit', fallback_active: false, provider: 'gemini' };
    }
    return { paused: false, exhausted: false };
  }
  const base = { resets_at: w.resets_at, exhausted_at: w.exhausted_at, reason: 'daily_limit' };
  if (gem) {
    const g = await readGeminiQuota(env);
    if (!g.exhausted) return { paused: false, exhausted: false, ...base, fallback_active: true, provider: 'gemini', workers_ai_exhausted: true };
    // Both out: scanning resumes as soon as either provider resets.
    const resets = Date.parse(g.resets_at) < Date.parse(w.resets_at) ? g.resets_at : w.resets_at;
    return { paused: true, exhausted: true, ...base, resets_at: resets, fallback_active: false, provider: null, workers_ai_exhausted: true, gemini_exhausted: true, gemini_resets_at: g.resets_at };
  }
  return { paused: true, exhausted: true, ...base, fallback_active: false, provider: null, workers_ai_exhausted: true };
}

async function putFlag(env, key, resetsMs, detail, extra = {}) {
  const nowMs = Date.now();
  const value = { exhausted_at: new Date(nowMs).toISOString(), resets_at: new Date(resetsMs).toISOString(), reason: 'daily_limit', detail: String(detail || '').slice(0, 300), ...extra };
  // KV requires expirations at least 60 s out; right at the reset, keep the flag for 60 s at most.
  const expiration = Math.max(Math.floor(resetsMs / 1000), Math.floor(nowMs / 1000) + 60);
  try { await env.IMAGES.put(key, JSON.stringify(value), { expiration }); }
  catch (e) { console.error('ai quota write failed', String((e && e.message) || e)); }
  return value;
}

// Records that Workers AI hit its daily cap. Always stored (even when Gemini can take over) so later scans go
// straight to Gemini. Returns the EFFECTIVE status after the trip.
export async function tripAiQuotaPause(env, detail) {
  if (!env || !env.IMAGES || env.XAI_API_KEY) return { paused: false, exhausted: false };
  await putFlag(env, AI_QUOTA_KEY, nextUtcMidnight(Date.now()), detail);
  return getAiQuotaStatus(env);
}

export async function tripGeminiQuotaPause(env, detail) {
  if (env && env.IMAGES) await putFlag(env, GEMINI_QUOTA_KEY, nextPacificMidnight(Date.now()), detail);
  return getAiQuotaStatus(env);
}

// Owner pause: pauses the given provider ('cloudflare' | 'gemini') or both when omitted.
export async function pauseProviders(env, provider) {
  if (!env || !env.IMAGES) return getAiQuotaStatus(env);
  if (!provider || provider === 'cloudflare' || provider === 'workers-ai') await putFlag(env, AI_QUOTA_KEY, nextUtcMidnight(Date.now()), 'paused by owner');
  if (!provider || provider === 'gemini') await putFlag(env, GEMINI_QUOTA_KEY, nextPacificMidnight(Date.now()), 'paused by owner');
  return getAiQuotaStatus(env);
}

// Clears BOTH provider flags.
export async function clearAiQuotaPause(env) {
  if (env && env.IMAGES) {
    await env.IMAGES.delete(AI_QUOTA_KEY);
    await env.IMAGES.delete(GEMINI_QUOTA_KEY);
  }
  return { paused: false, exhausted: false };
}

export function aiQuotaPausedResponse(status) {
  status = status || { paused: true, exhausted: true, resets_at: nextUtcMidnightIso() };
  return new Response(JSON.stringify({ ok: false, error: AI_QUOTA_MESSAGE, code: 'ai_quota_exhausted', resets_at: status.resets_at, ai_quota: status }), {
    status: 503,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': String(Math.max(60, Math.ceil((Date.parse(status.resets_at) - Date.now()) / 1000) || 60)) },
  });
}

export function aiBusyResponse() {
  return new Response(JSON.stringify({ ok: false, error: 'AI scanner is busy — please try again in a few seconds', code: 'ai_busy' }), {
    status: 429,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '5' },
  });
}

// Local tests only: on localhost, AI_MOCK=quota simulates Workers AI error 4006 and AI_MOCK=ok returns a canned
// dino, so tests never spend real Workers AI neurons. Ignored on every deployed hostname.
export function localAiMock(env, request) {
  if (!env.AI_MOCK || !request) return null;
  const host = new URL(request.url).hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') return null;
  return String(env.AI_MOCK);
}
