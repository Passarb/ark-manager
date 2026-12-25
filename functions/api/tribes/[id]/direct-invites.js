// GET /api/tribes/:id/direct-invites : pending direct invites for a tribe (Owner/Admin only).
import { requireAuth, json, fail } from '../../_helpers.js';
import { str } from '../../_items.js';
import { membershipOf, isManager } from '../_tribes.js';
import { pendingForTribe } from '../_direct.js';

export async function onRequestGet({ request, env, params }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const m = await membershipOf(env, user.id, str(params && params.id, 60));
  if (!m) return fail(404, 'Tribe not found');
  if (!isManager(m)) return fail(403, 'Only a tribe Owner or Admin can see direct invites');
  return json({ invites: await pendingForTribe(request, env, m.tribe_id) });
}
