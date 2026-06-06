'use client';
import { useEffect, useState } from 'react';
import { Car, MapPin, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import DataTable from '@/components/admin/DataTable';

export default function AdminCarRentalsPage() {
  const [list, setList] = useState(null);

  async function load() {
    try { const d = await api.adminCarRentals(); setList(d.rentals || []); }
    catch { setList([]); }
  }
  useEffect(() => { load(); }, []);

  async function handleDelete(id) {
    if (!confirm('Supprimer cette annonce ?')) return;
    await api.adminDeleteCarRental(id);
    setList((c) => c.filter((r) => r.id !== id));
  }

  if (list === null) return <p className="text-ink-500">Chargement…</p>;
  const available = list.filter((r) => r.available).length;

  const cols = [
    { key: 'rental', header: 'Véhicule', render: (r) => (
      <div className="flex items-center gap-3">
        <div className="h-12 w-12 rounded-xl bg-ink-100 overflow-hidden shrink-0 grid place-items-center">
          {r.images && r.images[0] ? <img src={r.images[0]} alt="" className="h-full w-full object-cover" /> : <Car className="h-5 w-5 text-ink-400" />}
        </div>
        <div>
          <p className="font-semibold text-ink-900">{r.title}</p>
          <p className="text-xs text-ink-500">{[r.brand, r.model, r.yearMade].filter(Boolean).join(' · ') || '—'}</p>
        </div>
      </div>
    )},
    { key: 'category', header: 'Catégorie', render: (r) => (
      <span className="inline-flex items-center rounded-full bg-ink-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-700">{r.category || '—'}</span>
    )},
    { key: 'location', header: 'Lieu', render: (r) => (
      <span className="text-sm text-ink-700 inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-ink-400" /> {r.location}</span>
    )},
    { key: 'price', header: 'Prix / jour', render: (r) => (
      <span className="font-bold text-violet-700">{r.pricePerDay.toLocaleString('fr-FR')} {r.currency || 'MUR'}</span>
    )},
    { key: 'owner', header: 'Propriétaire', render: (r) => (
      <div className="text-sm">
        <p className="font-semibold text-ink-900">{r.owner?.name || '—'}</p>
        <p className="text-xs text-ink-500">{r.owner?.email}</p>
      </div>
    )},
    { key: 'available', header: 'Dispo', render: (r) => (
      r.available
        ? <span className="inline-flex items-center rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold uppercase">Disponible</span>
        : <span className="inline-flex items-center rounded-full bg-ink-100 text-ink-600 px-2 py-0.5 text-[10px] font-bold uppercase">Hors stock</span>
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
          <h1 className="font-display font-extrabold text-2xl lg:text-3xl text-ink-900">Location auto</h1>
          <p className="text-sm text-ink-500 mt-1">
            {list.length} annonces · {available} disponibles
          </p>
        </div>
      </div>

      <DataTable
        rows={list}
        columns={cols}
        searchKeys={['title', 'brand', 'model', 'location']}
        searchPlaceholder="Rechercher marque, modèle, lieu…"
        empty="Aucune annonce de location."
      />
    </div>
  );
}
