'use client';
import { useEffect, useState } from 'react';
import { CalendarDays, MapPin, Trash2, Users } from 'lucide-react';
import { api } from '@/lib/api';
import DataTable from '@/components/admin/DataTable';

export default function AdminEventsPage() {
  const [list, setList] = useState(null);

  async function load() {
    try { const d = await api.adminEvents(); setList(d.events || []); }
    catch { setList([]); }
  }
  useEffect(() => { load(); }, []);

  async function handleDelete(id) {
    if (!confirm('Supprimer cet évènement ?')) return;
    await api.adminDeleteEvent(id);
    setList((c) => c.filter((e) => e.id !== id));
  }

  if (list === null) return <p className="text-ink-500">Chargement…</p>;

  const upcoming = list.filter((e) => new Date(e.startsAt) >= new Date()).length;

  const cols = [
    { key: 'event', header: 'Évènement', render: (r) => (
      <div className="flex items-center gap-3">
        <div className="h-12 w-12 rounded-xl bg-ink-100 overflow-hidden shrink-0 grid place-items-center">
          {r.image ? <img src={r.image} alt="" className="h-full w-full object-cover" /> : <CalendarDays className="h-5 w-5 text-ink-400" />}
        </div>
        <div>
          <p className="font-semibold text-ink-900">{r.title}</p>
          <p className="text-xs text-ink-500 flex items-center gap-1 mt-0.5"><MapPin className="h-3 w-3" /> {r.location}</p>
        </div>
      </div>
    )},
    { key: 'category', header: 'Catégorie', render: (r) => (
      <span className="inline-flex items-center rounded-full bg-ink-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-700">{r.category || '—'}</span>
    )},
    { key: 'date', header: 'Date', render: (r) => (
      <div className="text-sm">
        <p className="font-semibold text-ink-900">{new Date(r.startsAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
        <p className="text-xs text-ink-500">{new Date(r.startsAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</p>
      </div>
    )},
    { key: 'author', header: 'Auteur', render: (r) => (
      <div className="text-sm">
        <p className="font-semibold text-ink-900">{r.author?.name || '—'}</p>
        <p className="text-xs text-ink-500">{r.author?.email}</p>
      </div>
    )},
    { key: 'attendees', header: 'Participants', render: (r) => (
      <span className="inline-flex items-center gap-1 text-sm font-semibold">
        <Users className="h-3.5 w-3.5 text-ink-500" /> {r.attendeeCount}{r.maxAttendees ? ` / ${r.maxAttendees}` : ''}
      </span>
    )},
    { key: 'price', header: 'Prix', render: (r) => (
      r.price > 0 ? <span className="font-bold text-emerald-700">{r.price} MUR</span> : <span className="text-brand-700 font-semibold">Gratuit</span>
    )},
    { key: 'actions', header: '', className: 'text-right', render: (r) => (
      <button onClick={() => handleDelete(r.id)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50">
        <Trash2 className="h-4 w-4" />
      </button>
    )},
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-4 animate-fadeIn">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display font-extrabold text-2xl lg:text-3xl text-ink-900">Évènements</h1>
          <p className="text-sm text-ink-500 mt-1">
            {list.length} évènements · {upcoming} à venir · {list.reduce((a, e) => a + (e.attendeeCount || 0), 0)} participations totales
          </p>
        </div>
      </div>

      <DataTable
        rows={list}
        columns={cols}
        searchKeys={['title', 'location', 'category']}
        searchPlaceholder="Rechercher par titre, lieu, catégorie…"
        empty="Aucun évènement créé par la communauté."
      />
    </div>
  );
}
