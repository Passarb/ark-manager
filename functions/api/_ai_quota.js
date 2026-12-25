// Shared Workers AI daily-cap cooldown (v20261225-15).
// When Cloudflare Workers AI reports error 4006 (daily free neuron allocation used up), AI screenshot
// scanning pauses until the next 00:00 UTC. The flag lives in the IMAGES KV namespace and expires by itself
// at that reset, so no D1 migration or cleanup job is needed. If xAI or Gemini is configured, those providers
// serve scans instead, so a Workers AI cap never pauses anything.

export const AI_QUOTA_KEY = 'status:ai_quota_exhausted';
export const AI_QUOTA_MESSAGE = 'AI screenshot scanning is temporarily paused until the daily limit resets.';

// True when the active vision provider is Cloudflare Workers AI (same order as provider() in scan.js).
export function workersAiActive(env) {
  return !env.XAI_API_KEY && !env.GEMINI_API_KEY && !!env.AI;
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

export async function getAiQuotaStatus(env) {
  if (!workersAiActive(env) || !env.IMAGES) return { paused: false };
  let raw = null;
  try { raw = await env.IMAGES.get(AI_QUOTA_KEY); } catch (e) { console.error('ai quota read failed', String((e && e.message) || e)); }
  if (!raw) return { paused: false };
  let v = {};
  try { v = JSON.parse(raw) || {}; } catch {}
  const resets = Date.parse(v.resets_at || '');
  if (Number.isFinite(resets) && resets <= Date.now()) return { paused: false };
  return { paused: true, resets_at: v.resets_at || nextUtcMidnightIso(), exhausted_at: v.exhausted_at || null, reason: 'daily_limit' };
}

export async function tripAiQuotaPause(env, detail) {
  if (!workersAiActive(env) || !env.IMAGES) return { paused: false };
  const nowMs = Date.now();
  const resetsMs = nextUtcMidnight(nowMs);
  const value = { exhausted_at: new Date(nowMs).toISOString(), resets_at: new Date(resetsMs).toISOString(), reason: 'daily_limit', detail: String(detail || '').slice(0, 300) };
  // KV requires expirations at least 60 s out; right at midnight, keep the flag for 60 s at most.
  const expiration = Math.max(Math.floor(resetsMs / 1000), Math.floor(nowMs / 1000) + 60);
  try { await env.IMAGES.put(AI_QUOTA_KEY, JSON.stringify(value), { expiration }); }
  catch (e) { console.error('ai quota write failed', String((e && e.message) || e)); }
  return { paused: true, resets_at: value.resets_at, exhausted_at: value.exhausted_at, reason: 'daily_limit' };
}

export async function clearAiQuotaPause(env) {
  if (env.IMAGES) await env.IMAGES.delete(AI_QUOTA_KEY);
  return { paused: false };
}

export function aiQuotaPausedResponse(status) {
  return new Response(JSON.stringify({ ok: false, error: AI_QUOTA_MESSAGE, code: 'ai_quota_exhausted', resets_at: status.resets_at, ai_quota: status }), {
    status: 503,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': String(Math.max(60, Math.ceil((Date.parse(status.resets_at) - Date.now()) / 1000) || 60)) },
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
