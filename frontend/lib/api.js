'use client';

// Resolve API base URL with fallbacks so a misconfigured Vercel deploy
// gives a useful error instead of a silent "Failed to fetch".
const API_URL =
  (typeof process !== 'undefined' && process.env && process.env.NEXT_PUBLIC_API_URL) ||
  (typeof window !== 'undefined' && window.__OMEGA_API_URL__) ||
  'http://localhost:4000';

export const OMEGA_API_URL = API_URL;

if (typeof window !== 'undefined' && !window.__omegaApiLogged) {
  window.__omegaApiLogged = true;
  // eslint-disable-next-line no-console
  console.info('[omega] API base:', API_URL);
}

// ---------------------------------------------------------------------------
// Backend wake-up handling (zero-cost hosting)
// ---------------------------------------------------------------------------
const SLOW_REQUEST_MS = 3500;
const WAKE_RETRY_DELAYS_MS = [3000, 6000, 10000, 15000, 20000]; // ~54 s + request time
const RETRYABLE_STATUS = new Set([502, 503, 504]);

/** status: 'waking' | 'ok' | 'down' — consumed by components/feature/ApiStatusBanner */
function emitApiStatus(status) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('omega:api-status', { detail: { status } }));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithWakeRetry(url, init) {
  const safe = !init.method || init.method === 'GET';
  for (let attempt = 0; ; attempt += 1) {
    try {
      const res = await fetch(url, init);
      if (safe && RETRYABLE_STATUS.has(res.status) && attempt < WAKE_RETRY_DELAYS_MS.length) {
        emitApiStatus('waking');
        await sleep(WAKE_RETRY_DELAYS_MS[attempt]);
        continue;
      }
      return res;
    } catch (err) {
      // Only retry idempotent requests: a POST may have reached the server.
      if (!safe || attempt >= WAKE_RETRY_DELAYS_MS.length) throw err;
      emitApiStatus('waking');
      await sleep(WAKE_RETRY_DELAYS_MS[attempt]);
    }
  }
}

function getToken() {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('omega.token');
}

function getAdminToken() {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('omega.adminToken');
}

function getPartnerToken() {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('omega.partnerToken');
}

async function request(path, { method = 'GET', body, auth = false, partnerAuth = false, headers = {} } = {}) {
  const finalHeaders = { 'Content-Type': 'application/json', ...headers };
  if (auth) {
    const token = getToken();
    if (token) finalHeaders.Authorization = `Bearer ${token}`;
    const adminToken = getAdminToken();
    if (adminToken) finalHeaders['X-Admin-Session'] = adminToken;
  }
  if (partnerAuth) {
    const token = getPartnerToken();
    if (token) finalHeaders.Authorization = `Bearer ${token}`;
  }
  // Free hosting (Render Free) sleeps after ~15 min idle and needs ~1 min to
  // wake up. We surface that to the user (ApiStatusBanner) and retry safe
  // (GET) requests instead of failing on the first network error.
  const slowTimer = setTimeout(() => emitApiStatus('waking'), SLOW_REQUEST_MS);
  let res;
  try {
    res = await fetchWithWakeRetry(`${API_URL}${path}`, {
      method,
      headers: finalHeaders,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      credentials: 'omit',
    });
  } catch (networkErr) {
    clearTimeout(slowTimer);
    emitApiStatus('down');
    // This is the case that shows up as "Failed to fetch" — usually CORS,
    // wrong NEXT_PUBLIC_API_URL, or the backend being offline.
    const hint =
      API_URL.includes('localhost') && typeof window !== 'undefined' && window.location.host && !window.location.host.includes('localhost')
        ? ` (NEXT_PUBLIC_API_URL is set to ${API_URL} but you are on ${window.location.origin} — set NEXT_PUBLIC_API_URL to the backend URL)`
        : '';
    const err = new Error(`Le serveur est momentanément injoignable. Réessayez dans un instant. (${API_URL}${path}${hint})`);
    err.cause = networkErr;
    err.network = true;
    throw err;
  }
  clearTimeout(slowTimer);
  emitApiStatus('ok');
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data?.code;
    if (typeof window !== 'undefined' && String(data?.code || '').startsWith('ADMIN_SESSION_')) {
      window.localStorage.removeItem('omega.adminToken');
      window.localStorage.removeItem('omega.adminTokenExpiresAt');
      window.dispatchEvent(new Event('omega:admin-session-expired'));
    }
    throw err;
  }
  return data;
}

export const api = {
  // Auth
  signup: (payload) => request('/api/auth/signup', { method: 'POST', body: payload }),
  login:  (payload) => request('/api/auth/login',  { method: 'POST', body: payload }),
  me:     () => request('/api/auth/me', { auth: true }),
  startAdminSession: (password) =>
    request('/api/auth/admin-session', { method: 'POST', body: { password }, auth: true }),
  adminRegister: (payload) => request('/api/auth/admin/register', { method: 'POST', body: payload }),
  updateProfile: (payload) => request('/api/auth/me', { method: 'PATCH', body: payload, auth: true }),
  changePassword: (payload) =>
    request('/api/auth/change-password', { method: 'POST', body: payload, auth: true }),
  forgotPassword: (email) => request('/api/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (payload) => request('/api/auth/reset-password', { method: 'POST', body: payload }),
  googleLogin: (credential) => request('/api/auth/google', { method: 'POST', body: { credential } }),

  // Guides
  guides: (params = {}) => request(`/api/guides${qs(params)}`),
  guide:  (slug) => request(`/api/guides/${slug}`),

  // Posts
  posts: (params = {}) => request(`/api/posts${qs(params)}`, { auth: true }),
  createPost: (payload) => request('/api/posts', { method: 'POST', body: payload, auth: true }),
  updatePost: (id, payload) => request(`/api/posts/${id}`, { method: 'PATCH', body: payload, auth: true }),
  deletePost: (id) => request(`/api/posts/${id}`, { method: 'DELETE', auth: true }),
  likePost:   (id) => request(`/api/posts/${id}/like`, { method: 'POST', auth: true }),
  repostPost: (id, commentary) =>
    request(`/api/posts/${id}/repost`, { method: 'POST', body: { commentary }, auth: true }),

  // Comments
  comments:        (postId) => request(`/api/posts/${postId}/comments`),
  createComment:   (postId, payload) => request(`/api/posts/${postId}/comments`, { method: 'POST', body: payload, auth: true }),
  deleteComment:   (id) => request(`/api/comments/${id}`, { method: 'DELETE', auth: true }),

  // Public user profiles + follow
  publicUser:   (id) => request(`/api/users/${id}`, { auth: true }),
  userPosts:    (id) => request(`/api/users/${id}/posts`, { auth: true }),
  userFollowers:(id) => request(`/api/users/${id}/followers`),
  userFollowing:(id) => request(`/api/users/${id}/following`),
  toggleFollow: (id) => request(`/api/follow/${id}`, { method: 'POST', auth: true }),
  searchUsers:  (q, limit = 8) => request(`/api/users${qs({ q, limit })}`),

  // Conversations / chat
  conversations:       () => request('/api/conversations', { auth: true }),
  startConversation:   (userId) => request('/api/conversations', { method: 'POST', body: { userId }, auth: true }),
  deleteConversation:  (id) => request(`/api/conversations/${id}`, { method: 'DELETE', auth: true }),
  conversationMessages:(id) => request(`/api/conversations/${id}/messages`, { auth: true }),
  sendChatMessage:     (id, body) => request(`/api/conversations/${id}/messages`, { method: 'POST', body: { body }, auth: true }),
  editChatMessage:     (id, msgId, body) => request(`/api/conversations/${id}/messages/${msgId}`, { method: 'PATCH',  body: { body }, auth: true }),
  deleteChatMessage:   (id, msgId)       => request(`/api/conversations/${id}/messages/${msgId}`, { method: 'DELETE', auth: true }),

  // Properties
  properties: (params = {}) => request(`/api/properties${qs(params)}`),
  property:   (id) => request(`/api/properties/${id}`),
  createProperty: (payload) => request('/api/properties', { method: 'POST', body: payload, auth: true }),
  updateProperty: (id, payload) =>
    request(`/api/properties/${id}`, { method: 'PUT', body: payload, auth: true }),
  deleteProperty: (id) =>
    request(`/api/properties/${id}`, { method: 'DELETE', auth: true }),

  // Favorites
  favorites: () => request('/api/favorites', { auth: true }),
  toggleFavorite: (id) =>
    request(`/api/favorites/${id}`, { method: 'POST', auth: true }),

  // Notifications
  notifications:     () => request('/api/notifications', { auth: true }),
  markNotificationRead: (id) => request(`/api/notifications/${id}/read`, { method: 'POST', auth: true }),
  markAllNotificationsRead: () => request('/api/notifications/read-all', { method: 'POST', auth: true }),

  // Leads — public capture + admin management (unified Lead model)
  // auth: true attaches the JWT when logged in, so the lead is linked to the account (/my-chats)
  createLead: (payload) => request('/api/leads', { method: 'POST', body: payload, auth: true }),
  myLeadChats: () => request('/api/leads/my-chats', { auth: true }),
  // The chat token goes in a header, never in the URL (logs, history, Referer).
  leadChat: (id, token) => request(`/api/leads/${id}/chat`, { headers: { 'X-Chat-Token': token } }),
  sendLeadChatMessage: (id, payload) => request(`/api/leads/${id}/chat`, { method: 'POST', body: payload }),
  // params: { type: 'property'|'service'|'general', status, q, from, to }
  leads:       (params = {}) => request(`/api/admin/leads${qs(params)}`, { auth: true }),
  adminLeads:  (params = {}) => request(`/api/admin/leads${qs(params)}`, { auth: true }),
  updateLead:  (id, payload) => request(`/api/admin/leads/${id}`, { method: 'PATCH',  body: payload, auth: true }),
  deleteLead:  (id)          => request(`/api/admin/leads/${id}`, { method: 'DELETE', auth: true }),

  // Visit requests
  createVisitRequest: (payload) =>
    request('/api/visits', { method: 'POST', body: payload, auth: true }),
  visitRequests: () => request('/api/visits', { auth: true }),
  updateVisitRequest: (id, payload) =>
    request(`/api/visits/${id}`, { method: 'PATCH', body: payload, auth: true }),

  // Messages
  createMessage: (payload) =>
    request('/api/messages', { method: 'POST', body: payload, auth: true }),
  messages: () => request('/api/messages', { auth: true }),
  updateMessage: (id, payload) =>
    request(`/api/messages/${id}`, { method: 'PATCH', body: payload, auth: true }),

  // Services directory (annuaire)
  services: (params = {}) => request(`/api/services${qs(params)}`),
  service: (id) => request(`/api/services/${id}`),
  createService: (payload) => request('/api/services', { method: 'POST', body: payload, auth: true }),
  updateService: (id, payload) =>
    request(`/api/services/${id}`, { method: 'PUT', body: payload, auth: true }),
  deleteService: (id) =>
    request(`/api/services/${id}`, { method: 'DELETE', auth: true }),

  // Partner portal
  partnerLogin: (payload) => request('/api/partners/login', { method: 'POST', body: payload }),
  partnerMe: () => request('/api/partners/me', { partnerAuth: true }),
  partnerUpdateProfile: (payload) => request('/api/partners/me', { method: 'PATCH', body: payload, partnerAuth: true }),
  partnerCreateService: (payload) => request('/api/partners/services', { method: 'POST', body: payload, partnerAuth: true }),
  partnerUpdateService: (id, payload) => request(`/api/partners/services/${id}`, { method: 'PATCH', body: payload, partnerAuth: true }),
  partnerDeleteService: (id) => request(`/api/partners/services/${id}`, { method: 'DELETE', partnerAuth: true }),
  partnerLeads: () => request('/api/partners/leads', { partnerAuth: true }),
  partnerUpdateLead: (id, payload) => request(`/api/partners/leads/${id}`, { method: 'PATCH', body: payload, partnerAuth: true }),
  partnerLeadChat: (id) => request(`/api/partners/leads/${id}/chat`, { partnerAuth: true }),
  partnerSendLeadChatMessage: (id, body) => request(`/api/partners/leads/${id}/chat`, { method: 'POST', body: { body }, partnerAuth: true }),
  partnerBilling: () => request('/api/partners/billing', { partnerAuth: true }),
  partnerAnalytics: () => request('/api/partners/analytics', { partnerAuth: true }),
  partnerContacts: () => request('/api/partners/contacts', { partnerAuth: true }),

  // Admin
  adminStats: () => request('/api/admin/stats', { auth: true }),
  adminUsers: () => request('/api/admin/users', { auth: true }),
  adminCreateUser: (payload) => request('/api/admin/users', { method: 'POST', body: payload, auth: true }),
  adminUpdateUser: (id, payload) => request(`/api/admin/users/${id}`, { method: 'PATCH', body: payload, auth: true }),
  adminDeleteUser: (id) => request(`/api/admin/users/${id}`, { method: 'DELETE', auth: true }),
  adminPartners: () => request('/api/partners/admin', { auth: true }),
  adminCreatePartner: (payload) => request('/api/partners/admin', { method: 'POST', body: payload, auth: true }),
  adminUpdatePartner: (id, payload) => request(`/api/partners/admin/${id}`, { method: 'PATCH', body: payload, auth: true }),
  adminDeletePartner: (id) => request(`/api/partners/admin/${id}`, { method: 'DELETE', auth: true }),

  // Intelligence onboarding + matching
  onboardingMe: () => request('/api/onboarding/me', { auth: true }),
  saveOnboarding: (payload) => request('/api/onboarding/me', { method: 'PATCH', body: payload, auth: true }),
  completeOnboarding: (payload) => request('/api/onboarding/complete', { method: 'POST', body: payload, auth: true }),
  matchingMe: () => request('/api/matching/me', { auth: true }),
  personalizedFeed: () => request('/api/matching/personalized-feed', { auth: true }),
  trackPropertyView: (propertyId) => request('/api/matching/events/property-view', { method: 'POST', body: { propertyId }, auth: true }),
  trackServiceClick: (serviceId, source) => request('/api/matching/events/service-click', { method: 'POST', body: { serviceId, source }, auth: true }),
  adminIntelligence: () => request('/api/onboarding/admin/intelligence', { auth: true }),
  adminOverrideUserScore: (id, payload) => request(`/api/onboarding/admin/users/${id}/score`, { method: 'PATCH', body: payload, auth: true }),

  // Community extras
  events: (params = {}) => request(`/api/events${qs(params)}`),
  createEvent: (payload) => request('/api/events', { method: 'POST', body: payload, auth: true }),
  joinEvent: (id) => request(`/api/events/${id}/join`, { method: 'POST', auth: true }),
  deleteEvent: (id) => request(`/api/events/${id}`, { method: 'DELETE', auth: true }),

  bonsPlans: (params = {}) => request(`/api/bons-plans${qs(params)}`),
  createBonPlan: (payload) => request('/api/bons-plans', { method: 'POST', body: payload, auth: true }),
  likeBonPlan: (id) => request(`/api/bons-plans/${id}/like`, { method: 'POST', auth: true }),
  deleteBonPlan: (id) => request(`/api/bons-plans/${id}`, { method: 'DELETE', auth: true }),

  carRentals: (params = {}) => request(`/api/car-rentals${qs(params)}`),
  carRental:  (id) => request(`/api/car-rentals/${id}`),
  createCarRental: (payload) => request('/api/car-rentals', { method: 'POST', body: payload, auth: true }),
  deleteCarRental: (id) => request(`/api/car-rentals/${id}`, { method: 'DELETE', auth: true }),

  // Admin moderation of community extras
  adminEvents:        () => request('/api/events/admin/all', { auth: true }),
  adminDeleteEvent:   (id) => request(`/api/events/admin/${id}`, { method: 'DELETE', auth: true }),
  adminBonsPlans:     () => request('/api/bons-plans/admin/all', { auth: true }),
  adminDeleteBonPlan: (id) => request(`/api/bons-plans/admin/${id}`, { method: 'DELETE', auth: true }),
  adminCarRentals:    () => request('/api/car-rentals/admin/all', { auth: true }),
  adminDeleteCarRental: (id) => request(`/api/car-rentals/admin/${id}`, { method: 'DELETE', auth: true }),
};

function qs(params) {
  const entries = Object.entries(params).filter(
    ([, v]) => v !== undefined && v !== null && v !== ''
  );
  if (!entries.length) return '';
  return '?' + new URLSearchParams(Object.fromEntries(entries)).toString();
}
