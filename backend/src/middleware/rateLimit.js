/**
 * Targeted rate limiters. Global limiter sits at the app level; these are
 * tighter limiters for endpoints that are abuse-prone.
 *
 * Strategy:
 *   - authLimiter:          login / signup (credential stuffing, spam accounts)
 *   - adminSessionLimiter:  admin step-up (privileged access)
 *   - leadLimiter:          public form-spam
 *   - passwordResetLimiter: avoid email-spam + enumeration
 *   - oauthLimiter:         bursty but bounded
 *   - createPostLimiter:    content spam
 *   - uploadLimiter:        bandwidth abuse
 *   - writeLimiter:         generic PATCH/DELETE safety net
 */
import rateLimit from 'express-rate-limit';

function make(opts, message) {
  return rateLimit({
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: message },
    ...opts,
  });
}

/** Login + signup: protects against credential stuffing & spam accounts. */
export const authLimiter = make(
  { windowMs: 10 * 60 * 1000, max: 20, skipSuccessfulRequests: true },
  'Trop de tentatives. Réessayez dans quelques minutes.',
);

/** Admin step-up: stricter because it verifies passwords for privileged access. */
export const adminSessionLimiter = make(
  { windowMs: 10 * 60 * 1000, max: 8, skipSuccessfulRequests: true },
  'Trop de tentatives de vérification admin. Patientez quelques minutes.',
);

/** Public lead capture: prevents form-spam bots from flooding the inbox. */
export const leadLimiter = make(
  { windowMs: 60 * 1000, max: 5 },
  'Trop de soumissions. Patientez un instant.',
);

/** Password reset: tight cap to avoid email-spam + email-enumeration timing attacks. */
export const passwordResetLimiter = make(
  { windowMs: 15 * 60 * 1000, max: 5 },
  'Trop de demandes de réinitialisation. Patientez 15 minutes.',
);

/** Google OAuth: bursty (popup can retry) but bounded to prevent abuse. */
export const oauthLimiter = make(
  { windowMs: 10 * 60 * 1000, max: 30 },
  'Trop de tentatives OAuth. Réessayez dans 10 minutes.',
);

/** Content creation: stops spam posters from flooding the feed. */
export const createPostLimiter = make(
  { windowMs: 60 * 1000, max: 10 },
  'Trop de publications. Patientez une minute.',
);

/** Image upload: throttle bandwidth-heavy operations. */
export const uploadLimiter = make(
  { windowMs: 60 * 1000, max: 20 },
  'Trop d uploads. Patientez une minute.',
);

/** Generic write limiter for PATCH / DELETE on user-owned resources. */
export const writeLimiter = make(
  { windowMs: 60 * 1000, max: 60 },
  'Trop de requêtes. Patientez un instant.',
);
