import React from 'react';
import {
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  Info,
  Layers,
  Lock,
  Pin,
  Play,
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
import { detectVideoProvider } from '../lib/smartMovieParser';
import { SmartImage } from './SmartImage';
import type { Episode, Movie, WatchTarget } from '../types/models';

interface MoviePostCardProps {
  movie: Movie;
  isVip: boolean;
  unlockedKeys: Set<string>;
  coinLabel: string;
  coinDiscountEvent?: ResolvedCoinDiscountEvent | null;
  onTriggerWatch: (target: WatchTarget) => void;
  onRequestVip: () => void;
  onRequestCoinUnlock: (target: WatchTarget) => void;
  onOpenDetail: (movie: Movie) => void;
}

export const MoviePostCard: React.FC<MoviePostCardProps> = ({
  movie,
  isVip,
  unlockedKeys,
  coinLabel,
  coinDiscountEvent,
  onTriggerWatch,
  onRequestVip,
  onRequestCoinUnlock,
  onOpenDetail,
}) => {
  const episodes = getSeriesDisplayEpisodes(movie);
  const isSeries = episodes.length > 0;

  const movieUnlockKey = buildVideoUnlockKey(movie.id);
  const rawMovieCoinPrice = Math.max(0, Number(movie.coinPrice) || 0);
  const moviePricing = computeDiscountedCoinPrice(rawMovieCoinPrice, coinDiscountEvent, movie.id);
  const movieCoinPrice = moviePricing.finalPrice;
  const movieUnlockedByCoins = unlockedKeys.has(movieUnlockKey);
  const movieVipLocked = movie.isVipOnly && !isVip;
  const movieCoinLocked = !movieVipLocked && movieCoinPrice > 0 && !isVip && !movieUnlockedByCoins;

  const ep0Access = isSeries ? resolveSeriesEpisodeAccess(movie, episodes[0]) : null;
  const ep0Pricing = ep0Access
    ? computeDiscountedCoinPrice(ep0Access.baseCoinPrice, coinDiscountEvent, movie.id)
    : null;
  const ep0UnlockKey = isSeries ? buildVideoUnlockKey(movie.id, episodes[0].id) : '';
  const ep0UnlockedByCoins = isSeries
    ? isVip ||
      unlockedKeys.has(ep0UnlockKey) ||
      Boolean(ep0Access?.usesMovieUnlockKey && movieUnlockedByCoins)
    : false;
  const ep0VipLocked = Boolean(ep0Access?.isVipOnly && !isVip);
  const ep0CoinPrice = ep0Pricing ? ep0Pricing.finalPrice : 0;
  const ep0CoinLocked = Boolean(
    isSeries && !ep0VipLocked && ep0CoinPrice > 0 && !ep0UnlockedByCoins
  );
  const seriesHasLockedEpisodes = isSeries
    ? episodes.some((ep) => {
        const acc = resolveSeriesEpisodeAccess(movie, ep);
        return acc.isVipOnly || acc.baseCoinPrice > 0;
      })
    : false;
  const seriesHasVipEpisodes = isSeries
    ? episodes.some((ep) => resolveSeriesEpisodeAccess(movie, ep).isVipOnly)
    : false;
  const cardIsLocked = isSeries ? ep0VipLocked || ep0CoinLocked : movieVipLocked || movieCoinLocked;

  const isMovieInActiveEvent = Boolean(
    coinDiscountEvent &&
      coinDiscountEvent.status === 'active' &&
      coinDiscountEvent.discountedMovieIds.has(movie.id)
  );

  const buildMovieWatchTarget = (useBackup = false): WatchTarget => {
    const fallbackPrimary = movie.primaryUrl || episodes[0]?.primaryUrl || '';
    const fallbackBackup = movie.backupUrl || episodes[0]?.backupUrl || '';
    return {
      movieId: movie.id,
      movieTitle: movie.khmerTitle ? `${movie.khmerTitle} — ${movie.title}` : movie.title,
      primaryUrl: useBackup && fallbackBackup ? fallbackBackup : fallbackPrimary,
      backupUrl: useBackup ? fallbackPrimary : fallbackBackup,
      provider:
        useBackup && fallbackBackup
          ? detectVideoProvider(fallbackBackup)
          : movie.provider || episodes[0]?.provider || detectVideoProvider(fallbackPrimary),
      isVipOnly: movie.isVipOnly,
      coinPrice: movieCoinPrice,
      originalCoinPrice: moviePricing.hasDiscount ? moviePricing.originalPrice : undefined,
      discountLabel: moviePricing.hasDiscount ? moviePricing.discountBadge : undefined,
      unlockKey: movieUnlockKey,
    };
  };

  const handleMovieClick = (useBackup = false) => {
    if (movieVipLocked) {
      onRequestVip();
      return;
    }
    const target = buildMovieWatchTarget(useBackup);
    if (movieCoinLocked) {
      onRequestCoinUnlock(target);
      return;
    }
    onTriggerWatch(target);
  };

  const handleEpisodeClick = (ep: Episode) => {
    const access = resolveSeriesEpisodeAccess(movie, ep);
    const vipLocked = access.isVipOnly && !isVip;
    if (vipLocked) {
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
      onRequestCoinUnlock(target);
      return;
    }
    onTriggerWatch(target);
  };

  const handlePrimaryPosterTap = () => {
    if (isSeries || movieVipLocked || movieCoinLocked) {
      onOpenDetail(movie);
      return;
    }
    handleMovieClick(false);
  };

  return (
    <article
      id={`post-${movie.id}`}
      className="group h-full rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141821] overflow-hidden shadow-sm hover:shadow-md hover:border-[#FF2E4D]/45 transition-all duration-200 flex flex-col"
    >
      {/* Uniform Aspect-[3/4] Poster Frame with Uncropped Natural Thumbnail */}
      <button
        type="button"
        onClick={handlePrimaryPosterTap}
        className="relative block w-full aspect-[3/4] text-left bg-slate-100 dark:bg-[#0B0D12] overflow-hidden shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E4D]"
      >
        <SmartImage
          src={movie.thumbnail}
          alt={movie.title}
          fallbackLabel={movie.khmerTitle || movie.title}
          ambientContain
          className="group-hover:scale-[1.03] transition-transform duration-300"
        />

        {/* Single Clean Top-Left Corner Highlight (Max 1 Indicator) */}
        {isMovieInActiveEvent && !isVip && !movieUnlockedByCoins ? (
          <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FF2E4D] text-white text-[10px] font-mono font-bold shadow">
            <Flame className="w-3 h-3" />
            {coinDiscountEvent?.discountBadgeText}
          </span>
        ) : movie.isPinned ? (
          <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm text-white text-[10px] font-semibold">
            <Pin className="w-3 h-3 text-[#FF2E4D]" />
            Pinned
          </span>
        ) : movie.isVipOnly || seriesHasVipEpisodes ? (
          <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-bold shadow">
            <Crown className="w-3 h-3" />
            VIP
          </span>
        ) : null}

        {/* Top-Right Quality Marker */}
        {movie.quality && (
          <span className="absolute top-2 right-2 z-10 px-1.5 py-0.5 rounded bg-black/65 backdrop-blur-sm text-white text-[10px] font-mono font-semibold">
            {movie.quality}
          </span>
        )}

        {/* Measured Bottom Contrast Scrim */}
        <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/35 to-transparent pt-8 pb-2.5 px-2.5 sm:px-3 flex items-end justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 text-white">
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 shadow transition-transform group-hover:scale-105 ${
                cardIsLocked
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-[#FF2E4D] text-white'
              }`}
            >
              {isSeries ? (
                ep0VipLocked ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : ep0CoinLocked ? (
                  <Coins className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                )
              ) : movieVipLocked ? (
                <Lock className="w-3.5 h-3.5" />
              ) : movieCoinLocked ? (
                <Coins className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              )}
            </span>
            <span className="text-[11px] font-semibold truncate drop-shadow-sm">
              {isSeries
                ? ep0VipLocked
                  ? `${episodes.length} ភាគ · VIP`
                  : ep0CoinLocked
                  ? `${episodes.length} ភាគ · ${ep0CoinPrice} ${coinLabel}`
                  : seriesHasLockedEpisodes && !isVip
                  ? `${episodes.length} ភាគ · ភាគ១ Free`
                  : `${episodes.length} ភាគ`
                : movieVipLocked
                ? 'VIP'
                : movieCoinLocked
                ? `${movieCoinPrice} ${coinLabel}`
                : 'រឿងដុំ'}
            </span>
          </div>

          {!isSeries && movieCoinPrice > 0 && !isVip && (
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                movieUnlockedByCoins
                  ? 'bg-emerald-500 text-white'
                  : 'bg-amber-400 text-slate-950'
              }`}
            >
              {movieUnlockedByCoins ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <>
                  {moviePricing.hasDiscount && (
                    <span className="line-through opacity-65">{moviePricing.originalPrice}</span>
                  )}
                  <span>{movieCoinPrice}</span>
                </>
              )}
            </span>
          )}
        </div>
      </button>

      {/* Uniform Drama Card Footer (All Rows & Buttons Align Horizontally) */}
      <div className="p-2.5 sm:p-3 flex-1 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => onOpenDetail(movie)}
          className="text-left focus:outline-none space-y-0.5"
        >
          <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 dark:text-slate-50 group-hover:text-[#FF2E4D] transition-colors line-clamp-2 leading-snug min-h-[2.4em]">
            {movie.khmerTitle || movie.title}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 min-h-[1rem]">
            {movie.khmerTitle && movie.title !== movie.khmerTitle ? movie.title : '\u00A0'}
          </p>
        </button>

        {/* Quiet Unboxed Metadata (Zero View Counts) */}
        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 whitespace-nowrap overflow-hidden mt-auto pt-0.5">
          <span className="truncate">{movie.category}</span>
          {movie.year && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums shrink-0">{movie.year}</span>
            </>
          )}
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="font-mono tabular-nums shrink-0 hidden sm:inline">
            {formatRelativeDate(movie.createdAt)}
          </span>
        </div>

        {/* Clean 1-Row Action Controls */}
        <div className="flex items-center gap-1.5 pt-1">
          {isSeries ? (
            <>
              <button
                type="button"
                onClick={() => onOpenDetail(movie)}
                className={`flex-1 min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                  ep0VipLocked || ep0CoinLocked
                    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                    : 'bg-[#FF2E4D] hover:bg-[#E6203E] text-white'
                }`}
              >
                {ep0VipLocked ? (
                  <>
                    <Crown className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">VIP · {episodes.length} ភាគ</span>
                  </>
                ) : ep0CoinLocked ? (
                  <>
                    <Coins className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{ep0CoinPrice} កាក់</span>
                  </>
                ) : (
                  <>
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    <span>មើលភាគ ({episodes.length})</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (ep0VipLocked || ep0CoinLocked) {
                    onOpenDetail(movie);
                  } else {
                    handleEpisodeClick(episodes[0]);
                  }
                }}
                title={ep0VipLocked || ep0CoinLocked ? 'មើលព័ត៌មាន និងភាគ' : `មើល ${episodes[0].title}`}
                aria-label={ep0VipLocked || ep0CoinLocked ? 'View episodes' : `Play ${episodes[0].title}`}
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] hover:border-[#FF2E4D]/50 text-slate-700 dark:text-slate-200 transition-colors shrink-0"
              >
                {ep0VipLocked ? (
                  <Lock className="w-3.5 h-3.5 text-amber-500" />
                ) : ep0CoinLocked ? (
                  <Info className="w-3.5 h-3.5 text-amber-500" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current text-[#FF2E4D]" />
                )}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleMovieClick(false)}
                className={`flex-1 min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                  movieVipLocked || movieCoinLocked
                    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                    : 'bg-[#FF2E4D] hover:bg-[#E6203E] text-white'
                }`}
              >
                {movieVipLocked ? (
                  <>
                    <Crown className="w-3.5 h-3.5 shrink-0" />
                    <span>បើក VIP</span>
                  </>
                ) : movieCoinLocked ? (
                  <>
                    <Coins className="w-3.5 h-3.5 shrink-0" />
                    <span>{movieCoinPrice} កាក់</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                    <span>មើលរឿង</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenDetail(movie)}
                title="ព័ត៌មានលម្អិត និង Backup Link"
                aria-label="Drama details"
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] hover:border-[#FF2E4D]/50 text-slate-600 dark:text-slate-300 transition-colors shrink-0"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
};
