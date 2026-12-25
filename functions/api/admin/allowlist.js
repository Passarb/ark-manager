import { requireAuth, json, fail, readJson, now, OWNER_ID } from '../_helpers.js';
import { envAllowlist, isOpenSignup } from '../auth/_session.js';
import { str } from '../_items.js';
import { getNotifyStatus, sendNotification } from '../_notify.js';
import { notifyBetaApproval } from '../_discord.js';

async function owner(request, env) {
  const { user, response } = await requireAuth(request, env);
  if (response) return { response };
  if (user.id !== OWNER_ID) return { response: fail(403, 'Owner only') };
  return { user };
}

async function state(env) {
  const entries = (await env.DB.prepare(
    'SELECT a.discord_id, a.note, a.created_at, u.username, u.display_name, u.last_seen_at FROM allowlist a LEFT JOIN users u ON u.id = a.discord_id ORDER BY a.created_at'
  ).all()).results;
  const pending_requests = (await env.DB.prepare(
    "SELECT discord_id, username, display_name, avatar_url, status, first_requested_at, last_requested_at, request_count FROM access_requests WHERE status = 'pending' ORDER BY last_requested_at DESC LIMIT 50"
  ).all()).results;
  const denied_requests = (await env.DB.prepare(
    "SELECT discord_id, username, display_name, avatar_url, status, last_requested_at, reviewed_at FROM access_requests WHERE status = 'denied' ORDER BY reviewed_at DESC LIMIT 20"
  ).all()).results;
  const setting = await env.DB.prepare("SELECT value FROM app_settings WHERE key = 'open_signup'").first();
  const notify = await getNotifyStatus(env);
  return {
    owner_id: OWNER_ID,
    entries,
    pending_requests,
    denied_requests,
    env_ids: envAllowlist(env),
    open_signup: setting?.value === 'true',
    env_open_signup: isOpenSignup(env),
    notify,
  };
}

export async function onRequestGet({ request, env }) {
  const { response } = await owner(request, env);
  return response || json(await state(env));
}

export async function onRequestPost({ request, env }) {
  const { user, response } = await owner(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const id = str(b && b.discord_id, 32);
  if (!/^\d{17,20}$/.test(id)) return fail(400, 'A Discord User ID is 17 to 20 digits');
  const t = now();
  const reqRow = await env.DB.prepare('SELECT username, display_name FROM access_requests WHERE discord_id = ?').bind(id).first();
  const note = str(b.note, 80) || (reqRow ? (reqRow.display_name || reqRow.username) : null);
  const wasAllowed = !!(await env.DB.prepare('SELECT 1 FROM allowlist WHERE discord_id = ?').bind(id).first());
  await env.DB.prepare(
    'INSERT INTO allowlist (discord_id, note, added_by, created_at) VALUES (?1,?2,?3,?4) ON CONFLICT(discord_id) DO UPDATE SET note = COALESCE(?2, note)'
  ).bind(id, note, user.id, t).run();
  await env.DB.prepare(
    "UPDATE access_requests SET status = 'approved', reviewed_at = ?1, reviewed_by = ?2 WHERE discord_id = ?3"
  ).bind(t, user.id, id).run();
  // v20261225-29: newly approved users get the Beta Tester role right away plus a Discord DM (channel ping if DMs are closed).
  // Discord problems never undo or fail the approval that is already saved above.
  let notify = { status: 'skipped', role_assigned: false, detail: 'Already on the allowlist' };
  if (!wasAllowed) {
    try { notify = await notifyBetaApproval(env, request, id); } catch { notify = { status: 'failed', role_assigned: false, detail: 'Discord notification failed' }; }
  }
  return json({ ...(await state(env)), notify }, 201);
}

export async function onRequestDelete({ request, env }) {
  const { response } = await owner(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const id = str(b && b.discord_id, 32);
  if (id === OWNER_ID) return fail(400, 'The owner cannot be removed');
  await env.DB.prepare('DELETE FROM allowlist WHERE discord_id = ?').bind(id).run();
  return json(await state(env));
}

async function setSetting(env, key, value) {
  if (value === null || value === '') {
    await env.DB.prepare('DELETE FROM app_settings WHERE key = ?').bind(key).run();
  } else {
    await env.DB.prepare('INSERT INTO app_settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2')
      .bind(key, String(value)).run();
  }
}

export async function onRequestPatch({ request, env }) {
  const { user, response } = await owner(request, env);
  if (response) return response;
  const b = await readJson(request, 4000);
  if (!b) return fail(400, 'Invalid JSON body');

  if (b.action === 'deny' || b.action === 'reopen') {
    const id = str(b.discord_id, 32);
    if (!/^\d{17,20}$/.test(id)) return fail(400, 'A Discord User ID is 17 to 20 digits');
    if (b.action === 'deny') {
      await env.DB.prepare("UPDATE access_requests SET status = 'denied', reviewed_at = ?1, reviewed_by = ?2 WHERE discord_id = ?3")
        .bind(now(), user.id, id).run();
    } else {
      await env.DB.prepare("UPDATE access_requests SET status = 'pending', reviewed_at = NULL, reviewed_by = NULL WHERE discord_id = ?1")
        .bind(id).run();
    }
    return json(await state(env));
  }

  if (b.action === 'save_notify') {
    if (b.webhook_url !== undefined) {
      const u = str(b.webhook_url, 500);
      if (u && !/^https:\/\/[^\s]+$/i.test(u)) return fail(400, 'Webhook URL must start with https://');
      await setSetting(env, 'notify_webhook_url', u);
    }
    if (b.clear_key === true) {
      await setSetting(env, 'notify_webhook_key', '');
    } else if (typeof b.webhook_key === 'string' && b.webhook_key.trim()) {
      await setSetting(env, 'notify_webhook_key', b.webhook_key.trim().slice(0, 500));
    }
    if (typeof b.notify_on_access === 'boolean') await setSetting(env, 'notify_on_access', String(b.notify_on_access));
    if (typeof b.notify_on_feedback === 'boolean') await setSetting(env, 'notify_on_feedback', String(b.notify_on_feedback));
    return json(await state(env));
  }

  if (b.action === 'test_notify') {
    const result = await sendNotification(env, 'test', {
      message: 'Test alert from Ark Manager',
      triggered_by: user.username,
    });
    return json({ test_result: result, ...(await state(env)) });
  }

  if (typeof b.open_signup === 'boolean') {
    await setSetting(env, 'open_signup', String(b.open_signup));
    return json(await state(env));
  }

  return fail(400, 'Unknown admin update');
}
