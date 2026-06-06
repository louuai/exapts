'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

/**
 * Renders Google Identity Services (GIS) "Sign in with Google" button.
 * Requires NEXT_PUBLIC_GOOGLE_CLIENT_ID to be set; otherwise renders nothing
 * (gracefully degrades).
 *
 * On successful Google sign-in we hand the credential to /api/auth/google,
 * receive an OMEGA JWT, store it via the auth context, and call onSuccess.
 */
export default function GoogleSignInButton({ onSuccess, onError, theme = 'outline' }) {
  const { setSession } = useAuth();
  const wrapRef = useRef(null);
  const [error, setError] = useState(null);
  const clientId = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID : null;

  useEffect(() => {
    if (!clientId || typeof window === 'undefined') return;

    function initGis() {
      const g = window.google?.accounts?.id;
      if (!g || !wrapRef.current) return;
      g.initialize({
        client_id: clientId,
        callback: handleCredential,
        ux_mode: 'popup',
        auto_select: false,
      });
      g.renderButton(wrapRef.current, {
        theme,
        size: 'large',
        type: 'standard',
        shape: 'pill',
        text: 'signin_with',
        logo_alignment: 'center',
        width: 320,
      });
    }

    // Inject the GIS script once
    if (window.google?.accounts?.id) {
      initGis();
    } else {
      const existing = document.getElementById('gis-script');
      if (existing) {
        existing.addEventListener('load', initGis, { once: true });
      } else {
        const s = document.createElement('script');
        s.src = 'https://accounts.google.com/gsi/client';
        s.async = true;
        s.defer = true;
        s.id = 'gis-script';
        s.addEventListener('load', initGis, { once: true });
        document.head.appendChild(s);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  async function handleCredential(resp) {
    try {
      const { token, user } = await api.googleLogin(resp.credential);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('omega.token', token);
        window.localStorage.setItem('omega.user', JSON.stringify(user));
        // Trigger auth context refresh
        window.dispatchEvent(new Event('omega:auth-updated'));
      }
      setSession?.(user, token);
      onSuccess?.(user);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  if (!clientId) {
    return (
      <p className="text-xs text-ink-400 text-center">
        Sign in with Google indisponible — <code>NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> non configuré.
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={wrapRef} className="g-id-button" />
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
}
