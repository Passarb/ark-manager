// GET /api/discord/members?q=...&tribe_id=... : search members of the Ark Manager Discord server (v20261225-18).
import { requireAuth, json, fail } from '../_helpers.js';
import { str } from '../_items.js';
import { membershipOf, isManager } from '../tribes/_tribes.js';
import { searchGuildMembers, memberAvatarUrl, discordSearchReady } from '../_discord.js';

export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const url = new URL(request.url);
  const q = String(url.searchParams.get('q') || '').trim();
  if (q.length < 2) return fail(400, 'Type at least 2 characters to search');
  if (q.length > 50) return fail(400, 'Search is too long (max 50 characters)');
  const tribeId = str(url.searchParams.get('tribe_id'), 60);
  let tribe = null;
  if (tribeId) {
    tribe = await membershipOf(env, user.id, tribeId);
    if (!tribe) return fail(404, 'Tribe not found');
    if (!isManager(tribe)) return fail(403, 'Only a tribe Owner or Admin can invite members');
  }
  if (!discordSearchReady(env, request)) return fail(503, 'Discord member search is not available right now');
  let members;
  try {
    members = await searchGuildMembers(env, request, q, 12);
  } catch (e) {
    return fail(502, 'Discord member search failed, try again in a moment');
  }
  const list = members.filter((m) => m && m.user && m.user.id && m.user.bot !== true && String(m.user.id) !== String(user.id));
  const ids = list.map((m) => String(m.user.id));
  const inTribe = new Set(), pending = new Set(), accounts = new Set();
  if (ids.length) {
    const ph = ids.map(() => '?').join(',');
    const t = new Date().toISOString();
    const [acc, mem, inv] = await Promise.all([
      env.DB.prepare(`SELECT id FROM users WHERE id IN (${ph})`).bind(...ids).all(),
      tribeId ? env.DB.prepare(`SELECT user_id FROM tribe_memberships WHERE tribe_id = ? AND user_id IN (${ph})`).bind(tribeId, ...ids).all() : { results: [] },
      tribeId ? env.DB.prepare(`SELECT target_discord_id FROM tribe_direct_invites WHERE tribe_id = ? AND status = 'pending' AND expires_at > ? AND target_discord_id IN (${ph})`).bind(tribeId, t, ...ids).all() : { results: [] },
    ]);
    acc.results.forEach((r) => accounts.add(String(r.id)));
    mem.results.forEach((r) => inTribe.add(String(r.user_id)));
    inv.results.forEach((r) => pending.add(String(r.target_discord_id)));
  }
  return json({
    query: q,
    members: list.map((m) => {
      const id = String(m.user.id);
      const username = m.user.username || '';
      const globalName = m.user.global_name || null;
      return {
        discord_id: id,
        username,
        global_name: globalName,
        nick: m.nick || null,
        display_name: m.nick || globalName || username || 'Discord member',
        avatar_url: memberAvatarUrl(m.user),
        already_in_tribe: inTribe.has(id),
        pending_invite: pending.has(id),
        has_account: accounts.has(id),
      };
    }),
  });
}
