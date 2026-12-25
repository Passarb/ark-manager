import { requireAuth, json, fail, readJson } from '../_helpers.js';
import { str } from '../_items.js';
import { tribeState, detachItems, detachCharacters, detachServers, membershipOf, memberships } from './_tribes.js';

async function context(request, env) {
  const { user, response } = await requireAuth(request, env);
  if (response) return { response };
  const b = (await readJson(request, 2000)) || {};
  let tribeId = str(b.tribe_id, 60);
  if (!tribeId) {
    const ms = await memberships(env, user.id);
    if (ms.length > 1) return { response: fail(400, 'tribe_id is required') };
    tribeId = ms[0] ? ms[0].tribe_id : '';
  }
  const m = await membershipOf(env, user.id, tribeId);
  if (!m) return { response: fail(404, 'You are not in that tribe') };
  const targetId = str(b.user_id, 32) || user.id;
  const target = await env.DB.prepare('SELECT user_id, role FROM tribe_memberships WHERE tribe_id = ? AND user_id = ?').bind(m.tribe_id, targetId).first();
  if (!target) return { response: fail(404, 'That member is not in this tribe') };
  return { user, m, b, target };
}

export async function onRequestPatch({ request, env }) {
  const { user, m, b, target, response } = await context(request, env);
  if (response) return response;
  if (m.role !== 'Owner' && m.role !== 'Admin') return fail(403, 'Only a tribe Owner or Admin can change roles');
  if (target.role === 'Owner') return fail(403, "The tribe Owner's role cannot be changed");
  if (b.role !== 'Admin' && b.role !== 'Member') return fail(400, 'role must be Admin or Member');
  await env.DB.prepare('UPDATE tribe_memberships SET role = ? WHERE tribe_id = ? AND user_id = ?').bind(b.role, m.tribe_id, target.user_id).run();
  return json(await tribeState(request, env, user));
}

// Remove a member (Owner/Admin), or leave the tribe (anyone, by omitting user_id). { tribe_id, user_id? }
export async function onRequestDelete({ request, env }) {
  const { user, m, target, response } = await context(request, env);
  if (response) return response;
  if (target.user_id !== user.id) {
    if (m.role !== 'Owner' && m.role !== 'Admin') return fail(403, 'Only a tribe Owner or Admin can remove members');
    if (target.role === 'Owner') return fail(403, 'The tribe Owner cannot be removed');
  }
  const statements = [
    env.DB.prepare('DELETE FROM tribe_memberships WHERE tribe_id = ? AND user_id = ?').bind(m.tribe_id, target.user_id),
    detachItems(env, target.user_id, m.tribe_id),
    detachCharacters(env, target.user_id, m.tribe_id),
    detachServers(env, target.user_id, m.tribe_id),
    env.DB.prepare('DELETE FROM tribe_invites WHERE tribe_id = ? AND created_by = ?').bind(m.tribe_id, target.user_id),
  ];
  if (target.role === 'Owner') {
    // Hand the tribe to the longest-standing Admin (else member); delete it if nobody is left.
    const heir = await env.DB.prepare(
      "SELECT user_id FROM tribe_memberships WHERE tribe_id = ? AND user_id != ? ORDER BY CASE role WHEN 'Admin' THEN 0 ELSE 1 END, joined_at LIMIT 1"
    ).bind(m.tribe_id, target.user_id).first();
    if (heir) {
      statements.push(
        env.DB.prepare("UPDATE tribe_memberships SET role = 'Owner' WHERE tribe_id = ? AND user_id = ?").bind(m.tribe_id, heir.user_id),
        env.DB.prepare('UPDATE tribes SET owner_id = ? WHERE id = ?').bind(heir.user_id, m.tribe_id),
      );
    } else {
      statements.push(
        env.DB.prepare('DELETE FROM tribe_invites WHERE tribe_id = ?').bind(m.tribe_id),
        env.DB.prepare('UPDATE items SET tribe_id = NULL, tribe_name = NULL WHERE tribe_id = ?').bind(m.tribe_id),
        env.DB.prepare('UPDATE characters SET tribe_id = NULL WHERE tribe_id = ?').bind(m.tribe_id),
        env.DB.prepare('DELETE FROM server_tribe_memberships WHERE tribe_id = ?').bind(m.tribe_id),
        env.DB.prepare('DELETE FROM tribe_join_requests WHERE tribe_id = ?').bind(m.tribe_id),
        env.DB.prepare('DELETE FROM tribes WHERE id = ?').bind(m.tribe_id),
      );
    }
  }
  await env.DB.batch(statements);
  return json(await tribeState(request, env, user));
}
