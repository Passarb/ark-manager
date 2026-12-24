import { requireAuth, json, fail, readJson, membership, newId, now } from '../_helpers.js';
import { str } from '../_items.js';
import { tribeState, attachItems } from './_tribes.js';

export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  return json(await tribeState(request, env, user));
}

// Creates a tribe, or renames the current one (tribe Owner only).
export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const name = str(b && b.name, 40);
  if (name.length < 2) return fail(400, 'Tribe name must be at least 2 characters');
  const m = await membership(env, user.id);
  if (m) {
    if (m.role !== 'Owner') return fail(403, 'Only the tribe Owner can rename the tribe');
    await env.DB.batch([
      env.DB.prepare('UPDATE tribes SET name = ? WHERE id = ?').bind(name, m.tribe_id),
      env.DB.prepare('UPDATE items SET tribe_name = ? WHERE tribe_id = ?').bind(name, m.tribe_id),
    ]);
  } else {
    const id = newId('trb');
    const t = now();
    await env.DB.batch([
      env.DB.prepare('INSERT INTO tribes (id, name, owner_id, created_at) VALUES (?,?,?,?)').bind(id, name, user.id, t),
      env.DB.prepare("INSERT INTO tribe_members (tribe_id, user_id, role, joined_at) VALUES (?,?,'Owner',?)").bind(id, user.id, t),
      attachItems(env, user.id, id, name),
    ]);
  }
  return json(await tribeState(request, env, user), m ? 200 : 201);
}
