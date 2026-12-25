// Direct tribe invites (v20261225-18): one invite aimed at one Discord member. Not a route.
import { now, newId } from '../_helpers.js';
import { membershipOf } from './_tribes.js';
import { trackServer } from '../_servers.js';

export const DIRECT_INVITE_DAYS = 7;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newToken = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => ALPHABET[b % ALPHABET.length]).join('');
export const directInviteLink = (request, token) => `${new URL(request.url).origin}/join/${token}`;
export const isSnowflake = (v) => /^\d{15,22}$/.test(String(v || ''));

export function publicInvite(request, r) {
  return {
    id: r.id,
    token: r.token,
    tribe_id: r.tribe_id,
    tribe_name: r.tribe_name,
    environment: r.environment,
    cluster_name: r.cluster_name || null,
    target_discord_id: r.target_discord_id,
    username: r.target_username || null,
    display_name: r.target_display_name || r.target_username || 'Discord member',
    avatar_url: r.target_avatar_url || null,
    invited_by: r.invited_by,
    inviter_name: r.inviter_display_name || r.inviter_username || null,
    server: r.server_name ? { server_mode: r.server_mode, cluster_name: r.cluster_name_s || '', server_name: r.server_name, map: r.server_map || '' } : null,
    status: r.status,
    dm_requested: !!r.dm_requested,
    dm_sent: !!r.dm_sent,
    dm_error_code: r.dm_error_code ?? null,
    expires_at: r.expires_at,
    created_at: r.created_at,
    invite_url: directInviteLink(request, r.token),
  };
}

const SELECT = `SELECT d.*, t.name AS tribe_name, t.environment, t.cluster_name, d.cluster_name AS cluster_name_s,
    u.username AS inviter_username, u.display_name AS inviter_display_name
  FROM tribe_direct_invites d JOIN tribes t ON t.id = d.tribe_id LEFT JOIN users u ON u.id = d.invited_by`;

const missingTable = (e) => /no such table/i.test(String(e && e.message));

async function pendingRows(env, col, value, limit) {
  try {
    return (await env.DB.prepare(`${SELECT} WHERE ${col} = ? AND d.status = 'pending' AND d.expires_at > ? ORDER BY d.created_at DESC LIMIT ${limit}`)
      .bind(String(value), now()).all()).results;
  } catch (e) {
    if (missingTable(e)) return [];
    throw e;
  }
}

export async function pendingForTribe(request, env, tribeId) {
  return (await pendingRows(env, 'd.tribe_id', tribeId, 50)).map((r) => publicInvite(request, r));
}

export async function pendingForUser(request, env, discordId) {
  return (await pendingRows(env, 'd.target_discord_id', discordId, 20)).map((r) => publicInvite(request, r));
}

// Returns null when the code is not a direct invite, and also when the table is not there yet,
// so ordinary invite links keep working.
export async function findDirect(env, { id, token }) {
  try {
    if (id) return await env.DB.prepare(`${SELECT} WHERE d.id = ?`).bind(id).first();
    if (token) return await env.DB.prepare(`${SELECT} WHERE d.token = ?`).bind(String(token).toUpperCase()).first();
  } catch (e) {
    if (/no such table/i.test(String(e && e.message))) return null;
    throw e;
  }
  return null;
}

// Accepts a pending direct invite for its target. Same roster logic as invite links: adds tribe_memberships only;
// the user then picks which servers to play the tribe on. If the invite names a server, it is saved to their
// Servers list (without switching any tribe there) so it shows up in that picker.
export async function acceptDirect(env, userId, inv) {
  if (!inv) return { error: 'That invite is invalid', status: 404 };
  if (String(inv.target_discord_id) !== String(userId)) return { error: 'This invite was sent to a different Discord account', status: 403 };
  if (inv.status === 'revoked') return { error: 'That invite was cancelled by the tribe', status: 410 };
  if (inv.status === 'declined') return { error: 'You already declined that invite', status: 410 };
  const already = await membershipOf(env, userId, inv.tribe_id);
  if (inv.status === 'accepted') {
    if (already) return { tribe_id: inv.tribe_id, already: true };
    return { error: 'That invite was already used', status: 410 };
  }
  if (!(inv.expires_at > now())) return { error: 'That invite has expired', status: 410 };
  const t = now();
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO tribe_memberships (tribe_id, user_id, role, joined_at) VALUES (?,?,'Member',?)").bind(inv.tribe_id, userId, t),
    env.DB.prepare("UPDATE tribe_direct_invites SET status = 'accepted', responded_at = ?, updated_at = ? WHERE id = ? AND status = 'pending'").bind(t, t, inv.id),
  ]);
  // A direct invite is the owner's explicit invite, so any link join request they had waiting is settled.
  try { await env.DB.prepare("UPDATE tribe_join_requests SET status = 'approved', decided_at = ?, decided_by = ? WHERE tribe_id = ? AND user_id = ? AND status = 'pending'").bind(t, inv.invited_by, inv.tribe_id, userId).run(); } catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; }
  if (inv.server_name && inv.server_mode) {
    try {
      await trackServer(env, userId, { server_mode: inv.server_mode, cluster_name: inv.cluster_name_s || '', server_name: inv.server_name, map: inv.server_map || 'The Island' });
    } catch {}
  }
  return { tribe_id: inv.tribe_id, already: !!already };
}

export async function declineDirect(env, userId, inv) {
  if (!inv) return { error: 'That invite is invalid', status: 404 };
  if (String(inv.target_discord_id) !== String(userId)) return { error: 'This invite was sent to a different Discord account', status: 403 };
  if (inv.status !== 'pending') return { error: 'That invite is no longer pending', status: 410 };
  const t = now();
  await env.DB.prepare("UPDATE tribe_direct_invites SET status = 'declined', responded_at = ?, updated_at = ? WHERE id = ? AND status = 'pending'").bind(t, t, inv.id).run();
  return { ok: true };
}

export { newId };
