import { requireAuth, json, fail, readJson, now, newId } from './_helpers.js';
import { str } from './_items.js';
import { sendNotification } from './_notify.js';
import { autoUpvote, deleteVotesFor } from './feedback/_votes.js';

const KINDS = ['suggestion', 'bug'];
const STATUSES = ['open', 'planned', 'done', 'dismissed'];

export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const rows = user.isOwner
    ? (await env.DB.prepare('SELECT * FROM feedback ORDER BY created_at DESC LIMIT 200').all()).results
    : (await env.DB.prepare('SELECT * FROM feedback WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').bind(user.id).all()).results;
  return json({ items: rows || [], isOwner: user.isOwner });
}

export async function onRequestPost({ request, env, waitUntil }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 20000);
  if (!b) return fail(400, 'Invalid JSON body');

  const kind = KINDS.includes(b.kind) ? b.kind : 'suggestion';
  const title = str(b.title, 120);
  const details = str(b.details, 2000);
  if (title.length < 3) return fail(400, 'Please enter a short title (at least 3 characters)');
  if (details.length < 5) return fail(400, 'Please include a few more details');

  // Light spam guard: max 10 submissions per user per hour.
  const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM feedback WHERE user_id = ?1 AND created_at > ?2').bind(user.id, hourAgo).first();
  if (recent && recent.n >= 10) return fail(429, 'Too many submissions right now — please try again later');

  const id = newId('fb');
  const t = now();
  const page_tab = str(b.page_tab, 40) || null;
  const environment = str(b.environment, 32) || null;
  const app_version = str(b.app_version, 32) || null;

  await env.DB.prepare(
    `INSERT INTO feedback (id, user_id, username, display_name, kind, title, details, page_tab, environment, app_version, status, admin_note, created_at, updated_at)
     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,'open',NULL,?11,?11)`
  ).bind(id, user.id, user.username, user.displayName, kind, title, details, page_tab, environment, app_version, t).run();

  const notifyPromise = sendNotification(env, 'feedback', {
    id,
    kind,
    title,
    details: details.slice(0, 450),
    username: user.username,
    displayName: user.displayName,
    page_tab,
    environment,
    app_version,
  });
  if (typeof waitUntil === 'function') waitUntil(notifyPromise);
  else await notifyPromise;

  // Feature requests start with the submitter's own +1 on the public Feature Requests board.
  if (kind === 'suggestion') await autoUpvote(env, id, user.id);

  const row = await env.DB.prepare('SELECT * FROM feedback WHERE id = ?').bind(id).first();
  return json({ feedback: row }, 201);
}

export async function onRequestPatch({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  if (!user.isOwner) return fail(403, 'Owner only');
  const b = await readJson(request, 8000);
  if (!b || !b.id) return fail(400, 'Feedback id required');

  const existing = await env.DB.prepare('SELECT * FROM feedback WHERE id = ?').bind(str(b.id, 64)).first();
  if (!existing) return fail(404, 'Feedback item not found');

  const status = b.status !== undefined ? (STATUSES.includes(b.status) ? b.status : null) : existing.status;
  if (!status) return fail(400, 'Invalid status');
  const admin_note = b.admin_note !== undefined ? (str(b.admin_note, 400) || null) : existing.admin_note;

  await env.DB.prepare('UPDATE feedback SET status = ?1, admin_note = ?2, updated_at = ?3 WHERE id = ?4')
    .bind(status, admin_note, now(), existing.id).run();
  const row = await env.DB.prepare('SELECT * FROM feedback WHERE id = ?').bind(existing.id).first();
  return json({ feedback: row });
}

export async function onRequestDelete({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const id = str(b && b.id, 64);
  if (!id) return fail(400, 'Feedback id required');

  const existing = await env.DB.prepare('SELECT id, user_id FROM feedback WHERE id = ?').bind(id).first();
  if (!existing) return fail(404, 'Feedback item not found');
  if (!user.isOwner && existing.user_id !== user.id) return fail(403, 'Not allowed');

  await env.DB.prepare('DELETE FROM feedback WHERE id = ?').bind(id).run();
  await deleteVotesFor(env, id);
  return json({ ok: true, id });
}
