'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  CalendarDays,
  Clock,
  HeartHandshake,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Plus,
  TrendingUp,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import InstaPostCard from '@/components/feature/InstaPostCard';
import StoriesRail from '@/components/feature/StoriesRail';
import PostComposer from '@/components/feature/PostComposer';
import UserSearchInput from '@/components/feature/UserSearchInput';
import { PostSkeleton } from '@/components/ui/Skeleton';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { api } from '@/lib/api';
import { mockPosts } from '@/lib/mock-fallback';

const trending = [
  ['Premium Visa', '124 posts', 'bg-sky-100 text-sky-700'],
  ['Ecoles internationales', '89 posts', 'bg-emerald-100 text-emerald-700'],
  ['Achat immobilier PDS', '73 posts', 'bg-amber-100 text-amber-700'],
  ['Conduite a gauche', '41 posts', 'bg-violet-100 text-violet-700'],
  ['MCB vs SBM', '38 posts', 'bg-rose-100 text-rose-700'],
];

const activeMembers = [
  ['Claire Vidal', 'u-claire', 'Tamarin', '1438761681033-6461ffad8d80'],
  ['Marc Dupont', 'u-marc', 'Grand Baie', '1507003211169-0a1dd7228f2d'],
  ['Sophie Martin', 'u-sophie', 'Flic-en-Flac', '1544005313-94ddf0286df2'],
  ['Alexandre Noel', 'u-alex', 'Moka', '1500648767791-00dcc994a43e'],
  ['Nadia Perrin', 'u-nadia', 'Curepipe', '1494790108377-be9c29b29330'],
];

export default function CommunityPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [posts, setPosts] = useState(null);
  const [events, setEvents] = useState(null);
  const [tab, setTab] = useState('feed'); // feed | events
  const [showCreateEvent, setShowCreateEvent] = useState(false);

  useEffect(() => {
    api.posts().then((d) => setPosts(d.posts)).catch(() => setPosts(mockPosts));
    api.events({ from: new Date().toISOString() }).then((d) => setEvents(d.events || [])).catch(() => setEvents([]));
  }, []);

  async function handleJoin(id) {
    try {
      const { event, joined } = await api.joinEvent(id);
      setEvents((curr) => (curr || []).map((e) => (e.id === id ? { ...event, attendeeCount: (event.attendeeIds || []).length, joined } : e)));
    } catch (err) {
      alert(err.message);
    }
  }
  async function handleCreateEvent(payload) {
    const { event } = await api.createEvent(payload);
    setEvents((curr) => [{ ...event, attendeeCount: 1, author: { id: user?.id, name: user?.name, avatar: user?.avatar } }, ...(curr || [])]);
  }

  return (
    <div className="mx-auto max-w-7xl animate-fadeIn">
      <div className="overflow-hidden rounded-[2rem] border border-ink-100 bg-[#f4f7fb] shadow-soft">
        <header className="sticky top-0 z-20 border-b border-ink-100 bg-white/95 px-4 py-3 backdrop-blur lg:px-6">
          <div className="flex items-center gap-3">
            <Link href="/community" className="flex shrink-0 items-center gap-2">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-700 text-white shadow-soft">
                <Users className="h-5 w-5" />
              </span>
              <span className="hidden font-display text-xl font-extrabold text-ink-950 sm:inline">
                Community.
              </span>
            </Link>

            <UserSearchInput
              placeholder="Rechercher amis, groupes, sujets"
              className="mx-auto hidden w-full max-w-xl md:block"
            />

            <div className="ml-auto flex items-center gap-2">
              <button className="grid h-10 w-10 place-items-center rounded-full bg-ink-50 text-ink-700 transition hover:bg-ink-100" aria-label="Messages">
                <MessageCircle className="h-4 w-4" />
              </button>
              <button className="grid h-10 w-10 place-items-center rounded-full bg-ink-50 text-ink-700 transition hover:bg-ink-100" aria-label="Notifications">
                <Bell className="h-4 w-4" />
              </button>
              {user?.avatar && (
                <img src={user.avatar} alt="" className="h-10 w-10 rounded-full object-cover ring-2 ring-white shadow-soft" />
              )}
            </div>
          </div>
          <UserSearchInput
            placeholder="Rechercher amis, groupes, sujets"
            className="mt-3 md:hidden"
          />
        </header>

        <div className="grid gap-5 px-4 py-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:px-6">
          <main className="min-w-0 space-y-4">
            <section className="rounded-3xl border border-white bg-white/95 p-5 shadow-soft">
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-xs font-extrabold uppercase text-brand-700">
                    <HeartHandshake className="h-3.5 w-3.5" />
                    OMEGA Community
                  </div>
                  <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-ink-950 lg:text-4xl">
                    {t('community.title')}
                  </h1>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-600">
                    {t('community.subtitle')}
                  </p>
                </div>
              </div>
            </section>

            {/* Feed / Events switcher */}
            <div className="inline-flex rounded-2xl bg-white border border-ink-100 p-1 shadow-soft">
              <button
                onClick={() => setTab('feed')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${tab === 'feed' ? 'bg-ink-950 text-white' : 'text-ink-600 hover:bg-ink-50'}`}
              >
                <UsersRound className="h-4 w-4" /> Fil d activite
              </button>
              <button
                onClick={() => setTab('events')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${tab === 'events' ? 'bg-ink-950 text-white' : 'text-ink-600 hover:bg-ink-50'}`}
              >
                <CalendarDays className="h-4 w-4" /> Évènements
                {events && events.length > 0 && (
                  <span className="inline-flex items-center justify-center h-5 min-w-5 px-1.5 rounded-full bg-brand-500 text-white text-[10px] font-bold">
                    {events.length}
                  </span>
                )}
              </button>
            </div>

            {tab === 'feed' && (
              <>
                {/* Stories rail à la Instagram */}
                <StoriesRail posts={posts || []} currentUser={user} />

                <div id="composer">
                  <PostComposer
                    onPosted={(p) => setPosts((curr) => [p, ...(curr || [])])}
                  />
                </div>

                {posts === null
                  ? Array.from({ length: 3 }).map((_, i) => <PostSkeleton key={i} />)
                  : posts.map((p) => (
                      <InstaPostCard
                        key={p.feedKey || p.id}
                        post={p}
                        onDeleted={(id) => setPosts((curr) => curr.filter((x) => x.id !== id))}
                        onUpdated={(u) => setPosts((curr) => curr.map((x) => (x.id === u.id ? { ...x, ...u } : x)))}
                      />
                    ))}
              </>
            )}

            {tab === 'events' && (
              <EventsList
                events={events}
                onJoin={handleJoin}
                onCreate={() => setShowCreateEvent(true)}
                me={user}
              />
            )}
          </main>

          <aside className="hidden space-y-4 lg:block">
            <div className="rounded-3xl border border-white bg-white/95 p-4 shadow-soft">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-extrabold text-ink-950">Evenements</h3>
                  <p className="mt-1 text-xs leading-5 text-ink-500">
                    Claire et 3 autres membres ont un evenement cette semaine.
                  </p>
                </div>
                <button className="grid h-7 w-7 place-items-center rounded-full text-ink-400 hover:bg-ink-50" aria-label="Options">
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="rounded-3xl border border-white bg-white/95 p-4 shadow-soft">
              <h3 className="mb-3 flex items-center gap-2 font-display text-base font-extrabold text-ink-950">
                <TrendingUp className="h-4 w-4 text-brand-600" />
                Derniere activite
              </h3>
              <ul className="space-y-3">
                {trending.map(([tag, count, tone]) => (
                  <li key={tag} className="flex items-center gap-3">
                    <span className={`grid h-9 w-9 place-items-center rounded-full ${tone}`}>
                      <TrendingUp className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink-800">#{tag}</p>
                      <p className="text-xs text-ink-500">{count}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-3xl border border-white bg-white/95 p-4 shadow-soft">
              <h3 className="mb-3 font-display text-base font-extrabold text-ink-950">Membres actifs</h3>
              <ul className="space-y-2.5">
                {activeMembers.map(([name, uid, loc, id]) => (
                  <li key={uid}>
                    <Link href={`/users/${uid}`} className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-ink-50">
                      <span className="relative shrink-0">
                        <img src={`https://images.unsplash.com/photo-${id}?w=96&q=80`} alt="" className="h-9 w-9 rounded-full object-cover" />
                        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink-900">{name}</p>
                        <p className="flex items-center gap-1 text-xs text-ink-500">
                          <MapPin className="h-3 w-3" />
                          {loc}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-3xl border border-white bg-gradient-to-br from-brand-700 to-sky-600 p-4 text-white shadow-soft">
              <CalendarDays className="h-5 w-5" />
              <h3 className="mt-3 font-display text-lg font-extrabold">Prochain évènement</h3>
              {events && events[0] ? (
                <>
                  <p className="mt-2 text-sm font-bold leading-snug">{events[0].title}</p>
                  <p className="mt-1 text-xs text-white/80">
                    {new Date(events[0].startsAt).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {events[0].location}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm text-white/80">Vendredi à Grand Baie. Rencontres, questions pratiques.</p>
              )}
              <button
                onClick={() => { setTab('events'); setShowCreateEvent(true); }}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold rounded-lg bg-white text-ink-950 px-3 py-1.5 hover:bg-brand-50"
              >
                <Plus className="h-3.5 w-3.5" /> Créer un évènement
              </button>
            </div>
          </aside>
        </div>
      </div>
      <CreateEventModal
        open={showCreateEvent}
        onClose={() => setShowCreateEvent(false)}
        onCreate={handleCreateEvent}
      />
    </div>
  );
}

function EventsList({ events, onJoin, onCreate, me }) {
  if (events === null) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-32 rounded-2xl" />)}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <button
        onClick={onCreate}
        className="w-full rounded-2xl border-2 border-dashed border-ink-200 bg-white/60 px-4 py-5 text-left transition hover:bg-white"
      >
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-100 text-brand-700">
            <Plus className="h-5 w-5" />
          </span>
          <div>
            <p className="font-display font-bold text-ink-950">Créer un évènement</p>
            <p className="text-sm text-ink-500">Apéro, meetup, sortie, sport, networking — partagez-le avec la communauté.</p>
          </div>
        </div>
      </button>

      {events.length === 0 && (
        <div className="rounded-2xl border border-ink-100 bg-white p-8 text-center text-sm text-ink-500 shadow-soft">
          Aucun évènement à venir. Soyez le premier à en créer un !
        </div>
      )}

      {events.map((event) => <EventCard key={event.id} event={event} me={me} onJoin={onJoin} />)}
    </div>
  );
}

function EventCard({ event, me, onJoin }) {
  const isAttending = me && (event.attendeeIds || []).includes(me.id);
  const start = new Date(event.startsAt);
  const isFull = event.maxAttendees && (event.attendeeIds || []).length >= event.maxAttendees && !isAttending;
  return (
    <article className="overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft transition hover:shadow-card">
      {event.image && (
        <div className="relative h-40 bg-ink-100">
          <img src={event.image} alt="" className="h-full w-full object-cover" />
          {event.category && (
            <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-800">
              {event.category}
            </span>
          )}
        </div>
      )}
      <div className="p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex-1">
            <h3 className="font-display text-lg font-bold text-ink-950">{event.title}</h3>
            <p className="mt-2 text-sm leading-6 text-ink-700 line-clamp-3">{event.description}</p>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-ink-500">
              <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> {start.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
              <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {start.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
              <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {event.location}</span>
              <span className="inline-flex items-center gap-1"><UsersRound className="h-3.5 w-3.5" /> {event.attendeeCount || (event.attendeeIds || []).length} participants{event.maxAttendees ? ` / ${event.maxAttendees}` : ''}</span>
            </div>
            {event.author && (
              <div className="mt-3 flex items-center gap-2 text-xs">
                <img src={event.author.avatar} alt="" className="h-6 w-6 rounded-full object-cover" />
                <span className="text-ink-600">Par <Link href={`/users/${event.author.id}`} className="font-bold text-ink-900 hover:text-brand-700">{event.author.name}</Link></span>
                {event.price > 0 && <span className="ml-2 font-bold text-emerald-700">{event.price} MUR</span>}
                {!event.price && <span className="ml-2 font-bold text-brand-700">Gratuit</span>}
              </div>
            )}
          </div>
          <button
            onClick={() => onJoin(event.id)}
            disabled={isFull}
            className={`shrink-0 h-10 px-4 rounded-xl text-sm font-bold transition ${
              isAttending
                ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                : isFull
                ? 'bg-ink-100 text-ink-400 cursor-not-allowed'
                : 'bg-ink-950 text-white hover:bg-ink-800'
            }`}
          >
            {isFull ? 'Complet' : isAttending ? 'Je participe ✓' : 'Participer'}
          </button>
        </div>
      </div>
    </article>
  );
}

function CreateEventModal({ open, onClose, onCreate }) {
  const [form, setForm] = useState({
    title: '', description: '', location: '', startsAt: '', category: 'meetup',
    image: '', price: '', maxAttendees: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setForm({ title: '', description: '', location: '', startsAt: '', category: 'meetup', image: '', price: '', maxAttendees: '' });
    setError(null);
  }, [open]);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onCreate({
        ...form,
        price: form.price ? Number(form.price) : null,
        maxAttendees: form.maxAttendees ? Number(form.maxAttendees) : null,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Erreur lors de la creation');
    } finally {
      setSaving(false);
    }
  }

  const update = (k, v) => setForm((c) => ({ ...c, [k]: v }));

  return (
    <Modal open={open} onClose={onClose} title="Créer un évènement" subtitle="Partagez votre apéro, meetup, sortie sport avec la communauté." maxWidth="max-w-2xl">
      <form onSubmit={submit} className="space-y-4">
        {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-ink-700">Titre *</label>
          <input
            required
            value={form.title}
            onChange={(e) => update('title', e.target.value)}
            placeholder="Apéro expats Grand Baie"
            className="h-10 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-ink-700">Description *</label>
          <textarea
            required
            rows={4}
            value={form.description}
            onChange={(e) => update('description', e.target.value)}
            placeholder="Ce qu il faut savoir, le programme, qui peut venir..."
            className="w-full resize-none rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-700">Date & heure *</label>
            <input
              type="datetime-local"
              required
              value={form.startsAt}
              onChange={(e) => update('startsAt', e.target.value)}
              className="h-10 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-700">Lieu *</label>
            <input
              required
              value={form.location}
              onChange={(e) => update('location', e.target.value)}
              placeholder="Le Banana Beach Club, Grand Baie"
              className="h-10 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-700">Catégorie</label>
            <select
              value={form.category}
              onChange={(e) => update('category', e.target.value)}
              className="h-10 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
            >
              <option value="meetup">Meetup / Apéro</option>
              <option value="sport">Sport</option>
              <option value="culture">Culture</option>
              <option value="networking">Networking</option>
              <option value="family">Famille / Enfants</option>
              <option value="other">Autre</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-700">Prix (MUR, 0 = gratuit)</label>
            <input
              type="number"
              min={0}
              value={form.price}
              onChange={(e) => update('price', e.target.value)}
              className="h-10 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-700">Places max</label>
            <input
              type="number"
              min={1}
              value={form.maxAttendees}
              onChange={(e) => update('maxAttendees', e.target.value)}
              className="h-10 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
            />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-ink-700">URL d image (optionnel)</label>
          <input
            type="url"
            value={form.image}
            onChange={(e) => update('image', e.target.value)}
            placeholder="https://..."
            className="h-10 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
          />
        </div>
        <div className="flex justify-end gap-2 border-t border-ink-100 pt-3">
          <button type="button" onClick={onClose} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-ink-700 hover:bg-ink-100">
            <X className="h-4 w-4" /> Annuler
          </button>
          <Button type="submit" loading={saving}>Créer l évènement</Button>
        </div>
      </form>
    </Modal>
  );
}
