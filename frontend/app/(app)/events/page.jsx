'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Clock, MapPin, Plus, UsersRound, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';

const CATEGORIES = [
  { v: '', label: 'Tous' },
  { v: 'meetup', label: 'Meetup' },
  { v: 'sport', label: 'Sport' },
  { v: 'culture', label: 'Culture' },
  { v: 'networking', label: 'Networking' },
  { v: 'family', label: 'Famille' },
  { v: 'other', label: 'Autre' },
];

export default function EventsPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState(null);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);

  function load() {
    const params = { from: new Date().toISOString() };
    if (category) params.category = category;
    if (search) params.q = search;
    api.events(params).then((d) => setEvents(d.events || [])).catch(() => setEvents([]));
  }
  useEffect(load, [category, search]);

  async function join(id) {
    try {
      const { event } = await api.joinEvent(id);
      setEvents((c) => (c || []).map((e) => (e.id === id ? { ...event, attendeeCount: (event.attendeeIds || []).length } : e)));
    } catch (err) { alert(err.message); }
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-fadeIn">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="flex items-center gap-2 text-brand-700 mb-2">
            <CalendarDays className="h-4 w-4" />
            <span className="text-xs font-bold uppercase tracking-[0.18em]">OMEGA Events</span>
          </div>
          <h1 className="font-display font-extrabold text-3xl lg:text-4xl tracking-tight">Évènements à Maurice</h1>
          <p className="text-ink-600 mt-1">Meetups, apéros, sports, sorties — partagés par la communauté.</p>
        </div>
        {user && (
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> Créer un évènement
          </Button>
        )}
      </div>

      <div className="rounded-2xl bg-white border border-ink-100 shadow-soft p-3 lg:p-4 flex flex-col lg:flex-row gap-3">
        <input
          type="search"
          placeholder="Rechercher un évènement…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-10 px-4 flex-1 rounded-xl border border-ink-200 bg-white text-sm focus:border-brand-400 focus:ring-4 focus:ring-brand-100 focus:outline-none"
        />
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.v}
              onClick={() => setCategory(c.v)}
              className={`h-10 px-3 rounded-xl text-sm font-semibold transition ${category === c.v ? 'bg-ink-900 text-white' : 'bg-ink-100 text-ink-700 hover:bg-ink-200'}`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {events === null ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-64 rounded-2xl" />)}
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-ink-100 bg-white p-12 text-center text-ink-500 shadow-soft">
          <CalendarDays className="h-10 w-10 mx-auto text-ink-300" />
          <p className="mt-3 font-display font-bold text-ink-900">Aucun évènement</p>
          <p className="text-sm">Soyez le premier à créer un évènement pour la communauté.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {events.map((event) => <EventCard key={event.id} event={event} me={user} onJoin={join} />)}
        </div>
      )}

      <CreateEventModal
        open={open}
        onClose={() => setOpen(false)}
        onCreate={async (payload) => {
          const { event } = await api.createEvent(payload);
          setEvents((c) => [{ ...event, attendeeCount: 1, author: { id: user?.id, name: user?.name, avatar: user?.avatar } }, ...(c || [])]);
        }}
      />
    </div>
  );
}

function EventCard({ event, me, onJoin }) {
  const isAttending = me && (event.attendeeIds || []).includes(me.id);
  const start = new Date(event.startsAt);
  return (
    <article className="overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft transition hover:shadow-card flex flex-col">
      <div className="relative h-40 bg-ink-100">
        {event.image ? (
          <img src={event.image} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="grid h-full place-items-center text-ink-300"><CalendarDays className="h-10 w-10" /></div>
        )}
        {event.category && (
          <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-800">
            {event.category}
          </span>
        )}
      </div>
      <div className="p-5 flex-1 flex flex-col">
        <h3 className="font-display text-lg font-bold text-ink-950 line-clamp-2">{event.title}</h3>
        <p className="mt-2 text-sm leading-6 text-ink-700 line-clamp-3 flex-1">{event.description}</p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs text-ink-500">
          <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> {start.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>
          <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {start.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
          <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {event.location}</span>
          <span className="inline-flex items-center gap-1"><UsersRound className="h-3.5 w-3.5" /> {event.attendeeCount || (event.attendeeIds || []).length}{event.maxAttendees ? ` / ${event.maxAttendees}` : ''}</span>
        </div>
        <button
          onClick={() => onJoin(event.id)}
          className={`mt-4 h-10 rounded-xl text-sm font-bold transition ${
            isAttending ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-ink-950 text-white hover:bg-ink-800'
          }`}
        >
          {isAttending ? 'Je participe ✓' : event.price > 0 ? `Participer · ${event.price} MUR` : 'Participer'}
        </button>
      </div>
    </article>
  );
}

function CreateEventModal({ open, onClose, onCreate }) {
  const [form, setForm] = useState({ title: '', description: '', location: '', startsAt: '', category: 'meetup', image: '', price: '', maxAttendees: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (open) { setForm({ title: '', description: '', location: '', startsAt: '', category: 'meetup', image: '', price: '', maxAttendees: '' }); setError(null); }
  }, [open]);
  async function submit(e) {
    e.preventDefault();
    setSaving(true); setError(null);
    try {
      await onCreate({ ...form, price: form.price ? Number(form.price) : null, maxAttendees: form.maxAttendees ? Number(form.maxAttendees) : null });
      onClose();
    } catch (err) { setError(err.message || 'Erreur'); } finally { setSaving(false); }
  }
  const update = (k, v) => setForm((c) => ({ ...c, [k]: v }));
  return (
    <Modal open={open} onClose={onClose} title="Créer un évènement" maxWidth="max-w-2xl">
      <form onSubmit={submit} className="space-y-4">
        {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <Input label="Titre *" required value={form.title} onChange={(v) => update('title', v)} placeholder="Apéro expats Grand Baie" />
        <Textarea label="Description *" required value={form.description} onChange={(v) => update('description', v)} rows={4} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label="Date et heure *" type="datetime-local" required value={form.startsAt} onChange={(v) => update('startsAt', v)} />
          <Input label="Lieu *" required value={form.location} onChange={(v) => update('location', v)} placeholder="Grand Baie" />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Select label="Catégorie" value={form.category} onChange={(v) => update('category', v)} options={CATEGORIES.filter((c) => c.v)} />
          <Input label="Prix (MUR)" type="number" value={form.price} onChange={(v) => update('price', v)} />
          <Input label="Places max" type="number" value={form.maxAttendees} onChange={(v) => update('maxAttendees', v)} />
        </div>
        <Input label="Image (URL)" type="url" value={form.image} onChange={(v) => update('image', v)} />
        <div className="flex justify-end gap-2 border-t border-ink-100 pt-3">
          <button type="button" onClick={onClose} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-ink-700 hover:bg-ink-100"><X className="h-4 w-4" /> Annuler</button>
          <Button type="submit" loading={saving}>Créer</Button>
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
