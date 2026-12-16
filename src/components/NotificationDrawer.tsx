import React from 'react';
import { Bell, Clapperboard, Crown, Megaphone, Sparkles, X } from 'lucide-react';
import { formatRelativeDate } from '../lib/firestoreService';
import type { AnnouncementItem } from '../types/models';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  announcements: AnnouncementItem[];
  onSelectMovieId?: (movieId: string) => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
  announcements,
  onSelectMovieId,
}) => {
  if (!isOpen) return null;

  const getIcon = (kind: AnnouncementItem['kind']) => {
    switch (kind) {
      case 'new_movie':
        return <Clapperboard className="w-4 h-4 text-[#0088CC] dark:text-[#2AABEE]" />;
      case 'new_episode':
        return <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
      case 'vip_promo':
        return <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      default:
        return <Megaphone className="w-4 h-4 text-slate-600 dark:text-slate-300" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Channel notifications"
    >
      <div className="w-full max-w-md h-full bg-white dark:bg-[#17212B] border-l border-slate-200 dark:border-white/10 flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-[#0088CC] dark:text-[#2AABEE]" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Channel Updates
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-white/10">
          {announcements.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Bell className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No announcements yet
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                New episodes, movie drops, and channel updates will appear here in real time.
              </p>
            </div>
          ) : (
            announcements.map((item) => (
              <div key={item.id} className="p-4 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#0E1621] flex items-center justify-center shrink-0 mt-0.5">
                    {getIcon(item.kind)}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {item.title}
                      </h4>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.message}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        {formatRelativeDate(item.createdAt)}
                      </span>
                      {item.movieId && onSelectMovieId && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectMovieId(item.movieId!);
                            onClose();
                          }}
                          className="text-xs font-medium text-[#0088CC] dark:text-[#2AABEE] hover:underline"
                        >
                          Jump to post
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
