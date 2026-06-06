import { Queue, QueueEvents } from 'bullmq';
import IORedis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const REDIS_DISABLED = process.env.REDIS_DISABLED === 'true' || process.env.REDIS_DISABLED === true;

// When Redis is disabled (or unreachable), the queue system is a no-op:
// enqueue() returns a fake job id, no worker runs. The HTTP API and auth
// still work — only async notifications/emails are skipped.
let queues;
let queueEvents;

if (REDIS_DISABLED) {
  console.warn('[queue] Redis disabled — queues are no-ops (no async jobs will be processed)');
  const noop = {
    add: async () => ({ id: 'noop' }),
    close: async () => {},
    on: () => {},
  };
  queues = { notifications: noop, email: noop };
  queueEvents = { notifications: noop, email: noop };
} else {
  const connection = new IORedis(REDIS_URL, {
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    retryStrategy(times) {
      if (times > 5) return null;
      return Math.min(times * 500, 3000);
    },
    reconnectOnError(err) {
      if (/WRONGPASS|NOAUTH/.test(String(err?.message || ''))) return false;
      return true;
    },
  });

  let fatalShown = false;
  connection.on('error', (err) => {
    if (/WRONGPASS|NOAUTH/.test(String(err?.message || '')) && !fatalShown) {
      fatalShown = true;
      console.error('[queue] FATAL: bad Redis credentials, queues will not work. Set REDIS_DISABLED=true to silence.');
      try { connection.disconnect(); } catch { /* ignore */ }
    }
  });

  queues = {
    notifications: new Queue('notifications', { connection }),
    email:         new Queue('email',         { connection }),
  };
  queueEvents = {
    notifications: new QueueEvents('notifications', { connection }),
    email:         new QueueEvents('email',         { connection }),
  };
}

export { queues, queueEvents };

/** Generic enqueue helper. Adds sane defaults. */
export async function enqueue(queueName, jobName, data, opts = {}) {
  const q = queues[queueName];
  if (!q) throw new Error(`Unknown queue: ${queueName}`);
  return q.add(jobName, data, {
    removeOnComplete: { count: 1000 },
    removeOnFail:     { count: 1000 },
    attempts:         3,
    backoff:          { type: 'exponential', delay: 1000 },
    ...opts,
  });
}
