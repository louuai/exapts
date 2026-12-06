'use client';
import { useEffect, useState } from 'react';

/**
 * Shows a clear message while the free-tier backend wakes up (~1 minute after
 * ~15 minutes of inactivity on Render Free) or when it is unreachable.
 * Driven by 'omega:api-status' events emitted by lib/api.js.
 */
export default function ApiStatusBanner() {
  const [status, setStatus] = useState('ok');

  useEffect(() => {
    let hideTimer;
    function onStatus(e) {
      const next = e.detail?.status || 'ok';
      clearTimeout(hideTimer);
      if (next === 'ok') {
        // brief delay avoids flicker between consecutive requests
        hideTimer = setTimeout(() => setStatus('ok'), 400);
      } else {
        setStatus(next);
      }
    }
    window.addEventListener('omega:api-status', onStatus);
    return () => {
      clearTimeout(hideTimer);
      window.removeEventListener('omega:api-status', onStatus);
    };
  }, []);

  if (status === 'ok') return null;

  const waking = status === 'waking';
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-x-0 top-0 z-[100] px-4 py-2 text-center text-sm font-semibold text-white shadow-lg ${
        waking ? 'bg-brand-700' : 'bg-rose-600'
      }`}
    >
      {waking ? (
        <span className="inline-flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-white" aria-hidden="true" />
          Le serveur LesExpats se réveille — cela peut prendre jusqu&apos;à une minute. Merci de patienter…
        </span>
      ) : (
        <span>Le serveur est momentanément injoignable. Réessayez dans un instant.</span>
      )}
    </div>
  );
}
