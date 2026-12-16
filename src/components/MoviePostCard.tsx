import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crown,
  Eye,
  HardDrive,
  Lock,
  Pin,
  Play,
} from 'lucide-react';
import { formatRelativeDate } from '../lib/firestoreService';
import { SmartImage } from './SmartImage';
import type { Episode, Movie, WatchTarget } from '../types/models';

interface MoviePostCardProps {
  movie: Movie;
  isVip: boolean;
  onTriggerWatch: (target: WatchTarget) => void;
  onRequestVip: () => void;
}

export const MoviePostCard: React.FC<MoviePostCardProps> = ({
  movie,
  isVip,
  onTriggerWatch,
  onRequestVip,
}) => {
  const episodes = movie.episodes || [];
  const [showAllEpisodes, setShowAllEpisodes] = useState(episodes.length <= 6);

  const visibleEpisodes = showAllEpisodes ? episodes : episodes.slice(0, 4);

  const handleMovieClick = () => {
    if (movie.isVipOnly && !isVip) {
      onRequestVip();
      return;
    }
    const fallbackUrl = movie.primaryUrl || episodes[0]?.primaryUrl || '';
    const fallbackBackup = movie.backupUrl || episodes[0]?.backupUrl || '';
    onTriggerWatch({
      movieId: movie.id,
      movieTitle: movie.khmerTitle ? `${movie.khmerTitle} — ${movie.title}` : movie.title,
      primaryUrl: fallbackUrl,
      backupUrl: fallbackBackup,
      provider: movie.provider || episodes[0]?.provider || 'google_drive',
      isVipOnly: movie.isVipOnly,
    });
  };

  const handleEpisodeClick = (ep: Episode) => {
    const locked = (movie.isVipOnly || ep.isVipOnly) && !isVip;
    if (locked) {
      onRequestVip();
      return;
    }
    onTriggerWatch({
      movieId: movie.id,
      movieTitle: movie.khmerTitle || movie.title,
      episodeTitle: ep.title,
      primaryUrl: ep.primaryUrl,
      backupUrl: ep.backupUrl,
      provider: ep.provider,
      isVipOnly: movie.isVipOnly || ep.isVipOnly,
    });
  };

  const providerLabel =
    movie.provider === 'terabox'
      ? 'TeraBox'
      : movie.provider === 'google_drive'
      ? 'Google Drive'
      : 'Direct Mirror';

  return (
    <article
      id={`post-${movie.id}`}
      className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] overflow-hidden transition-colors"
    >
      {/* Thumbnail Banner (Clickable) */}
      <button
        type="button"
        onClick={handleMovieClick}
        className="relative block w-full text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2AABEE]"
      >
        <div className="aspect-video w-full overflow-hidden bg-slate-200 dark:bg-[#0E1621]">
          <SmartImage
            src={movie.thumbnail}
            alt={movie.title}
            fallbackLabel={movie.khmerTitle || movie.title}
            className="w-full h-full object-cover group-hover:scale-[1.015] transition-transform duration-300"
          />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent flex items-end justify-between p-4">
          <div className="flex items-center gap-2 text-white text-xs font-medium">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#2AABEE] text-[#0E1621] shadow-md group-hover:scale-105 transition-transform">
              {movie.isVipOnly && !isVip ? <Lock className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </span>
            <span className="drop-shadow-sm">
              {movie.isVipOnly && !isVip
                ? 'VIP Only · Tap to Unlock'
                : isVip
                ? `Instant ${providerLabel} Access`
                : `Watch via ${providerLabel}`}
            </span>
          </div>

          {movie.quality && (
            <span className="text-xs font-mono font-semibold text-white/95 bg-black/55 backdrop-blur-sm px-2.5 py-1 rounded-md">
              {movie.quality}
            </span>
          )}
        </div>
      </button>

      {/* Channel Message Content */}
      <div className="p-4 sm:p-5 space-y-3.5">
        {/* Quiet Metadata Line (Zero-Pill Discipline) */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-1.5">
            {movie.isPinned && (
              <>
                <span className="inline-flex items-center gap-1 font-semibold text-[#0088CC] dark:text-[#2AABEE]">
                  <Pin className="w-3.5 h-3.5" />
                  Pinned
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{movie.type === 'series' ? 'Series' : 'Movie'}</span>
            <span aria-hidden="true">·</span>
            <span>{movie.category}</span>
            {movie.year && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{movie.year}</span>
              </>
            )}
            {movie.isVipOnly && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                  <Crown className="w-3.5 h-3.5" />
                  VIP Exclusive
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 font-mono tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" />
              {movie.views.toLocaleString()}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeDate(movie.createdAt)}</span>
          </div>
        </div>

        {/* Clickable Movie Title (Triggers Pre-Link Ad for Free / Instant Link for VIP) */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={handleMovieClick}
            className="text-left group focus:outline-none"
          >
            {movie.khmerTitle && (
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50 group-hover:text-[#0088CC] dark:group-hover:text-[#2AABEE] transition-colors leading-snug">
                {movie.khmerTitle}
              </h2>
            )}
            <h3
              className={`${
                movie.khmerTitle
                  ? 'text-sm font-medium text-slate-600 dark:text-slate-300'
                  : 'text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50'
              } group-hover:text-[#0088CC] dark:group-hover:text-[#2AABEE] transition-colors`}
            >
              {movie.title}
            </h3>
          </button>

          {movie.description && (
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
              {movie.description}
            </p>
          )}
        </div>

        {/* Unboxed Tags */}
        {movie.tags && movie.tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#0088CC] dark:text-[#2AABEE]/90">
            {movie.tags.map((tag) => (
              <span key={tag}>#{tag.replace(/\s+/g, '')}</span>
            ))}
          </div>
        )}

        {/* Episode List (For Series) OR Primary Watch CTA (For Single Movie) */}
        {episodes.length > 0 ? (
          <div className="pt-2 border-t border-slate-200 dark:border-white/10 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span>Episodes ({episodes.length})</span>
              <span className="font-normal text-slate-500 dark:text-slate-400">
                {isVip ? 'VIP Direct Open' : 'Tap episode to watch'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {visibleEpisodes.map((ep) => {
                const locked = (movie.isVipOnly || ep.isVipOnly) && !isVip;
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => handleEpisodeClick(ep)}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 min-h-[46px] rounded-xl border text-left transition-colors ${
                      locked
                        ? 'border-amber-500/30 bg-amber-500/[0.06] hover:bg-amber-500/10 text-slate-800 dark:text-slate-100'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] hover:border-[#2AABEE]/50 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          locked
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : 'bg-[#2AABEE]/15 text-[#0088CC] dark:text-[#2AABEE]'
                        }`}
                      >
                        {locked ? <Lock className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-medium truncate">{ep.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {ep.provider === 'terabox' ? 'TeraBox' : 'Google Drive'}
                          {ep.duration ? ` · ${ep.duration}` : ''}
                          {ep.isVipOnly ? ' · VIP' : ''}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {episodes.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAllEpisodes((v) => !v)}
                className="w-full py-2 text-xs font-medium text-[#0088CC] dark:text-[#2AABEE] hover:underline inline-flex items-center justify-center gap-1"
              >
                {showAllEpisodes ? (
                  <>
                    Show fewer episodes <ChevronUp className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    Show all {episodes.length} episodes <ChevronDown className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            )}
          </div>
        ) : (
          <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleMovieClick}
              className={`flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                movie.isVipOnly && !isVip
                  ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                  : 'bg-[#0088CC] hover:bg-[#0077B3] text-white'
              }`}
            >
              {movie.isVipOnly && !isVip ? (
                <>
                  <Crown className="w-4 h-4" />
                  Unlock with VIP Pass
                </>
              ) : (
                <>
                  <HardDrive className="w-4 h-4" />
                  Watch on {providerLabel}
                </>
              )}
            </button>

            {movie.backupUrl && !(movie.isVipOnly && !isVip) && (
              <button
                type="button"
                onClick={() =>
                  onTriggerWatch({
                    movieId: movie.id,
                    movieTitle: movie.khmerTitle || movie.title,
                    primaryUrl: movie.backupUrl!,
                    backupUrl: movie.primaryUrl,
                    provider: movie.provider === 'google_drive' ? 'terabox' : 'google_drive',
                    isVipOnly: movie.isVipOnly,
                  })
                }
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 text-xs font-medium whitespace-nowrap transition-colors"
              >
                Backup Link ({movie.provider === 'google_drive' ? 'TeraBox' : 'Google Drive'})
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
};
