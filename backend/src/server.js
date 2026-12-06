import 'dotenv/config';
import http from 'http';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import { prisma } from './lib/prisma.js';
import { initSocket } from './lib/socket.js';
import { env } from './lib/env.js';
import { errorHandler, forceHttps, helmetConfig } from './middleware/security.js';
import { isAllowedOrigin } from './lib/cors.js';
import { redactUrl } from './lib/redact.js';

import authRoutes          from './routes/auth.js';
import guidesRoutes        from './routes/guides.js';
import postsRoutes         from './routes/posts.js';
import propertiesRoutes    from './routes/properties.js';
import favoritesRoutes     from './routes/favorites.js';
import notificationsRoutes from './routes/notifications.js';
import leadsRoutes         from './routes/leads.js';
import visitsRoutes        from './routes/visits.js';
import messagesRoutes      from './routes/messages.js';
import servicesRoutes      from './routes/services.js';
import adminRoutes         from './routes/admin.js';
import usersRoutes         from './routes/users.js';
import commentsRoutes      from './routes/comments.js';
import followRoutes        from './routes/follow.js';
import conversationsRoutes from './routes/conversations.js';
import partnersRoutes      from './routes/partners.js';
import onboardingRoutes    from './routes/onboarding.js';
import matchingRoutes      from './routes/matching.js';
import eventsRoutes        from './routes/events.js';
import bonsPlansRoutes     from './routes/bons-plans.js';
import carRentalsRoutes    from './routes/car-rentals.js';

const app = express();
const PORT = env.PORT || 4000;

if (env.TRUST_PROXY) app.set('trust proxy', 1);

// ----------------------------------------------------------------------
// CORS — accept exact matches from env, plus any *.vercel.app preview, plus localhost in dev.
// We never reject with an Error (which would surface as "Failed to fetch" in the browser);
// instead we omit the CORS headers and the browser reports a clear CORS error.
// ----------------------------------------------------------------------
// **PRIORITY** — answer every OPTIONS preflight as the very first middleware,
// BEFORE helmet/forceHttps/json/rateLimit/etc. This guarantees a 204 even if a
// downstream service (Redis, DB) is unhealthy. This is what was making login
// return 500 on Render: helmet/redis were crashing before CORS could reply.
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (isAllowedOrigin(origin) && origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || 'Content-Type, Authorization, X-Admin-Session, X-Chat-Token');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});

/* Liveness — process only, NEVER touches the database.
   Use this for platform health checks and uptime monitors so they don't keep
   the Neon compute awake (Neon Free: 100 CU-hours/month). Registered before
   forceHttps so platform probes over plain HTTP are never redirected. */
app.get('/api/live', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ status: 'ok', service: 'omega-api', uptimeSeconds: Math.round(process.uptime()) });
});

app.use(forceHttps);
app.use(helmetConfig());

app.use(cors({
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Admin-Session', 'X-Chat-Token'],
  exposedHeaders: ['Content-Length', 'X-Request-Id'],
  maxAge: 86400,
}));

app.use(express.json({ limit: '8mb' })); // allow data-URL image uploads
// Access log: same format as before, but secrets that could still appear in a
// URL (legacy ?token= links, emails…) are masked before being written.
morgan.token('url', (req) => redactUrl(req.originalUrl || req.url));
app.use(morgan('dev'));

const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter);

/* Readiness — checks the database. Call rarely (deploy checks, daily cron). */
app.get('/api/health', async (_req, res) => {
  let db = 'ok';
  try { await prisma.$queryRaw`SELECT 1`; }
  catch { db = 'down'; }
  res.set('Cache-Control', 'no-store');
  res.status(db === 'ok' ? 200 : 503).json({
    status: db === 'ok' ? 'ok' : 'degraded', service: 'omega-api', version: '2.0.0',
    db, timestamp: new Date().toISOString(),
  });
});

/* Routes */
app.use('/api/auth',          authRoutes);
app.use('/api/guides',        guidesRoutes);
app.use('/api/posts',         postsRoutes);
app.use('/api',               commentsRoutes);     // /api/posts/:id/comments
app.use('/api/follow',        followRoutes);       // POST /api/follow/:id ; the followers/following live under users
app.use('/api/properties',    propertiesRoutes);
app.use('/api/favorites',     favoritesRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/leads',         leadsRoutes);
app.use('/api/admin/leads',   leadsRoutes);   // admin alias (same handlers, requireAdmin guards GET/PATCH/DELETE)
app.use('/api/visits',        visitsRoutes);
app.use('/api/messages',      messagesRoutes);     // property inquiries (legacy contract)
app.use('/api/services',      servicesRoutes);
app.use('/api/admin',         adminRoutes);
app.use('/api/users',         usersRoutes);
app.use('/api/users',         followRoutes);       // /api/users/:id/followers + /following
app.use('/api/conversations', conversationsRoutes);
app.use('/api/partners',      partnersRoutes);
app.use('/api/onboarding',    onboardingRoutes);
app.use('/api/matching',      matchingRoutes);
app.use('/api/events',        eventsRoutes);
app.use('/api/bons-plans',    bonsPlansRoutes);
app.use('/api/car-rentals',   carRentalsRoutes);

/* 404 */
app.use((req, res) => res.status(404).json({ error: 'Not Found', path: req.originalUrl }));

/* Error handler */
app.use(errorHandler);

const httpServer = http.createServer(app);
initSocket(httpServer);

if (process.env.OMEGA_NO_LISTEN !== 'true') httpServer.listen(PORT, () => {
  console.log(`\n  OMEGA API running on http://localhost:${PORT}`);
  console.log(`  Health: http://localhost:${PORT}/api/health`);
  console.log(`  Socket.io path: /socket.io\n`);
});

// Graceful shutdown (Render/Docker send SIGTERM on deploy, restart or sleep).
let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`  ${signal} received — closing HTTP server and DB connections…`);
  const force = setTimeout(() => process.exit(0), 10_000);
  force.unref();
  httpServer.close(async () => {
    try { await prisma.$disconnect(); } catch { /* ignore */ }
    process.exit(0);
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));

export { app, httpServer };
