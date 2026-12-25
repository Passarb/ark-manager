// GET /api/feedback/features?tab=open|shipped — signed-in votable Feature Requests board.
// Only kind = 'suggestion' rows are ever returned; bug reports and dismissed items stay private.
import { requireAuth, json } from '../_helpers.js';
import { isMissingVotesTable } from './_votes.js';

const LIMIT = 200;

function pub(r) {
  return {
    id: r.id,
    title: r.title,
    details: r.details,
    status: r.status,
    admin_note: r.admin_note || null,
    created_at: r.created_at,
    author: r.display_name || r.username || 'Player',
    author_handle: r.username || '',
    mine: !!r.mine,
    upvotes: Number(r.upvotes || 0),
    downvotes: Number(r.downvotes || 0),
    score: Number(r.score || 0),
    my_vote: Number(r.my_vote || 0),
  };
}

export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const tab = new URL(request.url).searchParams.get('tab') === 'shipped' ? 'shipped' : 'open';
  const where = tab === 'shipped' ? "f.status = 'done'" : "f.status IN ('open','planned')";

  const withVotes = `SELECT f.id, f.title, f.details, f.status, f.admin_note, f.created_at, f.username, f.display_name,
      CASE WHEN f.user_id = ?1 THEN 1 ELSE 0 END AS mine,
      COALESCE(SUM(CASE WHEN v.vote = 1 THEN 1 ELSE 0 END), 0) AS upvotes,
      COALESCE(SUM(CASE WHEN v.vote = -1 THEN 1 ELSE 0 END), 0) AS downvotes,
      COALESCE(SUM(v.vote), 0) AS score,
      COALESCE(MAX(CASE WHEN v.user_id = ?1 THEN v.vote END), 0) AS my_vote
    FROM feedback f LEFT JOIN feedback_votes v ON v.feedback_id = f.id
    WHERE f.kind = 'suggestion' AND ${where}
    GROUP BY f.id
    ORDER BY score DESC, upvotes DESC, f.created_at DESC
    LIMIT ${LIMIT}`;
  const noVotes = `SELECT f.id, f.title, f.details, f.status, f.admin_note, f.created_at, f.username, f.display_name,
      CASE WHEN f.user_id = ?1 THEN 1 ELSE 0 END AS mine,
      0 AS upvotes, 0 AS downvotes, 0 AS score, 0 AS my_vote
    FROM feedback f
    WHERE f.kind = 'suggestion' AND ${where}
    ORDER BY f.created_at DESC
    LIMIT ${LIMIT}`;

  let rows;
  try {
    rows = (await env.DB.prepare(withVotes).bind(user.id).all()).results || [];
  } catch (e) {
    if (!isMissingVotesTable(e)) throw e;
    rows = (await env.DB.prepare(noVotes).bind(user.id).all()).results || [];
  }
  const counts = await env.DB.prepare(
    `SELECT COALESCE(SUM(CASE WHEN status IN ('open','planned') THEN 1 ELSE 0 END), 0) AS open_count,
            COALESCE(SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END), 0) AS shipped_count
     FROM feedback WHERE kind = 'suggestion'`
  ).first();

  return json({
    tab,
    items: rows.map(pub),
    counts: { open: Number(counts?.open_count || 0), shipped: Number(counts?.shipped_count || 0) },
  });
}
