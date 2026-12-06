/**
 * Notification job processors, shared by:
 *   - the BullMQ notification worker (when Redis is available), and
 *   - the inline fallback in lib/queue.js (when REDIS_DISABLED=true), so the
 *     zero-cost deployment (no Redis, no worker) still creates these in-app
 *     notifications instead of silently dropping them.
 *
 * Jobs only write rows to the Notification table (no external side effects).
 */
import { prisma } from '../lib/prisma.js';

export const NOTIFICATION_JOBS = new Set(['fanout-property', 'onboarding-completed']);

export async function processNotificationJob(name, data = {}) {
  if (name === 'fanout-property') {
    const { propertyId } = data;
    if (!propertyId) return { notified: 0 };
    const users = await prisma.user.findMany({
      where: { role: 'user' },
      select: { id: true, notificationPrefs: true },
    });
    const targets = users.filter((u) => (u.notificationPrefs || {}).newProperties !== false);
    if (!targets.length) return { notified: 0 };
    await prisma.notification.createMany({
      data: targets.map((u) => ({ userId: u.id, type: 'NEW_PROPERTY', payload: { propertyId } })),
    });
    return { notified: targets.length };
  }
  if (name === 'onboarding-completed') {
    const { userId, segment } = data;
    if (!userId) return { notified: 0 };
    await prisma.notification.create({
      data: {
        userId,
        type: 'SYSTEM',
        payload: { label: 'Votre experience OMEGA est personnalisee', segment },
      },
    });
    return { notified: 1 };
  }
  return { skipped: true };
}
