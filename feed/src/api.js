// Sanjal feed API. Runs inside the Cloudflare Worker, backed by D1 (env.DB).
// Every response is JSON. Auth is a random session token in an HttpOnly cookie.

const MAX_POST = 500;
const PAGE_SIZE = 20;
const HANDLE = /^[a-z0-9_]{3,20}$/;
const SESSION_DAYS = 30;

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

const fail = (error, status = 400) => json({ ok: false, error }, status);
const now = () => Date.now();

// ---------- passwords and sessions ----------

function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomHex(bytes) {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 },
    key,
    256,
  );
  return toHex(bits);
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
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

async function startSession(request, env, userId) {
  const token = randomHex(32);
  await env.DB.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').bind(token, userId, now()).run();
  return sessionCookie(request, token, SESSION_DAYS * 86400);
}

async function currentUser(request, env) {
  const token = readCookie(request, 'sid');
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.handle, u.name, u.bio, s.created_at AS session_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
  ).bind(token).first();
  if (!row) return null;
  if (now() - row.session_at > SESSION_DAYS * 86400 * 1000) return null;
  return { id: row.id, handle: row.handle, name: row.name, bio: row.bio };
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

function cleanText(value, max) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}

// ---------- shaping posts for the client ----------

// Columns shared by every post query. ?1 is the viewer's id (0 when signed out).
const POST_COLUMNS = `
  p.id, p.body, p.parent_id, p.created_at, p.reply_count, p.like_count, p.repost_count,
  u.handle, u.name,
  EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?1) AS liked,
  EXISTS(SELECT 1 FROM reposts r WHERE r.post_id = p.id AND r.user_id = ?1) AS reposted,
  (SELECT pu.handle FROM posts pp JOIN users pu ON pu.id = pp.user_id WHERE pp.id = p.parent_id) AS parent_handle`;

function shape(row) {
  return {
    id: row.id,
    body: row.body,
    parentId: row.parent_id,
    parentHandle: row.parent_handle || null,
    createdAt: row.created_at,
    replies: row.reply_count,
    likes: row.like_count,
    reposts: row.repost_count,
    liked: !!row.liked,
    reposted: !!row.reposted,
    author: { handle: row.handle, name: row.name },
    repostedBy: row.reposted_by || null,
    sortAt: row.sort_at || row.created_at,
  };
}

// ---------- handlers ----------

async function signup(request, env) {
  const body = await readJson(request);
  if (!body) return fail('bad_request');
  const handle = String(body.handle || '').trim().toLowerCase().replace(/^@/, '');
  const name = cleanText(body.name, 50) || handle;
  const password = String(body.password || '');
  if (!HANDLE.test(handle)) return fail('invalid_handle');
  if (password.length < 8 || password.length > 200) return fail('weak_password');
  const taken = await env.DB.prepare('SELECT 1 FROM users WHERE handle = ?').bind(handle).first();
  if (taken) return fail('handle_taken', 409);
  const salt = randomHex(16);
  const hash = await hashPassword(password, salt);
  const res = await env.DB.prepare(
    'INSERT INTO users (handle, name, pass_hash, salt, created_at) VALUES (?, ?, ?, ?, ?)',
  ).bind(handle, name, hash, salt, now()).run();
  const id = res.meta.last_row_id;
  const cookie = await startSession(request, env, id);
  return json({ ok: true, me: { id, handle, name, bio: '' } }, 200, { 'set-cookie': cookie });
}

async function login(request, env) {
  const body = await readJson(request);
  if (!body) return fail('bad_request');
  const handle = String(body.handle || '').trim().toLowerCase().replace(/^@/, '');
  const password = String(body.password || '');
  const user = await env.DB.prepare('SELECT * FROM users WHERE handle = ?').bind(handle).first();
  // Hash even when the user is missing so timing does not reveal which handles exist.
  const hash = await hashPassword(password, user ? user.salt : 'no-such-user');
  if (!user || !safeEqual(hash, user.pass_hash)) return fail('wrong_login', 401);
  const cookie = await startSession(request, env, user.id);
  return json({ ok: true, me: { id: user.id, handle: user.handle, name: user.name, bio: user.bio } }, 200, { 'set-cookie': cookie });
}

async function logout(request, env) {
  const token = readCookie(request, 'sid');
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(request, '', 0) });
}

async function updateMe(request, env, me) {
  const body = await readJson(request);
  if (!body) return fail('bad_request');
  const name = cleanText(body.name, 50) || me.handle;
  const bio = cleanText(body.bio, 160);
  await env.DB.prepare('UPDATE users SET name = ?, bio = ? WHERE id = ?').bind(name, bio, me.id).run();
  return json({ ok: true, me: { ...me, name, bio } });
}

function cursor(url) {
  const before = Number(url.searchParams.get('before'));
  return Number.isFinite(before) && before > 0 ? before : Number.MAX_SAFE_INTEGER;
}

async function feed(url, env, me) {
  const viewer = me ? me.id : 0;
  const before = cursor(url);
  const tab = url.searchParams.get('tab') === 'following' && me ? 'following' : 'all';
  let rows;
  if (tab === 'following') {
    // Top-level posts by you and the people you follow, plus their reposts.
    rows = (await env.DB.prepare(
      `SELECT * FROM (
         SELECT ${POST_COLUMNS}, NULL AS reposted_by, p.created_at AS sort_at
           FROM posts p JOIN users u ON u.id = p.user_id
          WHERE p.parent_id IS NULL
            AND (p.user_id = ?1 OR p.user_id IN (SELECT followee_id FROM follows WHERE follower_id = ?1))
         UNION ALL
         SELECT ${POST_COLUMNS}, ru.handle AS reposted_by, r.created_at AS sort_at
           FROM reposts r JOIN posts p ON p.id = r.post_id JOIN users u ON u.id = p.user_id JOIN users ru ON ru.id = r.user_id
          WHERE r.user_id IN (SELECT followee_id FROM follows WHERE follower_id = ?1)
       ) WHERE sort_at < ?2 ORDER BY sort_at DESC LIMIT ${PAGE_SIZE}`,
    ).bind(viewer, before).all()).results;
  } else {
    rows = (await env.DB.prepare(
      `SELECT ${POST_COLUMNS}, p.created_at AS sort_at FROM posts p JOIN users u ON u.id = p.user_id
        WHERE p.parent_id IS NULL AND p.created_at < ?2 ORDER BY p.created_at DESC LIMIT ${PAGE_SIZE}`,
    ).bind(viewer, before).all()).results;
  }
  const all = rows.map(shape);
  const next = all.length === PAGE_SIZE ? all[all.length - 1].sortAt : null;
  // A post reposted by several people (or also posted by someone you follow) shows once, at its newest spot.
  const seen = new Set();
  const posts = all.filter((p) => !seen.has(p.id) && seen.add(p.id));
  return json({ ok: true, tab, posts, next });
}

async function createPost(request, env, me) {
  const body = await readJson(request);
  if (!body) return fail('bad_request');
  const text = cleanText(body.body, MAX_POST + 1);
  if (!text) return fail('empty_post');
  if (text.length > MAX_POST) return fail('too_long');
  let parentId = null;
  if (body.parentId != null) {
    parentId = Number(body.parentId);
    const parent = await env.DB.prepare('SELECT id FROM posts WHERE id = ?').bind(parentId).first();
    if (!parent) return fail('not_found', 404);
  }
  const stmts = [
    env.DB.prepare('INSERT INTO posts (user_id, body, parent_id, created_at) VALUES (?, ?, ?, ?)').bind(me.id, text, parentId, now()),
  ];
  if (parentId) stmts.push(env.DB.prepare('UPDATE posts SET reply_count = reply_count + 1 WHERE id = ?').bind(parentId));
  const [res] = await env.DB.batch(stmts);
  const row = await env.DB.prepare(`SELECT ${POST_COLUMNS} FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ?2`)
    .bind(me.id, res.meta.last_row_id).first();
  return json({ ok: true, post: shape(row) });
}

async function getThread(env, me, id) {
  const viewer = me ? me.id : 0;
  const row = await env.DB.prepare(`SELECT ${POST_COLUMNS} FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ?2`)
    .bind(viewer, id).first();
  if (!row) return fail('not_found', 404);
  // Walk up to the start of the conversation (bounded so a bad chain cannot loop).
  const ancestors = [];
  let parentId = row.parent_id;
  while (parentId && ancestors.length < 30) {
    const p = await env.DB.prepare(`SELECT ${POST_COLUMNS} FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ?2`)
      .bind(viewer, parentId).first();
    if (!p) break;
    ancestors.unshift(shape(p));
    parentId = p.parent_id;
  }
  const replies = (await env.DB.prepare(
    `SELECT ${POST_COLUMNS} FROM posts p JOIN users u ON u.id = p.user_id WHERE p.parent_id = ?2 ORDER BY p.created_at ASC LIMIT 200`,
  ).bind(viewer, id).all()).results.map(shape);
  return json({ ok: true, post: shape(row), ancestors, replies });
}

async function deletePost(env, me, id) {
  const post = await env.DB.prepare('SELECT user_id, parent_id FROM posts WHERE id = ?').bind(id).first();
  if (!post) return fail('not_found', 404);
  if (post.user_id !== me.id) return fail('forbidden', 403);
  const stmts = [
    env.DB.prepare('DELETE FROM likes WHERE post_id = ?').bind(id),
    env.DB.prepare('DELETE FROM reposts WHERE post_id = ?').bind(id),
    env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(id),
  ];
  if (post.parent_id) {
    stmts.push(env.DB.prepare('UPDATE posts SET reply_count = MAX(reply_count - 1, 0) WHERE id = ?').bind(post.parent_id));
  }
  await env.DB.batch(stmts);
  return json({ ok: true });
}

// Like or repost toggles. table is 'likes' or 'reposts'; column the matching counter.
async function toggle(env, me, id, table, column, on) {
  const exists = await env.DB.prepare('SELECT 1 FROM posts WHERE id = ?').bind(id).first();
  if (!exists) return fail('not_found', 404);
  const has = await env.DB.prepare(`SELECT 1 FROM ${table} WHERE user_id = ? AND post_id = ?`).bind(me.id, id).first();
  if (on && !has) {
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO ${table} (user_id, post_id, created_at) VALUES (?, ?, ?)`).bind(me.id, id, now()),
      env.DB.prepare(`UPDATE posts SET ${column} = ${column} + 1 WHERE id = ?`).bind(id),
    ]);
  } else if (!on && has) {
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM ${table} WHERE user_id = ? AND post_id = ?`).bind(me.id, id),
      env.DB.prepare(`UPDATE posts SET ${column} = MAX(${column} - 1, 0) WHERE id = ?`).bind(id),
    ]);
  }
  const row = await env.DB.prepare(`SELECT ${column} AS n FROM posts WHERE id = ?`).bind(id).first();
  return json({ ok: true, on, count: row.n });
}

async function profile(url, env, me, handle) {
  const viewer = me ? me.id : 0;
  const user = await env.DB.prepare(
    `SELECT u.id, u.handle, u.name, u.bio, u.created_at,
       (SELECT COUNT(*) FROM follows WHERE followee_id = u.id) AS followers,
       (SELECT COUNT(*) FROM follows WHERE follower_id = u.id) AS following,
       EXISTS(SELECT 1 FROM follows WHERE follower_id = ?1 AND followee_id = u.id) AS followed
     FROM users u WHERE u.handle = ?2`,
  ).bind(viewer, handle).first();
  if (!user) return fail('not_found', 404);
  const tab = url.searchParams.get('tab') === 'replies' ? 'replies' : 'posts';
  const before = cursor(url);
  const rows = (await env.DB.prepare(
    `SELECT ${POST_COLUMNS} FROM posts p JOIN users u ON u.id = p.user_id
      WHERE p.user_id = ?2 AND p.parent_id IS ${tab === 'replies' ? 'NOT NULL' : 'NULL'} AND p.created_at < ?3
      ORDER BY p.created_at DESC LIMIT ${PAGE_SIZE}`,
  ).bind(viewer, user.id, before).all()).results;
  const posts = rows.map(shape);
  return json({
    ok: true,
    tab,
    user: {
      handle: user.handle, name: user.name, bio: user.bio, joinedAt: user.created_at,
      followers: user.followers, following: user.following, followed: !!user.followed, isMe: viewer === user.id,
    },
    posts,
    next: posts.length === PAGE_SIZE ? posts[posts.length - 1].createdAt : null,
  });
}

async function follow(env, me, handle, on) {
  const user = await env.DB.prepare('SELECT id FROM users WHERE handle = ?').bind(handle).first();
  if (!user) return fail('not_found', 404);
  if (user.id === me.id) return fail('self_follow');
  if (on) {
    await env.DB.prepare('INSERT OR IGNORE INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?)').bind(me.id, user.id, now()).run();
  } else {
    await env.DB.prepare('DELETE FROM follows WHERE follower_id = ? AND followee_id = ?').bind(me.id, user.id).run();
  }
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM follows WHERE followee_id = ?').bind(user.id).first();
  return json({ ok: true, followed: on, followers: row.n });
}

async function search(url, env, me) {
  const q = String(url.searchParams.get('q') || '').trim().replace(/^@/, '').slice(0, 40);
  const viewer = me ? me.id : 0;
  const like = '%' + q.replace(/[%_\\]/g, (c) => '\\' + c) + '%';
  const rows = (await env.DB.prepare(
    `SELECT u.handle, u.name, u.bio,
       (SELECT COUNT(*) FROM follows WHERE followee_id = u.id) AS followers,
       EXISTS(SELECT 1 FROM follows WHERE follower_id = ?1 AND followee_id = u.id) AS followed
     FROM users u
     WHERE u.id != ?1 AND (?2 = '' OR u.handle LIKE ?3 ESCAPE '\\' OR u.name LIKE ?3 ESCAPE '\\')
     ORDER BY followers DESC, u.created_at DESC LIMIT 20`,
  ).bind(viewer, q, like).all()).results;
  return json({ ok: true, users: rows.map((r) => ({ handle: r.handle, name: r.name, bio: r.bio, followers: r.followers, followed: !!r.followed })) });
}

// ---------- router ----------

export async function handleApi(request, env) {
  if (!env.DB) return fail('not_configured', 503);
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, '');
  const method = request.method;

  // Writes must come from our own page: same-origin Origin header (if sent) and a JSON body.
  if (method !== 'GET') {
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return fail('bad_origin', 403);
  }

  const me = await currentUser(request, env);
  const needMe = () => (me ? null : fail('sign_in_required', 401));
  let m;

  if (path === '/signup' && method === 'POST') return signup(request, env);
  if (path === '/login' && method === 'POST') return login(request, env);
  if (path === '/logout' && method === 'POST') return logout(request, env);
  if (path === '/me' && method === 'GET') return json({ ok: true, me });
  if (path === '/me' && method === 'PUT') return needMe() || updateMe(request, env, me);
  if (path === '/feed' && method === 'GET') return feed(url, env, me);
  if (path === '/posts' && method === 'POST') return needMe() || createPost(request, env, me);
  if (path === '/search' && method === 'GET') return search(url, env, me);

  if ((m = path.match(/^\/posts\/(\d+)$/))) {
    const id = Number(m[1]);
    if (method === 'GET') return getThread(env, me, id);
    if (method === 'DELETE') return needMe() || deletePost(env, me, id);
  }
  if ((m = path.match(/^\/posts\/(\d+)\/(like|repost)$/))) {
    const id = Number(m[1]);
    const [table, column] = m[2] === 'like' ? ['likes', 'like_count'] : ['reposts', 'repost_count'];
    if (method === 'POST') return needMe() || toggle(env, me, id, table, column, true);
    if (method === 'DELETE') return needMe() || toggle(env, me, id, table, column, false);
  }
  if ((m = path.match(/^\/users\/([a-z0-9_]{1,20})$/i))) {
    if (method === 'GET') return profile(url, env, me, m[1].toLowerCase());
  }
  if ((m = path.match(/^\/users\/([a-z0-9_]{1,20})\/follow$/i))) {
    const handle = m[1].toLowerCase();
    if (method === 'POST') return needMe() || follow(env, me, handle, true);
    if (method === 'DELETE') return needMe() || follow(env, me, handle, false);
  }
  return fail('not_found', 404);
}
