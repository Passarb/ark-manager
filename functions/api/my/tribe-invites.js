// GET /api/my/tribe-invites : pending direct tribe invites addressed to the signed-in Discord user.
import { requireAuth, json } from '../_helpers.js';
import { pendingForUser } from '../tribes/_direct.js';

export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  return json({ invites: await pendingForUser(request, env, user.id) });
}
