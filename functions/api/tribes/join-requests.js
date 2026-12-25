import { requireAuth, json, fail, readJson, now } from '../_helpers.js';
import { str } from '../_items.js';
import { tribeState, membershipOf } from './_tribes.js';

// POST /api/tribes/join-requests { request_id, decision: 'approve' | 'deny' } (tribe Owner only).
// Approve adds the requester to the tribe roster and marks the request approved; deny marks it denied.
export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = (await readJson(request, 2000)) || {};
  const id = str(b.request_id, 60);
  const decision = b.decision === 'approve' || b.decision === 'approved' ? 'approved' : b.decision === 'deny' || b.decision === 'denied' ? 'denied' : '';
  if (!id) return fail(400, 'request_id is required');
  if (!decision) return fail(400, 'decision must be approve or deny');
  const r = await env.DB.prepare('SELECT id, tribe_id, user_id, status FROM tribe_join_requests WHERE id = ?').bind(id).first();
  if (!r) return fail(404, 'Join request not found');
  const m = await membershipOf(env, user.id, r.tribe_id);
  if (!m || m.role !== 'Owner') return fail(403, 'Only the tribe Owner can approve or deny join requests');
  if (r.status !== 'pending') return fail(409, 'That join request was already ' + r.status);
  const t = now();
  const statements = [];
  if (decision === 'approved') {
    statements.push(env.DB.prepare("INSERT OR IGNORE INTO tribe_memberships (tribe_id, user_id, role, joined_at) VALUES (?,?,'Member',?)").bind(r.tribe_id, r.user_id, t));
  }
  statements.push(env.DB.prepare("UPDATE tribe_join_requests SET status = ?, decided_at = ?, decided_by = ? WHERE id = ? AND status = 'pending'").bind(decision, t, user.id, r.id));
  await env.DB.batch(statements);
  return json({ ok: true, decision, request_id: r.id, tribe_id: r.tribe_id, user_id: r.user_id, ...(await tribeState(request, env, user)) });
}
