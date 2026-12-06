#!/usr/bin/env node
/**
 * Local development only: create backend/.env from .env.example and fill the
 * auth secrets (JWT_SECRET, ADMIN_SESSION_SECRET, PARTNER_JWT_SECRET) with
 * fresh random values. Nothing leaves this machine; the generated secrets are
 * never printed.
 *
 *   npm run env:init            # refuses to touch an existing .env
 *   npm run env:init -- --force # overwrite it (secrets are regenerated)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BACKEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const example = path.join(BACKEND_DIR, '.env.example');
const target = path.join(BACKEND_DIR, '.env');
const force = process.argv.includes('--force');

const SECRET_KEYS = ['JWT_SECRET', 'ADMIN_SESSION_SECRET', 'PARTNER_JWT_SECRET'];

if (process.env.NODE_ENV === 'production') {
  console.error('env:init is for local development only (NODE_ENV=production).');
  process.exit(1);
}
if (fs.existsSync(target) && !force) {
  console.error('backend/.env already exists — left untouched. Use `npm run env:init -- --force` to regenerate it.');
  process.exit(1);
}

const filled = new Set();
const lines = fs.readFileSync(example, 'utf8').split(/\r?\n/).map((line) => {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=/);
  if (m && SECRET_KEYS.includes(m[1])) {
    filled.add(m[1]);
    return `${m[1]}=${crypto.randomBytes(32).toString('hex')}`;
  }
  return line;
});

const missing = SECRET_KEYS.filter((k) => !filled.has(k));
if (missing.length) {
  console.error(`.env.example has no line for: ${missing.join(', ')}`);
  process.exit(1);
}

fs.writeFileSync(target, lines.join('\n'), { mode: 0o600 });
console.log(`backend/.env created with fresh random ${SECRET_KEYS.join(', ')} (values not shown).`);
console.log('Next: docker compose up -d postgres  →  npm run db:migrate:deploy  →  npm run db:seed  →  npm run dev');
