'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, MessageCircle, Send, Bookmark, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import { timeAgo, cn } from '@/lib/utils';
import EditPostModal from '@/components/feature/EditPostModal';
import CommentsSection from '@/components/feature/CommentsSection';

/**
 * Instagram-style post card: full-bleed image, double-tap to like,
 * heart burst animation, action bar with heart/comment/share/save,
 * inline comments preview, optimistic UI.
 */
export default function InstaPostCard({ post: initial, onDeleted, onUpdated }) {
  const { user, isAdmin } = useAuth();
  const [post, setPost] = useState(initial);
  const [liked, setLiked] = useState(initial.liked || false);
  const [likes, setLikes] = useState(initial.likes || 0);
  const [saved, setSaved] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsCount, setCommentsCount] = useState(initial.comments || 0);
  const [showHeart, setShowHeart] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const lastTapRef = useRef(0);
  const menuRef = useRef(null);

  useEffect(() => {
    setPost(initial);
    setLiked(initial.liked || false);
    setLikes(initial.likes || 0);
    setCommentsCount(initial.comments || 0);
  }, [initial]);

  useEffect(() => {
    const onDoc = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenuOpen(false);
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  async function toggleLike() {
    if (!user) return;
    const wasLiked = liked;
    setLiked(!wasLiked);
    setLikes((n) => n + (wasLiked ? -1 : 1));
    try { await api.likePost(post.id); }
    catch { setLiked(wasLiked); setLikes((n) => n + (wasLiked ? 1 : -1)); }
  }

  function handleImageTap() {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      // Double tap → like + heart burst
      if (!liked) toggleLike();
      setShowHeart(true);
      setTimeout(() => setShowHeart(false), 800);
    }
    lastTapRef.current = now;
  }

  async function handleShare() {
    const url = typeof window !== 'undefined' ? `${window.location.origin}/community#post-${post.id}` : '';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'OMEGA — Communauté', text: post.content?.slice(0, 100), url });
      } else {
        await navigator.clipboard.writeText(url);
        alert('Lien copié !');
      }
    } catch { /* user cancelled */ }
  }

  async function handleDelete() {
    if (!confirm('Supprimer ce post ?')) return;
    try { await api.deletePost(post.id); onDeleted?.(post.id); } catch (e) { alert(e.message); }
  }

  const canEdit = user && (user.id === post.author?.id || isAdmin);

  return (
    <article id={`post-${post.id}`} className="bg-white rounded-2xl border border-ink-100 shadow-soft overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-3">
        <Link href={`/users/${post.author?.id}`} className="flex items-center gap-2.5 min-w-0">
          <div className="relative">
            <span className="block h-9 w-9 rounded-full p-[2px] bg-gradient-to-br from-amber-400 via-rose-500 to-fuchsia-600">
              <img src={post.author?.avatar} alt="" className="h-full w-full rounded-full object-cover ring-2 ring-white" />
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-ink-900 truncate">{post.author?.name || 'Utilisateur'}</p>
            {post.tag && <p className="text-[10px] uppercase tracking-wider text-brand-700 font-bold">#{post.tag}</p>}
          </div>
        </Link>
        <div className="flex items-center gap-3">
          <span className="text-xs text-ink-400">{timeAgo(post.createdAt)}</span>
          {canEdit && (
            <div className="relative" ref={menuRef}>
              <button onClick={() => setMenuOpen((v) => !v)} className="p-1.5 rounded-lg text-ink-500 hover:bg-ink-100">
                <MoreHorizontal className="h-4 w-4" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-9 z-10 w-44 rounded-xl border border-ink-100 bg-white shadow-card overflow-hidden">
                  {user?.id === post.author?.id && (
                    <button onClick={() => { setEditOpen(true); setMenuOpen(false); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-ink-50">
                      <Pencil className="h-3.5 w-3.5" /> Modifier
                    </button>
                  )}
                  <button onClick={handleDelete} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50">
                    <Trash2 className="h-4 w-4" /> Supprimer
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Image (or text-only) */}
      {post.image ? (
        <div
          className="relative bg-ink-100 select-none"
          onClick={handleImageTap}
          style={{ aspectRatio: '4/5' }}
        >
          <img src={post.image} alt="" className="h-full w-full object-cover" draggable={false} />
          <AnimatePresence>
            {showHeart && (
              <motion.div
                key="heart-burst"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1.3, opacity: 0.95 }}
                exit={{ scale: 1.6, opacity: 0 }}
                transition={{ duration: 0.45, ease: 'easeOut' }}
                className="absolute inset-0 grid place-items-center pointer-events-none"
              >
                <Heart className="h-28 w-28 fill-white text-white drop-shadow-[0_8px_24px_rgba(244,63,94,0.6)]" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : (
        <div className="px-4 pt-2 pb-1">
          <p className="text-base text-ink-900 leading-relaxed">{post.content}</p>
        </div>
      )}

      {/* Action bar — Instagram-style */}
      <div className="flex items-center justify-between px-4 pt-3">
        <div className="flex items-center gap-3">
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={toggleLike}
            className={cn('p-1', liked ? 'text-rose-500' : 'text-ink-900 hover:text-ink-600')}
            aria-label="Like"
          >
            <Heart className={cn('h-7 w-7', liked && 'fill-rose-500')} />
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={() => setCommentsOpen((v) => !v)}
            className="p-1 text-ink-900 hover:text-ink-600"
            aria-label="Comments"
          >
            <MessageCircle className="h-7 w-7" />
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={handleShare}
            className="p-1 text-ink-900 hover:text-ink-600"
            aria-label="Share"
          >
            <Send className="h-6 w-6" />
          </motion.button>
        </div>
        <motion.button
          whileTap={{ scale: 0.85 }}
          onClick={() => setSaved((v) => !v)}
          className={cn('p-1', saved ? 'text-ink-900' : 'text-ink-900 hover:text-ink-600')}
          aria-label="Save"
        >
          <Bookmark className={cn('h-6 w-6', saved && 'fill-ink-900')} />
        </motion.button>
      </div>

      {/* Likes count + caption */}
      <div className="px-4 pt-2 pb-3">
        {likes > 0 && (
          <p className="text-sm font-bold text-ink-900">
            {likes.toLocaleString('fr-FR')} {likes > 1 ? 'mentions J&apos;aime' : 'mention J&apos;aime'}
          </p>
        )}
        {post.image && post.content && (
          <p className="text-sm text-ink-900 mt-1.5 leading-relaxed">
            <Link href={`/users/${post.author?.id}`} className="font-bold mr-1.5 hover:underline">{post.author?.name}</Link>
            {post.content}
          </p>
        )}
        {commentsCount > 0 && !commentsOpen && (
          <button
            onClick={() => setCommentsOpen(true)}
            className="text-sm text-ink-500 mt-1.5 hover:text-ink-700"
          >
            Voir les {commentsCount} commentaire{commentsCount > 1 ? 's' : ''}
          </button>
        )}
      </div>

      {/* Inline comments section */}
      {commentsOpen && (
        <div className="border-t border-ink-100 px-4 py-3">
          <CommentsSection postId={post.id} onCountChange={setCommentsCount} />
        </div>
      )}

      {editOpen && (
        <EditPostModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          post={post}
          onUpdated={(p) => { setPost(p); onUpdated?.(p); }}
        />
      )}
    </article>
  );
}
