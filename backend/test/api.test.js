/**
 * End-to-end API tests against a real PostgreSQL database, with the API in a
 * production-like configuration (NODE_ENV=production, REDIS_DISABLED=true,
 * TRUST_PROXY + FORCE_HTTPS, BCRYPT_ROUNDS=10) — i.e. the zero-cost Render
 * Free setup.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApi, client, truncateAll, requireTestDb, TEST_DATABASE_URL, FRONT_ORIGIN, sql,
} from './helpers.js';

let api;
let call;

before(async () => {
  if (!TEST_DATABASE_URL) return;
  truncateAll();
  api = await startApi();
  call = client(api.base);
});

after(async () => {
  if (api) await api.stop();
});

async function signup(email, password = 'secret-pass-123', name = 'Test User') {
  const c = client(api.base);
  const r = await c('POST', '/api/auth/signup', { body: { email, password, name } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { token: r.body.token, user: r.body.user, c };
}

/* ------------------------------------------------------------------ health */

test('GET /api/live answers without touching the DB, even over plain HTTP', async (t) => {
  if (!requireTestDb(t)) return;
  const r = await fetch(`${api.base}/api/live`); // no x-forwarded-proto → would be redirected if behind forceHttps
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.status, 'ok');
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('GET /api/health checks the DB', async (t) => {
  if (!requireTestDb(t)) return;
  const r = await call('GET', '/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.db, 'ok');
});

test('FORCE_HTTPS redirects plain-HTTP API calls (except /api/live)', async (t) => {
  if (!requireTestDb(t)) return;
  const r = await fetch(`${api.base}/api/guides`, { redirect: 'manual' });
  assert.equal(r.status, 308);
});

/* -------------------------------------------------------------- auth / JWT */

test('signup, login, /me and JWT validation', async (t) => {
  if (!requireTestDb(t)) return;
  const { token, user } = await signup('alice@example.com');
  assert.ok(token);
  assert.equal(user.email, 'alice@example.com');
  assert.equal(user.passwordHash, undefined, 'password hash must never be returned');

  const login = await call('POST', '/api/auth/login', { body: { email: 'alice@example.com', password: 'secret-pass-123' } });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);

  const bad = await call('POST', '/api/auth/login', { body: { email: 'alice@example.com', password: 'wrong' } });
  assert.equal(bad.status, 401);

  const me = await call('GET', '/api/auth/me', { token: login.body.token });
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, 'alice@example.com');

  const noToken = await call('GET', '/api/auth/me');
  assert.equal(noToken.status, 401);
  const forged = await call('GET', '/api/auth/me', { token: `${login.body.token.slice(0, -4)}AAAA` });
  assert.equal(forged.status, 401);
});

test('duplicate signup is rejected', async (t) => {
  if (!requireTestDb(t)) return;
  await signup('dup@example.com');
  const r = await call('POST', '/api/auth/signup', { body: { email: 'dup@example.com', password: 'secret-pass-123' } });
  assert.equal(r.status, 409);
});

/* ------------------------------------------------------------------- admin */

let adminToken;
let adminSession;

test('admin authorization: first-admin registration, step-up session, role checks', async (t) => {
  if (!requireTestDb(t)) return;
  const { token: userToken } = await signup('bob@example.com');

  const asUser = await call('GET', '/api/admin/stats', { token: userToken });
  assert.equal(asUser.status, 403, 'a normal user must not access admin stats');

  const reg = await call('POST', '/api/auth/admin/register', { body: { email: 'ceo@example.com', password: 'Ceo-password-2026', name: 'CEO' } });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  adminToken = reg.body.token;

  const second = await call('POST', '/api/auth/admin/register', { body: { email: 'intruder@example.com', password: 'whatever-123' } });
  assert.equal(second.status, 403, 'admin registration must close once an admin exists');

  const noStepUp = await call('GET', '/api/admin/stats', { token: adminToken });
  assert.equal(noStepUp.status, 401);
  assert.equal(noStepUp.body.code, 'ADMIN_SESSION_REQUIRED');

  const wrongPwd = await call('POST', '/api/auth/admin-session', { token: adminToken, body: { password: 'nope' } });
  assert.equal(wrongPwd.status, 401);

  const session = await call('POST', '/api/auth/admin-session', { token: adminToken, body: { password: 'Ceo-password-2026' } });
  assert.equal(session.status, 200);
  adminSession = session.body.adminToken;

  const stats = await call('GET', '/api/admin/stats', { token: adminToken, adminToken: adminSession });
  assert.equal(stats.status, 200);
});

/* -------------------------------------------------------------------- CORS */

test('CORS: allowed origin is echoed, arbitrary *.vercel.app and other origins are not', async (t) => {
  if (!requireTestDb(t)) return;
  const ok = await call('GET', '/api/guides', { origin: FRONT_ORIGIN });
  assert.equal(ok.headers.get('access-control-allow-origin'), FRONT_ORIGIN);

  const evilVercel = await call('GET', '/api/guides', { origin: 'https://attacker-app.vercel.app' });
  assert.equal(evilVercel.headers.get('access-control-allow-origin'), null);

  const evil = await call('OPTIONS', '/api/auth/login', {
    origin: 'https://evil.example',
    headers: { 'access-control-request-method': 'POST' },
  });
  assert.equal(evil.status, 204);
  assert.equal(evil.headers.get('access-control-allow-origin'), null);

  const localhost = await call('GET', '/api/guides', { origin: 'http://localhost:3000' });
  assert.equal(localhost.headers.get('access-control-allow-origin'), null, 'localhost must not be trusted in production');
});

/* ------------------------------------------------------- lead chat privacy */

test('lead chat requires the secret token; email alone is not enough', async (t) => {
  if (!requireTestDb(t)) return;
  const create = await call('POST', '/api/leads', {
    body: { name: 'Victor Lead', email: 'victor@example.com', message: 'Bonjour', type: 'general' },
  });
  assert.equal(create.status, 201, JSON.stringify(create.body));
  const { id, chatToken } = create.body.lead;
  assert.ok(chatToken && chatToken.length >= 32, 'creator receives a chat token');

  const noCred = await call('GET', `/api/leads/${id}/chat`);
  assert.equal(noCred.status, 400);

  const emailOnly = await call('GET', `/api/leads/${id}/chat?email=victor%40example.com`);
  assert.equal(emailOnly.status, 404, 'email-only access is disabled by default');

  const wrongToken = await call('GET', `/api/leads/${id}/chat`, { headers: { 'X-Chat-Token': 'x'.repeat(32) } });
  assert.equal(wrongToken.status, 404);

  // A valid token in the query string is ignored: URLs end up in access logs.
  const inQuery = await call('GET', `/api/leads/${id}/chat?token=${encodeURIComponent(chatToken)}`);
  assert.equal(inQuery.status, 400, 'token in the URL is not accepted');

  const ok = await call('GET', `/api/leads/${id}/chat`, { headers: { 'X-Chat-Token': chatToken } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.lead.id, id);
  assert.equal(ok.body.lead.chatToken, undefined, 'public chat response does not echo the token');
  assert.equal(ok.headers.get('cache-control'), 'no-store', 'chat responses are never cached');

  const send = await call('POST', `/api/leads/${id}/chat`, { body: { token: chatToken, body: 'Un message' } });
  assert.equal(send.status, 201);
  assert.equal(send.body.messages.length, 1);
});

test('/my-chats only returns leads created by the account (no email-based takeover)', async (t) => {
  if (!requireTestDb(t)) return;
  const svc = sql(`INSERT INTO "Service"(id, name, category, contact, "updatedAt") VALUES ('svc-test', 'Notaire Test', 'legal', '{}', now()) RETURNING id`);
  assert.equal(svc[0].id, 'svc-test');

  // Victim creates a service lead while logged in
  const victim = await signup('victim@example.com');
  const lead = await victim.c('POST', '/api/leads', {
    token: victim.token,
    body: { name: 'Victim', email: 'victim@example.com', serviceId: 'svc-test', message: 'Devis svp' },
  });
  assert.equal(lead.status, 201);

  const mine = await victim.c('GET', '/api/leads/my-chats', { token: victim.token });
  assert.equal(mine.status, 200);
  assert.equal(mine.body.chats.length, 1);
  assert.ok(mine.body.chats[0].chatToken, 'owner gets the chat link token');

  // Attacker: a lead submitted anonymously with the victim's email, and an
  // account registered with another email cannot see the victim's chats.
  const attacker = await signup('attacker@example.com');
  const theirs = await attacker.c('GET', '/api/leads/my-chats', { token: attacker.token });
  assert.equal(theirs.status, 200);
  assert.equal(theirs.body.chats.length, 0);

  // Anonymous lead with the victim's email is NOT attached to the victim's account either
  const anon = await call('POST', '/api/leads', { body: { name: 'Someone', email: 'victim@example.com', serviceId: 'svc-test' } });
  assert.equal(anon.status, 201);
  const mineAfter = await victim.c('GET', '/api/leads/my-chats', { token: victim.token });
  assert.equal(mineAfter.body.chats.length, 1);
});

test('admin editing lead notes keeps the lead <-> partner conversation', async (t) => {
  if (!requireTestDb(t)) return;
  const create = await call('POST', '/api/leads', { body: { name: 'Notes Lead', email: 'notes@example.com' } });
  const { id, chatToken } = create.body.lead;
  await call('POST', `/api/leads/${id}/chat`, { body: { token: chatToken, body: 'message to keep' } });

  const patch = await call('PATCH', `/api/admin/leads/${id}`, {
    token: adminToken, adminToken: adminSession, body: { notes: 'internal note' },
  });
  assert.equal(patch.status, 200, JSON.stringify(patch.body));
  const chat = await call('GET', `/api/leads/${id}/chat`, { headers: { 'X-Chat-Token': chatToken } });
  assert.equal(chat.body.messages.length, 1, 'chat history survives an admin notes edit');
  assert.equal(chat.body.messages[0].body, 'message to keep');
});

/* --------------------------------------------- Redis disabled (zero-cost) */

test('without Redis: new-property notifications are created inline and caches are invalidated', async (t) => {
  if (!requireTestDb(t)) return;
  const watcher = await signup('watcher@example.com');

  const before = await call('GET', '/api/properties');
  assert.equal(before.status, 200);
  assert.ok(!before.body.facets.regions.includes('Region-Test-Zero'));

  const created = await call('POST', '/api/properties', {
    token: adminToken, adminToken: adminSession,
    body: { title: 'Villa test', price: 100000, location: 'Grand Baie', type: 'Villa', region: 'Region-Test-Zero' },
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));

  const after = await call('GET', '/api/properties');
  assert.ok(after.body.facets.regions.includes('Region-Test-Zero'), 'facets cache invalidated without Redis');

  const notifs = await watcher.c('GET', '/api/notifications', { token: watcher.token });
  assert.equal(notifs.status, 200);
  assert.ok(
    notifs.body.notifications.some((n) => n.type === 'NEW_PROPERTY' && n.payload?.propertyId === created.body.property.id),
    'NEW_PROPERTY notification created inline',
  );
});

test('forgot-password answers 200 without Redis/email and stores a reset token', async (t) => {
  if (!requireTestDb(t)) return;
  const r = await call('POST', '/api/auth/forgot-password', { body: { email: 'alice@example.com' } });
  assert.equal(r.status, 200);
  const rows = sql(`SELECT "resetTokenHash" IS NOT NULL AS has FROM "User" WHERE email = 'alice@example.com'`);
  assert.equal(rows[0].has, true);
});

/* ---------------------------------------------------------- error handling */

test('errors: invalid JSON, validation, unknown route — no stack traces', async (t) => {
  if (!requireTestDb(t)) return;
  const badJson = await call('POST', '/api/auth/login', { body: '{"email":', headers: { 'content-type': 'application/json' } });
  assert.equal(badJson.status, 400);
  assert.ok(!JSON.stringify(badJson.body).includes('at '), 'no stack trace');

  const invalid = await call('POST', '/api/auth/signup', { body: { email: 'not-an-email', password: '1' } });
  assert.equal(invalid.status, 400);

  const missing = await call('GET', '/api/does-not-exist');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error, 'Not Found');
});

/* ------------------------------------------------- persistence & restart */

test('data persists across an API restart, and restart runs no seed/migration', async (t) => {
  if (!requireTestDb(t)) return;
  const { token } = await signup('persist@example.com');
  const post = await call('POST', '/api/posts', { token, body: { content: 'Post qui doit survivre au redémarrage' } });
  assert.equal(post.status, 201, JSON.stringify(post.body));
  const usersBefore = sql('SELECT count(*)::int AS n FROM "User"')[0].n;
  const adminHashBefore = sql(`SELECT "passwordHash" FROM "User" WHERE email = 'ceo@example.com'`)[0].passwordHash;

  const code = await api.stop();
  assert.equal(code, 0, 'graceful shutdown on SIGTERM');
  api = await startApi();
  call = client(api.base);

  const posts = await call('GET', '/api/posts', { token });
  assert.equal(posts.status, 200);
  assert.ok(posts.body.posts.some((p) => p.content === 'Post qui doit survivre au redémarrage'));

  const login = await call('POST', '/api/auth/login', { body: { email: 'persist@example.com', password: 'secret-pass-123' } });
  assert.equal(login.status, 200, 'old JWT secret config + stored hash still valid after restart');

  assert.equal(sql('SELECT count(*)::int AS n FROM "User"')[0].n, usersBefore, 'no seed ran at start');
  assert.equal(sql(`SELECT "passwordHash" FROM "User" WHERE email = 'ceo@example.com'`)[0].passwordHash, adminHashBefore);
  assert.equal(sql(`SELECT count(*)::int AS n FROM "User" WHERE email = 'admin@omega.mu'`)[0].n, 0, 'no default admin created');
  assert.ok(!/db push|seed/i.test(api.logs()), 'startup logs show no db push / seed');
});
