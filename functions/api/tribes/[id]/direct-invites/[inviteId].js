// DELETE /api/tribes/:id/direct-invites/:inviteId : revoke a pending direct invite (Owner/Admin only).
import { requireAuth, json, fail, now } from '../../../_helpers.js';
import { str } from '../../../_items.js';
import { membershipOf, isManager } from '../../_tribes.js';
import { pendingForTribe } from '../../_direct.js';

export async function onRequestDelete({ request, env, params }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const m = await membershipOf(env, user.id, str(params && params.id, 60));
  if (!m) return fail(404, 'Tribe not found');
  if (!isManager(m)) return fail(403, 'Only a tribe Owner or Admin can revoke direct invites');
  const inviteId = str(params && params.inviteId, 80);
  const t = now();
  const r = await env.DB.prepare("UPDATE tribe_direct_invites SET status = 'revoked', responded_at = ?, updated_at = ? WHERE id = ? AND tribe_id = ? AND status = 'pending'")
    .bind(t, t, inviteId, m.tribe_id).run();
  if (!r.meta || !r.meta.changes) return fail(404, 'That invite is no longer pending');
  return json({ ok: true, invites: await pendingForTribe(request, env, m.tribe_id) });
}
