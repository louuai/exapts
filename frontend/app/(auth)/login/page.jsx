'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import Button from '@/components/ui/Button';
import GoogleSignInButton from '@/components/feature/GoogleSignInButton';
import { AlertCircle, Mail, Lock } from 'lucide-react';

export default function LoginPage() {
  const { login } = useAuth();
  const { t } = useI18n();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await login(email, password);
      await routeAfterAuth();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function routeAfterAuth() {
    const onboarding = await api.onboardingMe().catch(() => null);
    router.push(onboarding?.incomplete ? '/onboarding' : '/dashboard');
  }

  return (
    <div className="animate-fadeIn">
      <h1 className="font-display font-extrabold text-3xl text-ink-900">
        {t('auth.login.title')}
      </h1>
      <p className="text-ink-600 mt-2">{t('auth.login.subtitle')}</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 mt-0.5" />
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-semibold text-ink-800 mb-1.5">
            {t('auth.login.email')}
          </label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vous@exemple.com"
              className="w-full h-12 pl-10 pr-3 rounded-xl border border-ink-200 bg-white text-sm focus:border-brand-400 focus:ring-4 focus:ring-brand-100 focus:outline-none transition"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-sm font-semibold text-ink-800">
              {t('auth.login.password')}
            </label>
            <Link href="/forgot-password" className="text-xs font-semibold text-brand-700 hover:text-brand-800">
              Mot de passe oublié ?
            </Link>
          </div>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-12 pl-10 pr-3 rounded-xl border border-ink-200 bg-white text-sm focus:border-brand-400 focus:ring-4 focus:ring-brand-100 focus:outline-none transition"
            />
          </div>
        </div>

        <Button type="submit" loading={loading} className="w-full h-12 mt-2">
          {loading ? t('auth.login.submitting') : t('auth.login.submit')}
        </Button>
      </form>

      {/* Divider + Google sign-in */}
      <div className="mt-6 flex items-center gap-3">
        <div className="flex-1 h-px bg-ink-100" />
        <span className="text-xs uppercase tracking-wider text-ink-400 font-semibold">ou</span>
        <div className="flex-1 h-px bg-ink-100" />
      </div>

      <div className="mt-5 flex justify-center">
        <GoogleSignInButton onSuccess={routeAfterAuth} onError={(e) => setError(e.message)} />
      </div>

      <p className="mt-8 text-center text-sm text-ink-600">
        {t('auth.login.noAccount')}{' '}
        <Link href="/signup" className="font-semibold text-brand-700 hover:text-brand-800">
          {t('auth.login.signupLink')}
        </Link>
      </p>
    </div>
  );
}
