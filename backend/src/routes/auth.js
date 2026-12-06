import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.js';
import { signToken, signAdminSession, requireAuth } from '../middleware/auth.js';
import { serializeUser } from '../lib/serializers.js';
import { storeImage } from '../lib/storage.js';
import { authLimiter, adminSessionLimiter, passwordResetLimiter, oauthLimiter } from '../middleware/rateLimit.js';
import { validate, schemas } from '../lib/validators.js';
import { logger } from '../lib/logger.js';
import { enqueue } from '../lib/queue.js';
import { env } from '../lib/env.js';
import { sanitizeText, normalizeEmail as cleanEmail } from '../lib/sanitize.js';

const router = Router();

// Env-driven for production tuning. Defaults: 12 rounds, 5 attempts, 15 min lockout.
const BCRYPT_ROUNDS       = env.BCRYPT_ROUNDS;
const MAX_FAILED_ATTEMPTS = env.MAX_FAILED_LOGIN_ATTEMPTS;
const LOCKOUT_MINUTES     = env.LOGIN_LOCKOUT_MINUTES;

const makeToken = (u) => signToken({ sub: u.id, email: u.email, role: u.role || 'user' });
const normalizeEmail = cleanEmail;

/* POST /api/auth/signup */
router.post('/signup', authLimiter, validate(schemas.signup), async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = req.body.password;
    const name = String(req.body.name || email.split('@')[0]).trim();

    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) return res.status(409).json({ error: 'Email already registered' });

    const user = await prisma.user.create({
      data: {
        email,
        name,
        passwordHash: bcrypt.hashSync(password, BCRYPT_ROUNDS),
        avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name || email)}`,
        lastLoginAt: new Date(),
      },
    });

    enqueue('email', 'user-welcome', { userId: user.id }).catch(() => {});
    logger.info({ userId: user.id, email: user.email }, 'user signed up');
    res.status(201).json({ token: makeToken(user), user: serializeUser(user, { includePrivate: true }) });
  } catch (e) { next(e); }
});

/* POST /api/auth/login — with account lockout */
router.post('/login', authLimiter, validate(schemas.login), async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = req.body.password;
    const user = await prisma.user.findUnique({ where: { email } });

    // Constant-ish response time path for missing users (avoid user enumeration)
    if (!user) {
      bcrypt.compareSync(password, '$2a$10$invalidsaltinvalidsaltinvalidsaltinvalidsaltinvalidsa');
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Account locked?
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minutes = Math.ceil((user.lockedUntil - new Date()) / 60000);
      return res.status(429).json({ error: `Trop d'échecs. Compte verrouillé pour ~${minutes} min.` });
    }

    const ok = bcrypt.compareSync(password, user.passwordHash);
    if (!ok) {
      const attempts = (user.failedLoginAttempts || 0) + 1;
      const shouldLock = attempts >= MAX_FAILED_ATTEMPTS;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: shouldLock ? 0 : attempts,
          lockedUntil: shouldLock ? new Date(Date.now() + LOCKOUT_MINUTES * 60_000) : user.lockedUntil,
        },
      });
      if (shouldLock) {
        logger.warn({ userId: user.id, email: user.email }, 'account locked after failed attempts');
        return res.status(429).json({ error: `Trop d'échecs. Compte verrouillé pour ${LOCKOUT_MINUTES} min.` });
      }
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Successful login — reset counters
    await prisma.user.update({
      where: { id: user.id },
      data:  { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    });

    logger.info({ userId: user.id, email: user.email }, 'user logged in');
    res.json({ token: makeToken(user), user: serializeUser(user, { includePrivate: true }) });
  } catch (e) { next(e); }
});

/* GET /api/auth/me */
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.sub } });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user: serializeUser(user, { includePrivate: true }) });
  } catch (e) { next(e); }
});

/* POST /api/auth/admin-session — short privileged session after password confirmation */
router.post('/admin-session', requireAuth, adminSessionLimiter, validate(schemas.adminSession), async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.sub } });
    if (!user || user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      return res.status(423).json({ error: 'Account is temporarily locked' });
    }

    const ok = bcrypt.compareSync(req.body.password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    const token = signAdminSession(user);
    logger.info({ userId: user.id, email: user.email }, 'admin session opened');
    res.json({
      adminToken: token,
      expiresInSeconds: 30 * 60,
    });
  } catch (e) { next(e); }
});

/* POST /api/auth/admin/register — create first admin account (open if no admin exists) */
router.post('/admin/register', authLimiter, validate(schemas.adminRegister), async (req, res, next) => {
  try {
    const adminCount = await prisma.user.count({ where: { role: 'admin' } });
    if (adminCount > 0) return res.status(403).json({ error: 'An admin account already exists. Contact support.' });

    const email = normalizeEmail(req.body.email);
    const password = req.body.password;
    const name = String(req.body.name || email.split('@')[0]).trim();

    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) return res.status(409).json({ error: 'Email already registered' });

    const user = await prisma.user.create({
      data: {
        email,
        name,
        role: 'admin',
        passwordHash: bcrypt.hashSync(password, BCRYPT_ROUNDS),
        avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name || email)}`,
        lastLoginAt: new Date(),
      },
    });

    logger.info({ userId: user.id, email: user.email }, 'first admin account created');
    res.status(201).json({ token: makeToken(user), user: serializeUser(user, { includePrivate: true }) });
  } catch (e) { next(e); }
});

/* PATCH /api/auth/me */
router.patch('/me', requireAuth, validate(schemas.updateProfile), async (req, res, next) => {
  try {
    const data = { ...req.body };
    if (data.avatar) {
      try { data.avatar = await storeImage(data.avatar); }
      catch (e) { return res.status(400).json({ error: e.message }); }
    }
    const user = await prisma.user.update({ where: { id: req.user.sub }, data });
    res.json({ user: serializeUser(user, { includePrivate: true }) });
  } catch (e) { next(e); }
});

/* POST /api/auth/change-password */
router.post('/change-password', requireAuth, validate(schemas.changePassword), async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await prisma.user.findUnique({ where: { id: req.user.sub } });
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (!bcrypt.compareSync(currentPassword, user.passwordHash))
      return res.status(401).json({ error: 'Current password is incorrect' });

    await prisma.user.update({
      where: { id: user.id },
      data:  { passwordHash: bcrypt.hashSync(newPassword, BCRYPT_ROUNDS) },
    });
    logger.info({ userId: user.id }, 'password changed');
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ===========================================================================
// PASSWORD RESET
// We store a single-use token + expiry on the User row. The token is signed
// with HMAC-style hash so even DB compromise doesn't leak the raw token.
// In production, wire the email job (lib/queue.js -> email worker) to actually
// send the link. For now we always return ok and log the link.
// ===========================================================================
import crypto from 'crypto';

function makeResetToken() {
  const raw  = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1h
  return { raw, hash, expiresAt };
}

/* POST /api/auth/forgot-password — body: { email } */
router.post('/forgot-password', passwordResetLimiter, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!email) return res.status(400).json({ error: 'Email required' });

    // ALWAYS reply 200 to avoid leaking which emails exist on the platform.
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.json({ ok: true });

    const { raw, hash, expiresAt } = makeResetToken();
    await prisma.user.update({
      where: { id: user.id },
      data: { resetTokenHash: hash, resetTokenExpiresAt: expiresAt },
    });

    const appUrl = process.env.APP_URL || 'http://localhost:3000';
    const resetUrl = `${appUrl}/reset-password?token=${raw}&email=${encodeURIComponent(email)}`;

    // Try to enqueue an email — if Redis is disabled, fall back to logging.
    try {
      await enqueue('email', 'password-reset', { userId: user.id, email, resetUrl });
    } catch { /* noop */ }
    logger.info({ email, resetUrl: process.env.NODE_ENV === 'production' ? '[redacted]' : resetUrl }, 'password reset requested');

    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* POST /api/auth/reset-password — body: { email, token, newPassword } */
router.post('/reset-password', passwordResetLimiter, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const token = String(req.body?.token || '');
    const newPassword = String(req.body?.newPassword || '');
    if (!email || !token || newPassword.length < 8) {
      return res.status(400).json({ error: 'Email, token et mot de passe (8+ caractères) requis' });
    }
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.resetTokenHash || !user.resetTokenExpiresAt) {
      return res.status(400).json({ error: 'Lien de réinitialisation invalide ou expiré' });
    }
    if (new Date(user.resetTokenExpiresAt) < new Date()) {
      return res.status(400).json({ error: 'Le lien a expiré, redemandez-en un nouveau' });
    }
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    if (hash !== user.resetTokenHash) {
      return res.status(400).json({ error: 'Lien de réinitialisation invalide' });
    }
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: bcrypt.hashSync(newPassword, BCRYPT_ROUNDS),
        resetTokenHash: null,
        resetTokenExpiresAt: null,
      },
    });
    logger.info({ userId: user.id }, 'password reset');
    res.json({ ok: true, token: makeToken(user), user: serializeUser(user) });
  } catch (e) { next(e); }
});

// ===========================================================================
// GOOGLE OAUTH (id_token from Google Identity Services on the frontend)
// We accept the id_token sent by GIS, verify it with Google's tokeninfo
// endpoint, then either log in or create the user.
// ===========================================================================
/* POST /api/auth/google — body: { credential } */
router.post('/google', oauthLimiter, async (req, res, next) => {
  try {
    const credential = String(req.body?.credential || '');
    if (!credential) return res.status(400).json({ error: 'Google credential required' });

    // Verify via Google's official tokeninfo (no extra dependency). In a
    // hardened setup, swap for google-auth-library for offline verification.
    const verifyUrl = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`;
    const resp = await fetch(verifyUrl);
    if (!resp.ok) return res.status(401).json({ error: 'Token Google invalide' });
    const payload = await resp.json();

    // Optional: enforce client ID if set
    const expectedAud = process.env.GOOGLE_CLIENT_ID;
    if (expectedAud && payload.aud !== expectedAud) {
      return res.status(401).json({ error: 'Audience Google inattendue' });
    }
    if (!payload.email || payload.email_verified !== 'true') {
      return res.status(401).json({ error: 'Email Google non vérifié' });
    }

    const email = normalizeEmail(payload.email);
    const name  = payload.name || email.split('@')[0];
    const avatar = payload.picture || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`;

    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      // First-time Google sign-in → create the user. We store a random
      // bcrypt hash so the password-login flow still requires a real password
      // reset (the user can set one via "Forgot password").
      const randomPwd = crypto.randomBytes(24).toString('hex');
      user = await prisma.user.create({
        data: {
          email,
          name,
          avatar,
          passwordHash: bcrypt.hashSync(randomPwd, BCRYPT_ROUNDS),
          role: 'user',
        },
      });
      logger.info({ userId: user.id, email }, 'user created via google');
    } else if (!user.avatar && avatar) {
      // Keep the picture fresh on subsequent logins.
      await prisma.user.update({ where: { id: user.id }, data: { avatar } });
    }

    res.json({ token: makeToken(user), user: serializeUser(user) });
  } catch (e) {
    logger.error({ err: e?.message }, 'google login failed');
    next(e);
  }
});

export default router;
