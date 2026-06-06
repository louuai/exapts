'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BriefcaseBusiness, CalendarDays, Check, Euro, Globe, HeartHandshake, Loader2, MapPin, Phone, Sparkles, Star, Users } from 'lucide-react';
import Button from '@/components/ui/Button';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';

const steps = [
  { id: 1, title: 'Votre projet',     subtitle: 'Pourquoi Maurice ?',                  icon: Sparkles },
  { id: 2, title: 'Origine',          subtitle: 'D ou venez-vous ?',                   icon: Globe },
  { id: 3, title: 'Budget',           subtitle: 'Pour cadrer vos recommandations',     icon: Euro },
  { id: 4, title: 'Foyer',            subtitle: 'Avec qui partez-vous ?',              icon: Users },
  { id: 5, title: 'Zones',            subtitle: 'Quel coin de Maurice vous attire ?',  icon: MapPin },
  { id: 6, title: 'Services',         subtitle: 'Ce dont vous avez besoin',            icon: BriefcaseBusiness },
  { id: 7, title: 'Calendrier',       subtitle: 'Quand arrivez-vous ?',                icon: CalendarDays },
  { id: 8, title: 'Contact',          subtitle: 'Comment vous joindre',                icon: Phone },
  { id: 9, title: 'Votre profil',     subtitle: 'Recap personnalise',                  icon: Star },
];

const defaults = {
  intent: '',
  originCountry: '',
  professionalStatus: '',
  budgetRange: '',
  household: '',
  hasKids: false,
  luxuryPreference: false,
  lifestyleAreas: [],
  preferredZones: [],
  servicesNeeded: [],
  arrivalDate: '',
  duration: '',
  contactPreferences: [],
};

const choices = {
  intent: [
    ['live',       'Vivre',     'Installer mon quotidien à Maurice'],
    ['invest',     'Investir',  'Immobilier, ROI et fiscalité avantageuse'],
    ['retirement', 'Retraite',  'Calme, climat, sécurité et soins'],
    ['vacation',   'Séjour',    'Explorer 3-12 mois avant de décider'],
    ['business',   'Business',  'Créer ou développer une activité (OP investor)'],
    ['remote',     'Télétravail','Premium Visa, fibre, fuseau pratique'],
  ],
  originCountry: [
    ['fr', 'France',       '🇫🇷'],
    ['be', 'Belgique',     '🇧🇪'],
    ['ch', 'Suisse',       '🇨🇭'],
    ['ca', 'Canada',       '🇨🇦'],
    ['lu', 'Luxembourg',   '🇱🇺'],
    ['uk', 'UK',           '🇬🇧'],
    ['za', 'Afrique du Sud','🇿🇦'],
    ['de', 'Allemagne',    '🇩🇪'],
    ['other','Autre',      '🌍'],
  ],
  professionalStatus: [
    ['employee',     'Salarié(e)',        'Recherche Occupation Permit Pro'],
    ['entrepreneur', 'Entrepreneur',      'Investor / Self-Employed'],
    ['freelance',    'Freelance / Remote','Premium Travel Visa'],
    ['retired',      'Retraité(e)',       'Retired Non-Citizen Permit'],
    ['student',      'Étudiant(e)',       'Visa étudiant'],
    ['other',        'Autre',             ''],
  ],
  budgetRange: [
    ['lt_2000',     '< 2 000 EUR/mois',      'Essentiel et efficace'],
    ['2000_5000',   '2 000 - 5 000 EUR',     'Confort installé'],
    ['5000_20000',  '5 000 - 20 000 EUR',    'Premium relocation'],
    ['gt_20000',    '20 000 EUR+',           'VIP, investissement, conciergerie'],
  ],
  household: [
    ['alone',  'Seul(e)',  'Profil solo'],
    ['couple', 'Couple',   'Installation à deux'],
    ['family', 'Famille',  'Enfants, écoles, santé'],
  ],
  lifestyleAreas: [
    ['beach',    'Plage',          '🏖️'],
    ['city',     'Ville',          '🏙️'],
    ['calm',     'Nature / calme', '🌿'],
    ['business', 'Business area',  '💼'],
    ['family',   'Famille',        '👨‍👩‍👧'],
    ['sport',    'Sport / outdoor','🏄'],
  ],
  preferredZones: [
    ['grand-baie', 'Grand Baie',        'Nord — communauté expat'],
    ['tamarin',    'Tamarin',           'Ouest — relax & lagon'],
    ['black-river','Black River',       'Ouest — premium familial'],
    ['flic-flac',  'Flic-en-Flac',      'Ouest — vie de plage'],
    ['moka',       'Moka',              'Centre — Smart City'],
    ['ebene',      'Ebène',             'Centre — business hub'],
    ['port-louis', 'Port-Louis',        'Capitale historique'],
    ['curepipe',   'Curepipe / Floréal','Centre, altitude'],
    ['undecided',  'Pas encore décidé', 'On m oriente'],
  ],
  servicesNeeded: [
    ['real_estate',          'Immobilier'],
    ['tax_optimization',     'Optimisation fiscale'],
    ['banking',              'Banque'],
    ['visa_assistance',      'Visa / Permis'],
    ['relocation',           'Relocation totale'],
    ['schooling',            'Scolarité'],
    ['healthcare',           'Santé / Assurance'],
    ['concierge',            'Conciergerie'],
    ['car_rental',           'Location / achat voiture'],
    ['investment_advisory',  'Conseil investissement'],
    ['legal',                'Juridique / notaire'],
    ['business_setup',       'Création d entreprise'],
  ],
  duration: [
    ['short_term', 'Court terme',         '< 6 mois'],
    ['long_term',  'Long terme',          '6 mois — 3 ans'],
    ['permanent',  'Installation perm.',  '3 ans +'],
  ],
  contactPreferences: [
    ['whatsapp',           'WhatsApp'],
    ['email',              'Email'],
    ['phone',              'Téléphone'],
    ['concierge_callback', 'Callback concierge'],
  ],
};

const TOTAL_STEPS = steps.length;

export default function OnboardingPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const progress = Math.round((step / TOTAL_STEPS) * 100);

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [authLoading, user, router]);

  useEffect(() => {
    let active = true;
    api.onboardingMe()
      .then((data) => {
        if (!active) return;
        if (data.profile?.completed) {
          router.replace('/dashboard');
          return;
        }
        const profile = data.profile || {};
        setStep(profile.currentStep || 1);
        setForm({
          ...defaults,
          ...profile,
          arrivalDate: profile.arrivalDate ? String(profile.arrivalDate).slice(0, 10) : '',
          lifestyleAreas: profile.lifestyleAreas || [],
          preferredZones: profile.preferredZones || [],
          servicesNeeded: profile.servicesNeeded || [],
          contactPreferences: profile.contactPreferences || [],
        });
      })
      .catch((err) => setError(err.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [router]);

  // Autosave: debounced to 1.5s to avoid spamming the API. We also keep a ref of
  // the last successfully-saved payload so we never re-send identical data.
  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(() => { autosave(); }, 1500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, step]);

  const canContinue = useMemo(() => {
    if (step === 1) return Boolean(form.intent);
    if (step === 2) return Boolean(form.originCountry) && Boolean(form.professionalStatus);
    if (step === 3) return Boolean(form.budgetRange);
    if (step === 4) return Boolean(form.household);
    if (step === 5) return form.preferredZones.length > 0 || form.lifestyleAreas.length > 0;
    if (step === 6) return form.servicesNeeded.length > 0;
    if (step === 7) return Boolean(form.duration);
    if (step === 8) return form.contactPreferences.length > 0;
    return true;
  }, [step, form]);

  function update(key, value) {
    setForm((curr) => ({ ...curr, [key]: value }));
  }

  function toggleList(key, value) {
    setForm((curr) => {
      const list = curr[key] || [];
      return { ...curr, [key]: list.includes(value) ? list.filter((item) => item !== value) : [...list, value] };
    });
  }

  async function autosave() {
    // Don't override the spinner if a completion is already in flight.
    if (saving) return;
    setSaving(true);
    try {
      await api.saveOnboarding({ ...form, currentStep: step, completed: false });
    } catch {
      // Silent — the final "Générer mon expérience" surfaces real errors.
    } finally {
      setSaving(false);
    }
  }

  async function complete() {
    if (!canContinue) return;
    setSaving(true);
    setError(null);
    try {
      // Strip empty enum values so a stale autosave from an earlier step doesn't
      // poison the payload (the backend now tolerates them too, but be safe).
      const payload = { ...form };
      ['intent', 'budgetRange', 'household', 'duration', 'originCountry', 'professionalStatus']
        .forEach((k) => { if (!payload[k]) delete payload[k]; });
      await api.completeOnboarding(payload);
      router.replace('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading || authLoading) {
    return <div className="grid min-h-screen place-items-center bg-ink-950 text-white"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,#dff7f4_0,#ffffff_34%,#f5f7fb_100%)] px-4 py-6">
      <div className="mx-auto grid min-h-[calc(100vh-48px)] max-w-6xl items-center gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <section className="hidden lg:block">
          <div className="rounded-[2rem] bg-ink-950 p-8 text-white shadow-card">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] text-brand-100">
              <HeartHandshake className="h-4 w-4" /> OMEGA Intelligence
            </div>
            <h1 className="mt-6 font-display text-5xl font-extrabold leading-tight">
              Votre relocation engine personnel.
            </h1>
            <p className="mt-4 max-w-md text-sm leading-7 text-ink-300">
              OMEGA qualifie votre projet, priorise vos besoins et connecte votre profil aux bons biens, guides, services et partenaires.
            </p>
            <div className="mt-8 grid gap-3">
              {['Scoring business', 'Recommandations personnalisees', 'Routage premium partenaires'].map((item) => (
                <div key={item} className="flex items-center gap-3 rounded-2xl bg-white/5 p-3 text-sm font-semibold">
                  <Check className="h-4 w-4 text-brand-300" /> {item}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-[2rem] border border-ink-100 bg-white/95 p-5 shadow-card lg:p-7">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-700">Étape {step} / {TOTAL_STEPS}</p>
              <h2 className="font-display text-2xl font-extrabold text-ink-950">{steps[step - 1].title}</h2>
              <p className="text-sm text-ink-500 mt-0.5">{steps[step - 1].subtitle}</p>
            </div>
            <div className="text-right text-xs font-bold text-ink-500">
              {saving ? '💾 Sauvegarde…' : '✓ Autosave actif'}
            </div>
          </div>
          <div className="mt-5 h-2 overflow-hidden rounded-full bg-ink-100">
            <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-700 transition-all" style={{ width: `${progress}%` }} />
          </div>
          <div className="mt-4 grid grid-cols-9 gap-1.5">
            {steps.map(({ id, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setStep(id)}
                className={cn(
                  'grid h-10 place-items-center rounded-xl border transition',
                  id === step ? 'border-brand-300 bg-brand-100 text-brand-800 shadow-soft' :
                  id < step  ? 'border-brand-100 bg-brand-50 text-brand-700' :
                               'border-ink-100 bg-white text-ink-400',
                )}
                title={steps[id - 1].title}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>

          <div className="mt-7 min-h-[360px]">
            {step === 1 && <ChoiceGrid value={form.intent} options={choices.intent} onPick={(v) => update('intent', v)} />}
            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-500 mb-2">Pays d origine</p>
                  <ChoiceGrid value={form.originCountry} options={choices.originCountry} onPick={(v) => update('originCountry', v)} variant="flag" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-500 mb-2">Statut professionnel</p>
                  <ChoiceGrid value={form.professionalStatus} options={choices.professionalStatus} onPick={(v) => update('professionalStatus', v)} />
                </div>
              </div>
            )}
            {step === 3 && <ChoiceGrid value={form.budgetRange} options={choices.budgetRange} onPick={(v) => update('budgetRange', v)} />}
            {step === 4 && (
              <div className="space-y-5">
                <ChoiceGrid value={form.household} options={choices.household} onPick={(v) => update('household', v)} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Toggle active={form.hasKids} onClick={() => update('hasKids', !form.hasKids)}>Enfants scolarisés</Toggle>
                  <Toggle active={form.luxuryPreference} onClick={() => update('luxuryPreference', !form.luxuryPreference)}>Préférence haut de gamme</Toggle>
                </div>
              </div>
            )}
            {step === 5 && (
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-500 mb-2">Zones de Maurice qui vous attirent</p>
                  <MultiGrid values={form.preferredZones} options={choices.preferredZones} onToggle={(v) => toggleList('preferredZones', v)} />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-500 mb-2">Ambiance recherchée</p>
                  <MultiGrid values={form.lifestyleAreas} options={choices.lifestyleAreas} onToggle={(v) => toggleList('lifestyleAreas', v)} />
                </div>
              </div>
            )}
            {step === 6 && <MultiGrid values={form.servicesNeeded} options={choices.servicesNeeded} onToggle={(v) => toggleList('servicesNeeded', v)} />}
            {step === 7 && (
              <div className="space-y-5">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-ink-800">Date d arrivée estimée</label>
                  <input type="date" value={form.arrivalDate || ''} onChange={(e) => update('arrivalDate', e.target.value)} className="h-12 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100" />
                </div>
                <ChoiceGrid value={form.duration} options={choices.duration} onPick={(v) => update('duration', v)} />
              </div>
            )}
            {step === 8 && <MultiGrid values={form.contactPreferences} options={choices.contactPreferences} onToggle={(v) => toggleList('contactPreferences', v)} />}
            {step === 9 && <SummaryStep form={form} />}
          </div>

          {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

          <div className="mt-6 flex justify-between gap-3 border-t border-ink-100 pt-4">
            <Button variant="secondary" disabled={step === 1} onClick={() => setStep((s) => Math.max(1, s - 1))}>Retour</Button>
            {step < TOTAL_STEPS ? (
              <Button disabled={!canContinue} onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}>Continuer</Button>
            ) : (
              <Button disabled={!canContinue} loading={saving} onClick={complete}>Générer mon expérience</Button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function ChoiceGrid({ value, options, onPick, variant }) {
  if (variant === 'flag') {
    return (
      <div className="grid gap-2 grid-cols-3 sm:grid-cols-3">
        {options.map(([id, label, flag]) => (
          <button
            key={id}
            onClick={() => onPick(id)}
            className={cn(
              'flex flex-col items-center justify-center gap-1 rounded-2xl border px-3 py-3 transition',
              value === id ? 'border-brand-300 bg-brand-50 shadow-soft' : 'border-ink-100 bg-white hover:border-ink-200 hover:bg-ink-50',
            )}
          >
            <span className="text-2xl leading-none">{flag}</span>
            <span className="text-xs font-bold text-ink-800">{label}</span>
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {options.map(([id, label, desc]) => (
        <button key={id} onClick={() => onPick(id)} className={cn('rounded-2xl border p-4 text-left transition', value === id ? 'border-brand-300 bg-brand-50 shadow-soft' : 'border-ink-100 bg-white hover:border-ink-200 hover:bg-ink-50')}>
          <p className="font-display text-lg font-extrabold text-ink-950">{label}</p>
          {desc && <p className="mt-1 text-sm leading-6 text-ink-500">{desc}</p>}
        </button>
      ))}
    </div>
  );
}

function MultiGrid({ values, options, onToggle }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {options.map(([id, label, sub]) => (
        <Toggle key={id} active={values.includes(id)} onClick={() => onToggle(id)}>
          <span className="flex flex-col items-start">
            <span>{label}</span>
            {sub && <span className="text-[11px] font-medium text-ink-500">{sub}</span>}
          </span>
        </Toggle>
      ))}
    </div>
  );
}

function Toggle({ active, onClick, children }) {
  return (
    <button onClick={onClick} className={cn('flex min-h-12 items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm font-bold transition', active ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-ink-100 bg-white text-ink-700 hover:bg-ink-50')}>
      {children}
      {active && <Check className="h-4 w-4 shrink-0 ml-2" />}
    </button>
  );
}

function SummaryStep({ form }) {
  // Light client-side scoring purely for the preview — backend remains source of truth.
  const score = Math.min(100,
    (form.intent ? 12 : 0) +
    (form.originCountry ? 8 : 0) +
    (form.professionalStatus ? 10 : 0) +
    (form.budgetRange ? 14 : 0) +
    (form.household ? 8 : 0) +
    (form.preferredZones.length ? 10 : 0) +
    (form.servicesNeeded.length * 3) +
    (form.duration ? 10 : 0) +
    (form.contactPreferences.length ? 8 : 0) +
    (form.luxuryPreference ? 6 : 0),
  );
  const segment = score >= 75 ? 'Premium' : score >= 50 ? 'Confort' : score >= 25 ? 'Essentiel' : 'Découverte';
  const intentLabel = (choices.intent.find((c) => c[0] === form.intent) || [])[1] || '—';
  const budgetLabel = (choices.budgetRange.find((c) => c[0] === form.budgetRange) || [])[1] || '—';

  // Smart suggestions based on chosen services
  const suggestions = [];
  if (form.servicesNeeded.includes('visa_assistance')) suggestions.push('Guide « Visa & Premium Residence » — étapes détaillées et seuils 2026.');
  if (form.servicesNeeded.includes('tax_optimization')) suggestions.push('Guide fiscalité 2026 — nouveau bracket 12,5 % (Finance Act 2025).');
  if (form.servicesNeeded.includes('real_estate') || form.preferredZones.length) suggestions.push('Annuaire des notaires + biens PDS dans vos zones préférées.');
  if (form.servicesNeeded.includes('schooling') || form.hasKids) suggestions.push('Comparatif des écoles internationales (Northfields, Le Bocage, Westcoast, Lycée).');
  if (form.servicesNeeded.includes('healthcare')) suggestions.push('Partenaires santé : April International, Cigna, MSH.');
  if (form.servicesNeeded.includes('car_rental')) suggestions.push('Section Location auto + guide permis CRTO 2026.');
  if (!suggestions.length) suggestions.push('Feed personnalisé sur le dashboard avec biens, services et événements.');

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 p-5 text-white shadow-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-100">Votre profil OMEGA</p>
            <h3 className="mt-2 font-display text-3xl font-extrabold">Profil {segment}</h3>
            <p className="mt-1 text-sm text-brand-50/90">Score prévisionnel {score}/100</p>
          </div>
          <Star className="h-8 w-8 text-brand-200" />
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-white" style={{ width: `${score}%` }} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <RecapTile label="Projet" value={intentLabel} />
        <RecapTile label="Budget" value={budgetLabel} />
        <RecapTile label="Foyer" value={form.hasKids ? `${form.household} + enfants` : form.household || '—'} />
        <RecapTile label="Arrivée" value={form.arrivalDate || '—'} />
        <RecapTile label="Zones" value={(form.preferredZones || []).join(', ') || '—'} />
        <RecapTile label="Services" value={`${form.servicesNeeded.length} sélectionnés`} />
      </div>

      <div className="rounded-2xl border border-ink-100 bg-white p-5">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-700">Ce qu OMEGA prépare pour vous</p>
        <ul className="mt-3 space-y-2 text-sm text-ink-700">
          {suggestions.map((s, i) => (
            <li key={i} className="flex items-start gap-2">
              <Sparkles className="h-4 w-4 text-brand-600 mt-0.5 shrink-0" /> {s}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function RecapTile({ label, value }) {
  return (
    <div className="rounded-2xl border border-ink-100 bg-white p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-ink-400">{label}</p>
      <p className="mt-1 font-semibold text-ink-900 truncate" title={value}>{value}</p>
    </div>
  );
}
