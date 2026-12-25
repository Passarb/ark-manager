// POST /api/tribes/:id/invite-member : invite one Discord server member directly (Owner/Admin only).
// { discord_id, username?, display_name?, avatar_url?, send_dm?: true|false, server_id?: string }
import { requireAuth, json, fail, readJson, now, newId } from '../../_helpers.js';
import { str } from '../../_items.js';
import { membershipOf, isManager } from '../_tribes.js';
import { DIRECT_INVITE_DAYS, newToken, directInviteLink, isSnowflake, findDirect, publicInvite } from '../_direct.js';
import { getGuildMember, memberAvatarUrl, sendDirectMessage } from '../../_discord.js';

async function resolveServer(env, userId, tribeId, serverId) {
  if (!serverId) return null;
  const saved = await env.DB.prepare('SELECT server_mode, cluster_name, server_name, map FROM user_servers WHERE id = ? AND user_id = ?').bind(serverId, userId).first();
  if (saved) return saved.server_mode === 'single_player' ? null : saved;
  const link = await env.DB.prepare('SELECT server_mode, cluster_name, server_name, map FROM server_tribe_memberships WHERE user_id = ? AND tribe_id = ? AND (server_key = ? OR server_name = ?) LIMIT 1')
    .bind(userId, tribeId, serverId, serverId).first();
  return link || null;
}

export async function onRequestPost({ request, env, params }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const tribeId = str(params && params.id, 60);
  const m = await membershipOf(env, user.id, tribeId);
  if (!m) return fail(404, 'Tribe not found');
  if (!isManager(m)) return fail(403, 'Only a tribe Owner or Admin can invite members');
  const b = await readJson(request, 4000);
  if (!b) return fail(400, 'Invalid JSON body');
  const discordId = str(b.discord_id, 32);
  if (!isSnowflake(discordId)) return fail(400, 'A valid Discord member is required');
  if (discordId === String(user.id)) return fail(400, 'You cannot invite yourself');
  const member = await env.DB.prepare('SELECT 1 FROM tribe_memberships WHERE tribe_id = ? AND user_id = ?').bind(tribeId, discordId).first();
  if (member) return fail(409, 'That person is already in this tribe');

  // Trust Discord for the name/avatar when we can look the member up; fall back to what the picker sent.
  let username = str(b.username, 40), displayName = str(b.display_name, 80), avatarUrl = str(b.avatar_url, 300);
  if (avatarUrl && !/^https:\/\/cdn\.discordapp\.com\//.test(avatarUrl)) avatarUrl = '';
  try {
    const gm = await getGuildMember(env, request, discordId);
    if (gm === null) return fail(404, 'That person is not in the Ark Manager Discord server');
    if (gm && gm.user) {
      if (gm.user.bot) return fail(400, 'Bots cannot be invited');
      username = gm.user.username || username;
      displayName = gm.nick || gm.user.global_name || gm.user.username || displayName;
      avatarUrl = memberAvatarUrl(gm.user) || avatarUrl;
    }
  } catch {}

  const server = await resolveServer(env, user.id, tribeId, str(b.server_id, 120));
  const sendDm = b.send_dm !== false;
  const t = now();
  const expires = new Date(Date.now() + DIRECT_INVITE_DAYS * 86400000).toISOString();
  const existing = await env.DB.prepare("SELECT id, token FROM tribe_direct_invites WHERE tribe_id = ? AND target_discord_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1")
    .bind(tribeId, discordId).first();
  let id, token, refreshed = false;
  if (existing) {
    id = existing.id; token = existing.token; refreshed = true;
    await env.DB.prepare(`UPDATE tribe_direct_invites SET expires_at = ?, invited_by = ?, updated_at = ?, target_username = COALESCE(?, target_username),
      target_display_name = COALESCE(?, target_display_name), target_avatar_url = COALESCE(?, target_avatar_url),
      server_mode = COALESCE(?, server_mode), cluster_name = COALESCE(?, cluster_name), server_name = COALESCE(?, server_name), server_map = COALESCE(?, server_map)
      WHERE id = ?`)
      .bind(expires, user.id, t, username || null, displayName || null, avatarUrl || null, server ? server.server_mode : null, server ? server.cluster_name || '' : null, server ? server.server_name : null, server ? server.map || '' : null, id).run();
  } else {
    id = newId('dinv'); token = newToken();
    await env.DB.prepare(`INSERT INTO tribe_direct_invites (id, token, tribe_id, target_discord_id, target_username, target_display_name, target_avatar_url, invited_by,
      server_mode, cluster_name, server_name, server_map, status, dm_requested, dm_sent, expires_at, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'pending',?,0,?,?,?)`)
      .bind(id, token, tribeId, discordId, username || null, displayName || null, avatarUrl || null, user.id,
        server ? server.server_mode : null, server ? server.cluster_name || '' : null, server ? server.server_name : null, server ? server.map || '' : null,
        sendDm ? 1 : 0, expires, t, t).run();
  }

  const inviteUrl = directInviteLink(request, token);
  let dmSent = false, dmCode = null, dmNote = null;
  if (sendDm) {
    const inviter = user.displayName || user.username || 'A tribemate';
    const where = server ? ` on ${server.server_name}` : '';
    const content = `🛡️ **${inviter}** invited you to join the tribe **${m.name}**${where} on Ark Manager.\nAccept your invite: ${inviteUrl}\nThis invite expires in ${DIRECT_INVITE_DAYS} days.`;
    const dm = await sendDirectMessage(env, request, discordId, content);
    dmSent = dm.sent; dmCode = dm.sent ? null : dm.code;
    if (!dmSent) dmNote = dmCode === 50007 ? 'Invite saved in-app — Discord DMs are closed for this user' : 'Invite saved in-app — the Discord DM could not be sent';
    await env.DB.prepare('UPDATE tribe_direct_invites SET dm_requested = 1, dm_sent = ?, dm_error_code = ?, updated_at = ? WHERE id = ?')
      .bind(dmSent ? 1 : 0, dmCode, now(), id).run();
  }
  const row = await findDirect(env, { id });
  return json({ ok: true, invite: publicInvite(request, row), invite_url: inviteUrl, dm_requested: sendDm, dm_sent: dmSent, dm_error_code: dmCode, dm_note: dmNote, refreshed }, refreshed ? 200 : 201);
}
