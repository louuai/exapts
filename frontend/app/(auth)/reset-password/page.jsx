'use client';
import { Suspense, useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, CheckCircle2, Lock } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import Button from '@/components/ui/Button';

// useSearchParams must be wrapped in <Suspense> for static prerendering to work
// in Next.js 14+. Without this, `next build` errors with PRERENDER_ERROR.
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="text-ink-500 text-sm">Chargement…</div>}>
      <ResetPasswordInner />
    </Suspense>
  );
}

function ResetPasswordInner() {
  const router = useRouter();
  const search = useSearchParams();
  const { setSession } = useAuth();
  const token = search.get('token') || '';
  const email = search.get('email') || '';
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token || !email) setError('Lien invalide ou incomplet.');
  }, [token, email]);

  async function onSubmit(e) {
    e.preventDefault();
    if (pwd !== pwd2) return setError('Les mots de passe ne correspondent pas.');
    if (pwd.length < 8) return setError('8 caractères minimum.');
    setLoading(true);
    setError(null);
    try {
      const data = await api.resetPassword({ email, token, newPassword: pwd });
      // Auto-login with the returned token
      if (data?.token && data?.user) setSession?.(data.user, data.token);
      setDone(true);
      setTimeout(() => router.push('/dashboard'), 1500);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="animate-fadeIn">
      <Link href="/login" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-600 hover:text-ink-900 mb-4">
        <ArrowLeft className="h-4 w-4" /> Connexion
      </Link>
      <h1 className="font-display font-extrabold text-3xl text-ink-900">Nouveau mot de passe</h1>
      <p className="text-ink-600 mt-2">Choisissez un mot de passe robuste (8 caractères minimum).</p>

      {done ? (
        <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-800 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 mt-0.5" />
          <div>
            <p className="font-bold">Mot de passe mis à jour</p>
            <p className="text-sm mt-1 text-emerald-700">Redirection vers votre tableau de bord…</p>
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-8 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 mt-0.5" />
              {error}
            </div>
          )}
          <div>
            <label className="block text-sm font-semibold text-ink-800 mb-1.5">Nouveau mot de passe</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
              <input
                type="password"
                required
                minLength={8}
                value={pwd}
                onChange={(e) => setPwd(e.target.value)}
                className="w-full h-12 pl-10 pr-3 rounded-xl border border-ink-200 bg-white text-sm focus:border-brand-400 focus:ring-4 focus:ring-brand-100 focus:outline-none transition"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold text-ink-800 mb-1.5">Confirmation</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
              <input
                type="password"
                required
                minLength={8}
                value={pwd2}
                onChange={(e) => setPwd2(e.target.value)}
                className="w-full h-12 pl-10 pr-3 rounded-xl border border-ink-200 bg-white text-sm focus:border-brand-400 focus:ring-4 focus:ring-brand-100 focus:outline-none transition"
              />
            </div>
          </div>
          <Button type="submit" loading={loading} disabled={!token || !email} className="w-full h-12 mt-2">
            {loading ? 'Mise à jour…' : 'Mettre à jour le mot de passe'}
          </Button>
        </form>
      )}
    </div>
  );
}
