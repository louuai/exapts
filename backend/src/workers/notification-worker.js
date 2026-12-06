import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { parseBool } from '../lib/env.js';
import { processNotificationJob } from './notification-jobs.js';

const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const REDIS_DISABLED = parseBool(process.env.REDIS_DISABLED);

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
  return new Worker('notifications', async (job) => processNotificationJob(job.name, job.data), { connection, concurrency: 2 });
}
