// POST /api/feedback/:id/vote  body { vote: 1 | -1 | 0 }
// One vote per signed-in user per open/planned feature request. Sending the vote you already
// have toggles it off; 0 clears it. Bug reports, dismissed and shipped items cannot be voted on.
import { requireAuth, json, fail, readJson, now } from '../../_helpers.js';
import { FEATURE_KIND, OPEN_STATUSES, voteSummary, isMissingVotesTable } from '../_votes.js';

export async function onRequestPost({ request, env, params }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const id = String(params.id || '').slice(0, 64);
  const b = await readJson(request, 2000);
  const vote = b ? Number(b.vote) : NaN;
  if (![1, -1, 0].includes(vote)) return fail(400, 'vote must be 1, -1 or 0');

  const item = await env.DB.prepare('SELECT id, kind, status FROM feedback WHERE id = ?').bind(id).first();
  // Hide the existence of private items (bug reports, dismissed) behind the same 404.
  if (!item || item.kind !== FEATURE_KIND || item.status === 'dismissed') return fail(404, 'Feature request not found');
  if (!OPEN_STATUSES.includes(item.status)) return fail(400, 'Voting is closed for shipped feature requests');

  const t = now();
  try {
    const existing = await env.DB.prepare('SELECT vote FROM feedback_votes WHERE feedback_id = ?1 AND user_id = ?2').bind(id, user.id).first();
    const current = existing ? Number(existing.vote) : 0;
    const next = vote === 0 || vote === current ? 0 : vote;
    if (next === 0) {
      await env.DB.prepare('DELETE FROM feedback_votes WHERE feedback_id = ?1 AND user_id = ?2').bind(id, user.id).run();
    } else {
      await env.DB.prepare(
        `INSERT INTO feedback_votes (feedback_id, user_id, vote, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)
         ON CONFLICT(feedback_id, user_id) DO UPDATE SET vote = ?3, updated_at = ?4`
      ).bind(id, user.id, next, t).run();
    }
  } catch (e) {
    if (isMissingVotesTable(e)) return fail(503, 'Voting is not available yet — please try again later');
    throw e;
  }
  const s = await voteSummary(env, id, user.id);
  return json({ ok: true, id, ...s });
}
