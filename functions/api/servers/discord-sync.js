// POST /api/servers/discord-sync: re-apply Discord access for all of the user's verified servers.
import { requireAuth, json, fail } from '../_helpers.js';
import { discordReady, isGuildMember, syncServerAccess } from '../_discord.js';
import { listVerified } from './verified.js';

export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  if (!discordReady(env)) return fail(503, 'Discord is not connected yet. Try again later.');
  const servers = await listVerified(env, user.id);
  let member;
  try {
    member = await isGuildMember(env, user.id);
  } catch (e) {
    console.error('discord member check failed', String((e && e.message) || e));
    return fail(502, 'Discord did not respond. Try Sync again shortly.');
  }
  const results = [];
  for (const s of servers) results.push(await syncServerAccess(env, user.id, s, member));
  const count = (status) => results.filter((r) => r.discordStatus === status).length;
  return json({
    ok: true, inGuild: member.inGuild, total: results.length,
    unlocked: count('unlocked'), errors: count('error'), results,
    servers: await listVerified(env, user.id),
  });
}
