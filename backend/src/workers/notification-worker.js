import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { prisma } from '../lib/prisma.js';

const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const REDIS_DISABLED = process.env.REDIS_DISABLED === 'true' || process.env.REDIS_DISABLED === true;

const connection = REDIS_DISABLED ? null : new IORedis(REDIS_URL, {
  maxRetriesPerRequest: null,
  reconnectOnError(err) {
    return !/WRONGPASS|NOAUTH/.test(String(err?.message || ''));
  },
});
if (connection) {
  connection.on('error', (err) => {
    if (/WRONGPASS|NOAUTH/.test(String(err?.message || ''))) {
      try { connection.disconnect(); } catch { /* ignore */ }
    }
  });
}

/**
 * Notification fan-out worker. Used for heavy broadcasts
 * (e.g. "new property" → notify all opted-in users).
 *
 * Jobs:
 *   - "fanout-property": notify users with notificationPrefs.newProperties = true
 */
export function createNotificationWorker() {
  if (REDIS_DISABLED || !connection) {
    console.warn('[notification-worker] disabled (REDIS_DISABLED=true) — fan-out jobs will not run');
    return { close: async () => {}, on: () => {} };
  }
  return new Worker('notifications', async (job) => {
    if (job.name === 'fanout-property') {
      const { propertyId } = job.data;
      const users = await prisma.user.findMany({
        where: { role: 'user' },
        select: { id: true, notificationPrefs: true },
      });
      const targets = users.filter((u) => {
        const prefs = u.notificationPrefs || {};
        return prefs.newProperties !== false;
      });
      if (!targets.length) return { notified: 0 };

      await prisma.notification.createMany({
        data: targets.map((u) => ({
          userId: u.id,
          type: 'NEW_PROPERTY',
          payload: { propertyId },
        })),
      });
      return { notified: targets.length };
    }
    if (job.name === 'onboarding-completed') {
      const { userId, segment } = job.data;
      if (!userId) return { notified: 0 };
      await prisma.notification.create({
        data: {
          userId,
          type: 'SYSTEM',
          payload: {
            label: 'Votre experience OMEGA est personnalisee',
            segment,
          },
        },
      });
      return { notified: 1 };
    }
  }, { connection, concurrency: 2 });
}
