'use client';
import { useEffect, useState } from 'react';
import { ExternalLink, Heart, MapPin, Plus, Tag, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';

const CATEGORIES = [
  { v: '', label: 'Tous' },
  { v: 'resto', label: 'Restaurants' },
  { v: 'shopping', label: 'Shopping' },
  { v: 'wellness', label: 'Bien-être' },
  { v: 'activity', label: 'Activités' },
  { v: 'services', label: 'Services' },
  { v: 'travel', label: 'Voyage' },
];

export default function BonsPlansPage() {
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);

  function load() {
    const params = {};
    if (category) params.category = category;
    if (search) params.q = search;
    api.bonsPlans(params).then((d) => setItems(d.bonsPlans || [])).catch(() => setItems([]));
  }
  useEffect(load, [category, search]);

  async function like(id) {
    if (!user) return alert('Connectez-vous pour aimer un bon plan');
    try {
      const { bonPlan } = await api.likeBonPlan(id);
      setItems((c) => (c || []).map((b) => (b.id === id ? bonPlan : b)));
    } catch (err) { alert(err.message); }
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-fadeIn">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="flex items-center gap-2 text-amber-700 mb-2">
            <Tag className="h-4 w-4" />
            <span className="text-xs font-bold uppercase tracking-[0.18em]">OMEGA Bons Plans</span>
          </div>
          <h1 className="font-display font-extrabold text-3xl lg:text-4xl tracking-tight">Bons plans à Maurice</h1>
          <p className="text-ink-600 mt-1">Promos, deals et bonnes adresses partagées par la communauté.</p>
        </div>
        {user && (
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> Partager un bon plan
          </Button>
        )}
      </div>

      <div className="rounded-2xl bg-white border border-ink-100 shadow-soft p-3 lg:p-4 flex flex-col lg:flex-row gap-3">
        <input
          type="search"
          placeholder="Rechercher un bon plan…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-10 px-4 flex-1 rounded-xl border border-ink-200 bg-white text-sm focus:border-brand-400 focus:ring-4 focus:ring-brand-100 focus:outline-none"
        />
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.v}
              onClick={() => setCategory(c.v)}
              className={`h-10 px-3 rounded-xl text-sm font-semibold transition ${category === c.v ? 'bg-amber-600 text-white' : 'bg-ink-100 text-ink-700 hover:bg-ink-200'}`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {items === null ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-64 rounded-2xl" />)}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-ink-100 bg-white p-12 text-center text-ink-500 shadow-soft">
          <Tag className="h-10 w-10 mx-auto text-ink-300" />
          <p className="mt-3 font-display font-bold text-ink-900">Aucun bon plan</p>
          <p className="text-sm">Soyez le premier à partager une bonne adresse !</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((b) => <BonPlanCard key={b.id} item={b} me={user} onLike={like} />)}
        </div>
      )}

      <CreateBonPlanModal
        open={open}
        onClose={() => setOpen(false)}
        onCreate={async (payload) => {
          const { bonPlan } = await api.createBonPlan(payload);
          setItems((c) => [bonPlan, ...(c || [])]);
        }}
      />
    </div>
  );
}

function BonPlanCard({ item, me, onLike }) {
  const liked = me && (item.likeIds || []).includes(me.id);
  const expiring = item.validUntil && new Date(item.validUntil) < new Date(Date.now() + 7 * 24 * 3600 * 1000);
  return (
    <article className="overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft transition hover:shadow-card flex flex-col">
      <div className="relative h-40 bg-gradient-to-br from-amber-100 to-rose-100">
        {item.image ? (
          <img src={item.image} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="grid h-full place-items-center text-amber-700"><Tag className="h-12 w-12" /></div>
        )}
        {item.discountPct > 0 && (
          <span className="absolute top-3 right-3 px-3 py-1 rounded-full bg-rose-500 text-white font-bold text-sm shadow-soft">
            -{item.discountPct}%
          </span>
        )}
        {item.category && (
          <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-800">
            {item.category}
          </span>
        )}
      </div>
      <div className="p-5 flex-1 flex flex-col">
        <h3 className="font-display text-lg font-bold text-ink-950 line-clamp-2">{item.title}</h3>
        <p className="mt-2 text-sm leading-6 text-ink-700 line-clamp-3 flex-1">{item.description}</p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs text-ink-500">
          {item.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {item.location}</span>}
          {item.validUntil && (
            <span className={`inline-flex items-center gap-1 font-semibold ${expiring ? 'text-rose-600' : 'text-ink-500'}`}>
              Jusqu au {new Date(item.validUntil).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
            </span>
          )}
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-ink-100 pt-3">
          <button
            onClick={() => onLike(item.id)}
            className={`inline-flex items-center gap-1.5 text-xs font-bold transition ${liked ? 'text-rose-600' : 'text-ink-500 hover:text-rose-600'}`}
          >
            <Heart className={`h-4 w-4 ${liked ? 'fill-rose-600' : ''}`} /> {(item.likeIds || []).length}
          </button>
          {item.url && (
            <a href={item.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:text-brand-800">
              Voir le deal <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

function CreateBonPlanModal({ open, onClose, onCreate }) {
  const [form, setForm] = useState({ title: '', description: '', category: 'resto', location: '', url: '', image: '', discountPct: '', validUntil: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (open) { setForm({ title: '', description: '', category: 'resto', location: '', url: '', image: '', discountPct: '', validUntil: '' }); setError(null); }
  }, [open]);
  async function submit(e) {
    e.preventDefault();
    setSaving(true); setError(null);
    try {
      await onCreate({
        ...form,
        discountPct: form.discountPct ? Number(form.discountPct) : null,
      });
      onClose();
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  }
  const update = (k, v) => setForm((c) => ({ ...c, [k]: v }));
  return (
    <Modal open={open} onClose={onClose} title="Partager un bon plan" subtitle="Promo, deal, bonne adresse a faire decouvrir." maxWidth="max-w-2xl">
      <form onSubmit={submit} className="space-y-4">
        {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <Input label="Titre *" required value={form.title} onChange={(v) => update('title', v)} placeholder="-20% chez le coiffeur Cuts Grand Baie" />
        <Textarea label="Description *" required value={form.description} onChange={(v) => update('description', v)} rows={4} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select label="Categorie" value={form.category} onChange={(v) => update('category', v)} options={CATEGORIES.filter((c) => c.v)} />
          <Input label="Lieu" value={form.location} onChange={(v) => update('location', v)} placeholder="Grand Baie" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label="Reduction (%)" type="number" min={0} max={100} value={form.discountPct} onChange={(v) => update('discountPct', v)} />
          <Input label="Valide jusqu au" type="date" value={form.validUntil} onChange={(v) => update('validUntil', v)} />
        </div>
        <Input label="URL (optionnel)" type="url" value={form.url} onChange={(v) => update('url', v)} />
        <Input label="Image (URL)" type="url" value={form.image} onChange={(v) => update('image', v)} />
        <div className="flex justify-end gap-2 border-t border-ink-100 pt-3">
          <button type="button" onClick={onClose} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-ink-700 hover:bg-ink-100"><X className="h-4 w-4" /> Annuler</button>
          <Button type="submit" loading={saving}>Publier</Button>
        </div>
      </form>
    </Modal>
  );
}

function Input({ label, onChange, ...props }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-ink-700">{label}</label>
      <input {...props} onChange={(e) => onChange?.(e.target.value)} className="h-10 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100" />
    </div>
  );
}
function Textarea({ label, onChange, ...props }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-ink-700">{label}</label>
      <textarea {...props} onChange={(e) => onChange?.(e.target.value)} className="w-full resize-none rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100" />
    </div>
  );
}
function Select({ label, onChange, options, ...props }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-ink-700">{label}</label>
      <select {...props} onChange={(e) => onChange?.(e.target.value)} className="h-10 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100">
        {options.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
      </select>
    </div>
  );
}
