// Outbound webhook notifications for Ark Manager (Grok Bot webhook routine or Discord webhook).
import { now } from './_helpers.js';

const SETTING_KEYS = ['notify_webhook_url', 'notify_webhook_key', 'notify_on_access', 'notify_on_feedback'];

async function loadSettingsMap(env) {
  const map = {};
  if (!env || !env.DB) return map;
  try {
    const rows = (await env.DB.prepare(
      `SELECT key, value FROM app_settings WHERE key IN (${SETTING_KEYS.map(() => '?').join(',')})`
    ).bind(...SETTING_KEYS).all()).results || [];
    for (const r of rows) map[r.key] = r.value;
  } catch (e) {
    console.error('notify settings read failed', String((e && e.message) || e));
  }
  return map;
}

export async function getNotifyConfig(env) {
  const s = await loadSettingsMap(env);
  const url = String(s.notify_webhook_url || (env && env.NOTIFY_WEBHOOK_URL) || '').trim();
  const key = String(s.notify_webhook_key || (env && env.NOTIFY_WEBHOOK_KEY) || '').trim();
  const notify_on_access = s.notify_on_access !== 'false';
  const notify_on_feedback = s.notify_on_feedback !== 'false';
  return { url, key, notify_on_access, notify_on_feedback, from_env: !s.notify_webhook_url && !!(env && env.NOTIFY_WEBHOOK_URL) };
}

export function maskWebhookUrl(url) {
  if (!url) return '';
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/').filter(Boolean);
    const tail = parts.length ? parts[parts.length - 1] : '';
    const shortTail = tail.length > 8 ? tail.slice(0, 4) + '…' + tail.slice(-4) : tail;
    const prefix = parts.slice(0, -1).join('/');
    return `${u.origin}/${prefix ? prefix + '/' : ''}${shortTail}`;
  } catch {
    return url.slice(0, 32) + '…';
  }
}

function discordAdminWebhookUrl(env) {
  return String((env && env.DISCORD_ADMIN_WEBHOOK_URL) || '').trim();
}

export async function getNotifyStatus(env) {
  const cfg = await getNotifyConfig(env);
  const discordAdmin = discordAdminWebhookUrl(env);
  return {
    configured: !!cfg.url || !!discordAdmin,
    url_preview: maskWebhookUrl(cfg.url),
    has_key: !!cfg.key,
    notify_on_access: cfg.notify_on_access,
    notify_on_feedback: cfg.notify_on_feedback,
    from_env: cfg.from_env,
    discord_admin_configured: !!discordAdmin,
  };
}

function isDiscordWebhook(url) {
  try {
    const u = new URL(url);
    return (u.hostname === 'discord.com' || u.hostname === 'discordapp.com' || u.hostname === 'ptb.discord.com' || u.hostname === 'canary.discord.com')
      && u.pathname.startsWith('/api/webhooks/');
  } catch {
    return false;
  }
}

function formatDiscordContent(eventType, payload) {
  if (eventType === 'access_request') {
    return `🔐 **Ark Manager Access Request**\n**${payload.displayName || payload.username}** (@${payload.username}, ID \`${payload.discord_id}\`) tried to sign in.\nApprove in Account: https://arkmanager.app/#account`;
  }
  if (eventType === 'feedback') {
    const icon = payload.kind === 'bug' ? '🐛' : '💡';
    const label = payload.kind === 'bug' ? 'Bug Report' : 'Suggestion';
    return `${icon} **Ark Manager ${label}** from @${payload.username}\n**${payload.title}**\n${String(payload.details || '').slice(0, 350)}\nTriage: https://arkmanager.app/#account`;
  }
  return `✅ **Ark Manager** test notification connected (https://arkmanager.app/#account).`;
}

async function postJson(url, headers, body) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const errText = (await res.text().catch(() => '')).slice(0, 160);
      console.error('notify webhook failed', res.status, errText);
      return { ok: false, status: res.status, error: `HTTP ${res.status}${errText ? ': ' + errText : ''}` };
    }
    return { ok: true, status: res.status };
  } catch (e) {
    const msg = String((e && e.message) || e);
    console.error('notify webhook error', msg);
    return { ok: false, error: msg };
  }
}

function discordAdminPayload(eventType, payload) {
  const content = formatDiscordContent(eventType, payload);
  let title = 'Ark Manager alert';
  let color = 0x35d0ba;
  if (eventType === 'access_request') {
    title = 'Login approval request';
    color = 0xf59e0b;
  } else if (eventType === 'feedback') {
    title = payload.kind === 'bug' ? 'Bug report' : 'Suggestion';
    color = payload.kind === 'bug' ? 0xef4444 : 0x3b82f6;
  } else if (eventType === 'test') {
    title = 'Test alert';
  }
  return {
    content,
    embeds: [{
      title,
      description: 'Mirrored to #admin-alerts. Review in Account: https://arkmanager.app/#account',
      color,
    }],
  };
}

export async function sendNotification(env, eventType, payload = {}) {
  const cfg = await getNotifyConfig(env);
  const discordUrl = discordAdminWebhookUrl(env);
  if (eventType === 'access_request' && !cfg.notify_on_access) return { ok: false, skipped: true, reason: 'disabled' };
  if (eventType === 'feedback' && !cfg.notify_on_feedback) return { ok: false, skipped: true, reason: 'disabled' };
  if (!cfg.url && !discordUrl) return { ok: false, skipped: true, reason: 'not_configured' };

  const results = [];

  if (cfg.url) {
    const headers = { 'Content-Type': 'application/json', 'User-Agent': 'ArkManager/1.0' };
    let body;
    if (isDiscordWebhook(cfg.url)) {
      body = JSON.stringify({ content: formatDiscordContent(eventType, payload) });
    } else {
      if (cfg.key) {
        headers['Authorization'] = `Bearer ${cfg.key}`;
        headers['X-Automation-Key'] = cfg.key;
      }
      body = JSON.stringify({
        event: eventType,
        app: 'Ark Manager',
        url: 'https://arkmanager.app/#account',
        timestamp: now(),
        ...payload,
      });
    }
    results.push({ destination: 'primary', ...(await postJson(cfg.url, headers, body)) });
  }

  const sameAsPrimary = cfg.url && discordUrl && cfg.url.replace(/\/$/, '') === discordUrl.replace(/\/$/, '');
  if (discordUrl && !sameAsPrimary) {
    results.push({
      destination: 'discord_admin',
      ...(await postJson(
        discordUrl,
        { 'Content-Type': 'application/json', 'User-Agent': 'ArkManager/1.0' },
        JSON.stringify(discordAdminPayload(eventType, payload)),
      )),
    });
  }

  const attempted = results.length;
  const succeeded = results.filter((r) => r.ok).length;
  if (succeeded === attempted && attempted > 0) {
    return { ok: true, status: results[0].status, destinations: results.map((r) => ({ destination: r.destination, ok: r.ok, status: r.status })) };
  }
  const failed = results.find((r) => !r.ok) || {};
  return {
    ok: false,
    status: failed.status,
    error: failed.error || 'notification failed',
    destinations: results.map((r) => ({ destination: r.destination, ok: !!r.ok, status: r.status })),
  };
}
