// /api/admin/ai-quota: owner-only view, pause and clear of the AI daily-cap flags (Workers AI + Gemini fallback).
import { requireAuth, json, fail, readJson } from '../_helpers.js';
import { OWNER_ID } from '../auth/_session.js';
import { getAiQuotaStatus, clearAiQuotaPause, pauseProviders, readWorkersQuota, readGeminiQuota, workersAiActive, geminiConfigured, AI_QUOTA_KEY, GEMINI_QUOTA_KEY } from '../_ai_quota.js';

async function owner(request, env) {
  const { user, response } = await requireAuth(request, env);
  if (response) return { response };
  if (user.id !== OWNER_ID) return { response: fail(403, 'Owner only') };
  return { user };
}

async function state(env) {
  let stored = null;
  try { stored = env.IMAGES ? await env.IMAGES.get(AI_QUOTA_KEY) : null; } catch {}
  let storedGemini = null;
  try { storedGemini = env.IMAGES ? await env.IMAGES.get(GEMINI_QUOTA_KEY) : null; } catch {}
  const safe = (x) => { try { return x ? JSON.parse(x) : null; } catch { return null; } };
  return {
    ai_quota: await getAiQuotaStatus(env), workers_ai_active: workersAiActive(env), gemini_configured: geminiConfigured(env),
    stored: safe(stored), stored_gemini: safe(storedGemini),
    workers_ai: await readWorkersQuota(env), gemini: await readGeminiQuota(env),
  };
}

export async function onRequestGet({ request, env }) {
  const { response } = await owner(request, env);
  if (response) return response;
  return json(await state(env));
}

// POST { action: 'clear' } resumes AI scanning immediately and clears BOTH status:ai_quota_exhausted and
//   status:gemini_quota_exhausted.
// POST { action: 'pause' } pauses both providers (optional provider: 'cloudflare' | 'gemini' pauses just one).
export async function onRequestPost({ request, env }) {
  const { response } = await owner(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const action = b && b.action;
  if (action === 'clear') await clearAiQuotaPause(env);
  else if (action === 'pause') {
    const prov = b.provider ? String(b.provider) : null;
    if (prov && !['cloudflare', 'workers-ai', 'gemini'].includes(prov)) return fail(400, 'provider must be cloudflare or gemini');
    await pauseProviders(env, prov);
  }
  else return fail(400, 'action must be clear or pause');
  return json({ ok: true, ...(await state(env)) });
}

export async function onRequestDelete({ request, env }) {
  const { response } = await owner(request, env);
  if (response) return response;
  await clearAiQuotaPause(env);
  return json({ ok: true, ...(await state(env)) });
}
