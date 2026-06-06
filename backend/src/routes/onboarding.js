import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { refreshUserIntelligence } from '../lib/matching.js';
import { logAdminAction } from '../middleware/adminLog.js';

const router = Router();

const INTENTS = ['live', 'invest', 'retirement', 'vacation', 'business', 'remote'];
const BUDGETS = ['lt_2000', '2000_5000', '5000_20000', 'gt_20000'];
const HOUSEHOLDS = ['alone', 'couple', 'family'];
const DURATIONS = ['short_term', 'long_term', 'permanent'];
const SERVICES = ['real_estate', 'tax_optimization', 'banking', 'visa_assistance', 'relocation', 'schooling', 'healthcare', 'concierge', 'car_rental', 'investment_advisory', 'legal', 'business_setup'];
const CONTACTS = ['whatsapp', 'email', 'phone', 'concierge_callback'];
const ORIGINS = ['fr', 'be', 'ch', 'ca', 'lu', 'uk', 'za', 'de', 'other'];
const PRO_STATUSES = ['employee', 'entrepreneur', 'freelance', 'retired', 'student', 'other'];
const ZONES = ['grand-baie', 'tamarin', 'black-river', 'flic-flac', 'moka', 'ebene', 'port-louis', 'curepipe', 'undecided'];

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function cleanProfilePayload(body = {}, partial = false) {
  const data = {};
  if (body.currentStep !== undefined) data.currentStep = Math.max(1, Math.min(9, Number(body.currentStep) || 1));

  // Enum fields — treat empty string / null as "not set yet" (autosave can
  // legitimately PATCH with empty values during early onboarding steps).
  if (body.intent !== undefined) {
    if (!body.intent) data.intent = null;
    else if (!INTENTS.includes(body.intent)) throw new Error('Invalid intent');
    else data.intent = body.intent;
  }
  if (body.originCountry !== undefined) {
    if (!body.originCountry) data.originCountry = null;
    else if (!ORIGINS.includes(body.originCountry)) throw new Error('Invalid origin country');
    else data.originCountry = body.originCountry;
  }
  if (body.professionalStatus !== undefined) {
    if (!body.professionalStatus) data.professionalStatus = null;
    else if (!PRO_STATUSES.includes(body.professionalStatus)) throw new Error('Invalid professional status');
    else data.professionalStatus = body.professionalStatus;
  }
  if (body.budgetRange !== undefined) {
    if (!body.budgetRange) data.budgetRange = null;
    else if (!BUDGETS.includes(body.budgetRange)) throw new Error('Invalid budget range');
    else data.budgetRange = body.budgetRange;
  }
  if (body.household !== undefined) {
    if (!body.household) data.household = null;
    else if (!HOUSEHOLDS.includes(body.household)) throw new Error('Invalid household');
    else data.household = body.household;
  }
  if (body.duration !== undefined) {
    if (!body.duration) data.duration = null;
    else if (!DURATIONS.includes(body.duration)) throw new Error('Invalid duration');
    else data.duration = body.duration;
  }

  if (body.hasKids !== undefined) data.hasKids = Boolean(body.hasKids);
  if (body.luxuryPreference !== undefined) data.luxuryPreference = Boolean(body.luxuryPreference);
  if (body.lifestyleAreas !== undefined) data.lifestyleAreas = asArray(body.lifestyleAreas).slice(0, 8);
  if (body.preferredZones !== undefined) {
    const selected = asArray(body.preferredZones);
    if (selected.some((item) => !ZONES.includes(item))) throw new Error('Invalid zone selection');
    data.preferredZones = selected.slice(0, 9);
  }
  if (body.servicesNeeded !== undefined) {
    const selected = asArray(body.servicesNeeded);
    if (selected.some((item) => !SERVICES.includes(item))) throw new Error('Invalid service selection');
    data.servicesNeeded = selected;
  }
  if (body.arrivalDate !== undefined) {
    if (!body.arrivalDate) data.arrivalDate = null;
    else {
      const d = new Date(body.arrivalDate);
      data.arrivalDate = Number.isNaN(d.getTime()) ? null : d;
    }
  }
  if (body.contactPreferences !== undefined) {
    const selected = asArray(body.contactPreferences);
    if (selected.some((item) => !CONTACTS.includes(item))) throw new Error('Invalid contact preference');
    data.contactPreferences = selected;
  }
  if (body.answers !== undefined) data.answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
  if (body.completed !== undefined) {
    data.completed = Boolean(body.completed);
    data.completedAt = data.completed ? new Date() : null;
  }
  // On final completion, intent is required.
  if (!partial && !data.intent) throw new Error('Intent required');
  return data;
}

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const [profile, preferences, score, segment, recommendations] = await Promise.all([
      prisma.userOnboardingProfile.findUnique({ where: { userId: req.user.sub } }),
      prisma.userPreferences.findUnique({ where: { userId: req.user.sub } }),
      prisma.leadScore.findUnique({ where: { userId: req.user.sub } }),
      prisma.userSegment.findUnique({ where: { userId: req.user.sub } }),
      prisma.matchRecommendation.findMany({
        where: { userId: req.user.sub, status: 'active' },
        orderBy: { score: 'desc' },
        take: 12,
      }),
    ]);
    res.json({
      profile,
      preferences,
      score,
      segment,
      recommendations,
      incomplete: !profile?.completed,
    });
  } catch (e) { next(e); }
});

router.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const data = cleanProfilePayload(req.body, true);
    const profile = await prisma.userOnboardingProfile.upsert({
      where: { userId: req.user.sub },
      create: { userId: req.user.sub, ...data },
      update: data,
    });
    const intelligence = profile.completed ? await refreshUserIntelligence(req.user.sub) : null;
    res.json({ profile, intelligence });
  } catch (e) {
    if (e.message?.startsWith('Invalid')) return res.status(400).json({ error: e.message });
    next(e);
  }
});

router.post('/complete', requireAuth, async (req, res, next) => {
  try {
    const data = cleanProfilePayload({ ...req.body, completed: true, currentStep: 9 }, true);
    const profile = await prisma.userOnboardingProfile.upsert({
      where: { userId: req.user.sub },
      create: { userId: req.user.sub, ...data },
      update: data,
    });
    const intelligence = await refreshUserIntelligence(req.user.sub);
    await prisma.conversionEvent.create({
      data: { userId: req.user.sub, type: 'onboarding_completed', metadata: { segment: intelligence?.score?.segment } },
    });
    res.json({ profile, intelligence });
  } catch (e) {
    if (e.message?.startsWith('Invalid')) return res.status(400).json({ error: e.message });
    next(e);
  }
});

router.get('/admin/intelligence', requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const [segments, highValueUsers, recentProfiles, leadScores] = await Promise.all([
      prisma.userSegment.groupBy({ by: ['level'], _count: { level: true } }),
      prisma.user.findMany({
        where: { segment: { level: { in: ['HIGH_VALUE', 'VIP'] } } },
        take: 25,
        orderBy: { createdAt: 'desc' },
        include: { segment: true, leadScore: true, onboardingProfile: true },
      }),
      prisma.userOnboardingProfile.findMany({ take: 25, orderBy: { updatedAt: 'desc' }, include: { user: { select: { id: true, name: true, email: true } } } }),
      prisma.leadScore.findMany({ take: 25, orderBy: { totalScore: 'desc' }, include: { user: { select: { id: true, name: true, email: true } }, lead: true } }),
    ]);
    res.json({ segments, highValueUsers, recentProfiles, leadScores });
  } catch (e) { next(e); }
});

router.patch(
  '/admin/users/:id/score',
  requireAuth,
  requireAdmin,
  logAdminAction('intelligence.score_override', (req) => ({ targetType: 'user', targetId: req.params.id })),
  async (req, res, next) => {
    try {
      const overrideScore = Number(req.body?.score);
      if (!Number.isFinite(overrideScore) || overrideScore < 0 || overrideScore > 150) {
        return res.status(400).json({ error: 'Invalid score' });
      }
      const level = overrideScore >= 95 ? 'VIP' : overrideScore >= 65 ? 'HIGH_VALUE' : overrideScore >= 35 ? 'MEDIUM_VALUE' : 'LOW_VALUE';
      const leadScore = await prisma.leadScore.upsert({
        where: { userId: req.params.id },
        create: {
          userId: req.params.id,
          totalScore: overrideScore,
          overrideScore,
          overrideReason: req.body?.reason || null,
          segment: level,
          qualification: level,
          priority: level === 'VIP' ? 5 : level === 'HIGH_VALUE' ? 4 : level === 'MEDIUM_VALUE' ? 2 : 1,
          conversionProbability: Math.min(0.95, overrideScore / 120),
        },
        update: {
          totalScore: overrideScore,
          overrideScore,
          overrideReason: req.body?.reason || null,
          segment: level,
          qualification: level,
        },
      });
      await prisma.userSegment.upsert({
        where: { userId: req.params.id },
        create: { userId: req.params.id, level, reason: [{ key: 'admin_override', score: overrideScore }], monetizationPriority: leadScore.priority },
        update: { level, reason: [{ key: 'admin_override', score: overrideScore }], monetizationPriority: leadScore.priority },
      });
      res.json({ leadScore });
    } catch (e) { next(e); }
  }
);

export default router;
