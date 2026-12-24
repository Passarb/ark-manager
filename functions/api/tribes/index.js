import { requireAuth, json, fail, readJson, newId, now } from '../_helpers.js';
import { str } from '../_items.js';
import { tribeState, TRIBE_ENVS, ENV_LABEL, slotError, cleanCluster, membershipOf } from './_tribes.js';

export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  return json(await tribeState(request, env, user));
}

// Creates a tribe in one environment (optional unofficial cluster).
export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const name = str(b && b.name, 40);
  if (name.length < 2) return fail(400, 'Tribe name must be at least 2 characters');
  const environment = b.environment === undefined || b.environment === '' ? 'official_pve' : b.environment;
  if (environment === 'single_player') return fail(400, 'Single Player is solo-only; tribes live in Official or Unofficial environments');
  if (!TRIBE_ENVS.includes(environment)) return fail(400, 'Unknown tribe environment');
  const slot = await slotError(env, user.id, environment);
  if (slot) return fail(409, slot);
  const id = newId('trb');
  const t = now();
  try {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO tribes (id, name, owner_id, created_at, environment, cluster_name) VALUES (?,?,?,?,?,?)').bind(id, name, user.id, t, environment, cleanCluster(environment, b.cluster_name)),
      env.DB.prepare("INSERT INTO tribe_memberships (tribe_id, user_id, role, joined_at) VALUES (?,?,'Owner',?)").bind(id, user.id, t),
    ]);
  } catch (e) {
    if (/official environment|UNIQUE/i.test(String(e && e.message))) return fail(409, `You are already in a tribe on ${ENV_LABEL[environment]}.`);
    throw e;
  }
  return json({ ...(await tribeState(request, env, user)), created_id: id }, 201);
}

// Renames a tribe (tribe Owner only): { tribe_id, name }.
export async function onRequestPatch({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const m = await membershipOf(env, user.id, str(b && b.tribe_id, 60));
  if (!m) return fail(404, 'Tribe not found');
  if (m.role !== 'Owner') return fail(403, 'Only the tribe Owner can rename the tribe');
  const name = str(b.name, 40);
  if (name.length < 2) return fail(400, 'Tribe name must be at least 2 characters');
  await env.DB.batch([
    env.DB.prepare('UPDATE tribes SET name = ? WHERE id = ?').bind(name, m.tribe_id),
    env.DB.prepare('UPDATE items SET tribe_name = ? WHERE tribe_id = ?').bind(name, m.tribe_id),
  ]);
  return json(await tribeState(request, env, user));
}
