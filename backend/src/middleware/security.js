/**
 * Production security middleware:
 *   - Helmet with hardened CSP, HSTS (1 year + preload), strict referrer policy
 *   - HTTPS redirect when FORCE_HTTPS is on (trust-proxy aware)
 *   - Generic error handler that never leaks stack traces in production
 */
import helmet from 'helmet';
import { env } from '../lib/env.js';
import { logger } from '../lib/logger.js';
import { captureError } from '../lib/sentry.js';

export function helmetConfig() {
  return helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginOpenerPolicy:   { policy: 'same-origin' },
    crossOriginEmbedderPolicy: false, // would block Unsplash / Cloudinary images
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        imgSrc:     ["'self'", 'data:', 'blob:',
                     'https://images.unsplash.com',
                     'https://api.dicebear.com',
                     'https://res.cloudinary.com',
                     'https://lh3.googleusercontent.com'],
        scriptSrc:  ["'self'"],
        styleSrc:   ["'self'", "'unsafe-inline'"],
        connectSrc: ["'self'", ...env.CORS_ORIGIN.split(',').map((o) => o.trim())],
        fontSrc:    ["'self'", 'data:'],
        objectSrc:  ["'none'"],
        frameAncestors: ["'none'"],
        baseUri:        ["'self'"],
        formAction:     ["'self'"],
        upgradeInsecureRequests: env.NODE_ENV === 'production' ? [] : null,
      },
    },
    // HSTS — 1 year, include subdomains, preload-eligible
    hsts: { maxAge: 60 * 60 * 24 * 365, includeSubDomains: true, preload: true },
    // Strict referrer to avoid leaking URLs (including reset tokens) to third parties
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hidePoweredBy: true,
    frameguard:    { action: 'deny' },
    noSniff:       true,
    xssFilter:     true,
    dnsPrefetchControl: { allow: false },
  });
}

/** Redirect HTTP → HTTPS when FORCE_HTTPS is on. Respects x-forwarded-proto when TRUST_PROXY is set. */
export function forceHttps(req, res, next) {
  if (!env.FORCE_HTTPS) return next();
  const proto = (env.TRUST_PROXY && req.headers['x-forwarded-proto']) || req.protocol;
  if (proto !== 'https') {
    return res.redirect(308, `https://${req.headers.host}${req.originalUrl}`);
  }
  next();
}

/**
 * Production-safe error handler.
 * - Logs full error server-side with request context.
 * - Returns sanitized JSON to the client (no stack trace, no internal codes).
 * - Strips secrets from any object that might leak into the log payload.
 */
const SECRET_KEYS = /pass(word)?|token|secret|api[_-]?key|authorization|cookie|credential/i;
function scrub(obj, depth = 0) {
  if (depth > 3 || !obj || typeof obj !== 'object') return obj;
  const out = Array.isArray(obj) ? [] : {};
  for (const [k, v] of Object.entries(obj)) {
    if (SECRET_KEYS.test(k)) out[k] = '[REDACTED]';
    else if (v && typeof v === 'object') out[k] = scrub(v, depth + 1);
    else out[k] = v;
  }
  return out;
}

export function errorHandler(err, req, res, _next) {
  const status = err.status || err.statusCode || 500;
  const isProd = env.NODE_ENV === 'production';

  logger.error({
    err:    { message: err.message, stack: err.stack, code: err.code },
    method: req.method,
    url:    req.originalUrl,
    userId: req.user?.sub,
    body:   scrub(req.body),
  }, 'Unhandled error');

  captureError(err, { url: req.originalUrl, method: req.method, userId: req.user?.sub });

  const safeMessage =
    status < 500
      ? (err.message || 'Bad Request')
      : isProd
        ? 'Internal Server Error'
        : (err.message || 'Internal Server Error');

  res.status(status).json({ error: safeMessage });
}
