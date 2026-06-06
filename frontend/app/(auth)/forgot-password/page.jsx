'use client';
import { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { api } from '@/lib/api';
import Button from '@/components/ui/Button';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await api.forgotPassword(email);
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="animate-fadeIn">
      <Link href="/login" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-600 hover:text-ink-900 mb-4">
        <ArrowLeft className="h-4 w-4" /> Retour à la connexion
      </Link>
      <h1 className="font-display font-extrabold text-3xl text-ink-900">Mot de passe oublié ?</h1>
      <p className="text-ink-600 mt-2">Entrez votre email, on vous envoie un lien de réinitialisation.</p>

      {sent ? (
        <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-800">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 mt-0.5" />
            <div>
              <p className="font-bold">Si un compte existe pour <strong>{email}</strong>, un email contenant le lien vient d&apos;être envoyé.</p>
              <p className="text-sm mt-1.5 text-emerald-700">Le lien expire dans 1 heure. Pensez à vérifier votre dossier spam.</p>
            </div>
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
            <label className="block text-sm font-semibold text-ink-800 mb-1.5">Email</label>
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
          <Button type="submit" loading={loading} className="w-full h-12 mt-2">
            {loading ? 'Envoi…' : 'Envoyer le lien de réinitialisation'}
          </Button>
        </form>
      )}
    </div>
  );
}
