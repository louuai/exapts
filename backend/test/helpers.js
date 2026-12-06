/**
 * Integration-test helpers: run the real API (src/server.js) as a child
 * process against a real, already-migrated PostgreSQL database.
 *
 *   TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/omega_test?schema=public npm test
 *
 * The database is TRUNCATED at the start of the suite — never point this at a
 * database you care about. The suite refuses to run without TEST_DATABASE_URL.
 */
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const BACKEND_DIR = path.resolve(here, '..');

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
export const FRONT_ORIGIN = 'https://app.test.lesexpats.example';

const secret = () => crypto.randomBytes(32).toString('hex');
const SECRETS = { JWT_SECRET: secret(), PARTNER_JWT_SECRET: secret(), ADMIN_SESSION_SECRET: secret() };

export function requireTestDb(t) {
  if (!TEST_DATABASE_URL) {
    t.skip('TEST_DATABASE_URL not set');
    return false;
  }
  return true;
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

/** Production-like environment for the API (Render Free / zero-cost config). */
export function apiEnv(overrides = {}) {
  return {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NODE_ENV: 'production',
    DATABASE_URL: TEST_DATABASE_URL,
    DIRECT_URL: TEST_DATABASE_URL,
    ...SECRETS,
    CORS_ORIGIN: FRONT_ORIGIN,
    APP_URL: FRONT_ORIGIN,
    TRUST_PROXY: 'true',
    FORCE_HTTPS: 'true',
    REDIS_DISABLED: 'true',
    BCRYPT_ROUNDS: '10',
    ...overrides,
  };
}

export async function startApi(overrides = {}) {
  const port = await freePort();
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: BACKEND_DIR,
    env: { ...apiEnv(overrides), PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (d) => { output += d; });
  child.stderr.on('data', (d) => { output += d; });

  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`API exited early (${child.exitCode}):\n${output}`);
    try {
      const r = await fetch(`${base}/api/live`);
      if (r.ok) break;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  return {
    base,
    child,
    logs: () => output,
    async stop() {
      if (child.exitCode !== null) return child.exitCode;
      const exited = new Promise((r) => child.once('exit', (code) => r(code)));
      child.kill('SIGTERM');
      return exited;
    },
  };
}

let ipCounter = 10;
/** Unique client IP per call so per-IP rate limits don't interfere between tests. */
export function freshIp() {
  ipCounter += 1;
  return `10.0.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`;
}

/** HTTP helper — behaves like a browser behind Render's TLS proxy. */
export function client(base, { ip = freshIp() } = {}) {
  return async function call(method, url, { body, token, adminToken, origin, headers = {} } = {}) {
    const h = {
      'x-forwarded-proto': 'https',
      'x-forwarded-for': ip,
      ...headers,
    };
    if (body !== undefined) h['content-type'] = 'application/json';
    if (token) h.authorization = `Bearer ${token}`;
    if (adminToken) h['x-admin-session'] = adminToken;
    if (origin) h.origin = origin;
    const res = await fetch(`${base}${url}`, {
      method,
      headers: h,
      body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
      redirect: 'manual',
    });
    let json = null;
    const text = await res.text();
    try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
    return { status: res.status, headers: res.headers, body: json };
  };
}

/** Wipe all application tables (keeps the migration history). */
export function truncateAll() {
  const sql = `
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' LOOP
    EXECUTE 'TRUNCATE TABLE "' || r.tablename || '" CASCADE';
  END LOOP;
END $$;`;
  const res = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { PrismaClient } from '@prisma/client';
    const p = new PrismaClient();
    await p.$executeRawUnsafe(${JSON.stringify(sql)});
    await p.$disconnect();
  `], { cwd: BACKEND_DIR, env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL, DIRECT_URL: TEST_DATABASE_URL }, encoding: 'utf8' });
  if (res.status !== 0) throw new Error(`truncate failed: ${res.stderr}`);
}

export function runNode(args, env = {}) {
  return spawnSync(process.execPath, args, {
    cwd: BACKEND_DIR,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, DATABASE_URL: TEST_DATABASE_URL, DIRECT_URL: TEST_DATABASE_URL, ...env },
    encoding: 'utf8',
  });
}

export function sql(query) {
  const res = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { PrismaClient } from '@prisma/client';
    const p = new PrismaClient();
    const rows = await p.$queryRawUnsafe(${JSON.stringify(query)});
    console.log(JSON.stringify(rows, (k, v) => typeof v === 'bigint' ? Number(v) : v));
    await p.$disconnect();
  `], { cwd: BACKEND_DIR, env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL, DIRECT_URL: TEST_DATABASE_URL }, encoding: 'utf8' });
  if (res.status !== 0) throw new Error(`sql failed: ${res.stderr}`);
  return JSON.parse(res.stdout.trim().split('\n').pop());
}
