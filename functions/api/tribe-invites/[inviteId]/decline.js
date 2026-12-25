// POST /api/tribe-invites/:inviteId/decline : the invited Discord user responds to a direct tribe invite.
// :inviteId may be the invite id or its one-click token.
import { requireAuth, json, fail } from '../../_helpers.js';
import { str } from '../../_items.js';
import { tribeState } from '../../tribes/_tribes.js';
import { findDirect, declineDirect } from '../../tribes/_direct.js';

export async function onRequestPost({ request, env, params }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const key = str(params && params.inviteId, 80);
  let inv = key.startsWith('dinv_') ? await findDirect(env, { id: key }) : null;
  if (!inv) inv = await findDirect(env, { token: key });
  const r = await declineDirect(env, user.id, inv);
  if (r.error) return fail(r.status, r.error);
  return json({ ok: true, alreadyMember: !!r.already, joined_id: r.tribe_id || null, tribe_name: inv.tribe_name, ...(await tribeState(request, env, user)) });
}
