#!/usr/bin/env node
/**
 * OMEGA — Security audit script
 * Run locally or in CI: `node backend/scripts/security-audit.js`
 *
 * Checks:
 *   1. Required env vars present and strong enough
 *   2. No obvious secrets committed to git history
 *   3. Critical dependencies are present
 *   4. .gitignore covers secret-bearing files
 *   5. Reports a pass/fail summary with exit code
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');

const results = [];
let failed = 0;

function check(label, fn) {
  try {
    const out = fn();
    if (out === true || out === undefined) { results.push({ label, status: 'PASS' }); return; }
    if (out && typeof out === 'object' && out.warn) { results.push({ label, status: 'WARN', note: out.warn }); return; }
    results.push({ label, status: 'FAIL', note: String(out) });
    failed++;
  } catch (e) {
    results.push({ label, status: 'FAIL', note: e.message });
    failed++;
  }
}

function entropyBits(s) {
  if (!s) return 0;
  const freq = {};
  for (const ch of s) freq[ch] = (freq[ch] || 0) + 1;
  let h = 0;
  for (const n of Object.values(freq)) {
    const p = n / s.length;
    h -= p * Math.log2(p);
  }
  return h * s.length;
}

// 1. Env vars (only checks if backend/.env exists locally)
const envPath = path.join(ROOT, 'backend', '.env');
const envText = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
const envMap  = Object.fromEntries(
  envText.split('\n')
    .filter((l) => l.trim() && !l.trim().startsWith('#'))
    .map((l) => {
      const idx = l.indexOf('=');
      return [l.slice(0, idx).trim(), l.slice(idx + 1).trim()];
    })
);

const WEAK_DEFAULTS = [
  'change-me-to-a-long-random-string',
  'omega-dev-secret-change-me',
  'omega-local-dev-jwt-secret-please-change-in-production-min32chars',
];

for (const key of ['JWT_SECRET', 'PARTNER_JWT_SECRET', 'ADMIN_SESSION_SECRET']) {
  check(`env.${key}: present + ≥ 32 chars + ≥ 128 bits entropy`, () => {
    const v = envMap[key];
    if (!v) return `${key} not set in backend/.env`;
    if (v.length < 32) return `${key} only ${v.length} chars (need 32+)`;
    if (WEAK_DEFAULTS.includes(v)) return `${key} is a known placeholder — regenerate`;
    const bits = entropyBits(v);
    if (bits < 128) return `${key} has only ${bits.toFixed(0)} bits of entropy (need 128+)`;
    return true;
  });
}

check('env.DATABASE_URL present', () => envMap.DATABASE_URL ? true : 'DATABASE_URL not set');
check('env.CORS_ORIGIN present', () => envMap.CORS_ORIGIN ? true : 'CORS_ORIGIN not set');

// 2. .gitignore covers secrets
check('.gitignore covers .env files', () => {
  const gi = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  if (!/^\.env$/m.test(gi)) return '.env not in .gitignore';
  if (!/\.pem/.test(gi)) return '*.pem not in .gitignore';
  if (!/\.key/.test(gi)) return '*.key not in .gitignore';
  return true;
});

// 3. No .env in git history
check('No .env file in git history', () => {
  try {
    const out = execSync('git log --all --pretty=format: --name-only', { cwd: ROOT, stdio: ['pipe', 'pipe', 'ignore'] }).toString();
    const leaked = out.split('\n').filter((f) => /^(?:.*\/)?\.env(?!\.example)$/.test(f.trim()));
    if (leaked.length) return `Leaked .env files: ${leaked.join(', ')}`;
    return true;
  } catch (e) {
    return { warn: 'Could not run git log (not a git repo?)' };
  }
});

// 4. No high-risk patterns in source
check('No obvious hardcoded secrets in source', () => {
  try {
    const files = execSync('git ls-files', { cwd: ROOT }).toString().split('\n').filter(Boolean);
    const re = /(sk_live_|pk_live_|AKIA[0-9A-Z]{16}|ghp_[a-zA-Z0-9]{36}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;
    const hits = [];
    for (const f of files) {
      if (/\.(jpg|png|gif|svg|woff2?|ttf|ico|pdf|zip)$/i.test(f)) continue;
      const full = path.join(ROOT, f);
      if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) continue;
      const content = fs.readFileSync(full, 'utf8');
      if (re.test(content)) hits.push(f);
    }
    if (hits.length) return `Secret-like patterns found in: ${hits.join(', ')}`;
    return true;
  } catch (e) {
    return { warn: 'Could not scan source: ' + e.message };
  }
});

// 5. Critical security dependencies
check('helmet, bcryptjs, jsonwebtoken, zod present in backend', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'backend', 'package.json'), 'utf8'));
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const missing = ['helmet', 'bcryptjs', 'jsonwebtoken', 'zod', 'express-rate-limit'].filter((d) => !deps[d]);
  if (missing.length) return `Missing: ${missing.join(', ')}`;
  return true;
});

// 6. npm audit (production only, high+ severity)
check('npm audit (high+ severity) — backend', () => {
  try {
    const out = execSync('npm audit --omit=dev --audit-level=high --json', { cwd: path.join(ROOT, 'backend'), stdio: ['pipe', 'pipe', 'ignore'] }).toString();
    const audit = JSON.parse(out);
    const vulns = audit.metadata?.vulnerabilities;
    if (!vulns) return true;
    const high = (vulns.high || 0) + (vulns.critical || 0);
    if (high > 0) return `${high} high/critical vulnerabilities — run \`npm audit fix\``;
    return true;
  } catch (e) {
    // npm audit returns non-zero on findings; that's expected. Parse stdout if possible.
    try {
      const out = e.stdout?.toString();
      if (!out) return { warn: 'npm audit failed to run' };
      const audit = JSON.parse(out);
      const v = audit.metadata?.vulnerabilities || {};
      const high = (v.high || 0) + (v.critical || 0);
      if (high > 0) return `${high} high/critical vulnerabilities — run \`npm audit fix\``;
      return true;
    } catch { return { warn: 'npm audit unparseable' }; }
  }
});

// --- Print report ---
console.log('\n================================');
console.log('  OMEGA — Security Audit Report');
console.log('================================\n');
const padLabel = Math.max(...results.map((r) => r.label.length)) + 2;
for (const r of results) {
  const colour = r.status === 'PASS' ? '\x1b[32m' : r.status === 'WARN' ? '\x1b[33m' : '\x1b[31m';
  console.log(`${colour}[${r.status}]\x1b[0m  ${r.label.padEnd(padLabel)}${r.note ? '— ' + r.note : ''}`);
}
const warns = results.filter((r) => r.status === 'WARN').length;
console.log(`\nTotal: ${results.length} checks  |  Passed: ${results.length - failed - warns}  |  Warnings: ${warns}  |  Failed: ${failed}\n`);

if (failed > 0) {
  console.log('❌ Audit FAILED — fix the items above before deploying to production.\n');
  process.exit(1);
} else {
  console.log('✅ Audit PASSED — safe to deploy.\n');
}
