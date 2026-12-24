import { requireAuth, json, fail, readJson, now } from '../_helpers.js';
import { str } from '../_items.js';
import { tribeState, membershipOf, slotError } from './_tribes.js';

export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const code = str(b && b.code, 16).toUpperCase();
  const invite = await env.DB.prepare(
    'SELECT i.tribe_id, t.name, t.environment FROM tribe_invites i JOIN tribes t ON t.id = i.tribe_id WHERE i.code = ? AND (i.expires_at IS NULL OR i.expires_at > ?) AND (i.max_uses IS NULL OR i.uses < i.max_uses)'
  ).bind(code, now()).first();
  if (!invite) return fail(404, 'That invite link is invalid or has expired');
  if (await membershipOf(env, user.id, invite.tribe_id)) return json({ ...(await tribeState(request, env, user)), alreadyMember: true, joined_id: invite.tribe_id });
  const slot = await slotError(env, user.id, invite.environment);
  if (slot) return fail(409, slot);
  const claimed = await env.DB.prepare('UPDATE tribe_invites SET uses = uses + 1 WHERE code = ? AND (max_uses IS NULL OR uses < max_uses) RETURNING code').bind(code).first();
  if (!claimed) return fail(404, 'That invite link has reached its limit');
  try {
    await env.DB.prepare("INSERT INTO tribe_memberships (tribe_id, user_id, role, joined_at) VALUES (?,?,'Member',?)").bind(invite.tribe_id, user.id, now()).run();
  } catch (e) {
    if (/official environment|UNIQUE/i.test(String(e && e.message))) return fail(409, 'You are already in a tribe in this official environment.');
    throw e;
  }
  return json({ ...(await tribeState(request, env, user)), joined_id: invite.tribe_id });
}
