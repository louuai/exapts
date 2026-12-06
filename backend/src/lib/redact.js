/**
 * Mask sensitive query-string values before a URL is written to a log.
 * Defence in depth: chat tokens are no longer sent in URLs, but an old link or
 * a misbehaving client must not get a secret into Render's log stream.
 */
const SENSITIVE_PARAMS = new Set([
  'token', 'chattoken', 'access_token', 'refresh_token', 'code',
  'password', 'secret', 'email', 'key', 'apikey', 'api_key',
]);

export function redactUrl(url) {
  if (typeof url !== 'string') return url;
  const q = url.indexOf('?');
  if (q === -1) return url;
  const hashAt = url.indexOf('#', q);
  const query = url.slice(q + 1, hashAt === -1 ? undefined : hashAt);
  const masked = query.split('&').map((pair) => {
    const eq = pair.indexOf('=');
    const rawKey = eq === -1 ? pair : pair.slice(0, eq);
    let key = rawKey;
    try { key = decodeURIComponent(rawKey); } catch { /* keep raw */ }
    return SENSITIVE_PARAMS.has(key.toLowerCase()) && eq !== -1 ? `${rawKey}=[redacted]` : pair;
  }).join('&');
  return `${url.slice(0, q)}?${masked}`;
}
