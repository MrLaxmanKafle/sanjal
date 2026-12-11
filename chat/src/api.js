// Sanjal chat API. Runs in the Cloudflare Worker, backed by D1 (env.DB).
// Every response is JSON. Auth is a random session token in an HttpOnly cookie.
// People sign in with Google (env.GOOGLE_CLIENT_ID). Phone codes are still here
// for later, and only work in test mode (env.DEV_CODES = "1") until SMS is connected.
// After a change is saved, the people in that chat are told through their Hub
// (env.HUB), which pushes the event down their open WebSockets.

const MAX_MESSAGE = 4000;
const MAX_NAME = 40;
const PAGE_SIZE = 50;
const SESSION_DAYS = 90;
const CODE_MINUTES = 10;
const CODE_RESEND_SECONDS = 30;
const CODE_MAX_ATTEMPTS = 5;

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}
const fail = (error, status = 400, extra = {}, headers = {}) => json({ ok: false, error, ...extra }, status, headers);
const now = () => Date.now();

// ---------- helpers ----------

function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function randomHex(bytes) {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}
async function sha256(text) {
  return toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function randomCode() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
  return String(n).padStart(6, '0');
}

// Accepts "+977 981-2345678" and the like; returns "+9779812345678" or ''.
function normalizePhone(value) {
  const raw = String(value ?? '').trim();
  if (!raw.startsWith('+')) return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15 || digits.startsWith('0')) return '';
  return '+' + digits;
}

function normalizeEmail(value) {
  const email = String(value ?? '').trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

function cleanText(value, max) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}

function readCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}
function sessionCookie(request, token, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

async function currentUser(request, env) {
  const token = readCookie(request, 'sid');
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.phone, u.email, u.name, s.created_at AS session_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
  ).bind(token).first();
  if (!row) return null;
  if (now() - row.session_at > SESSION_DAYS * 86400 * 1000) return null;
  return { id: row.id, phone: row.phone, email: row.email, name: row.name };
}

async function readJson(request) {
  const type = request.headers.get('content-type') || '';
  if (!type.includes('application/json')) return null;
  try {
    return await request.json();
  } catch {
    return null;
  }
}

// Cross-site pages must not be able to make changes with the person's cookie.
function sameOrigin(request) {
  const origin = request.headers.get('origin');
  return !origin || origin === new URL(request.url).origin;
}

async function push(env, userIds, event) {
  const body = JSON.stringify(event);
  await Promise.all(
    [...new Set(userIds)].map((id) =>
      env.HUB.get(env.HUB.idFromName('user:' + id))
        .fetch('https://hub/push', { method: 'POST', body })
        .catch((err) => console.error('push failed', id, err)),
    ),
  );
}

const shapeMessage = (row) => ({
  id: row.id,
  chatId: row.chat_id,
  from: row.user_id,
  body: row.body,
  clientId: row.client_id,
  at: row.created_at,
});

async function membership(env, chatId, userId) {
  return env.DB.prepare('SELECT chat_id, last_read_id FROM chat_members WHERE chat_id = ? AND user_id = ?')
    .bind(chatId, userId).first();
}
async function memberIds(env, chatId) {
  const { results } = await env.DB.prepare('SELECT user_id FROM chat_members WHERE chat_id = ?').bind(chatId).all();
  return results.map((r) => r.user_id);
}

// One row per chat the person is in, with the other person, the latest message,
// how many messages are unread, and how far the other person has read.
const CHAT_LIST_SQL = `
  SELECT c.id, c.kind, me.last_read_id AS my_read,
         o.user_id AS other_id, ou.name AS other_name, ou.phone AS other_phone, ou.email AS other_email, o.last_read_id AS other_read,
         m.id AS m_id, m.user_id AS m_user, m.body AS m_body, m.created_at AS m_at, m.client_id AS m_client,
         (SELECT COUNT(*) FROM messages x WHERE x.chat_id = c.id AND x.id > me.last_read_id AND x.user_id != me.user_id) AS unread
    FROM chat_members me
    JOIN chats c ON c.id = me.chat_id
    JOIN chat_members o ON o.chat_id = c.id AND o.user_id != me.user_id
    JOIN users ou ON ou.id = o.user_id
    LEFT JOIN messages m ON m.id = c.last_message_id
   WHERE me.user_id = ?1`;

function shapeChat(row) {
  return {
    id: row.id,
    kind: row.kind,
    other: { id: row.other_id, name: row.other_name, phone: row.other_phone, email: row.other_email },
    last: row.m_id
      ? { id: row.m_id, chatId: row.id, from: row.m_user, body: row.m_body, at: row.m_at, clientId: row.m_client }
      : null,
    unread: row.unread,
    myRead: row.my_read,
    otherRead: row.other_read,
  };
}
async function chatFor(env, chatId, userId) {
  const row = await env.DB.prepare(CHAT_LIST_SQL + ' AND c.id = ?2').bind(userId, chatId).first();
  return row ? shapeChat(row) : null;
}

// ---------- sign-in ----------

// Sending the SMS is not connected yet. With DEV_CODES=1 the code is returned to
// the page and shown on screen so the flow can be tried end to end.
async function deliverCode(env, phone, code) {
  if (env.DEV_CODES === '1') return { ok: true, devCode: code };
  return { ok: false };
}

async function authStart(request, env) {
  const data = await readJson(request);
  const phone = normalizePhone(data?.phone);
  if (!phone) return fail('bad_phone');
  const existing = await env.DB.prepare('SELECT sent_at FROM login_codes WHERE phone = ?').bind(phone).first();
  if (existing && now() - existing.sent_at < CODE_RESEND_SECONDS * 1000) {
    return fail('wait', 429, { retryIn: Math.ceil((CODE_RESEND_SECONDS * 1000 - (now() - existing.sent_at)) / 1000) });
  }
  const code = randomCode();
  const sent = await deliverCode(env, phone, code);
  if (!sent.ok) return fail('sms_not_set_up', 503);
  await env.DB.prepare(
    `INSERT INTO login_codes (phone, code_hash, sent_at, expires_at, attempts) VALUES (?1, ?2, ?3, ?4, 0)
     ON CONFLICT(phone) DO UPDATE SET code_hash = ?2, sent_at = ?3, expires_at = ?4, attempts = 0`,
  ).bind(phone, await sha256(phone + ':' + code), now(), now() + CODE_MINUTES * 60000).run();
  return json({ ok: true, phone, devCode: sent.devCode });
}

async function authVerify(request, env) {
  const data = await readJson(request);
  const phone = normalizePhone(data?.phone);
  const code = String(data?.code ?? '').replace(/\D/g, '');
  if (!phone || code.length !== 6) return fail('bad_code');
  const row = await env.DB.prepare('SELECT code_hash, expires_at, attempts FROM login_codes WHERE phone = ?').bind(phone).first();
  if (!row || row.expires_at < now()) return fail('code_expired');
  if (row.attempts >= CODE_MAX_ATTEMPTS) return fail('too_many_tries', 429);
  if (!safeEqual(row.code_hash, await sha256(phone + ':' + code))) {
    await env.DB.prepare('UPDATE login_codes SET attempts = attempts + 1 WHERE phone = ?').bind(phone).run();
    return fail('bad_code');
  }
  await env.DB.prepare('DELETE FROM login_codes WHERE phone = ?').bind(phone).run();
  await env.DB.prepare('INSERT OR IGNORE INTO users (phone, created_at) VALUES (?, ?)').bind(phone, now()).run();
  const user = await env.DB.prepare('SELECT id, phone, email, name FROM users WHERE phone = ?').bind(phone).first();
  return json({ ok: true, user }, 200, { 'set-cookie': await startSession(request, env, user.id) });
}

async function startSession(request, env, userId) {
  const token = randomHex(32);
  await env.DB.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').bind(token, userId, now()).run();
  return sessionCookie(request, token, SESSION_DAYS * 86400);
}

// ---------- Sign in with Google ----------
// The browser is sent to Google, which sends it back to our page with a signed
// ID token in the URL fragment. The page posts that token here and we check
// Google's signature, that it was issued for our client id, and that it carries
// the one-time nonce we put in a cookie before leaving. No client secret is needed.

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const NONCE_MINUTES = 10;
let googleKeys = { at: 0, keys: [] };

function nonceCookie(request, value, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `gnonce=${value}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function googleStart(request, env) {
  if (!env.GOOGLE_CLIENT_ID) return fail('google_not_set_up', 503);
  const nonce = randomHex(16);
  const to = new URL(env.GOOGLE_AUTH_URL || GOOGLE_AUTH_URL);
  to.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
  to.searchParams.set('redirect_uri', new URL(request.url).origin + '/');
  to.searchParams.set('response_type', 'id_token');
  to.searchParams.set('scope', 'openid email profile');
  to.searchParams.set('nonce', nonce);
  to.searchParams.set('prompt', 'select_account');
  return new Response(null, {
    status: 302,
    headers: { location: to.toString(), 'set-cookie': nonceCookie(request, nonce, NONCE_MINUTES * 60), 'cache-control': 'no-store' },
  });
}

function base64UrlBytes(text) {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
}

async function googleKey(env, kid) {
  for (const refresh of [false, true]) {
    if (refresh || now() - googleKeys.at > 3600 * 1000) {
      const res = await fetch(env.GOOGLE_JWKS_URL || GOOGLE_JWKS_URL);
      if (!res.ok) return null;
      googleKeys = { at: now(), keys: (await res.json()).keys || [] };
    }
    const key = googleKeys.keys.find((k) => k.kid === kid && k.kty === 'RSA');
    if (key) return key;
  }
  return null;
}

// Returns the token's claims if everything checks out, otherwise null.
async function verifyGoogleToken(env, token, nonce) {
  const parts = String(token ?? '').split('.');
  if (parts.length !== 3 || token.length > 8192) return null;
  let header, claims;
  try {
    header = JSON.parse(new TextDecoder().decode(base64UrlBytes(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(base64UrlBytes(parts[1])));
  } catch {
    return null;
  }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;
  const jwk = await googleKey(env, header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const signed = new TextEncoder().encode(parts[0] + '.' + parts[1]);
  let good = false;
  try { good = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, base64UrlBytes(parts[2]), signed); } catch { good = false; }
  if (!good) return null;
  if (!GOOGLE_ISSUERS.includes(claims.iss)) return null;
  if (claims.aud !== env.GOOGLE_CLIENT_ID) return null;
  if (typeof claims.exp !== 'number' || claims.exp * 1000 < now() - 60000) return null;
  if (!nonce || typeof claims.nonce !== 'string' || !safeEqual(claims.nonce, nonce)) return null;
  if (typeof claims.sub !== 'string' || !claims.sub) return null;
  if (claims.email_verified !== true && claims.email_verified !== 'true') return null;
  return claims;
}

async function authGoogle(request, env) {
  if (!env.GOOGLE_CLIENT_ID) return fail('google_not_set_up', 503);
  const data = await readJson(request);
  const nonce = readCookie(request, 'gnonce');
  const clearNonce = nonceCookie(request, '', 0);
  const claims = /^[0-9a-f]{32}$/.test(nonce) ? await verifyGoogleToken(env, data?.token, nonce) : null;
  const email = normalizeEmail(claims?.email);
  if (!claims || !email) return fail('google_failed', 401, {}, { 'set-cookie': clearNonce });

  let user = await env.DB.prepare('SELECT id FROM users WHERE google_sub = ?').bind(claims.sub).first();
  if (user) {
    // Keep the email current if the person changed it at Google.
    await env.DB.prepare('UPDATE OR IGNORE users SET email = ? WHERE id = ?').bind(email, user.id).run();
  } else {
    const name = cleanText(claims.name, MAX_NAME).replace(/\n/g, ' ');
    const made = await env.DB.prepare('INSERT OR IGNORE INTO users (email, google_sub, name, created_at) VALUES (?, ?, ?, ?)')
      .bind(email, claims.sub, name, now()).run();
    if (!made.meta.changes) return fail('google_failed', 401, {}, { 'set-cookie': clearNonce });
  }
  user = await env.DB.prepare('SELECT id, phone, email, name FROM users WHERE google_sub = ?').bind(claims.sub).first();
  const headers = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  headers.append('set-cookie', await startSession(request, env, user.id));
  headers.append('set-cookie', clearNonce);
  return new Response(JSON.stringify({ ok: true, user }), { headers });
}

async function logout(request, env) {
  const token = readCookie(request, 'sid');
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(request, '', 0) });
}

// ---------- profile ----------

async function updateMe(request, env, user) {
  const data = await readJson(request);
  const name = cleanText(data?.name, MAX_NAME).replace(/\n/g, ' ');
  if (!name) return fail('bad_name');
  await env.DB.prepare('UPDATE users SET name = ? WHERE id = ?').bind(name, user.id).run();
  return json({ ok: true, user: { ...user, name } });
}

// ---------- chats ----------

async function listChats(env, user) {
  const { results } = await env.DB.prepare(CHAT_LIST_SQL + ' ORDER BY COALESCE(m.created_at, c.created_at) DESC LIMIT 200')
    .bind(user.id).all();
  return json({ ok: true, chats: results.map(shapeChat) });
}

// Open (or start) a one-to-one chat with the person who has this email address or phone number.
async function openChat(request, env, user) {
  const data = await readJson(request);
  let other;
  if (data?.email !== undefined) {
    const email = normalizeEmail(data.email);
    if (!email) return fail('bad_email');
    other = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  } else {
    const phone = normalizePhone(data?.phone);
    if (!phone) return fail('bad_phone');
    other = await env.DB.prepare('SELECT id FROM users WHERE phone = ?').bind(phone).first();
  }
  if (!other) return fail('not_on_sanjal', 404);
  if (other.id === user.id) return fail('thats_you');
  const key = `${Math.min(user.id, other.id)}:${Math.max(user.id, other.id)}`;
  await env.DB.prepare("INSERT OR IGNORE INTO chats (kind, direct_key, created_at) VALUES ('direct', ?, ?)").bind(key, now()).run();
  const chat = await env.DB.prepare('SELECT id FROM chats WHERE direct_key = ?').bind(key).first();
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO chat_members (chat_id, user_id) VALUES (?, ?)').bind(chat.id, user.id),
    env.DB.prepare('INSERT OR IGNORE INTO chat_members (chat_id, user_id) VALUES (?, ?)').bind(chat.id, other.id),
  ]);
  return json({ ok: true, chat: await chatFor(env, chat.id, user.id) });
}

// Newest page by default; ?before=<id> pages back, ?after=<id> catches up after a reconnect.
async function listMessages(request, env, user, chatId) {
  if (!(await membership(env, chatId, user.id))) return fail('not_found', 404);
  const url = new URL(request.url);
  const before = Number(url.searchParams.get('before')) || 0;
  const after = Number(url.searchParams.get('after')) || 0;
  let rows;
  let more = false;
  if (after) {
    rows = (await env.DB.prepare('SELECT * FROM messages WHERE chat_id = ? AND id > ? ORDER BY id LIMIT 500').bind(chatId, after).all()).results;
  } else {
    const sql = `SELECT * FROM messages WHERE chat_id = ?1 ${before ? 'AND id < ?2' : ''} ORDER BY id DESC LIMIT ${PAGE_SIZE + 1}`;
    const stmt = before ? env.DB.prepare(sql).bind(chatId, before) : env.DB.prepare(sql).bind(chatId);
    rows = (await stmt.all()).results;
    more = rows.length > PAGE_SIZE;
    rows = rows.slice(0, PAGE_SIZE).reverse();
  }
  return json({ ok: true, messages: rows.map(shapeMessage), more, chat: await chatFor(env, chatId, user.id) });
}

async function sendMessage(request, env, user, chatId) {
  if (!(await membership(env, chatId, user.id))) return fail('not_found', 404);
  const data = await readJson(request);
  const body = cleanText(data?.body, MAX_MESSAGE);
  const clientId = String(data?.clientId ?? '');
  if (!body) return fail('empty');
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(clientId)) return fail('bad_client_id');

  // A retry from a phone that lost signal carries the same clientId and is not saved twice.
  const inserted = await env.DB.prepare(
    'INSERT OR IGNORE INTO messages (chat_id, user_id, body, client_id, created_at) VALUES (?, ?, ?, ?, ?)',
  ).bind(chatId, user.id, body, clientId, now()).run();
  const row = await env.DB.prepare('SELECT * FROM messages WHERE user_id = ? AND client_id = ?').bind(user.id, clientId).first();
  if (!row || row.chat_id !== chatId) return fail('bad_client_id');
  const message = shapeMessage(row);
  if (inserted.meta.changes) {
    await env.DB.batch([
      env.DB.prepare('UPDATE chats SET last_message_id = MAX(last_message_id, ?) WHERE id = ?').bind(row.id, chatId),
      env.DB.prepare('UPDATE chat_members SET last_read_id = MAX(last_read_id, ?) WHERE chat_id = ? AND user_id = ?').bind(row.id, chatId, user.id),
    ]);
    const members = await memberIds(env, chatId);
    await push(env, members, { type: 'message', message, sender: { id: user.id, name: user.name, phone: user.phone, email: user.email } });
  }
  return json({ ok: true, message });
}

async function markRead(request, env, user, chatId) {
  const member = await membership(env, chatId, user.id);
  if (!member) return fail('not_found', 404);
  const data = await readJson(request);
  const upTo = Number(data?.upTo) || 0;
  const top = await env.DB.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM messages WHERE chat_id = ?').bind(chatId).first();
  const target = Math.min(upTo, top.id);
  if (target > member.last_read_id) {
    await env.DB.prepare('UPDATE chat_members SET last_read_id = ? WHERE chat_id = ? AND user_id = ?').bind(target, chatId, user.id).run();
    await push(env, await memberIds(env, chatId), { type: 'read', chatId, userId: user.id, upTo: target });
  }
  return json({ ok: true });
}

// ---------- routing ----------

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method;
  if (method !== 'GET' && !sameOrigin(request)) return fail('forbidden', 403);

  if (path === '/api/config' && method === 'GET') {
    return json({ ok: true, google: !!env.GOOGLE_CLIENT_ID, phone: env.DEV_CODES === '1' });
  }
  if (path === '/api/auth/google/start' && method === 'GET') return googleStart(request, env);
  if (path === '/api/auth/google' && method === 'POST') return authGoogle(request, env);
  if (path === '/api/auth/start' && method === 'POST') return authStart(request, env);
  if (path === '/api/auth/verify' && method === 'POST') return authVerify(request, env);
  if (path === '/api/auth/logout' && method === 'POST') return logout(request, env);

  const user = await currentUser(request, env);
  if (path === '/api/me' && method === 'GET') return json({ ok: true, user });
  if (!user) return fail('signed_out', 401);

  if (path === '/api/me' && method === 'POST') return updateMe(request, env, user);
  if (path === '/api/live' && method === 'GET') {
    if (request.headers.get('upgrade') !== 'websocket') return fail('expected_websocket', 426);
    if (!sameOrigin(request)) return fail('forbidden', 403);
    return env.HUB.get(env.HUB.idFromName('user:' + user.id)).fetch('https://hub/connect', request);
  }
  if (path === '/api/chats' && method === 'GET') return listChats(env, user);
  if (path === '/api/chats' && method === 'POST') return openChat(request, env, user);

  const match = path.match(/^\/api\/chats\/(\d+)\/(messages|read)$/);
  if (match) {
    const chatId = Number(match[1]);
    if (match[2] === 'messages' && method === 'GET') return listMessages(request, env, user, chatId);
    if (match[2] === 'messages' && method === 'POST') return sendMessage(request, env, user, chatId);
    if (match[2] === 'read' && method === 'POST') return markRead(request, env, user, chatId);
  }
  return fail('not_found', 404);
}
