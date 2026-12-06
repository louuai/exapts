/**
 * Operational safety tests: env parsing, behaviour with the DB down, seed
 * guard-rails. Runs after api.test.js (alphabetical order, concurrency 1).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { startApi, client, runNode, requireTestDb, sql, TEST_DATABASE_URL, apiEnv } from './helpers.js';

test('parseBool: "false" really means false (z.coerce.boolean bug)', async () => {
  process.env.JWT_SECRET ||= 'unit-test-secret-unit-test-secret-1234567890';
  process.env.DATABASE_URL ||= 'postgresql://u:p@localhost:5432/db';
  const { parseBool } = await import('../src/lib/env.js');
  assert.equal(parseBool('false'), false);
  assert.equal(parseBool('0'), false);
  assert.equal(parseBool('true'), true);
  assert.equal(parseBool('1'), true);
  assert.equal(parseBool(undefined), false);
  assert.equal(parseBool('', true), true);
});

test('API refuses to boot in production with weak or missing secrets', async (t) => {
  if (!requireTestDb(t)) return;
  const r = runNode(['src/server.js'], { ...apiEnv({ JWT_SECRET: 'change-me-to-a-long-random-string' }), PORT: '0' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr + r.stdout, /JWT_SECRET/);
});

test('with the database unreachable: /api/live is up, /api/health reports down without leaking details', async (t) => {
  if (!requireTestDb(t)) return;
  const dead = 'postgresql://nobody:nopass@127.0.0.1:1/none?schema=public&connect_timeout=2';
  const api = await startApi({ DATABASE_URL: dead, DIRECT_URL: dead });
  try {
    const call = client(api.base);
    const live = await call('GET', '/api/live');
    assert.equal(live.status, 200);
    const health = await call('GET', '/api/health');
    assert.equal(health.status, 503);
    assert.equal(health.body.db, 'down');
    assert.ok(!JSON.stringify(health.body).includes('127.0.0.1'), 'no connection details leaked');
    const guides = await call('GET', '/api/guides');
    assert.equal(guides.status, 500);
    assert.equal(guides.body.error, 'Internal Server Error');
  } finally {
    await api.stop();
  }
});

test('seed refuses to run in production without ALLOW_PROD_SEED', async (t) => {
  if (!requireTestDb(t)) return;
  const r = runNode(['prisma/seed.js'], { NODE_ENV: 'production' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Refusing to seed/);
});

test('production seed: content only, no admin/demo login, never overwrites existing rows', async (t) => {
  if (!requireTestDb(t)) return;
  const env = { NODE_ENV: 'production', ALLOW_PROD_SEED: 'true' };
  const first = runNode(['prisma/seed.js'], env);
  assert.equal(first.status, 0, first.stderr);

  assert.equal(sql(`SELECT count(*)::int AS n FROM "User" WHERE id IN ('u-admin','u-demo')`)[0].n, 0);
  assert.ok(sql('SELECT count(*)::int AS n FROM "Property"')[0].n >= 5);
  assert.equal(sql(`SELECT count(*)::int AS n FROM "Lead" WHERE id LIKE 'l-seed-%'`)[0].n, 0);

  // Demo authors exist but nobody can log in with the published demo password
  const api = await startApi();
  try {
    const call = client(api.base);
    const login = await call('POST', '/api/auth/login', { body: { email: 'claire@omega.mu', password: 'demo1234' } });
    assert.equal(login.status, 401);
  } finally {
    await api.stop();
  }

  // Edit a seeded row, re-run the seed: the edit must survive
  sql(`UPDATE "Property" SET title = 'Titre modifié par admin' WHERE id = 'ma7-1735' RETURNING id`);
  const hashBefore = sql(`SELECT "passwordHash" FROM "User" WHERE id = 'u-claire'`)[0].passwordHash;
  const second = runNode(['prisma/seed.js'], env);
  assert.equal(second.status, 0, second.stderr);
  assert.equal(sql(`SELECT title FROM "Property" WHERE id = 'ma7-1735'`)[0].title, 'Titre modifié par admin');
  assert.equal(sql(`SELECT "passwordHash" FROM "User" WHERE id = 'u-claire'`)[0].passwordHash, hashBefore);
});

test('test database matches the committed migrations (no drift)', async (t) => {
  if (!requireTestDb(t)) return;
  const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  const r = runNode([prismaCli, 'migrate', 'diff',
    '--from-url', TEST_DATABASE_URL,
    '--to-schema-datamodel', 'prisma/schema.prisma',
    '--exit-code']);
  assert.equal(r.status, 0, `schema drift detected:\n${r.stdout}\n${r.stderr}`);
});

/* ------------------------------------------------ README local setup path */

test('redactUrl masks secrets that could appear in a logged URL', async () => {
  const { redactUrl } = await import('../src/lib/redact.js');
  assert.equal(redactUrl('/api/leads/abc/chat?token=SeCrEt123&x=1'), '/api/leads/abc/chat?token=[redacted]&x=1');
  assert.equal(redactUrl('/api/leads/abc/chat?email=a%40b.c'), '/api/leads/abc/chat?email=[redacted]');
  assert.equal(redactUrl('/api/guides?q=visa'), '/api/guides?q=visa');
  assert.equal(redactUrl('/api/live'), '/api/live');
});

/** Copy the backend's .env.example + init script into a temp dir and run them there. */
function scratchBackend() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omega-env-'));
  fs.mkdirSync(path.join(dir, 'scripts'));
  fs.copyFileSync(new URL('../.env.example', import.meta.url), path.join(dir, '.env.example'));
  fs.copyFileSync(new URL('../scripts/init-env.js', import.meta.url), path.join(dir, 'scripts', 'init-env.js'));
  return dir;
}

/** Validate an env file exactly like the server does at boot (src/lib/env.js). */
function bootEnv(envFile) {
  const envJs = new URL('../src/lib/env.js', import.meta.url).href;
  return spawnSync(process.execPath, ['--env-file', envFile, '--input-type=module', '-e', `await import(${JSON.stringify(envJs)}); console.log('ENV_OK');`], {
    env: { PATH: process.env.PATH, HOME: process.env.HOME },
    encoding: 'utf8',
  });
}

test('README path: a plain copy of .env.example fails fast and points to env:init', () => {
  const dir = scratchBackend();
  fs.copyFileSync(path.join(dir, '.env.example'), path.join(dir, '.env'));
  const r = bootEnv(path.join(dir, '.env'));
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /JWT_SECRET is missing/);
  assert.match(r.stderr, /npm run env:init/);
});

test('README path: npm run env:init produces a .env the API accepts', () => {
  const dir = scratchBackend();
  const init = spawnSync(process.execPath, [path.join(dir, 'scripts', 'init-env.js')], { encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.equal(init.status, 0, init.stderr);
  const content = fs.readFileSync(path.join(dir, '.env'), 'utf8');
  const secrets = ['JWT_SECRET', 'ADMIN_SESSION_SECRET', 'PARTNER_JWT_SECRET'].map((k) => content.match(new RegExp(`^${k}=([0-9a-f]{64})$`, 'm'))?.[1]);
  assert.ok(secrets.every(Boolean), 'three 64-hex secrets generated');
  assert.equal(new Set(secrets).size, 3, 'all different');
  assert.ok(!init.stdout.includes(secrets[0]), 'secrets are not printed');
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(dir, '.env')).mode & 0o777, 0o600);

  const r = bootEnv(path.join(dir, '.env'));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /ENV_OK/);

  const again = spawnSync(process.execPath, [path.join(dir, 'scripts', 'init-env.js')], { encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.equal(again.status, 1, 'never overwrites an existing .env without --force');
  assert.equal(fs.readFileSync(path.join(dir, '.env'), 'utf8'), content);
});

test('placeholder secrets ("change-me…") are rejected for all three keys', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omega-env-'));
  const f = path.join(dir, '.env');
  fs.writeFileSync(f, [
    'DATABASE_URL=postgresql://omega:omega@localhost:5432/omega',
    `JWT_SECRET=${'a1b2c3d4'.repeat(8)}`,
    'PARTNER_JWT_SECRET=change-me-to-a-partner-long-random-string',
    'ADMIN_SESSION_SECRET=change-me-to-a-second-long-random-string',
  ].join('\n'));
  const r = bootEnv(f);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /PARTNER_JWT_SECRET is a placeholder/);
  assert.match(r.stderr, /ADMIN_SESSION_SECRET is a placeholder/);
});
