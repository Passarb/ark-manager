import { requireAuth, json, fail, readJson, now, OWNER_ID } from '../_helpers.js';
import { envAllowlist, isOpenSignup } from '../auth/_session.js';
import { str } from '../_items.js';

async function owner(request, env) {
  const { user, response } = await requireAuth(request, env);
  if (response) return { response };
  if (user.id !== OWNER_ID) return { response: fail(403, 'Owner only') };
  return { user };
}

async function state(env) {
  const entries = (await env.DB.prepare(
    'SELECT a.discord_id, a.note, a.created_at, u.username, u.last_seen_at FROM allowlist a LEFT JOIN users u ON u.id = a.discord_id ORDER BY a.created_at'
  ).all()).results;
  const setting = await env.DB.prepare("SELECT value FROM app_settings WHERE key = 'open_signup'").first();
  return {
    owner_id: OWNER_ID,
    entries,
    env_ids: envAllowlist(env),
    open_signup: setting?.value === 'true',
    env_open_signup: isOpenSignup(env),
  };
}

export async function onRequestGet({ request, env }) {
  const { response } = await owner(request, env);
  return response || json(await state(env));
}

export async function onRequestPost({ request, env }) {
  const { user, response } = await owner(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const id = str(b && b.discord_id, 32);
  if (!/^\d{17,20}$/.test(id)) return fail(400, 'A Discord User ID is 17 to 20 digits');
  await env.DB.prepare(
    'INSERT INTO allowlist (discord_id, note, added_by, created_at) VALUES (?1,?2,?3,?4) ON CONFLICT(discord_id) DO UPDATE SET note = ?2'
  ).bind(id, str(b.note, 80) || null, user.id, now()).run();
  return json(await state(env), 201);
}

export async function onRequestDelete({ request, env }) {
  const { response } = await owner(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const id = str(b && b.discord_id, 32);
  if (id === OWNER_ID) return fail(400, 'The owner cannot be removed');
  await env.DB.prepare('DELETE FROM allowlist WHERE discord_id = ?').bind(id).run();
  return json(await state(env));
}

export async function onRequestPatch({ request, env }) {
  const { response } = await owner(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  if (!b || typeof b.open_signup !== 'boolean') return fail(400, 'open_signup must be true or false');
  await env.DB.prepare("INSERT INTO app_settings (key, value) VALUES ('open_signup', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1")
    .bind(String(b.open_signup)).run();
  return json(await state(env));
}
