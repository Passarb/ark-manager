// /api/admin/ai-quota: owner-only view and clear of the Workers AI daily-cap pause.
import { requireAuth, json, fail, readJson } from '../_helpers.js';
import { OWNER_ID } from '../auth/_session.js';
import { getAiQuotaStatus, clearAiQuotaPause, tripAiQuotaPause, workersAiActive, AI_QUOTA_KEY } from '../_ai_quota.js';

async function owner(request, env) {
  const { user, response } = await requireAuth(request, env);
  if (response) return { response };
  if (user.id !== OWNER_ID) return { response: fail(403, 'Owner only') };
  return { user };
}

async function state(env) {
  let stored = null;
  try { stored = env.IMAGES ? await env.IMAGES.get(AI_QUOTA_KEY) : null; } catch {}
  return { ai_quota: await getAiQuotaStatus(env), workers_ai_active: workersAiActive(env), stored: stored ? JSON.parse(stored) : null };
}

export async function onRequestGet({ request, env }) {
  const { response } = await owner(request, env);
  if (response) return response;
  return json(await state(env));
}

// POST { action: 'clear' } resumes AI scanning immediately (for example after upgrading Workers AI).
// POST { action: 'pause' } sets the pause until the next 00:00 UTC.
export async function onRequestPost({ request, env }) {
  const { response } = await owner(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const action = b && b.action;
  if (action === 'clear') await clearAiQuotaPause(env);
  else if (action === 'pause') await tripAiQuotaPause(env, 'paused by owner');
  else return fail(400, 'action must be clear or pause');
  return json({ ok: true, ...(await state(env)) });
}

export async function onRequestDelete({ request, env }) {
  const { response } = await owner(request, env);
  if (response) return response;
  await clearAiQuotaPause(env);
  return json({ ok: true, ...(await state(env)) });
}
