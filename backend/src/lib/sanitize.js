/**
 * Lightweight, dependency-free sanitizers for user-generated content.
 *
 * Why not DOMPurify? The frontend already escapes JSX by default — React's
 * rendering of {string} is XSS-safe. The danger zone is:
 *   1. Anywhere we use dangerouslySetInnerHTML (we don't)
 *   2. Anywhere we email content (HTML emails)
 *   3. Anywhere we render the value outside React (e.g. server-rendered link)
 *
 * To defence-in-depth, we still strip HTML tags from text fields server-side
 * so the stored value cannot inject markup even if a future template forgets
 * to escape.
 */

const HTML_TAG_RE  = /<\/?[a-z][^>]*>/gi;
const HTML_COMMENT = /<!--[\s\S]*?-->/g;
const CTRL_CHARS   = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g; // strip control bytes
const SCRIPT_PROTOCOL = /^(?:javascript|data|vbscript):/i;

/** Strip all HTML tags and control characters, trim whitespace. */
export function sanitizeText(input, { maxLength = 5000 } = {}) {
  if (input == null) return '';
  let s = String(input)
    .replace(HTML_COMMENT, '')
    .replace(HTML_TAG_RE, '')
    .replace(CTRL_CHARS, '')
    .trim();
  if (maxLength && s.length > maxLength) s = s.slice(0, maxLength);
  return s;
}

/** Sanitize a multi-line body. Keeps line breaks. */
export function sanitizeMultiline(input, { maxLength = 10000 } = {}) {
  return sanitizeText(input, { maxLength });
}

/**
 * Validate + sanitize a URL. Returns the URL string or null if rejected.
 * - Must use http:// or https:// (rejects javascript:, data:, vbscript:)
 * - Length capped to avoid storage abuse.
 */
export function sanitizeUrl(input, { maxLength = 2048 } = {}) {
  if (!input) return null;
  const s = String(input).trim();
  if (!s) return null;
  if (s.length > maxLength) return null;
  if (SCRIPT_PROTOCOL.test(s)) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString();
  } catch { return null; }
}

/** Email normalisation — lowercase + trim. Does NOT validate format (zod does). */
export function normalizeEmail(input) {
  return String(input || '').trim().toLowerCase();
}

/** Sanitize an object by key whitelist. Other keys are dropped. */
export function pick(obj, keys) {
  const out = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
}
