import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { storeImage } from '../lib/storage.js';

const router = Router();

// Public list
router.get('/', async (req, res, next) => {
  try {
    const { q, category } = req.query;
    const where = {
      OR: [
        { validUntil: null },
        { validUntil: { gte: new Date() } },
      ],
    };
    if (category) where.category = category;
    if (q) {
      where.AND = [
        {
          OR: [
            { title:       { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
            { location:    { contains: q, mode: 'insensitive' } },
          ],
        },
      ];
    }
    const items = await prisma.bonPlan.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ bonsPlans: items });
  } catch (e) { next(e); }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.title || !b.description) {
      return res.status(400).json({ error: 'title et description requis' });
    }
    const image = b.image ? await storeImage(b.image) : null;
    const created = await prisma.bonPlan.create({
      data: {
        authorId:    req.user.sub,
        title:       String(b.title).slice(0, 140),
        description: String(b.description).slice(0, 3000),
        category:    b.category || 'services',
        location:    b.location || null,
        url:         b.url || null,
        image,
        discountPct: Number.isFinite(+b.discountPct) ? Math.min(100, Math.max(0, +b.discountPct)) : null,
        validUntil:  b.validUntil ? new Date(b.validUntil) : null,
      },
    });
    res.status(201).json({ bonPlan: created });
  } catch (e) { next(e); }
});

router.post('/:id/like', requireAuth, async (req, res, next) => {
  try {
    const item = await prisma.bonPlan.findUnique({ where: { id: req.params.id } });
    if (!item) return res.status(404).json({ error: 'Bon plan not found' });
    const uid = req.user.sub;
    const liked = (item.likeIds || []).includes(uid);
    const nextLikes = liked ? item.likeIds.filter((x) => x !== uid) : [...(item.likeIds || []), uid];
    const updated = await prisma.bonPlan.update({
      where: { id: item.id },
      data: { likeIds: nextLikes },
    });
    res.json({ bonPlan: updated, liked: !liked });
  } catch (e) { next(e); }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const item = await prisma.bonPlan.findUnique({ where: { id: req.params.id } });
    if (!item) return res.status(404).json({ error: 'Bon plan not found' });
    if (item.authorId !== req.user.sub && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not yours' });
    }
    await prisma.bonPlan.delete({ where: { id: item.id } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
