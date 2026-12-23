import React from 'react';
import { ExternalLink, Play, PlayCircle, Sparkles } from 'lucide-react';
import { resolvePromoVideoMedia, sanitizeExternalUrl, sanitizeImageSrc } from '../lib/imageUtils';
import { SmartImage } from './SmartImage';
import type { AdCssAnimation, AdItem, AdSizePreset, PromoVideoItem, SponsorItem } from '../types/models';

export function isItemScheduledNow(startDate?: string, endDate?: string): boolean {
  const now = Date.now();
  if (startDate) {
    const startMs = Date.parse(startDate);
    if (!Number.isNaN(startMs) && now < startMs) return false;
  }
  if (endDate) {
    const endMs = Date.parse(endDate);
    if (!Number.isNaN(endMs) && now > endMs + 86_400_000) return false;
  }
  return true;
}

function getSizeStyles(
  preset: AdSizePreset,
  customWidth?: number,
  customHeight?: number
): React.CSSProperties {
  switch (preset) {
    case '728x90':
      return { maxWidth: 728, minHeight: 90 };
    case '300x250':
      return { maxWidth: 300, minHeight: 250 };
    case '320x50':
      return { maxWidth: 320, minHeight: 50 };
    case 'square':
      return { maxWidth: 320, aspectRatio: '1 / 1' };
    case 'popup':
      return { maxWidth: 480 };
    case 'custom': {
      const style: React.CSSProperties = {};
      if (customWidth && customWidth > 0) style.maxWidth = customWidth;
      if (customHeight && customHeight > 0) style.minHeight = customHeight;
      return style;
    }
    case 'full_width':
    default:
      return { width: '100%' };
  }
}

function getAnimationClass(anim?: AdCssAnimation): string {
  switch (anim) {
    case 'subtle_pulse':
      return 'animate-ad-pulse';
    case 'float':
      return 'animate-ad-float';
    case 'shimmer':
      return 'relative overflow-hidden ad-shimmer-overlay';
    default:
      return '';
  }
}

interface AdBannerCardProps {
  ad: AdItem;
  onClickAd: (ad: AdItem) => void;
  onOpenVip?: () => void;
  compact?: boolean;
  /** Matches exact MoviePostCard aspect-[3/4] size inside the uniform drama grid. */
  variant?: 'banner' | 'card';
}

export const AdBannerCard: React.FC<AdBannerCardProps> = ({
  ad,
  onClickAd,
  onOpenVip,
  compact = false,
  variant = 'banner',
}) => {
  const safeImg = sanitizeImageSrc(ad.imageUrl);
  const isVipAction = ad.targetUrl.trim() === '#vip';
  const safeUrl = isVipAction ? '#vip' : sanitizeExternalUrl(ad.targetUrl);
  const sizeStyle = getSizeStyles(ad.sizePreset, ad.customWidth, ad.customHeight);
  const animClass = getAnimationClass(ad.cssAnimation);

  const handleTrigger = () => {
    onClickAd(ad);
    if (isVipAction && onOpenVip) {
      onOpenVip();
    }
  };

  if (variant === 'card' && !compact) {
    const cardBody = (
      <article
        className={`group h-full rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141821] overflow-hidden shadow-sm hover:shadow-md hover:border-[#FF2E4D]/45 transition-all duration-200 flex flex-col ${animClass}`}
      >
        <div className="relative block w-full aspect-[3/4] bg-slate-100 dark:bg-[#0B0D12] overflow-hidden shrink-0">
          {safeImg ? (
            <SmartImage
              src={safeImg}
              alt={ad.title}
              fallbackLabel={ad.title}
              ambientContain
              className="group-hover:scale-[1.03] transition-transform duration-300"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#FF2E4D]/15 via-[#141821] to-[#0B0D12] text-white p-4 text-center">
              <Sparkles className="w-8 h-8 text-[#FF2E4D]" />
              <span className="text-xs font-bold line-clamp-3">{ad.title}</span>
            </div>
          )}

          <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm text-amber-300 text-[10px] font-bold">
            Sponsored
          </span>

          <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/80 via-black/30 to-transparent pt-8 pb-2.5 px-2.5 sm:px-3 flex items-end justify-between gap-2">
            <span className="text-[11px] font-semibold text-white truncate drop-shadow-sm">
              {ad.ctaText || 'ព័ត៌មានបន្ថែម'}
            </span>
          </div>
        </div>

        <div className="p-2.5 sm:p-3 flex-1 flex flex-col gap-1.5">
          <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 dark:text-slate-50 group-hover:text-[#FF2E4D] transition-colors line-clamp-2 leading-snug min-h-[2.4em]">
            {ad.title}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 min-h-[1rem]">
            Sponsored Ad
          </p>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 whitespace-nowrap overflow-hidden mt-auto pt-0.5">
            <span className="truncate">Promotion</span>
          </div>
          <div className="pt-1">
            <span className="w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FF2E4D] hover:bg-[#E6203E] text-white text-xs font-bold whitespace-nowrap transition-colors">
              <span className="truncate">{ad.ctaText || 'Visit Link'}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </span>
          </div>
        </div>
      </article>
    );

    if (isVipAction) {
      return (
        <button type="button" onClick={handleTrigger} className="block w-full h-full text-left cursor-pointer">
          {cardBody}
        </button>
      );
    }

    return (
      <a
        href={safeUrl || '#'}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleTrigger}
        className="block w-full h-full text-left"
      >
        {cardBody}
      </a>
    );
  }

  const innerContent = (
    <div
      style={compact ? undefined : sizeStyle}
      className={`mx-auto w-full rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141821] overflow-hidden transition-transform duration-200 hover:border-[#FF2E4D]/50 ${animClass}`}
    >
      {compact ? (
        <div className="flex items-center gap-3 px-3.5 py-2">
          {safeImg && (
            <SmartImage
              src={safeImg}
              alt={ad.title}
              className="w-10 h-10 rounded-lg object-cover shrink-0"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Sponsored</div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
              {ad.title}
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FF2E4D] text-white text-xs font-bold whitespace-nowrap shrink-0">
            {ad.ctaText || 'Open'}
            <ExternalLink className="w-3 h-3" />
          </span>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-stretch">
          {safeImg && (
            <div className="sm:w-44 aspect-[4/3] sm:aspect-auto shrink-0 bg-slate-100 dark:bg-[#0B0D12] overflow-hidden">
              <SmartImage
                src={safeImg}
                alt={ad.title}
                ambientContain
              />
            </div>
          )}
          <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
            <div className="space-y-0.5">
              <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                Sponsored
              </div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                {ad.title}
              </h4>
            </div>
            <div className="flex items-center justify-end gap-3">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF2E4D] hover:bg-[#E6203E] text-white text-xs font-bold whitespace-nowrap shrink-0">
                {ad.ctaText || 'Visit Link'}
                <ExternalLink className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (isVipAction) {
    return (
      <button type="button" onClick={handleTrigger} className="block w-full text-left cursor-pointer">
        {innerContent}
      </button>
    );
  }

  return (
    <a
      href={safeUrl || '#'}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleTrigger}
      className="block w-full text-left"
    >
      {innerContent}
    </a>
  );
};

interface SponsorCardProps {
  sponsor: SponsorItem;
  onClickSponsor: (sponsor: SponsorItem) => void;
  variant?: 'banner' | 'card';
}

export const SponsorBannerCard: React.FC<SponsorCardProps> = ({
  sponsor,
  onClickSponsor,
  variant = 'banner',
}) => {
  const safeImg = sanitizeImageSrc(sponsor.imageUrl);
  const safeUrl = sanitizeExternalUrl(sponsor.targetUrl);
  const sizeStyle = getSizeStyles(sponsor.sizePreset, sponsor.customWidth, sponsor.customHeight);

  const tierLabel =
    sponsor.tier === 'platinum'
      ? 'Platinum Sponsor'
      : sponsor.tier === 'gold'
      ? 'Gold Sponsor'
      : sponsor.tier === 'silver'
      ? 'Silver Sponsor'
      : 'Channel Partner';

  if (variant === 'card') {
    return (
      <a
        href={safeUrl || '#'}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => onClickSponsor(sponsor)}
        className="group block w-full h-full text-left"
      >
        <article className="h-full rounded-2xl border border-amber-500/35 dark:border-amber-400/25 bg-white dark:bg-[#141821] overflow-hidden shadow-sm hover:shadow-md hover:border-amber-500/60 transition-all duration-200 flex flex-col">
          <div className="relative w-full aspect-[3/4] bg-slate-100 dark:bg-[#0B0D12] overflow-hidden shrink-0">
            {safeImg ? (
              <SmartImage
                src={safeImg}
                alt={sponsor.name}
                fallbackLabel={sponsor.name}
                ambientContain
                className="group-hover:scale-[1.03] transition-transform duration-300"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-amber-500/20 via-[#141821] to-[#0B0D12] text-amber-300 p-4 text-center">
                <Sparkles className="w-8 h-8" />
                <span className="text-xs font-bold line-clamp-3">{sponsor.name}</span>
              </div>
            )}

            <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-bold shadow">
              <Sparkles className="w-3 h-3" />
              Sponsor
            </span>
          </div>

          <div className="p-2.5 sm:p-3 flex-1 flex flex-col gap-1.5">
            <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 dark:text-slate-50 group-hover:text-amber-500 transition-colors line-clamp-2 leading-snug min-h-[2.4em]">
              {sponsor.name}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 min-h-[1rem]">
              {sponsor.tagline || tierLabel}
            </p>
            <div className="text-[11px] text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1.5 whitespace-nowrap overflow-hidden mt-auto pt-0.5">
              <span className="truncate">{tierLabel}</span>
            </div>
            <div className="pt-1">
              <span className="w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold whitespace-nowrap transition-colors">
                <span>Visit Sponsor</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </span>
            </div>
          </div>
        </article>
      </a>
    );
  }

  return (
    <a
      href={safeUrl || '#'}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => onClickSponsor(sponsor)}
      style={sizeStyle}
      className="block mx-auto w-full rounded-2xl border border-amber-500/30 dark:border-amber-400/25 bg-white dark:bg-[#141821] overflow-hidden hover:border-amber-500/60 transition-colors"
    >
      <div className="flex flex-col sm:flex-row items-stretch">
        {safeImg && (
          <div className="sm:w-44 aspect-[4/3] sm:aspect-auto shrink-0 bg-slate-100 dark:bg-[#0B0D12]">
            <SmartImage
              src={safeImg}
              alt={sponsor.name}
              ambientContain
            />
          </div>
        )}
        <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{tierLabel}</span>
            </div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {sponsor.name}
            </h4>
            {sponsor.tagline && (
              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                {sponsor.tagline}
              </p>
            )}
          </div>
          <div className="flex items-center justify-end text-xs">
            <span className="inline-flex items-center gap-1 font-bold text-[#FF2E4D]">
              Visit Sponsor
              <ExternalLink className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      </div>
    </a>
  );
};

interface PromoVideoCardProps {
  promo: PromoVideoItem;
  onClickPromo: (promo: PromoVideoItem) => void;
  /** Use 'card' inside the uniform drama grid to match MoviePostCard aspect-[3/4] size. */
  variant?: 'banner' | 'card';
}

export const PromoVideoCard: React.FC<PromoVideoCardProps> = ({
  promo,
  onClickPromo,
  variant = 'banner',
}) => {
  const { embedUrl: safeEmbed, videoUrl: safeVideo, thumbnailUrl: safeThumb } =
    resolvePromoVideoMedia(promo);

  if (variant === 'card') {
    return (
      <article className="group h-full rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141821] overflow-hidden shadow-sm hover:shadow-md hover:border-[#FF2E4D]/45 transition-all duration-200 flex flex-col">
        {/* Exact same aspect-[3/4] media frame as MoviePostCard */}
        <div className="relative w-full aspect-[3/4] bg-[#0B0D12] overflow-hidden shrink-0">
          {safeThumb ? (
            <a
              href={safeVideo || '#'}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onClickPromo(promo)}
              className="relative block w-full h-full overflow-hidden"
            >
              <SmartImage
                src={safeThumb}
                alt={promo.title}
                fallbackLabel={promo.title}
                ambientContain
                className="group-hover:scale-[1.03] transition-transform duration-300"
              />
              <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FF2E4D] text-white text-[10px] font-bold shadow">
                Promo
              </span>
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/15 group-hover:bg-black/25 transition-colors">
                <span className="w-11 h-11 rounded-full bg-[#FF2E4D]/95 text-white flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                </span>
              </div>
              <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/30 to-transparent pt-8 pb-2.5 px-2.5 sm:px-3 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-white truncate drop-shadow-sm">
                  Promotion Video
                </span>
              </div>
            </a>
          ) : safeEmbed ? (
            <>
              <iframe
                src={safeEmbed}
                title={promo.title}
                className="w-full h-full border-0"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
              <span className="pointer-events-none absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FF2E4D] text-white text-[10px] font-bold shadow">
                Promo
              </span>
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#FF2E4D]/15 via-[#141821] to-[#0B0D12] text-white p-4 text-center">
              <PlayCircle className="w-9 h-9 text-[#FF2E4D]" />
              <span className="text-xs font-bold line-clamp-3">{promo.title}</span>
            </div>
          )}
        </div>

        {/* Exact same footer structure as MoviePostCard so every row aligns cleanly */}
        <div className="p-2.5 sm:p-3 flex-1 flex flex-col gap-1.5">
          <div className="space-y-0.5">
            <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 dark:text-slate-50 group-hover:text-[#FF2E4D] transition-colors line-clamp-2 leading-snug min-h-[2.4em]">
              {promo.title}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 min-h-[1rem]">
              {promo.description || 'Featured Promotion'}
            </p>
          </div>

          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 whitespace-nowrap overflow-hidden mt-auto pt-0.5">
            <span className="truncate">Ads Promotion</span>
          </div>

          <div className="pt-1">
            {safeVideo ? (
              <a
                href={safeVideo}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onClickPromo(promo)}
                className="w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FF2E4D] hover:bg-[#E6203E] text-white text-xs font-bold whitespace-nowrap transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <span className="truncate">Watch Promo</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            ) : (
              <span className="w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#0B0D12] text-slate-600 dark:text-slate-300 text-xs font-semibold">
                Promotion Video
              </span>
            )}
          </div>
        </div>
      </article>
    );
  }

  return (
    <div className="w-full max-w-md mx-auto rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141821] overflow-hidden shadow-sm">
      {safeEmbed ? (
        <div className="aspect-[3/4] w-full bg-black">
          <iframe
            src={safeEmbed}
            title={promo.title}
            className="w-full h-full border-0"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
      ) : safeThumb ? (
        <a
          href={safeVideo || '#'}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onClickPromo(promo)}
          className="relative block aspect-[3/4] w-full overflow-hidden group"
        >
          <SmartImage
            src={safeThumb}
            alt={promo.title}
            ambientContain
            className="group-hover:scale-[1.03] transition-transform duration-300"
          />
          <div className="absolute inset-0 z-10 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-center justify-center">
            <div className="w-12 h-12 rounded-full bg-[#FF2E4D] text-white flex items-center justify-center shadow-lg">
              <PlayCircle className="w-7 h-7" />
            </div>
          </div>
        </a>
      ) : null}

      <div className="p-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Featured Promotion</div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
            {promo.title}
          </h4>
        </div>
        {safeVideo && (
          <a
            href={safeVideo}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onClickPromo(promo)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FF2E4D] text-white text-xs font-bold whitespace-nowrap shrink-0"
          >
            Watch
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    </div>
  );
};
