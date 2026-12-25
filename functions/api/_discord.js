// Discord REST v10 helpers for private per-server channels. No onRequest export, so not a route.
import { serverKey as slug } from './_serverinfo.js';
import { now } from './_helpers.js';

const API = 'https://discord.com/api/v10';
const BOT_USER_ID = '1585679691732226130';
const DENY_VIEW = '1024';
const ALLOW_CHAT = '68608'; // VIEW_CHANNEL | SEND_MESSAGES | READ_MESSAGE_HISTORY
const CATEGORY_LIMIT = 50;
const CATEGORY_NAMES = { 'Official PvE': 'Official PvE Servers', 'Official PvP': 'Official PvP Servers', Unofficial: 'Unofficial Servers' };

export const slugifyServerChannel = (serverName) => slug(serverName);
export const discordReady = (env) => !!(env.DISCORD_BOT_TOKEN && env.DISCORD_GUILD_ID);
const botId = (env) => env.DISCORD_BOT_USER_ID || BOT_USER_ID;

export class DiscordError extends Error {
  constructor(status, detail) { super(`Discord ${status}: ${detail}`); this.status = status; }
}

async function call(env, method, path, body, retry = true) {
  if (!discordReady(env)) throw new DiscordError(0, 'bot is not configured');
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`,
      'User-Agent': 'DiscordBot (https://arkmanager.app, 1.0)',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 429 && retry) {
    const wait = Number((await res.json().catch(() => ({}))).retry_after) || 1;
    if (wait <= 5) {
      await new Promise((r) => setTimeout(r, wait * 1000));
      return call(env, method, path, body, false);
    }
  }
  if (!res.ok) throw new DiscordError(res.status, (await res.text()).slice(0, 200));
  return res.status === 204 ? null : res.json();
}

export async function isGuildMember(env, discordUserId) {
  try {
    await call(env, 'GET', `/guilds/${env.DISCORD_GUILD_ID}/members/${discordUserId}`);
    return { inGuild: true };
  } catch (e) {
    if (e.status === 404) return { inGuild: false };
    throw e;
  }
}

const privateOverwrites = (env) => [
  { id: env.DISCORD_GUILD_ID, type: 0, deny: DENY_VIEW },
  { id: botId(env), type: 1, allow: ALLOW_CHAT },
];

const SERVER_CATEGORY = new RegExp(`^(${Object.values(CATEGORY_NAMES).join('|')})( \\d+)?$`, 'i');
const ANCHOR_CATEGORY = 'product & beta';
// Discord shows categories by position, then by id (snowflakes: shorter is older).
const byPosition = (a, b) => (a.position - b.position) || String(a.id).length - String(b.id).length || String(a.id).localeCompare(String(b.id));

// Keeps every "<Environment> Servers" category directly above "Product & Beta" (so between Community and it).
// Returns the [{ id, position }] list to PATCH, or [] when nothing has to move or there is no anchor.
export function planCategoryPositions(channels) {
  const cats = channels.filter((c) => c.type === 4).sort(byPosition);
  const rest = cats.filter((c) => !SERVER_CATEGORY.test(c.name));
  const at = rest.findIndex((c) => c.name.trim().toLowerCase() === ANCHOR_CATEGORY);
  if (at < 0) return [];
  const order = [...rest.slice(0, at), ...cats.filter((c) => SERVER_CATEGORY.test(c.name)), ...rest.slice(at)];
  if (order.every((c, i) => c === cats[i])) return [];
  return order.map((c, i) => ({ id: c.id, position: i }));
}

// The first managed category with room (creating "<Name>", "<Name> 2", ... as needed).
async function findOrCreateCategory(env, channels, base) {
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base} ${n}`;
    const cat = channels.find((c) => c.type === 4 && c.name.toLowerCase() === name.toLowerCase());
    if (!cat) {
      const made = await call(env, 'POST', `/guilds/${env.DISCORD_GUILD_ID}/channels`, { name, type: 4, permission_overwrites: privateOverwrites(env) });
      // Best effort: a category in the wrong place must not stop the channel being created.
      try {
        const plan = planCategoryPositions([...channels, made]);
        if (plan.length) await call(env, 'PATCH', `/guilds/${env.DISCORD_GUILD_ID}/channels`, plan);
      } catch (e) {
        console.error('discord category order failed', String((e && e.message) || e));
      }
      return made;
    }
    if (channels.filter((c) => c.parent_id === cat.id).length < CATEGORY_LIMIT) return cat;
  }
}

// Returns the server_channels row for a server, creating (or recreating) the Discord channel if needed.
export async function ensureServerChannel(env, db, { serverKey, serverName, environment, mapName }) {
  const select = () => db.prepare('SELECT * FROM discord_server_channels WHERE server_key = ?').bind(serverKey).first();
  const row = await select();
  if (row) {
    try {
      await call(env, 'GET', `/channels/${row.discord_channel_id}`);
      return row;
    } catch (e) {
      if (e.status !== 404) throw e;
    }
  }

  const name = slugifyServerChannel(serverName);
  const base = CATEGORY_NAMES[environment] || CATEGORY_NAMES.Unofficial;
  const channels = await call(env, 'GET', `/guilds/${env.DISCORD_GUILD_ID}/channels`);
  const managed = new Set(channels.filter((c) => c.type === 4 && c.name.toLowerCase().startsWith(base.toLowerCase())).map((c) => c.id));
  // Reuse a channel left behind by an earlier attempt rather than making a twin.
  let channel = channels.find((c) => c.type === 0 && c.name === name && managed.has(c.parent_id));
  let created = false;
  if (!channel) {
    const category = await findOrCreateCategory(env, channels, base);
    channel = await call(env, 'POST', `/guilds/${env.DISCORD_GUILD_ID}/channels`, {
      name,
      type: 0,
      parent_id: category.id,
      topic: `Verified Ark Manager channel for ${serverName} (${environment}${mapName ? ' · ' + mapName : ''})`,
      permission_overwrites: privateOverwrites(env),
    });
    created = true;
  }

  if (row) {
    await db.prepare('UPDATE discord_server_channels SET discord_channel_id = ?, discord_category_id = ?, discord_channel_name = ?, created_at = ? WHERE server_key = ? AND discord_channel_id = ?')
      .bind(channel.id, channel.parent_id, channel.name, now(), serverKey, row.discord_channel_id).run();
  } else {
    await db.prepare('INSERT OR IGNORE INTO discord_server_channels (server_key, server_name, environment, discord_channel_id, discord_category_id, discord_channel_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(serverKey, serverName, environment, channel.id, channel.parent_id, channel.name, now()).run();
  }
  const saved = await select();
  // Another request won the race: remove the duplicate made here.
  if (created && saved.discord_channel_id !== channel.id) await call(env, 'DELETE', `/channels/${channel.id}`).catch(() => {});
  return saved;
}

export const grantChannelAccess = (env, channelId, discordUserId) =>
  call(env, 'PUT', `/channels/${channelId}/permissions/${discordUserId}`, { type: 1, allow: ALLOW_CHAT, deny: '0' });

export async function revokeChannelAccess(env, channelId, discordUserId) {
  try {
    await call(env, 'DELETE', `/channels/${channelId}/permissions/${discordUserId}`);
  } catch (e) {
    if (e.status !== 404) throw e;
  }
}

export const channelUrl = (env, channelId) => `https://discord.com/channels/${env.DISCORD_GUILD_ID}/${channelId}`;

// Creates the channel if needed and lets the user in. Never throws: the verified record must survive Discord trouble.
export async function syncServerAccess(env, userId, server, member) {
  const out = { serverKey: server.server_key, serverName: server.server_name, discordStatus: 'error', channelName: slugifyServerChannel(server.server_name), channelUrl: null, message: '' };
  if (!discordReady(env)) return { ...out, message: 'Discord is not connected yet. Your server is saved; try Sync later.' };
  try {
    const row = await ensureServerChannel(env, env.DB, { serverKey: server.server_key, serverName: server.server_name, environment: server.environment, mapName: server.map_name });
    out.channelName = row.discord_channel_name;
    const { inGuild } = member || await isGuildMember(env, userId);
    if (!inGuild) return { ...out, discordStatus: 'not_in_guild' };
    await grantChannelAccess(env, row.discord_channel_id, userId);
    return { ...out, discordStatus: 'unlocked', channelUrl: channelUrl(env, row.discord_channel_id) };
  } catch (e) {
    console.error('discord sync failed', server.server_key, String((e && e.message) || e));
    return { ...out, message: 'Discord did not respond as expected. Your server is saved; try Sync again shortly.' };
  }
}

/* ---------- Discord member search + bot DMs (v20261225-18 direct tribe invites) ---------- */
// Local tests only: on localhost, DISCORD_MOCK=1 serves DISCORD_MOCK_MEMBERS (JSON array) instead of calling
// Discord, and a mock member with "dm_closed": true makes the DM attempt fail with Discord error 50007.
function mockMembers(env, request) {
  if (!env.DISCORD_MOCK || !request) return null;
  const host = new URL(request.url).hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') return null;
  try { const v = JSON.parse(env.DISCORD_MOCK_MEMBERS || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export const discordSearchReady = (env, request) => !!mockMembers(env, request) || discordReady(env);

async function rawCall(env, method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`,
      'User-Agent': 'DiscordBot (https://arkmanager.app, 1.0)',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  return { ok: res.ok, status: res.status, data, text };
}

export const memberAvatarUrl = (user) => (user && user.avatar
  ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${String(user.avatar).startsWith('a_') ? 'gif' : 'png'}?size=64`
  : null);

// Prefix search on username + nickname. Works without the privileged Server Members intent.
export async function searchGuildMembers(env, request, query, limit = 12) {
  const mock = mockMembers(env, request);
  if (mock) {
    const q = query.toLowerCase();
    return mock.filter((m) => [m.user?.username, m.user?.global_name, m.nick].some((v) => v && String(v).toLowerCase().startsWith(q))).slice(0, limit);
  }
  if (!discordReady(env)) throw new DiscordError(0, 'bot is not configured');
  const r = await rawCall(env, 'GET', `/guilds/${env.DISCORD_GUILD_ID}/members/search?query=${encodeURIComponent(query)}&limit=${limit}`);
  if (!r.ok) throw new DiscordError(r.status, r.text.slice(0, 200));
  return Array.isArray(r.data) ? r.data : [];
}

// Looks up one guild member (null when not in the guild). Throws on other Discord errors.
export async function getGuildMember(env, request, discordUserId) {
  const mock = mockMembers(env, request);
  if (mock) return mock.find((m) => String(m.user?.id) === String(discordUserId)) || null;
  if (!discordReady(env)) return undefined;
  const r = await rawCall(env, 'GET', `/guilds/${env.DISCORD_GUILD_ID}/members/${discordUserId}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new DiscordError(r.status, r.text.slice(0, 200));
  return r.data;
}

// Best-effort DM. Never throws: returns { sent, code } where code is the Discord JSON error code (50007 = DMs closed).
export async function sendDirectMessage(env, request, discordUserId, content) {
  const mock = mockMembers(env, request);
  try {
    if (mock) {
      const m = mock.find((x) => String(x.user?.id) === String(discordUserId));
      return m && m.dm_closed ? { sent: false, code: 50007 } : { sent: true, code: null };
    }
    if (!discordReady(env)) return { sent: false, code: 0 };
    const dm = await rawCall(env, 'POST', '/users/@me/channels', { recipient_id: String(discordUserId) });
    if (!dm.ok || !dm.data?.id) return { sent: false, code: dm.data?.code ?? dm.status };
    const msg = await rawCall(env, 'POST', `/channels/${dm.data.id}/messages`, { content, allowed_mentions: { parse: [] } });
    if (!msg.ok) return { sent: false, code: msg.data?.code ?? msg.status };
    return { sent: true, code: null };
  } catch {
    return { sent: false, code: -1 };
  }
}

/* ---------- Guild membership for the top-bar Join Discord button (v20261225-19) ---------- */
// Returns true (in the Ark Manager Discord), false (not in it) or null (unknown: Discord error, timeout, not configured).
// Cached per user in KV IMAGES: 5 minutes when in the guild, 60 seconds when not, so the button disappears
// soon after someone joins. Errors are never cached and never thrown.
const MEMBER_TTL_IN = 300, MEMBER_TTL_OUT = 60;
export async function guildMembershipCached(env, request, discordUserId) {
  const id = String(discordUserId || '');
  if (!/^\d{5,25}$/.test(id)) return null;
  const mock = mockMembers(env, request);
  try {
    if (mock) {
      // Local tests only: DISCORD_MOCK_MEMBER_ERROR=<status> simulates a Discord API failure.
      if (env.DISCORD_MOCK_MEMBER_ERROR) return null;
      return mock.some((m) => String(m.user?.id) === id);
    }
    if (!discordReady(env)) return null;
    const key = `discord:member:${id}`;
    if (env.IMAGES) {
      try {
        const c = await env.IMAGES.get(key);
        if (c === '1') return true;
        if (c === '0') return false;
      } catch {}
    }
    const r = await fetch(`${API}/guilds/${env.DISCORD_GUILD_ID}/members/${id}`, {
      headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, 'User-Agent': 'DiscordBot (https://arkmanager.app, 1.0)' },
      signal: AbortSignal.timeout(4000),
    });
    let result;
    if (r.ok) result = true;
    else if (r.status === 404) result = false;
    else return null;
    if (env.IMAGES) {
      try { await env.IMAGES.put(key, result ? '1' : '0', { expirationTtl: result ? MEMBER_TTL_IN : MEMBER_TTL_OUT }); } catch {}
    }
    return result;
  } catch {
    return null;
  }
}
