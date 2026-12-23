import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  HardDrive,
  Lock,
  Pin,
  Play,
  X,
} from 'lucide-react';
import {
  computeDiscountedCoinPrice,
  type ResolvedCoinDiscountEvent,
} from '../lib/coinDiscountEngine';
import {
  buildVideoUnlockKey,
  getSeriesDisplayEpisodes,
  resolveSeriesEpisodeAccess,
} from '../lib/deviceVip';
import { formatRelativeDate } from '../lib/firestoreService';
import { detectVideoProvider, getVideoProviderLabel } from '../lib/smartMovieParser';
import { SmartImage } from './SmartImage';
import type { Episode, Movie, WatchTarget } from '../types/models';

interface DramaDetailModalProps {
  movie: Movie | null;
  isVip: boolean;
  unlockedKeys: Set<string>;
  coinLabel: string;
  coinDiscountEvent?: ResolvedCoinDiscountEvent | null;
  onClose: () => void;
  onTriggerWatch: (target: WatchTarget) => void;
  onRequestVip: () => void;
  onRequestCoinUnlock: (target: WatchTarget) => void;
}

const EPISODE_PAGE_SIZE = 30;

export const DramaDetailModal: React.FC<DramaDetailModalProps> = ({
  movie,
  isVip,
  unlockedKeys,
  coinLabel,
  coinDiscountEvent,
  onClose,
  onTriggerWatch,
  onRequestVip,
  onRequestCoinUnlock,
}) => {
  const [epRangeIndex, setEpRangeIndex] = useState(0);

  useEffect(() => {
    setEpRangeIndex(0);
  }, [movie?.id]);

  useEffect(() => {
    if (!movie) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [movie, onClose]);

  const episodes = useMemo(() => (movie ? getSeriesDisplayEpisodes(movie) : []), [movie]);
  const episodeRanges = useMemo(() => {
    if (episodes.length <= EPISODE_PAGE_SIZE) return [];
    const ranges: Array<{ label: string; start: number; end: number }> = [];
    for (let i = 0; i < episodes.length; i += EPISODE_PAGE_SIZE) {
      const start = i;
      const end = Math.min(episodes.length, i + EPISODE_PAGE_SIZE);
      ranges.push({ label: `${start + 1}–${end}`, start, end });
    }
    return ranges;
  }, [episodes.length]);

  if (!movie) return null;

  const movieUnlockKey = buildVideoUnlockKey(movie.id);
  const rawMovieCoinPrice = Math.max(0, Number(movie.coinPrice) || 0);
  const moviePricing = computeDiscountedCoinPrice(rawMovieCoinPrice, coinDiscountEvent, movie.id);
  const movieCoinPrice = moviePricing.finalPrice;
  const movieUnlockedByCoins = unlockedKeys.has(movieUnlockKey);
  const movieVipLocked = movie.isVipOnly && !isVip;
  const movieCoinLocked = !movieVipLocked && movieCoinPrice > 0 && !isVip && !movieUnlockedByCoins;
  const isMovieInActiveEvent = Boolean(
    coinDiscountEvent &&
      coinDiscountEvent.status === 'active' &&
      coinDiscountEvent.discountedMovieIds.has(movie.id)
  );

  const providerLabel = getVideoProviderLabel(movie.provider || episodes[0]?.provider);
  const backupProviderLabel = movie.backupUrl
    ? getVideoProviderLabel(detectVideoProvider(movie.backupUrl))
    : '';

  const buildMovieWatchTarget = (useBackup = false): WatchTarget => {
    const fallbackPrimary = movie.primaryUrl || episodes[0]?.primaryUrl || '';
    const fallbackBackup = movie.backupUrl || episodes[0]?.backupUrl || '';
    const resolvedPrimary = useBackup && fallbackBackup ? fallbackBackup : fallbackPrimary;
    const resolvedBackup = useBackup ? fallbackPrimary : fallbackBackup;
    const detectedBackupProvider = useBackup && fallbackBackup ? detectVideoProvider(fallbackBackup) : null;
    return {
      movieId: movie.id,
      movieTitle: movie.khmerTitle ? `${movie.khmerTitle} — ${movie.title}` : movie.title,
      primaryUrl: resolvedPrimary,
      backupUrl: resolvedBackup,
      provider:
        detectedBackupProvider ||
        movie.provider ||
        episodes[0]?.provider ||
        detectVideoProvider(resolvedPrimary),
      isVipOnly: movie.isVipOnly,
      coinPrice: movieCoinPrice,
      originalCoinPrice: moviePricing.hasDiscount ? moviePricing.originalPrice : undefined,
      discountLabel: moviePricing.hasDiscount ? moviePricing.discountBadge : undefined,
      unlockKey: movieUnlockKey,
    };
  };

  const handleMovieClick = (useBackup = false) => {
    if (movieVipLocked) {
      onClose();
      onRequestVip();
      return;
    }
    const target = buildMovieWatchTarget(useBackup);
    if (movieCoinLocked) {
      onClose();
      onRequestCoinUnlock(target);
      return;
    }
    onClose();
    onTriggerWatch(target);
  };

  const handleEpisodeClick = (ep: Episode) => {
    const access = resolveSeriesEpisodeAccess(movie, ep);
    const vipLocked = access.isVipOnly && !isVip;
    if (vipLocked) {
      onClose();
      onRequestVip();
      return;
    }
    const epPricing = computeDiscountedCoinPrice(access.baseCoinPrice, coinDiscountEvent, movie.id);
    const effectivePrice = epPricing.finalPrice;
    const epUnlockKey = buildVideoUnlockKey(movie.id, ep.id);
    const alreadyUnlocked =
      isVip || unlockedKeys.has(epUnlockKey) || (access.usesMovieUnlockKey && movieUnlockedByCoins);

    const target: WatchTarget = {
      movieId: movie.id,
      episodeId: ep.id,
      movieTitle: movie.khmerTitle || movie.title,
      episodeTitle: ep.title,
      primaryUrl: ep.primaryUrl,
      backupUrl: ep.backupUrl,
      provider: ep.provider,
      isVipOnly: access.isVipOnly,
      coinPrice: effectivePrice,
      originalCoinPrice: epPricing.hasDiscount ? epPricing.originalPrice : undefined,
      discountLabel: epPricing.hasDiscount ? epPricing.discountBadge : undefined,
      unlockKey: access.usesMovieUnlockKey ? movieUnlockKey : epUnlockKey,
    };

    if (effectivePrice > 0 && !alreadyUnlocked) {
      onClose();
      onRequestCoinUnlock(target);
      return;
    }
    onClose();
    onTriggerWatch(target);
  };

  const activeRange = episodeRanges[epRangeIndex];
  const visibleEpisodes = activeRange
    ? episodes.slice(activeRange.start, activeRange.end)
    : episodes;

  return (
    <div
      className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={movie.khmerTitle || movie.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141821] shadow-2xl">
        {/* Sticky Top Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-white/95 dark:bg-[#141821]/95 backdrop-blur-md border-b border-slate-100 dark:border-white/[0.08]">
          <div className="min-w-0 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            {movie.isPinned && (
              <>
                <span className="inline-flex items-center gap-1 font-semibold text-[#FF2E4D]">
                  <Pin className="w-3.5 h-3.5" />
                  Pinned
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {episodes.length > 0 ? `រឿងភាគ (${episodes.length} ភាគ)` : 'រឿងដុំ'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{movie.category}</span>
            {movie.quality && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold">{movie.quality}</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Content */}
        <div className="p-4 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row gap-4 sm:gap-6 items-start">
            {/* True Natural-Aspect Poster (No Cropping) */}
            <div className="w-44 sm:w-56 mx-auto sm:mx-0 shrink-0 rounded-2xl overflow-hidden bg-slate-100 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 shadow-md">
              <SmartImage
                src={movie.thumbnail}
                alt={movie.title}
                fallbackLabel={movie.khmerTitle || movie.title}
                naturalAspect
                className="max-h-[340px] object-contain mx-auto"
              />
            </div>

            {/* Info Column */}
            <div className="flex-1 min-w-0 w-full space-y-3">
              <div className="space-y-1">
                {movie.khmerTitle && (
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                    {movie.khmerTitle}
                  </h2>
                )}
                <h3
                  className={
                    movie.khmerTitle
                      ? 'text-sm font-medium text-slate-600 dark:text-slate-300'
                      : 'text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug'
                  }
                >
                  {movie.title}
                </h3>
              </div>

              {/* Clean Unboxed Metadata */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span>{movie.category}</span>
                {movie.year && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{movie.year}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{formatRelativeDate(movie.createdAt)}</span>
                {movie.isVipOnly && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                      <Crown className="w-3.5 h-3.5" />
                      VIP Only
                    </span>
                  </>
                )}
                {movieCoinPrice > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        movieUnlockedByCoins || isVip
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : moviePricing.hasDiscount
                          ? 'text-[#FF2E4D]'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5" />
                      {movieUnlockedByCoins || isVip ? (
                        'Unlocked'
                      ) : moviePricing.hasDiscount ? (
                        <span className="font-mono">
                          <span className="line-through opacity-60 mr-1">
                            {moviePricing.originalPrice}
                          </span>
                          {movieCoinPrice} {coinLabel} ({moviePricing.discountBadge})
                        </span>
                      ) : (
                        <span className="font-mono">
                          {movieCoinPrice} {coinLabel}
                        </span>
                      )}
                    </span>
                  </>
                )}
              </div>

              {isMovieInActiveEvent && !isVip && !movieUnlockedByCoins && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FF2E4D]/12 text-[#FF2E4D] text-xs font-bold">
                  <Flame className="w-3.5 h-3.5" />
                  <span>{coinDiscountEvent?.discountBadgeText} Event Sale Active</span>
                </div>
              )}

              {movie.description && (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {movie.description}
                </p>
              )}

              {movie.tags && movie.tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#FF2E4D] dark:text-[#FF5A72]">
                  {movie.tags.map((tag) => (
                    <span key={tag}>#{tag.replace(/\s+/g, '')}</span>
                  ))}
                </div>
              )}

              {/* Primary Watch CTA */}
              <div className="pt-1 flex flex-wrap items-center gap-2.5">
                {episodes.length > 0 ? (() => {
                  const ep0 = episodes[0];
                  const ep0Access = resolveSeriesEpisodeAccess(movie, ep0);
                  const ep0VipLocked = ep0Access.isVipOnly && !isVip;
                  const ep0Pricing = computeDiscountedCoinPrice(ep0Access.baseCoinPrice, coinDiscountEvent, movie.id);
                  const ep0UnlockKey = buildVideoUnlockKey(movie.id, ep0.id);
                  const ep0Unlocked =
                    isVip ||
                    unlockedKeys.has(ep0UnlockKey) ||
                    (ep0Access.usesMovieUnlockKey && movieUnlockedByCoins);
                  const ep0CoinLocked = !ep0VipLocked && ep0Pricing.finalPrice > 0 && !ep0Unlocked;
                  return (
                    <button
                      type="button"
                      onClick={() => handleEpisodeClick(ep0)}
                      className={`flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-colors whitespace-nowrap ${
                        ep0CoinLocked && ep0Pricing.hasDiscount
                          ? 'bg-[#FF2E4D] hover:bg-[#E6203E] text-white'
                          : ep0VipLocked || ep0CoinLocked
                          ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                          : 'bg-[#FF2E4D] hover:bg-[#E6203E] text-white'
                      }`}
                    >
                      {ep0VipLocked ? (
                        <>
                          <Crown className="w-4 h-4" />
                          <span>បើក VIP · {ep0.title}</span>
                        </>
                      ) : ep0CoinLocked ? (
                        <>
                          <Coins className="w-4 h-4" />
                          <span>
                            ដោះសោ ({ep0Pricing.finalPrice} {coinLabel})
                          </span>
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 fill-current" />
                          <span>មើល {ep0.title} (Free)</span>
                        </>
                      )}
                    </button>
                  );
                })() : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleMovieClick(false)}
                      className={`flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-colors whitespace-nowrap ${
                        movieCoinLocked && moviePricing.hasDiscount
                          ? 'bg-[#FF2E4D] hover:bg-[#E6203E] text-white'
                          : movieVipLocked || movieCoinLocked
                          ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                          : 'bg-[#FF2E4D] hover:bg-[#E6203E] text-white'
                      }`}
                    >
                      {movieVipLocked ? (
                        <>
                          <Crown className="w-4 h-4" />
                          <span>Unlock with VIP Pass</span>
                        </>
                      ) : movieCoinLocked ? (
                        <>
                          <Coins className="w-4 h-4" />
                          <span>
                            ដោះសោ ({movieCoinPrice} {coinLabel})
                          </span>
                        </>
                      ) : (
                        <>
                          <HardDrive className="w-4 h-4" />
                          <span>មើលរឿង ({providerLabel})</span>
                        </>
                      )}
                    </button>

                    {movie.backupUrl && !movieVipLocked && !movieCoinLocked && (
                      <button
                        type="button"
                        onClick={() => handleMovieClick(true)}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0B0D12] hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold whitespace-nowrap transition-colors"
                      >
                        Backup Link ({backupProviderLabel || 'Mirror'})
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Hongguo Episode Picker Section (for Series) */}
          {episodes.length > 0 && (
            <div className="pt-4 border-t border-slate-100 dark:border-white/[0.08] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  ជ្រើសរើសភាគ · Episodes ({episodes.length})
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {isVip ? 'VIP Direct Open' : 'ចុចលើភាគណាមួយដើម្បីទស្សនា'}
                </span>
              </div>

              {episodeRanges.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  {episodeRanges.map((range, idx) => (
                    <button
                      key={range.label}
                      type="button"
                      onClick={() => setEpRangeIndex(idx)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        epRangeIndex === idx
                          ? 'bg-[#FF2E4D] text-white'
                          : 'bg-slate-100 dark:bg-[#0B0D12] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                      }`}
                    >
                      {range.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {visibleEpisodes.map((ep) => {
                  const epAccess = resolveSeriesEpisodeAccess(movie, ep);
                  const epVipLocked = epAccess.isVipOnly && !isVip;
                  const epPricing = computeDiscountedCoinPrice(
                    epAccess.baseCoinPrice,
                    coinDiscountEvent,
                    movie.id
                  );
                  const effectivePrice = epPricing.finalPrice;
                  const epUnlockKey = buildVideoUnlockKey(movie.id, ep.id);
                  const epUnlockedByCoins =
                    unlockedKeys.has(epUnlockKey) ||
                    (epAccess.usesMovieUnlockKey && movieUnlockedByCoins);
                  const epCoinLocked =
                    !epVipLocked && effectivePrice > 0 && !isVip && !epUnlockedByCoins;
                  const isLocked = epVipLocked || epCoinLocked;

                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => handleEpisodeClick(ep)}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 min-h-[48px] rounded-xl border text-left transition-colors ${
                        epCoinLocked && epPricing.hasDiscount
                          ? 'border-[#FF2E4D]/40 bg-[#FF2E4D]/[0.06] hover:bg-[#FF2E4D]/12 text-slate-900 dark:text-white'
                          : isLocked
                          ? 'border-amber-500/35 bg-amber-500/[0.06] hover:bg-amber-500/12 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] hover:border-[#FF2E4D]/50 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold truncate">{ep.title}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {epVipLocked ? (
                            <span className="text-amber-600 dark:text-amber-400 font-semibold">
                              VIP Only
                            </span>
                          ) : epCoinLocked ? (
                            <span className="font-mono text-amber-600 dark:text-amber-400 font-semibold">
                              {effectivePrice} {coinLabel}
                            </span>
                          ) : epUnlockedByCoins && effectivePrice > 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              Unlocked
                            </span>
                          ) : (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              Free{ep.duration ? ` · ${ep.duration}` : ''}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          epCoinLocked && epPricing.hasDiscount
                            ? 'bg-[#FF2E4D]/15 text-[#FF2E4D]'
                            : isLocked
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : epUnlockedByCoins && effectivePrice > 0
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-[#FF2E4D]/12 text-[#FF2E4D]'
                        }`}
                      >
                        {epVipLocked ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : epCoinLocked ? (
                          <Coins className="w-3.5 h-3.5" />
                        ) : epUnlockedByCoins && effectivePrice > 0 ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
