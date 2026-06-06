'use client';
import Link from 'next/link';
import { Plus } from 'lucide-react';

/**
 * Instagram-style story rail. We don't have real ephemeral stories backend,
 * so we re-use the most recent posts with images as visual "stories".
 */
export default function StoriesRail({ posts = [], currentUser }) {
  const stories = (posts || []).filter((p) => p.image).slice(0, 12);

  return (
    <div className="overflow-x-auto rounded-2xl bg-white border border-ink-100 shadow-soft">
      <ul className="flex items-start gap-4 px-4 py-4 min-w-max">
        {/* Your story (create) */}
        {currentUser && (
          <li>
            <Link href="#composer" className="flex flex-col items-center gap-1.5 w-16 group">
              <div className="relative">
                <span className="block h-16 w-16 rounded-full p-[2px] bg-gradient-to-br from-ink-200 to-ink-300 group-hover:from-brand-400 group-hover:to-brand-600 transition">
                  <img
                    src={currentUser.avatar}
                    alt=""
                    className="h-full w-full rounded-full object-cover ring-2 ring-white"
                  />
                </span>
                <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full bg-brand-600 text-white grid place-items-center ring-2 ring-white">
                  <Plus className="h-3 w-3" />
                </span>
              </div>
              <span className="text-[11px] font-semibold text-ink-700 truncate w-full text-center">Votre story</span>
            </Link>
          </li>
        )}

        {stories.map((p) => (
          <li key={p.id}>
            <Link href={`#post-${p.id}`} className="flex flex-col items-center gap-1.5 w-16 group">
              <span className="block h-16 w-16 rounded-full p-[2px] bg-gradient-to-br from-amber-400 via-rose-500 to-fuchsia-600 group-hover:from-amber-500 group-hover:via-rose-600 group-hover:to-fuchsia-700 transition">
                <img
                  src={p.author?.avatar}
                  alt=""
                  className="h-full w-full rounded-full object-cover ring-2 ring-white"
                />
              </span>
              <span className="text-[11px] font-semibold text-ink-700 truncate w-full text-center">
                {p.author?.name?.split(' ')[0] || 'Anon'}
              </span>
            </Link>
          </li>
        ))}

        {stories.length === 0 && (
          <li className="py-2 text-xs text-ink-400">Aucune story pour le moment.</li>
        )}
      </ul>
    </div>
  );
}
