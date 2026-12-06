'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { MessageSquare, ArrowRight, Briefcase, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { timeAgo } from '@/lib/utils';
import { getSocket } from '@/lib/socket';
import { leadChatPath } from '@/lib/lead-chat-link';

export default function MessagesPage() {
  return (
    <Suspense fallback={<div className="text-ink-500 text-sm p-6">Chargement…</div>}>
      <MessagesInner />
    </Suspense>
  );
}

function MessagesInner() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') === 'services' ? 'services' : 'users';
  const [tab, setTab] = useState(initialTab);
  const [list, setList] = useState(null);
  const [serviceChats, setServiceChats] = useState(null);

  // Load both lists in parallel; failures are non-fatal (the empty card handles it).
  useEffect(() => {
    if (!user) return;
    api.conversations()
      .then((d) => setList(d.conversations || []))
      .catch(() => setList([]));
    api.myLeadChats()
      .then((d) => setServiceChats(d.chats || []))
      .catch(() => setServiceChats([]));
  }, [user]);

  // Realtime: bump conversation on new message
  useEffect(() => {
    if (!user) return;
    const s = getSocket();
    if (!s) return;
    const handler = ({ conversationId, message }) => {
      setList((curr) => {
        if (!curr) return curr;
        const idx = curr.findIndex((c) => c.id === conversationId);
        if (idx === -1) {
          api.conversations().then((d) => setList(d.conversations || [])).catch(() => {});
          return curr;
        }
        const next = curr.slice();
        next[idx] = {
          ...next[idx],
          lastMessage: message,
          lastMessageAt: message.createdAt,
          unread: next[idx].unread + (message.senderId !== user.id ? 1 : 0),
        };
        next.sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
        return next;
      });
    };
    const onDeleted = ({ conversationId }) => {
      setList((curr) => (curr ? curr.filter((c) => c.id !== conversationId) : curr));
    };
    s.on('conversation:bump',    handler);
    s.on('conversation:deleted', onDeleted);
    return () => {
      s.off('conversation:bump',    handler);
      s.off('conversation:deleted', onDeleted);
    };
  }, [user]);

  const unreadUsers = useMemo(() => (list || []).reduce((a, c) => a + (c.unread || 0), 0), [list]);
  const unreadServices = useMemo(
    () => (serviceChats || []).reduce((a, c) => a + (c.unread || 0), 0),
    [serviceChats],
  );

  if (loading) return null;
  if (!user) {
    return (
      <div className="max-w-2xl mx-auto text-center py-16 animate-fadeIn">
        <MessageSquare className="h-10 w-10 mx-auto text-ink-300" />
        <h1 className="font-display font-bold text-2xl mt-4">Messagerie</h1>
        <p className="text-ink-600 mt-2">Connectez-vous pour discuter avec la communauté.</p>
        <Link href="/login" className="inline-flex mt-4 h-11 px-5 items-center bg-ink-900 text-white rounded-xl font-semibold hover:bg-ink-800">
          Se connecter
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto animate-fadeIn">
      <div className="flex items-center gap-2 text-brand-700 mb-2">
        <MessageSquare className="h-4 w-4" />
        <span className="text-xs font-bold uppercase tracking-[0.18em]">OMEGA Messenger</span>
      </div>
      <h1 className="font-display font-extrabold text-3xl lg:text-4xl tracking-tight">Messages</h1>
      <p className="text-ink-600 mt-1">Discutez en direct avec la communauté et vos prestataires.</p>

      {/* Tab switcher: users <-> services */}
      <div className="mt-6 inline-flex rounded-2xl bg-ink-100 p-1 shadow-soft">
        <TabButton
          active={tab === 'users'}
          onClick={() => { setTab('users'); router.replace('/messages'); }}
          icon={Users}
          label="Communauté"
          badge={unreadUsers}
        />
        <TabButton
          active={tab === 'services'}
          onClick={() => { setTab('services'); router.replace('/messages?tab=services'); }}
          icon={Briefcase}
          label="Services"
          badge={unreadServices}
        />
      </div>

      <div className="mt-4 rounded-2xl bg-white border border-ink-100 shadow-soft overflow-hidden">
        {tab === 'users' ? (
          <UserConversationsList list={list} />
        ) : (
          <ServiceChatsList chats={serviceChats} />
        )}
      </div>
    </div>
  );
}

function TabButton({ active, onClick, icon: Icon, label, badge }) {
  return (
    <button
      onClick={onClick}
      className={`relative inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
        active ? 'bg-white text-ink-900 shadow-soft' : 'text-ink-600 hover:text-ink-800'
      }`}
    >
      <Icon className="h-4 w-4" />
      {label}
      {badge > 0 && (
        <span className="inline-flex items-center justify-center h-5 min-w-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </button>
  );
}

function UserConversationsList({ list }) {
  if (list === null) {
    return (
      <ul className="divide-y divide-ink-100">
        {Array.from({ length: 4 }).map((_, i) => (
          <li key={i} className="flex items-center gap-3 px-4 py-4">
            <div className="skeleton h-12 w-12 rounded-full" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-3 w-1/3" />
              <div className="skeleton h-3 w-2/3" />
            </div>
          </li>
        ))}
      </ul>
    );
  }
  if (!list.length) {
    return (
      <div className="p-10 text-center text-ink-500">
        <MessageSquare className="h-10 w-10 mx-auto text-ink-300" />
        <p className="mt-3 font-display font-bold text-ink-900">Aucune conversation</p>
        <p className="text-sm">Visitez un profil utilisateur et cliquez « Message » pour démarrer.</p>
      </div>
    );
  }
  return (
    <ul className="divide-y divide-ink-100">
      {list.map((c) => (
        <li key={c.id}>
          <Link
            href={`/messages/${c.id}`}
            className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-50/60 transition"
          >
            <img src={c.peer?.avatar} alt="" className="h-12 w-12 rounded-full object-cover ring-2 ring-white shadow-soft" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold text-ink-900 truncate">{c.peer?.name}</p>
                <span className="text-[11px] text-ink-400 shrink-0">{timeAgo(c.lastMessageAt)}</span>
              </div>
              <div className="flex items-center justify-between gap-3 mt-0.5">
                <p className="text-xs text-ink-500 truncate">
                  {c.lastMessage ? c.lastMessage.body : <em>Aucun message</em>}
                </p>
                {c.unread > 0 && (
                  <span className="inline-flex items-center justify-center h-5 min-w-5 px-1.5 rounded-full bg-brand-600 text-white text-[10px] font-bold">
                    {c.unread}
                  </span>
                )}
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-ink-300" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ServiceChatsList({ chats }) {
  if (chats === null) {
    return (
      <ul className="divide-y divide-ink-100">
        {Array.from({ length: 3 }).map((_, i) => (
          <li key={i} className="flex items-center gap-3 px-4 py-4">
            <div className="skeleton h-12 w-12 rounded-xl" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-3 w-1/3" />
              <div className="skeleton h-3 w-2/3" />
            </div>
          </li>
        ))}
      </ul>
    );
  }
  if (!chats.length) {
    return (
      <div className="p-10 text-center text-ink-500">
        <Briefcase className="h-10 w-10 mx-auto text-ink-300" />
        <p className="mt-3 font-display font-bold text-ink-900">Aucun message service</p>
        <p className="text-sm">Demandez un devis sur l&apos;annuaire des services pour démarrer un échange.</p>
        <Link href="/services" className="inline-flex mt-4 h-10 px-4 items-center rounded-xl bg-brand-600 text-white font-semibold text-sm hover:bg-brand-700">
          Parcourir les services
        </Link>
      </div>
    );
  }
  return (
    <ul className="divide-y divide-ink-100">
      {chats.map((chat) => (
        <li key={chat.id}>
          <Link
            href={leadChatPath(chat.id, chat.chatToken)}
            className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-50/60 transition"
          >
            <div className="h-12 w-12 rounded-xl bg-brand-50 grid place-items-center text-brand-700 ring-2 ring-white shadow-soft shrink-0">
              <Briefcase className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold text-ink-900 truncate">
                  {chat.service?.name || 'Service'}
                </p>
                <span className="text-[11px] text-ink-400 shrink-0">
                  {timeAgo(chat.lastMessage?.createdAt || chat.updatedAt || chat.createdAt)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 mt-0.5">
                <p className="text-xs text-ink-500 truncate">
                  <span className="font-semibold text-brand-700 uppercase tracking-wide text-[10px] mr-2">
                    {chat.service?.category || 'Service'}
                  </span>
                  {chat.lastMessage?.body || chat.message || 'Ouvrir la conversation'}
                </p>
                {chat.unread > 0 && (
                  <span className="inline-flex items-center justify-center h-5 min-w-5 px-1.5 rounded-full bg-brand-600 text-white text-[10px] font-bold">
                    {chat.unread}
                  </span>
                )}
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-ink-300" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
