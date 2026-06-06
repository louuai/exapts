import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { storeImage } from '../lib/storage.js';

const router = Router();

router.get('/admin/all', requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const items = await prisma.carRental.findMany({ orderBy: { createdAt: 'desc' }, take: 500 });
    const ownerIds = [...new Set(items.map((i) => i.ownerId).filter(Boolean))];
    const owners = ownerIds.length
      ? await prisma.user.findMany({ where: { id: { in: ownerIds } }, select: { id: true, name: true, email: true } })
      : [];
    const map = Object.fromEntries(owners.map((o) => [o.id, o]));
    res.json({ rentals: items.map((r) => ({ ...r, owner: r.ownerId ? map[r.ownerId] || null : null })) });
  } catch (e) { next(e); }
});

router.delete('/admin/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    await prisma.carRental.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e) {
    if (e.code === 'P2025') return res.status(404).json({ error: 'Rental not found' });
    next(e);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const { q, category, location, maxPrice, minPrice } = req.query;
    const where = { available: true };
    if (category) where.category = category;
    if (location) where.location = { contains: location, mode: 'insensitive' };
    if (minPrice || maxPrice) {
      where.pricePerDay = {};
      if (minPrice) where.pricePerDay.gte = +minPrice;
      if (maxPrice) where.pricePerDay.lte = +maxPrice;
    }
    if (q) {
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { brand: { contains: q, mode: 'insensitive' } },
        { model: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ];
    }
    const items = await prisma.carRental.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
    res.json({ rentals: items });
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const item = await prisma.carRental.findUnique({ where: { id: req.params.id } });
    if (!item) return res.status(404).json({ error: 'Rental not found' });
    res.json({ rental: item });
  } catch (e) { next(e); }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.title || !b.location || !Number.isFinite(+b.pricePerDay)) {
      return res.status(400).json({ error: 'title, location, pricePerDay requis' });
    }
    const images = Array.isArray(b.images)
      ? await Promise.all(b.images.slice(0, 6).map(storeImage))
      : [];
    const created = await prisma.carRental.create({
      data: {
        ownerId:      req.user.sub,
        title:        String(b.title).slice(0, 140),
        brand:        b.brand || null,
        model:        b.model || null,
        yearMade:     Number.isFinite(+b.yearMade) ? +b.yearMade : null,
        category:     b.category || 'economy',
        transmission: b.transmission || 'manual',
        seats:        Number.isFinite(+b.seats) ? +b.seats : null,
        pricePerDay:  +b.pricePerDay,
        currency:     b.currency || 'MUR',
        location:     String(b.location).slice(0, 200),
        description:  b.description || null,
        images,
        contact:      b.contact || {},
      },
    });
    res.status(201).json({ rental: created });
  } catch (e) { next(e); }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const item = await prisma.carRental.findUnique({ where: { id: req.params.id } });
    if (!item) return res.status(404).json({ error: 'Rental not found' });
    if (item.ownerId !== req.user.sub && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not yours' });
    }
    await prisma.carRental.delete({ where: { id: item.id } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
