import IORedis from 'ioredis';
import { env } from './env.js';

const REDIS_URL = env.REDIS_URL;
const REDIS_DISABLED = env.REDIS_DISABLED === true;
const isTlsRedis = REDIS_URL.startsWith('rediss://') || /upstash/i.test(REDIS_URL);

function globToRegExp(pattern) {
  const escaped = String(pattern).replace(/[.+^${}()|[\]\\]/g, '\\$&');
  return new RegExp('^' + escaped.replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
}

// In-memory fallback that mimics the small subset of the ioredis API we use.
// This kicks in when REDIS_DISABLED=true or when the real redis cannot be reached
// (WRONGPASS / unreachable host) — auth and core API still work without Redis.
// It honours `SET key value 'EX' seconds` and glob patterns in KEYS so that
// lib/cache.js TTLs and invalidate('prefix:*') behave like real Redis.
export function makeNoopRedis() {
  const store = new Map(); // key -> { value, expiresAt }
  const alive = (key) => {
    const entry = store.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt <= Date.now()) { store.delete(key); return null; }
    return entry;
  };
  return {
    async get(key) { return alive(key)?.value ?? null; },
    async set(key, value, ...opts) {
      let expiresAt = null;
      const i = opts.findIndex((o) => String(o).toUpperCase() === 'EX');
      if (i !== -1 && Number(opts[i + 1]) > 0) expiresAt = Date.now() + Number(opts[i + 1]) * 1000;
      store.set(key, { value, expiresAt });
      return 'OK';
    },
    async del(...keys) {
      let n = 0;
      for (const k of keys.flat()) if (store.delete(k)) n += 1;
      return n;
    },
    async keys(pattern = '*') {
      const re = globToRegExp(pattern);
      return [...store.keys()].filter((k) => alive(k) && re.test(k));
    },
    on() { /* no-op */ },
    disconnect() { /* no-op */ },
    quit: async () => 'OK',
    status: 'noop',
  };
}

let _redis;
if (REDIS_DISABLED) {
  _redis = makeNoopRedis();
  console.warn('[redis] disabled by REDIS_DISABLED=true, using in-memory fallback');
} else {
  _redis = new IORedis(REDIS_URL, {
    // Bounded retries so HTTP requests never hang waiting for Redis.
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    lazyConnect: false,
    retryStrategy(times) {
      // Stop trying after ~30s; the noop fallback takes over.
      if (times > 10) return null;
      return Math.min(times * 500, 3000);
    },
    reconnectOnError(err) {
      const msg = String(err?.message || '');
      // WRONGPASS / NOAUTH = bad credentials, no point retrying.
      if (/WRONGPASS|NOAUTH/.test(msg)) return false;
      return true;
    },
    ...(isTlsRedis ? { tls: {} } : {}),
  });

  let warnedFatal = false;
  _redis.on('error', (err) => {
    const msg = err?.message || '';
    if (/WRONGPASS|NOAUTH/.test(msg) && !warnedFatal) {
      warnedFatal = true;
      console.error('[redis] FATAL: bad credentials — falling back to in-memory cache. Fix REDIS_URL to restore.');
      try { _redis.disconnect(); } catch { /* ignore */ }
      _redis = makeNoopRedis();
    } else if (!warnedFatal) {
      // Only log first occurrence to avoid log spam.
      console.error('[redis]', msg);
    }
  });
}

// Proxy so any future swap of `_redis` (e.g. to the noop fallback after WRONGPASS)
// is transparent to existing imports.
export const redis = new Proxy({}, {
  get(_, prop) {
    const v = _redis[prop];
    return typeof v === 'function' ? v.bind(_redis) : v;
  },
});
