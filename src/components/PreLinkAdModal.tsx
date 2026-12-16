import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crown, ExternalLink, HardDrive, ShieldCheck, Timer, X } from 'lucide-react';
import { sanitizeExternalUrl } from '../lib/imageUtils';
import { AdBannerCard, isItemScheduledNow, PromoVideoCard, SponsorBannerCard } from './AdCreativeSlot';
import type {
  AdItem,
  ChannelSettings,
  PromoVideoItem,
  SponsorItem,
  WatchTarget,
} from '../types/models';

interface PreLinkAdModalProps {
  target: WatchTarget | null;
  settings: ChannelSettings;
  ads: AdItem[];
  sponsors: SponsorItem[];
  promoVideos: PromoVideoItem[];
  onClose: () => void;
  onOpenVip: () => void;
  onClickAd: (ad: AdItem) => void;
  onClickSponsor: (sponsor: SponsorItem) => void;
  onClickPromo: (promo: PromoVideoItem) => void;
}

export const PreLinkAdModal: React.FC<PreLinkAdModalProps> = ({
  target,
  settings,
  ads,
  sponsors,
  promoVideos,
  onClose,
  onOpenVip,
  onClickAd,
  onClickSponsor,
  onClickPromo,
}) => {
  const totalSeconds = Math.max(0, settings.preLinkCountdownSeconds ?? 6);
  const [remaining, setRemaining] = useState(totalSeconds);
  const autoRedirectedRef = useRef(false);

  const preLinkAd = useMemo(() => {
    const eligible = ads.filter(
      (a) => a.isActive && a.placement === 'pre_link' && isItemScheduledNow(a.startDate, a.endDate)
    );
    if (eligible.length === 0) return null;
    return eligible[Math.floor(Math.random() * eligible.length)];
  }, [ads, target?.movieId, target?.episodeTitle]);

  const preLinkSponsor = useMemo(() => {
    const eligible = sponsors.filter((s) => s.isActive && s.placement === 'pre_link');
    if (eligible.length === 0) return null;
    return eligible[Math.floor(Math.random() * eligible.length)];
  }, [sponsors, target?.movieId, target?.episodeTitle]);

  const preLinkPromo = useMemo(() => {
    const eligible = promoVideos.filter(
      (p) => p.isActive && (p.placement === 'pre_link' || p.placement === 'both')
    );
    if (eligible.length === 0) return null;
    return eligible[Math.floor(Math.random() * eligible.length)];
  }, [promoVideos, target?.movieId, target?.episodeTitle]);

  useEffect(() => {
    if (!target) return;
    setRemaining(totalSeconds);
    autoRedirectedRef.current = false;

    if (totalSeconds <= 0) return;

    const interval = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [target, totalSeconds]);

  const safePrimary = sanitizeExternalUrl(target?.primaryUrl);
  const safeBackup = sanitizeExternalUrl(target?.backupUrl);

  useEffect(() => {
    if (!target || remaining > 0 || !settings.autoRedirectAfterCountdown || autoRedirectedRef.current) {
      return;
    }
    if (safePrimary) {
      autoRedirectedRef.current = true;
      const link = document.createElement('a');
      link.href = safePrimary;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  }, [remaining, settings.autoRedirectAfterCountdown, safePrimary, target]);

  if (!target) return null;

  const providerLabel =
    target.provider === 'google_drive'
      ? 'Google Drive'
      : target.provider === 'terabox'
      ? 'TeraBox'
      : 'External Mirror';

  const progressPct = totalSeconds > 0 ? Math.min(100, ((totalSeconds - remaining) / totalSeconds) * 100) : 100;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pre-link sponsor screen"
    >
      <div className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-slate-50 dark:bg-[#17212B] border border-slate-200 dark:border-white/10 shadow-2xl">
        {/* Top bar */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 bg-white/95 dark:bg-[#17212B]/95 backdrop-blur border-b border-slate-200 dark:border-white/10">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Preparing {providerLabel} Link
            </div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {target.episodeTitle ? `${target.movieTitle} · ${target.episodeTitle}` : target.movieTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Countdown Progress Bar */}
        <div className="h-1 w-full bg-slate-200 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full bg-[#2AABEE] transition-all duration-500 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Status & VIP Skip Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-[#0E1621] border border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#2AABEE]/15 text-[#0088CC] dark:text-[#2AABEE] flex items-center justify-center shrink-0">
                {remaining > 0 ? <Timer className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5 text-emerald-500" />}
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                  {remaining > 0
                    ? `Link unlocks in ${remaining}s`
                    : 'Your video link is ready'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {remaining > 0
                    ? 'Sponsored message keeps this channel 100% free.'
                    : 'Tap below to watch or download on your preferred mirror.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenVip();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px] transition-colors"
            >
              <Crown className="w-3.5 h-3.5" />
              Skip Ads with VIP
            </button>
          </div>

          {/* Configured Sponsor / Ad / Promo Video Creatives */}
          {preLinkAd && (
            <AdBannerCard
              ad={preLinkAd}
              onClickAd={onClickAd}
              onOpenVip={() => {
                onClose();
                onOpenVip();
              }}
            />
          )}

          {preLinkSponsor && (
            <SponsorBannerCard sponsor={preLinkSponsor} onClickSponsor={onClickSponsor} />
          )}

          {preLinkPromo && (
            <PromoVideoCard promo={preLinkPromo} onClickPromo={onClickPromo} />
          )}

          {!preLinkAd && !preLinkSponsor && !preLinkPromo && (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0E1621] p-6 text-center space-y-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {settings.channelName}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Support the channel by upgrading to Daily or Monthly VIP for instant direct Google Drive &amp; TeraBox links with zero countdown.
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-2 space-y-2.5">
            {remaining > 0 ? (
              <button
                type="button"
                disabled
                className="w-full min-h-[48px] rounded-xl bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400 text-sm font-semibold cursor-not-allowed font-mono tabular-nums"
              >
                Please wait {remaining}s before continuing...
              </button>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2.5">
                {safePrimary ? (
                  <a
                    href={safePrimary}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={onClose}
                    className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-[#0088CC] hover:bg-[#0077B3] text-white text-sm font-semibold transition-colors"
                  >
                    <HardDrive className="w-4 h-4" />
                    Continue to {providerLabel}
                    <ExternalLink className="w-4 h-4" />
                  </a>
                ) : (
                  <div className="flex-1 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs text-center">
                    Primary video URL is not configured yet.
                  </div>
                )}

                {safeBackup && (
                  <a
                    href={safeBackup}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={onClose}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0E1621] hover:bg-slate-100 dark:hover:bg-white/5 text-slate-800 dark:text-slate-100 text-sm font-medium whitespace-nowrap transition-colors"
                  >
                    Backup Mirror
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
