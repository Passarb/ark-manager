import { requireAuth, json, fail, readJson } from '../_helpers.js';
import { str } from '../_items.js';
import { tribeState, findInvite, joinByInvite } from './_tribes.js';

// Joins the tribe roster. Pick the servers you play it on with /api/servers/tribe.
export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const invite = await findInvite(env, str(b && b.code, 16).toUpperCase());
  if (!invite) return fail(404, 'That invite link is invalid or has expired');
  const joined = await joinByInvite(env, user.id, invite);
  if (joined.error) return fail(joined.status, joined.error);
  return json({ ...(await tribeState(request, env, user)), alreadyMember: joined.already, joined_id: joined.tribe_id });
}
