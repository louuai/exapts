/**
 * Centralised env-var validation. Runs once at startup.
 *
 * Security posture (production):
 *   - JWT_SECRET, PARTNER_JWT_SECRET, ADMIN_SESSION_SECRET must each be 32+ chars
 *   - In production we refuse weak / dev-default values (must not match the
 *     well-known placeholder strings)
 *   - Required URLs must be HTTPS in production
 *   - Process exits if anything is wrong — never boot in a broken or insecure state
 */
import { z } from 'zod';
import crypto from 'crypto';

// Any value starting with "change-me" is a documentation placeholder.
const PLACEHOLDER_PREFIX = 'change-me';
const WEAK_DEFAULTS = new Set([
  'change-me-to-a-long-random-string',
  'omega-dev-secret-change-me',
  'omega-local-dev-jwt-secret-please-change-in-production-min32chars',
  'omega-local-dev-partner-secret-please-change-in-production-min32chars',
  'omega-local-dev-admin-secret-please-change-in-production-min32chars',
]);

// Entropy estimator: shannon entropy bits per char × length
function entropyBits(s) {
  if (!s) return 0;
  const freq = {};
  for (const ch of s) freq[ch] = (freq[ch] || 0) + 1;
  const len = s.length;
  let h = 0;
  for (const n of Object.values(freq)) {
    const p = n / len;
    h -= p * Math.log2(p);
  }
  return h * len;
}

// Strict boolean parsing for env flags. z.coerce.boolean() would turn the
// string "false" into true (any non-empty string is truthy), which silently
// enabled REDIS_DISABLED / TRUST_PROXY / FORCE_HTTPS when set to "false".
export function parseBool(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  const v = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(v)) return true;
  if (['false', '0', 'no', 'off'].includes(v)) return false;
  return fallback;
}
const envBool = (fallback = false) =>
  z.preprocess((v) => parseBool(v, fallback), z.boolean());

const SECRET_HINT = 'local: run `npm run env:init` (backend/); hosting: openssl rand -hex 32';

function secretSchema(name, { optional = false } = {}) {
  const inner = z.string({ required_error: `${name} is missing — ${SECRET_HINT}` })
    .min(32, `${name} must be at least 32 chars (use 64+ in production) — ${SECRET_HINT}`)
    .refine((v) => !WEAK_DEFAULTS.has(v) && !v.toLowerCase().startsWith(PLACEHOLDER_PREFIX), {
      message: `${name} is a placeholder / known weak default — ${SECRET_HINT}`,
    });
  // An empty value ("JWT_SECRET=" in .env) counts as missing, not as a string.
  return z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    optional ? inner.optional() : inner,
  );
}

const schema = z.object({
  NODE_ENV:       z.enum(['development', 'production', 'test']).default('development'),
  PORT:           z.coerce.number().int().positive().default(4000),

  // Auth secrets — required
  JWT_SECRET:           secretSchema('JWT_SECRET'),
  JWT_EXPIRES_IN:       z.string().default('7d'),
  PARTNER_JWT_SECRET:   secretSchema('PARTNER_JWT_SECRET', { optional: true }),
  PARTNER_JWT_EXPIRES_IN: z.string().default('7d'),
  ADMIN_SESSION_SECRET: secretSchema('ADMIN_SESSION_SECRET', { optional: true }),
  ADMIN_SESSION_EXPIRES_IN: z.string().default('30m'),

  // Data layer
  DATABASE_URL:   z.string().url(),
  // Direct (non-pooled) connection used by the Prisma CLI for migrations.
  DIRECT_URL:     z.string().url().optional(),
  REDIS_URL:      z.string().url().default('redis://redis:6379'),
  REDIS_DISABLED: envBool(false),

  // CORS — comma-separated list of allowed origins
  CORS_ORIGIN:    z.string().default('http://localhost:3000'),
  // Optional regex (anchored automatically) for preview deploy origins, e.g.
  //   ^https://deploy-preview-\\d+--lesexpats\\.netlify\\.app$
  // Previously ANY *.vercel.app origin was trusted.
  CORS_ORIGIN_REGEX: z.string().optional(),
  // Legacy lead chat lookups by email only (no token). Off by default.
  LEAD_CHAT_ALLOW_EMAIL_ONLY: envBool(false),

  // Behind a TLS-terminating proxy (Cloudflare, Render, nginx…)
  TRUST_PROXY:    envBool(false),
  FORCE_HTTPS:    envBool(false),

  // Hashing cost — bumped to 12 for production. 12 ≈ ~250ms per hash on common
  // hardware which is the sweet spot between brute-force resistance and UX.
  BCRYPT_ROUNDS:  z.coerce.number().int().min(10).max(15).default(12),

  // Account lockout policy
  MAX_FAILED_LOGIN_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
  LOGIN_LOCKOUT_MINUTES:     z.coerce.number().int().min(5).max(120).default(15),

  // Optional integrations
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM:      z.string().default('OMEGA <no-reply@omega.mu>'),
  CLOUDINARY_URL:           z.string().optional(),
  CLOUDINARY_UPLOAD_PRESET: z.string().optional(),
  GOOGLE_CLIENT_ID:         z.string().optional(),
  SENTRY_DSN:               z.string().optional(),

  APP_URL:        z.string().url().default('http://localhost:3000'),
});

let _env = null;

export function loadEnv() {
  if (_env) return _env;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    console.error('\n❌ Invalid environment variables:\n');
    for (const issue of parsed.error.issues) {
      console.error(`  • ${issue.path.join('.')} — ${issue.message}`);
    }
    console.error('\n  Fix these in your .env / hosting dashboard and restart.\n');
    process.exit(1);
  }
  _env = parsed.data;

  // Prisma reads DIRECT_URL from process.env (schema.prisma directUrl). When it
  // is not provided (local dev, single URL), fall back to DATABASE_URL.
  if (!process.env.DIRECT_URL) process.env.DIRECT_URL = _env.DATABASE_URL;

  // -------------------------------------------------------------------------
  // Additional runtime checks that zod can't easily express
  // -------------------------------------------------------------------------
  const isProd = _env.NODE_ENV === 'production';

  if (isProd) {
    // Refuse weak secrets in production: require >= 128 bits of entropy
    const checkEntropy = (name, val) => {
      if (!val) return;
      if (entropyBits(val) < 128) {
        console.error(`❌ ${name} has insufficient entropy (< 128 bits). Regenerate: openssl rand -hex 32`);
        process.exit(1);
      }
    };
    checkEntropy('JWT_SECRET', _env.JWT_SECRET);
    checkEntropy('PARTNER_JWT_SECRET', _env.PARTNER_JWT_SECRET);
    checkEntropy('ADMIN_SESSION_SECRET', _env.ADMIN_SESSION_SECRET);

    // Require HTTPS in production for APP_URL & CORS_ORIGIN
    if (!_env.APP_URL.startsWith('https://')) {
      console.error('❌ APP_URL must use https:// in production');
      process.exit(1);
    }
    for (const origin of _env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)) {
      if (origin === '*') continue;
      if (!origin.startsWith('https://')) {
        console.error(`❌ CORS_ORIGIN entry "${origin}" must use https:// in production`);
        process.exit(1);
      }
    }

    // Warn (don't crash) about missing-but-recommended security secrets
    if (!_env.PARTNER_JWT_SECRET) {
      console.warn('[security] PARTNER_JWT_SECRET not set — partner login tokens will use JWT_SECRET fallback');
    }
    if (!_env.ADMIN_SESSION_SECRET) {
      console.warn('[security] ADMIN_SESSION_SECRET not set — admin step-up will use derived secret');
    }
  } else {
    // Dev convenience: auto-generate ephemeral secrets if missing so the
    // server boots, but log them so nothing surprising slips into prod.
    if (!_env.PARTNER_JWT_SECRET) {
      _env.PARTNER_JWT_SECRET = crypto.randomBytes(32).toString('hex');
      console.warn('[dev] PARTNER_JWT_SECRET auto-generated for this run');
    }
    if (!_env.ADMIN_SESSION_SECRET) {
      _env.ADMIN_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
      console.warn('[dev] ADMIN_SESSION_SECRET auto-generated for this run');
    }
  }

  return _env;
}

export const env = loadEnv();
