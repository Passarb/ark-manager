import { requireAuth, json, fail, readJson, membership, now } from '../_helpers.js';
import { str } from '../_items.js';
import { tribeState, attachItems } from './_tribes.js';

export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const code = str(b && b.code, 16).toUpperCase();
  const invite = await env.DB.prepare(
    'SELECT i.tribe_id, t.name FROM tribe_invites i JOIN tribes t ON t.id = i.tribe_id WHERE i.code = ? AND (i.expires_at IS NULL OR i.expires_at > ?) AND (i.max_uses IS NULL OR i.uses < i.max_uses)'
  ).bind(code, now()).first();
  if (!invite) return fail(404, 'That invite link is invalid or has expired');
  const m = await membership(env, user.id);
  if (m) {
    if (m.tribe_id === invite.tribe_id) return json({ ...(await tribeState(request, env, user)), alreadyMember: true });
    return fail(409, `You are already in "${m.name}". Leave that tribe first.`);
  }
  const claimed = await env.DB.prepare('UPDATE tribe_invites SET uses = uses + 1 WHERE code = ? AND (max_uses IS NULL OR uses < max_uses) RETURNING code').bind(code).first();
  if (!claimed) return fail(404, 'That invite link has reached its limit');
  await env.DB.batch([
    env.DB.prepare("INSERT INTO tribe_members (tribe_id, user_id, role, joined_at) VALUES (?,?,'Member',?)").bind(invite.tribe_id, user.id, now()),
    attachItems(env, user.id, invite.tribe_id, invite.name),
  ]);
  return json(await tribeState(request, env, user));
}
