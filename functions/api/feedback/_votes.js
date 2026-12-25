// Shared helpers for the votable Feature Requests board (no onRequest export, so not a route).
import { now } from '../_helpers.js';

export const FEATURE_KIND = 'suggestion';
export const OPEN_STATUSES = ['open', 'planned'];
export const isMissingVotesTable = (e) => /no such table:\s*(main\.)?feedback_votes/i.test(String((e && e.message) || e || ''));

// Vote totals for one feedback row. Tolerates a DB where feedback_votes does not exist yet.
export async function voteSummary(env, feedbackId, userId) {
  try {
    const r = await env.DB.prepare(
      `SELECT COALESCE(SUM(CASE WHEN vote = 1 THEN 1 ELSE 0 END), 0) AS upvotes,
              COALESCE(SUM(CASE WHEN vote = -1 THEN 1 ELSE 0 END), 0) AS downvotes,
              COALESCE(SUM(vote), 0) AS score,
              COALESCE(MAX(CASE WHEN user_id = ?2 THEN vote END), 0) AS my_vote
       FROM feedback_votes WHERE feedback_id = ?1`
    ).bind(feedbackId, userId).first();
    return { upvotes: Number(r?.upvotes || 0), downvotes: Number(r?.downvotes || 0), score: Number(r?.score || 0), my_vote: Number(r?.my_vote || 0) };
  } catch (e) {
    if (isMissingVotesTable(e)) return { upvotes: 0, downvotes: 0, score: 0, my_vote: 0 };
    throw e;
  }
}

// The submitter's own +1 so a new feature request starts at +1. Never fails the submission.
export async function autoUpvote(env, feedbackId, userId) {
  const t = now();
  try {
    await env.DB.prepare(
      `INSERT INTO feedback_votes (feedback_id, user_id, vote, created_at, updated_at) VALUES (?1, ?2, 1, ?3, ?3)
       ON CONFLICT(feedback_id, user_id) DO NOTHING`
    ).bind(feedbackId, userId, t).run();
    return true;
  } catch (e) {
    if (isMissingVotesTable(e)) return false;
    console.error('feedback auto-upvote failed', String((e && e.message) || e));
    return false;
  }
}

export async function deleteVotesFor(env, feedbackId) {
  try {
    await env.DB.prepare('DELETE FROM feedback_votes WHERE feedback_id = ?').bind(feedbackId).run();
  } catch (e) {
    if (!isMissingVotesTable(e)) console.error('feedback votes cleanup failed', String((e && e.message) || e));
  }
}
