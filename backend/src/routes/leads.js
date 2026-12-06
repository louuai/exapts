import { Router } from 'express';
import crypto from 'crypto';
import { prisma } from '../lib/prisma.js';
import { env } from '../lib/env.js';
import { requireAuth, requireAdmin, optionalAuth } from '../middleware/auth.js';
import { enqueue } from '../lib/queue.js';
import { notify } from '../lib/notifications.js';
import { leadLimiter } from '../middleware/rateLimit.js';
import { validate, schemas } from '../lib/validators.js';
import { scoreAndRouteLead } from '../lib/matching.js';

const router = Router();

function parseLeadNotes(notes) {
  if (!notes) return { adminNotes: '', chat: [] };
  try {
    const parsed = JSON.parse(notes);
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.chat)) {
      return {
        adminNotes: typeof parsed.adminNotes === 'string' ? parsed.adminNotes : '',
        chat: parsed.chat,
      };
    }
  } catch {
    // Legacy plain notes are preserved as admin notes.
  }
  return { adminNotes: String(notes), chat: [] };
}

function stringifyLeadNotes(payload) {
  const adminNotes = payload.adminNotes || '';
  const chat = Array.isArray(payload.chat) ? payload.chat : [];
  if (!adminNotes && chat.length === 0) return null;
  return JSON.stringify({ adminNotes, chat });
}

/* Capability token for the public lead chat. 24 random bytes, URL-safe. */
function newChatToken() {
  return crypto.randomBytes(24).toString('base64url');
}

function tokensMatch(expected, provided) {
  if (!expected || !provided) return false;
  const a = Buffer.from(String(expected));
  const b = Buffer.from(String(provided));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Who may read/write a lead's public chat:
 *  - anyone holding the lead's secret chatToken (link given to the lead creator
 *    and shared by the partner), or
 *  - legacy email-only access ONLY when LEAD_CHAT_ALLOW_EMAIL_ONLY=true.
 * Email alone is not a secret (it appears in links, partner views, etc.).
 */
function canAccessLeadChat(lead, { token, email }) {
  if (!lead) return false;
  if (tokensMatch(lead.chatToken, token)) return true;
  if (env.LEAD_CHAT_ALLOW_EMAIL_ONLY && email && lead.email.toLowerCase() === String(email).trim().toLowerCase()) return true;
  return false;
}

function publicLead(lead) {
  return {
    id: lead.id,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    message: lead.message,
    status: lead.status,
    createdAt: lead.createdAt,
    service: lead.service,
    property: lead.property,
  };
}

/* Coerce arbitrary input into the new unified shape and validate FK targets. */
async function buildLeadData(body) {
  const { name, email, phone, message, source, interest } = body || {};
  if (!name || !email) return { error: 'Name and email required' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Invalid email' };
  if (String(name).trim().length < 2) return { error: 'Name too short' };
  if (String(message || '').length > 2000) return { error: 'Message too long' };

  // Type resolution — accept either explicit `type` or legacy `interest`
  let type = body?.type;
  let propertyId = body?.propertyId || null;
  let serviceId  = body?.serviceId  || null;

  if (!type) {
    if (propertyId) type = 'property';
    else if (serviceId) type = 'service';
    else if (typeof interest === 'string' && interest.startsWith('service:')) {
      type = 'service';
      serviceId = interest.slice('service:'.length);
    } else type = 'general';
  }

  // Validate FKs (mismatches would be silent NULLs otherwise)
  if (propertyId) {
    const exists = await prisma.property.findUnique({ where: { id: propertyId }, select: { id: true } });
    if (!exists) return { error: 'Linked property not found' };
  }
  if (serviceId) {
    const exists = await prisma.service.findUnique({ where: { id: serviceId }, select: { id: true } });
    if (!exists) return { error: 'Linked service not found' };
  }

  return {
    data: {
      type,
      propertyId: type === 'property' ? propertyId : null,
      serviceId:  type === 'service'  ? serviceId  : null,
      name:    String(name).trim(),
      email:   String(email).trim().toLowerCase(),
      phone:   phone ? String(phone).trim() : null,
      message: message ? String(message).trim() : null,
      source:  source || 'landing',
      interest: interest || (type === 'service' && serviceId ? `service:${serviceId}` : 'real-estate'),
    },
  };
}

/* ---------- POST /api/leads (public capture) ---------- */
router.post('/', leadLimiter, optionalAuth, validate(schemas.createLead), async (req, res, next) => {
  try {
    const { data, error } = await buildLeadData(req.body);
    if (error) return res.status(400).json({ error });

    const lead = await prisma.lead.create({
      data: {
        ...data,
        userId: req.user?.sub || null,   // owner when created while logged in
        chatToken: newChatToken(),
      },
      include: {
        property: { select: { id: true, title: true, reference: true } },
        service:  { select: { id: true, name: true, category: true } },
      },
    });

    // Async email follow-up (non-blocking)
    enqueue('email', 'lead-followup', { leadId: lead.id }).catch(() => {});

    // Notify every admin (in-app + DB)
    const admins = await prisma.user.findMany({ where: { role: 'admin' }, select: { id: true } });
    const label = lead.type === 'property' ? 'Lead immobilier' : lead.type === 'service' ? 'Lead service' : 'Lead';
    for (const a of admins) {
      notify({
        userId: a.id, type: 'NEW_LEAD',
        payload: {
          leadId: lead.id, name: lead.name, leadType: lead.type,
          propertyId: lead.propertyId, serviceId: lead.serviceId, label,
        },
      }).catch(() => {});
    }

    scoreAndRouteLead(lead.id).catch(() => {});

    res.status(201).json({ lead });
  } catch (e) { next(e); }
});

router.get('/my-chats', requireAuth, async (req, res, next) => {
  try {
    // Only leads created by THIS account (userId set at creation while logged in).
    // Matching on the (unverified) account email allowed anyone to sign up with
    // someone else's email and read their partner conversations.
    const leads = await prisma.lead.findMany({
      where: { userId: req.user.sub, type: 'service' },
      orderBy: { createdAt: 'desc' },
      include: { service: { select: { id: true, name: true, category: true, image: true } }, leadScore: true },
      take: 20,
    });
    res.json({
      chats: leads.map((lead) => {
        const notes = parseLeadNotes(lead.notes);
        // Approximate unread = number of partner messages not yet acknowledged.
        // We use a per-lead JSON marker "clientLastReadAt" if present.
        const lastRead = notes.clientLastReadAt ? new Date(notes.clientLastReadAt) : null;
        const unread = notes.chat.filter((m) => m.sender === 'partner' && (!lastRead || new Date(m.createdAt) > lastRead)).length;
        return {
          ...publicLead(lead), chatToken: lead.chatToken, leadScore: lead.leadScore,
          messages: notes.chat, lastMessage: notes.chat.at(-1) || null, unread,
        };
      }),
    });
  } catch (e) { next(e); }
});

/* ---------- Public lead chat, protected by the secret chat token ----------
 * The token travels in the X-Chat-Token header (GET) or the JSON body (POST),
 * never in the URL: URLs end up in access logs (morgan, Render/Netlify proxies),
 * browser history and Referer headers. A token in the query string is ignored. */
function chatTokenFrom(req) {
  return String(req.get('x-chat-token') || req.body?.token || '').trim();
}

router.get('/:id/chat', async (req, res, next) => {
  try {
    if (req.baseUrl.includes('/admin/')) return res.status(404).json({ error: 'Not Found' });
    res.set('Cache-Control', 'no-store');
    const token = chatTokenFrom(req);
    const email = String(req.query?.email || '').trim().toLowerCase();
    if (!token && !email) return res.status(400).json({ error: 'Chat token required' });
    const lead = await prisma.lead.findUnique({
      where: { id: req.params.id },
      include: {
        property: { select: { id: true, title: true, reference: true } },
        service:  { select: { id: true, name: true, category: true } },
      },
    });
    if (!canAccessLeadChat(lead, { token, email })) {
      return res.status(404).json({ error: 'Lead not found' });
    }
    const notes = parseLeadNotes(lead.notes);
    res.json({ lead: publicLead(lead), messages: notes.chat });
  } catch (e) { next(e); }
});

router.post('/:id/chat', leadLimiter, async (req, res, next) => {
  try {
    if (req.baseUrl.includes('/admin/')) return res.status(404).json({ error: 'Not Found' });
    res.set('Cache-Control', 'no-store');
    const token = chatTokenFrom(req);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const body = String(req.body?.body || '').trim();
    if (!token && !email) return res.status(400).json({ error: 'Chat token required' });
    if (!body) return res.status(400).json({ error: 'Empty message' });
    if (body.length > 2000) return res.status(400).json({ error: 'Message too long' });
    const lead = await prisma.lead.findUnique({
      where: { id: req.params.id },
      include: {
        property: { select: { id: true, title: true, reference: true } },
        service:  { select: { id: true, name: true, category: true } },
      },
    });
    if (!canAccessLeadChat(lead, { token, email })) {
      return res.status(404).json({ error: 'Lead not found' });
    }
    const notes = parseLeadNotes(lead.notes);
    const message = {
      id: `leadmsg_${Date.now()}`,
      sender: 'lead',
      body,
      createdAt: new Date().toISOString(),
    };
    notes.chat.push(message);
    await prisma.lead.update({
      where: { id: lead.id },
      data: { notes: stringifyLeadNotes(notes), status: lead.status === 'new' ? 'contacted' : lead.status },
    });
    res.status(201).json({ lead: publicLead(lead), message, messages: notes.chat });
  } catch (e) { next(e); }
});

/* ---------- GET (admin) — list with filters + relations ---------- */
async function listHandler(req, res, next) {
  try {
    const { type, status, q, from, to } = req.query;
    const where = {};
    if (type   && ['property', 'service', 'general'].includes(type)) where.type = type;
    if (status && ['new', 'contacted', 'converted', 'closed'].includes(status)) where.status = status;
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to)   where.createdAt.lte = new Date(to);
    }
    if (q) {
      where.OR = [
        { name:    { contains: q, mode: 'insensitive' } },
        { email:   { contains: q, mode: 'insensitive' } },
        { message: { contains: q, mode: 'insensitive' } },
      ];
    }
    const leads = await prisma.lead.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        property: { select: { id: true, title: true, reference: true, location: true } },
        service:  { select: { id: true, name: true, category: true } },
      },
    });
    res.json({ leads, total: leads.length });
  } catch (e) { next(e); }
}

router.get('/', requireAuth, requireAdmin, listHandler);

/* ---------- PATCH (admin) ---------- */
async function patchHandler(req, res, next) {
  try {
    const data = {};
    if (req.body?.status !== undefined) {
      if (!['new','contacted','converted','closed'].includes(req.body.status))
        return res.status(400).json({ error: 'Invalid status' });
      data.status = req.body.status;
    }
    if (req.body?.notes !== undefined) {
      // Notes store { adminNotes, chat } as JSON. Merge so that editing admin
      // notes never wipes the lead <-> partner conversation.
      const current = await prisma.lead.findUnique({ where: { id: req.params.id }, select: { notes: true } });
      if (!current) return res.status(404).json({ error: 'Lead not found' });
      const parsed = parseLeadNotes(current.notes);
      data.notes = stringifyLeadNotes({ ...parsed, adminNotes: String(req.body.notes ?? '') });
    }
    const lead = await prisma.lead.update({
      where: { id: req.params.id },
      data,
      include: {
        property: { select: { id: true, title: true, reference: true } },
        service:  { select: { id: true, name: true, category: true } },
      },
    });
    res.json({ lead });
  } catch (e) {
    if (e.code === 'P2025') return res.status(404).json({ error: 'Lead not found' });
    next(e);
  }
}
router.patch('/:id', requireAuth, requireAdmin, patchHandler);

/* ---------- DELETE (admin) ---------- */
async function deleteHandler(req, res, next) {
  try {
    await prisma.lead.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e) {
    if (e.code === 'P2025') return res.status(404).json({ error: 'Lead not found' });
    next(e);
  }
}
router.delete('/:id', requireAuth, requireAdmin, deleteHandler);

export default router;
