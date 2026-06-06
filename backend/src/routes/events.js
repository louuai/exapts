import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { storeImage } from '../lib/storage.js';

const router = Router();

// Admin: list all events with author info (used by /admin/events)
router.get('/admin/all', requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const events = await prisma.event.findMany({ orderBy: { createdAt: 'desc' }, take: 500 });
    const authorIds = [...new Set(events.map((e) => e.authorId))];
    const authors = authorIds.length
      ? await prisma.user.findMany({ where: { id: { in: authorIds } }, select: { id: true, name: true, email: true } })
      : [];
    const map = Object.fromEntries(authors.map((a) => [a.id, a]));
    res.json({ events: events.map((e) => ({ ...e, author: map[e.authorId] || null, attendeeCount: (e.attendeeIds || []).length })) });
  } catch (e) { next(e); }
});

// Admin: hard-delete any event
router.delete('/admin/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    await prisma.event.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e) {
    if (e.code === 'P2025') return res.status(404).json({ error: 'Event not found' });
    next(e);
  }
});

// GET /api/events?q=&category=&from=
router.get('/', async (req, res, next) => {
  try {
    const { q, category, from } = req.query;
    const where = {};
    if (category) where.category = category;
    if (from) where.startsAt = { gte: new Date(from) };
    if (q) {
      where.OR = [
        { title:       { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { location:    { contains: q, mode: 'insensitive' } },
      ];
    }
    const events = await prisma.event.findMany({
      where,
      orderBy: { startsAt: 'asc' },
      take: 100,
    });
    // Hydrate authors
    const authorIds = [...new Set(events.map((e) => e.authorId))];
    const authors = authorIds.length
      ? await prisma.user.findMany({
          where: { id: { in: authorIds } },
          select: { id: true, name: true, avatar: true },
        })
      : [];
    const map = Object.fromEntries(authors.map((a) => [a.id, a]));
    res.json({
      events: events.map((e) => ({
        ...e,
        author: map[e.authorId] || null,
        attendeeCount: (e.attendeeIds || []).length,
      })),
    });
  } catch (e) { next(e); }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.title || !b.description || !b.location || !b.startsAt) {
      return res.status(400).json({ error: 'Champs requis manquants (title, description, location, startsAt)' });
    }
    const image = b.image ? await storeImage(b.image) : null;
    const ev = await prisma.event.create({
      data: {
        authorId:     req.user.sub,
        title:        String(b.title).slice(0, 140),
        description:  String(b.description).slice(0, 4000),
        location:     String(b.location).slice(0, 200),
        startsAt:     new Date(b.startsAt),
        endsAt:       b.endsAt ? new Date(b.endsAt) : null,
        category:     b.category || 'meetup',
        image,
        price:        Number.isFinite(+b.price) ? +b.price : null,
        maxAttendees: Number.isFinite(+b.maxAttendees) ? +b.maxAttendees : null,
        attendeeIds:  [req.user.sub], // author auto-attends
      },
    });
    res.status(201).json({ event: ev });
  } catch (e) { next(e); }
});

router.post('/:id/join', requireAuth, async (req, res, next) => {
  try {
    const event = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!event) return res.status(404).json({ error: 'Event not found' });
    const uid = req.user.sub;
    const isIn = (event.attendeeIds || []).includes(uid);
    const nextIds = isIn ? event.attendeeIds.filter((x) => x !== uid) : [...(event.attendeeIds || []), uid];
    if (!isIn && event.maxAttendees && nextIds.length > event.maxAttendees) {
      return res.status(400).json({ error: 'Event complet' });
    }
    const updated = await prisma.event.update({
      where: { id: event.id },
      data: { attendeeIds: nextIds },
    });
    res.json({ event: updated, joined: !isIn });
  } catch (e) { next(e); }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const event = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!event) return res.status(404).json({ error: 'Event not found' });
    if (event.authorId !== req.user.sub && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not yours' });
    }
    await prisma.event.delete({ where: { id: event.id } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
