import { membership, now } from '../_helpers.js';

export const INVITE_DAYS = 14;
export const INVITE_MAX_USES = 25;

export const inviteLink = (request, code) => `${new URL(request.url).origin}/#join=${code}`;

export async function tribeState(request, env, user) {
  const m = await membership(env, user.id);
  if (!m) return { tribe: null, members: [], invites: [] };
  const members = (await env.DB.prepare(
    `SELECT m.user_id, m.role, m.joined_at, u.username, u.display_name, u.avatar_url FROM tribe_members m LEFT JOIN users u ON u.id = m.user_id
     WHERE m.tribe_id = ? ORDER BY CASE m.role WHEN 'Owner' THEN 0 WHEN 'Admin' THEN 1 ELSE 2 END, m.joined_at`
  ).bind(m.tribe_id).all()).results.map((r) => ({
    user_id: r.user_id, role: r.role, joined_at: r.joined_at,
    handle: '@' + (r.username || r.user_id), name: r.display_name || r.username || 'Member', avatarUrl: r.avatar_url,
  }));
  let invites = [];
  if (m.role === 'Owner' || m.role === 'Admin') {
    invites = (await env.DB.prepare(
      'SELECT code, expires_at, max_uses, uses FROM tribe_invites WHERE tribe_id = ? AND (expires_at IS NULL OR expires_at > ?) AND (max_uses IS NULL OR uses < max_uses) ORDER BY created_at DESC LIMIT 10'
    ).bind(m.tribe_id, now()).all()).results.map((i) => ({ ...i, link: inviteLink(request, i.code) }));
  }
  return { tribe: { id: m.tribe_id, name: m.name, owner_id: m.owner_id, my_role: m.role }, members, invites };
}

// Existing items follow their owner into a tribe (private ones stay private).
export const attachItems = (env, userId, tribeId, name) =>
  env.DB.prepare('UPDATE items SET tribe_id = ?, tribe_name = ? WHERE owner_id = ?').bind(tribeId, name, userId);
// Leaving: items leave with the owner and stop being tribe-visible.
export const detachItems = (env, userId) =>
  env.DB.prepare("UPDATE items SET tribe_id = NULL, tribe_name = NULL, visibility = CASE visibility WHEN 'tribe' THEN 'private' ELSE visibility END WHERE owner_id = ?").bind(userId);
