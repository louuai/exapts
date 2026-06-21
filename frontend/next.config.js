/** @type {import('next').NextConfig} */

const API_ORIGIN = (() => {
  try { return new URL(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').origin; }
  catch { return 'http://localhost:4000'; }
})();

// Connect-src must list every host the frontend's XHR/fetch can call. Includes:
//  - own origin
//  - backend API (Render / localhost)
//  - Google Identity Services (sign-in)
//  - Vercel preview deployment domains
const CONNECT_SRC = [
  "'self'",
  API_ORIGIN,
  'https://accounts.google.com',
  'https://www.googleapis.com',
  'https://oauth2.googleapis.com',
  'wss:',  // Socket.io
  'ws:',
].join(' ');

const SCRIPT_SRC = [
  "'self'",
  "'unsafe-inline'",   // Next.js inlines small runtime scripts (hydration)
  "'unsafe-eval'",     // Next.js dev needs this; safe to keep in prod for now
  'https://accounts.google.com',
  'https://apis.google.com',
].join(' ');

const STYLE_SRC = [
  "'self'",
  "'unsafe-inline'",  // Tailwind utility classes ship inline
  'https://accounts.google.com',
].join(' ');

const IMG_SRC = [
  "'self'",
  'data:',
  'blob:',
  'https://images.unsplash.com',
  'https://api.dicebear.com',
  'https://res.cloudinary.com',
  'https://lh3.googleusercontent.com',
  'https://www.gstatic.com',
].join(' ');

const FRAME_SRC = [
  "'self'",
  'https://accounts.google.com',
].join(' ');

const CSP = [
  `default-src 'self'`,
  `script-src ${SCRIPT_SRC}`,
  `style-src ${STYLE_SRC}`,
  `img-src ${IMG_SRC}`,
  `font-src 'self' data:`,
  `connect-src ${CONNECT_SRC}`,
  `frame-src ${FRAME_SRC}`,
  `frame-ancestors 'none'`,
  `base-uri 'self'`,
  `form-action 'self'`,
  `object-src 'none'`,
  `upgrade-insecure-requests`,
].join('; ');

const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy',      value: CSP },
  { key: 'X-Frame-Options',              value: 'DENY' },
  { key: 'X-Content-Type-Options',       value: 'nosniff' },
  { key: 'Referrer-Policy',              value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy',           value: 'camera=(), microphone=(), geolocation=(self), interest-cohort=()' },
  { key: 'Strict-Transport-Security',    value: 'max-age=31536000; includeSubDomains; preload' },
  { key: 'X-DNS-Prefetch-Control',       value: 'off' },
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'api.dicebear.com' },
      { protocol: 'https', hostname: 'res.cloudinary.com' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
    ],
  },
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000',
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '',
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: SECURITY_HEADERS,
      },
    ];
  },
};

module.exports = nextConfig;
