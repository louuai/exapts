'use client';
import { useEffect, useState } from 'react';
import { Heart, MapPin, Tag, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import DataTable from '@/components/admin/DataTable';

export default function AdminBonsPlansPage() {
  const [list, setList] = useState(null);

  async function load() {
    try { const d = await api.adminBonsPlans(); setList(d.bonsPlans || []); }
    catch { setList([]); }
  }
  useEffect(() => { load(); }, []);

  async function handleDelete(id) {
    if (!confirm('Supprimer ce bon plan ?')) return;
    await api.adminDeleteBonPlan(id);
    setList((c) => c.filter((b) => b.id !== id));
  }

  if (list === null) return <p className="text-ink-500">Chargement…</p>;

  const active = list.filter((b) => !b.validUntil || new Date(b.validUntil) >= new Date()).length;

  const cols = [
    { key: 'item', header: 'Bon plan', render: (r) => (
      <div className="flex items-center gap-3">
        <div className="h-12 w-12 rounded-xl bg-ink-100 overflow-hidden shrink-0 grid place-items-center">
          {r.image ? <img src={r.image} alt="" className="h-full w-full object-cover" /> : <Tag className="h-5 w-5 text-ink-400" />}
        </div>
        <div className="min-w-0">
          <p className="font-semibold text-ink-900 line-clamp-1">{r.title}</p>
          <p className="text-xs text-ink-500 flex items-center gap-1 mt-0.5"><MapPin className="h-3 w-3" /> {r.location || '—'}</p>
        </div>
      </div>
    )},
    { key: 'category', header: 'Catégorie', render: (r) => (
      <span className="inline-flex items-center rounded-full bg-ink-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-700">{r.category || '—'}</span>
    )},
    { key: 'discount', header: 'Promo', render: (r) => (
      r.discountPct > 0
        ? <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-xs font-bold">-{r.discountPct}%</span>
        : <span className="text-ink-400 text-xs">—</span>
    )},
    { key: 'author', header: 'Auteur', render: (r) => (
      <div className="text-sm">
        <p className="font-semibold text-ink-900">{r.author?.name || '—'}</p>
        <p className="text-xs text-ink-500">{r.author?.email}</p>
      </div>
    )},
    { key: 'likes', header: 'Likes', render: (r) => (
      <span className="inline-flex items-center gap-1 text-sm"><Heart className="h-3.5 w-3.5 text-rose-500" /> {r.likeCount || 0}</span>
    )},
    { key: 'valid', header: 'Valide jusqu au', render: (r) => (
      r.validUntil ? <span className="text-sm">{new Date(r.validUntil).toLocaleDateString('fr-FR')}</span> : <span className="text-ink-400 text-xs">illimité</span>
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
          <h1 className="font-display font-extrabold text-2xl lg:text-3xl text-ink-900">Bons plans</h1>
          <p className="text-sm text-ink-500 mt-1">
            {list.length} bons plans · {active} actifs · {list.reduce((a, b) => a + (b.likeCount || 0), 0)} likes
          </p>
        </div>
      </div>

      <DataTable
        rows={list}
        columns={cols}
        searchKeys={['title', 'description', 'location', 'category']}
        searchPlaceholder="Rechercher…"
        empty="Aucun bon plan partagé."
      />
    </div>
  );
}
