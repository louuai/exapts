/**
 * Share links for the public lead chat.
 *
 * The secret chat token is carried in the URL *fragment* (#token=…), not the
 * query string: browsers never send the fragment to any server (so it is not in
 * Netlify/Render access logs) and never include it in Referer headers. The
 * lead-chat page reads it, keeps it for the tab in sessionStorage and removes it
 * from the address bar.
 */
export function leadChatPath(leadId, chatToken) {
  const base = `/lead-chat/${encodeURIComponent(leadId)}`;
  return chatToken ? `${base}#token=${encodeURIComponent(chatToken)}` : base;
}

const storageKey = (leadId) => `omega:lead-chat:${leadId}`;

/**
 * Browser only. Returns the token for this lead from (in order) the URL
 * fragment, a legacy ?token= query, or the tab's sessionStorage. Any token found
 * in the URL is moved to sessionStorage and stripped from the address bar and
 * the current history entry.
 */
export function takeLeadChatToken(leadId) {
  if (typeof window === 'undefined' || !leadId) return '';
  const url = new URL(window.location.href);
  const fromHash = new URLSearchParams(url.hash.replace(/^#/, '')).get('token');
  const fromQuery = url.searchParams.get('token'); // links created before the fix
  const found = (fromHash || fromQuery || '').trim();

  if (found) {
    try { window.sessionStorage.setItem(storageKey(leadId), found); } catch { /* storage blocked */ }
    url.hash = '';
    url.searchParams.delete('token');
    window.history.replaceState(window.history.state, '', url.pathname + url.search);
    return found;
  }
  try { return window.sessionStorage.getItem(storageKey(leadId)) || ''; } catch { return ''; }
}
