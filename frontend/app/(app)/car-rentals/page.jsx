'use client';
import { useEffect, useState } from 'react';
import { Car, Cog, Fuel, MapPin, Phone, Plus, Users, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';

const CATEGORIES = [
  { v: '', label: 'Toutes' },
  { v: 'economy', label: 'Économique' },
  { v: 'suv', label: 'SUV / 4x4' },
  { v: 'premium', label: 'Premium' },
  { v: 'family', label: 'Familiale' },
  { v: 'electric', label: 'Électrique' },
];

export default function CarRentalsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [open, setOpen] = useState(false);

  function load() {
    const params = {};
    if (category) params.category = category;
    if (search) params.q = search;
    if (maxPrice) params.maxPrice = maxPrice;
    api.carRentals(params).then((d) => setItems(d.rentals || [])).catch(() => setItems([]));
  }
  useEffect(load, [category, search, maxPrice]);

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-fadeIn">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="flex items-center gap-2 text-violet-700 mb-2">
            <Car className="h-4 w-4" />
            <span className="text-xs font-bold uppercase tracking-[0.18em]">OMEGA Auto</span>
          </div>
          <h1 className="font-display font-extrabold text-3xl lg:text-4xl tracking-tight">Location de voiture</h1>
          <p className="text-ink-600 mt-1">Comparez les offres locales et long séjour proposées par la communauté et les partenaires OMEGA.</p>
        </div>
        {user && (
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> Proposer un véhicule
          </Button>
        )}
      </div>

      <div className="rounded-2xl bg-white border border-ink-100 shadow-soft p-3 lg:p-4 flex flex-col lg:flex-row gap-3">
        <input
          type="search"
          placeholder="Marque, modèle, ville…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-10 px-4 flex-1 rounded-xl border border-ink-200 bg-white text-sm focus:border-brand-400 focus:ring-4 focus:ring-brand-100 focus:outline-none"
        />
        <input
          type="number"
          placeholder="Prix max / jour"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          className="h-10 px-4 w-full lg:w-40 rounded-xl border border-ink-200 bg-white text-sm focus:border-brand-400 focus:ring-4 focus:ring-brand-100 focus:outline-none"
        />
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.v}
              onClick={() => setCategory(c.v)}
              className={`h-10 px-3 rounded-xl text-sm font-semibold transition ${category === c.v ? 'bg-violet-600 text-white' : 'bg-ink-100 text-ink-700 hover:bg-ink-200'}`}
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
          <Car className="h-10 w-10 mx-auto text-ink-300" />
          <p className="mt-3 font-display font-bold text-ink-900">Aucun véhicule disponible</p>
          <p className="text-sm">Revenez bientôt ou proposez le vôtre.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((r) => <RentalCard key={r.id} rental={r} />)}
        </div>
      )}

      <CreateRentalModal
        open={open}
        onClose={() => setOpen(false)}
        onCreate={async (payload) => {
          const { rental } = await api.createCarRental(payload);
          setItems((c) => [rental, ...(c || [])]);
        }}
      />

      <section className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
        <h2 className="font-display text-xl font-extrabold text-ink-950">Bon à savoir avant de louer</h2>
        <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-ink-700">
          <li className="rounded-xl bg-ink-50 p-3">🇲🇺 <strong>Conduite à gauche</strong> — réflexes à adapter dès la prise du véhicule.</li>
          <li className="rounded-xl bg-ink-50 p-3">📋 <strong>Permis</strong> — votre permis national est valable 4 semaines. Au-delà, prévoir un permis international.</li>
          <li className="rounded-xl bg-ink-50 p-3">🛡️ <strong>Assurance</strong> — Tier-3 minimum légal ; payer le rachat de franchise pour rouler tranquille.</li>
          <li className="rounded-xl bg-ink-50 p-3">⚠️ <strong>Système à points (CRTO 2026)</strong> — 15 points sur 24 mois, perdus en cas d&apos;infraction.</li>
        </ul>
      </section>
    </div>
  );
}

function RentalCard({ rental }) {
  const phone = rental.contact?.phone;
  const email = rental.contact?.email;
  return (
    <article className="overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft transition hover:shadow-card flex flex-col">
      <div className="relative h-44 bg-ink-100">
        {rental.images && rental.images[0] ? (
          <img src={rental.images[0]} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="grid h-full place-items-center text-ink-300"><Car className="h-12 w-12" /></div>
        )}
        {rental.category && (
          <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-800">
            {rental.category}
          </span>
        )}
        <span className="absolute right-3 top-3 rounded-full bg-violet-600 text-white px-3 py-1 text-xs font-bold shadow-soft">
          {rental.pricePerDay.toLocaleString('fr-FR')} {rental.currency || 'MUR'} / jour
        </span>
      </div>
      <div className="p-5 flex-1 flex flex-col">
        <h3 className="font-display text-lg font-bold text-ink-950">{rental.title}</h3>
        <p className="text-xs text-ink-500 mt-0.5">
          {[rental.brand, rental.model, rental.yearMade].filter(Boolean).join(' · ')}
        </p>
        {rental.description && <p className="mt-2 text-sm leading-6 text-ink-700 line-clamp-3 flex-1">{rental.description}</p>}
        <div className="mt-3 flex flex-wrap gap-2 text-xs text-ink-500">
          <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {rental.location}</span>
          {rental.transmission && <span className="inline-flex items-center gap-1"><Cog className="h-3.5 w-3.5" /> {rental.transmission}</span>}
          {rental.seats && <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {rental.seats} places</span>}
          {rental.category === 'electric' && <span className="inline-flex items-center gap-1"><Fuel className="h-3.5 w-3.5" /> Électrique</span>}
        </div>
        <div className="mt-4 flex items-center gap-2 border-t border-ink-100 pt-3">
          {phone && <a href={`tel:${phone}`} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-ink-950 text-white px-3 text-xs font-bold hover:bg-ink-800"><Phone className="h-3.5 w-3.5" /> Appeler</a>}
          {email && <a href={`mailto:${email}`} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink-200 px-3 text-xs font-bold text-ink-700 hover:bg-ink-50">Email</a>}
        </div>
      </div>
    </article>
  );
}

function CreateRentalModal({ open, onClose, onCreate }) {
  const [form, setForm] = useState({
    title: '', brand: '', model: '', yearMade: '', category: 'economy', transmission: 'manual',
    seats: '', pricePerDay: '', currency: 'MUR', location: '', description: '',
    contactPhone: '', contactEmail: '', imageUrl: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open) {
      setForm({ title: '', brand: '', model: '', yearMade: '', category: 'economy', transmission: 'manual', seats: '', pricePerDay: '', currency: 'MUR', location: '', description: '', contactPhone: '', contactEmail: '', imageUrl: '' });
      setError(null);
    }
  }, [open]);

  async function submit(e) {
    e.preventDefault();
    setSaving(true); setError(null);
    try {
      await onCreate({
        title: form.title,
        brand: form.brand || null,
        model: form.model || null,
        yearMade: form.yearMade ? Number(form.yearMade) : null,
        category: form.category,
        transmission: form.transmission,
        seats: form.seats ? Number(form.seats) : null,
        pricePerDay: Number(form.pricePerDay),
        currency: form.currency,
        location: form.location,
        description: form.description,
        contact: { phone: form.contactPhone || null, email: form.contactEmail || null },
        images: form.imageUrl ? [form.imageUrl] : [],
      });
      onClose();
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  }
  const update = (k, v) => setForm((c) => ({ ...c, [k]: v }));

  return (
    <Modal open={open} onClose={onClose} title="Proposer un véhicule" subtitle="Long sejour, vacances, prêt entre voisins — partagez votre offre." maxWidth="max-w-2xl">
      <form onSubmit={submit} className="space-y-4">
        {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <Input label="Titre annonce *" required value={form.title} onChange={(v) => update('title', v)} placeholder="Toyota Yaris automatique a louer" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input label="Marque" value={form.brand} onChange={(v) => update('brand', v)} placeholder="Toyota" />
          <Input label="Modele" value={form.model} onChange={(v) => update('model', v)} placeholder="Yaris" />
          <Input label="Annee" type="number" value={form.yearMade} onChange={(v) => update('yearMade', v)} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Select label="Categorie" value={form.category} onChange={(v) => update('category', v)} options={CATEGORIES.filter((c) => c.v)} />
          <Select label="Boite" value={form.transmission} onChange={(v) => update('transmission', v)} options={[{ v: 'manual', label: 'Manuelle' }, { v: 'auto', label: 'Automatique' }]} />
          <Input label="Places" type="number" value={form.seats} onChange={(v) => update('seats', v)} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label="Prix / jour (MUR) *" type="number" required value={form.pricePerDay} onChange={(v) => update('pricePerDay', v)} />
          <Input label="Lieu *" required value={form.location} onChange={(v) => update('location', v)} placeholder="Grand Baie" />
        </div>
        <Textarea label="Description" value={form.description} onChange={(v) => update('description', v)} rows={3} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label="Telephone contact" value={form.contactPhone} onChange={(v) => update('contactPhone', v)} />
          <Input label="Email contact" type="email" value={form.contactEmail} onChange={(v) => update('contactEmail', v)} />
        </div>
        <Input label="Photo (URL)" type="url" value={form.imageUrl} onChange={(v) => update('imageUrl', v)} />
        <div className="flex justify-end gap-2 border-t border-ink-100 pt-3">
          <button type="button" onClick={onClose} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-ink-700 hover:bg-ink-100"><X className="h-4 w-4" /> Annuler</button>
          <Button type="submit" loading={saving}>Publier l annonce</Button>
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
