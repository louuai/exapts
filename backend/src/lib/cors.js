/**
 * Single source of truth for allowed browser origins (Express + Socket.io).
 *
 *   CORS_ORIGIN        comma-separated exact origins (required in production)
 *   CORS_ORIGIN_REGEX  optional regex for preview deploys, e.g.
 *                      ^https://deploy-preview-\d+--lesexpats\.netlify\.app$
 *
 * Requests without an Origin header (curl, server-to-server, native mobile)
 * are allowed: CORS only protects browsers, and every protected route still
 * requires a JWT. In non-production, localhost origins are accepted.
 *
 * Previously ANY *.vercel.app origin was trusted (anyone can deploy there).
 */
import { env } from './env.js';

const allowedOrigins = env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
const allowAny = allowedOrigins.includes('*') && env.NODE_ENV !== 'production';

let originRegex = null;
if (env.CORS_ORIGIN_REGEX) {
  try { originRegex = new RegExp(env.CORS_ORIGIN_REGEX); }
  catch { console.error('[cors] invalid CORS_ORIGIN_REGEX — ignored'); }
}

export function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (allowAny) return true;
  if (allowedOrigins.includes(origin)) return true;
  if (originRegex && originRegex.test(origin)) return true;
  if (env.NODE_ENV !== 'production') {
    try {
      const { hostname } = new URL(origin);
      if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
    } catch { /* ignore */ }
  }
  return false;
}
