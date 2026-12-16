import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  ArrowLeft,
  CheckCircle2,
  Crown,
  ExternalLink,
  Globe,
  HardDrive,
  MousePointerClick,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { sanitizeExternalUrl } from '../lib/imageUtils';
import { AdBannerCard, isItemScheduledNow, PromoVideoCard, SponsorBannerCard } from './AdCreativeSlot';
import { DistroKidPromoCardView } from './DistroKidPromoCards';
import type {
  AdItem,
  ChannelSettings,
  DistroKidPromoCard,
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
  distroKidCards?: DistroKidPromoCard[];
  onClose: () => void;
  onOpenVip: () => void;
  onClickAd: (ad: AdItem) => void;
  onClickSponsor: (sponsor: SponsorItem) => void;
  onClickPromo: (promo: PromoVideoItem) => void;
  onClickDistroKidCard?: (card: DistroKidPromoCard) => void;
}

const SCROLL_ACTIVE_WINDOW_MS = 3200;
const MIN_SCROLL_DELTA_PX = 6;

export function formatCountdownLabel(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return secs > 0 ? `${mins}m ${String(secs).padStart(2, '0')}s` : `${mins}m 00s`;
}

export function computePreLinkStepDurations(settings: ChannelSettings): {
  step2Enabled: boolean;
  splitMode: 'auto_50_50' | 'custom';
  step1Seconds: number;
  step2Seconds: number;
  totalSeconds: number;
} {
  const step2Enabled = settings.preLinkStep2Enabled !== false;
  const splitMode = settings.preLinkTimerSplitMode === 'custom' ? 'custom' : 'auto_50_50';
  const baseSeconds = Math.max(0, Math.min(600, Math.floor(Number(settings.preLinkCountdownSeconds ?? 10) || 0)));

  if (!step2Enabled) {
    return {
      step2Enabled: false,
      splitMode,
      step1Seconds: baseSeconds,
      step2Seconds: 0,
      totalSeconds: baseSeconds,
    };
  }

  if (splitMode === 'auto_50_50') {
    if (baseSeconds <= 0) {
      return {
        step2Enabled: true,
        splitMode,
        step1Seconds: 0,
        step2Seconds: 0,
        totalSeconds: 0,
      };
    }
    if (baseSeconds === 1) {
      return {
        step2Enabled: true,
        splitMode,
        step1Seconds: 1,
        step2Seconds: 1,
        totalSeconds: 2,
      };
    }
    const step1 = Math.ceil(baseSeconds / 2);
    const step2 = Math.floor(baseSeconds / 2);
    return {
      step2Enabled: true,
      splitMode,
      step1Seconds: step1,
      step2Seconds: step2,
      totalSeconds: step1 + step2,
    };
  }

  const customStep2 = Math.max(0, Math.min(600, Math.floor(Number(settings.preLinkStep2Seconds ?? 10) || 0)));
  return {
    step2Enabled: true,
    splitMode,
    step1Seconds: baseSeconds,
    step2Seconds: customStep2,
    totalSeconds: baseSeconds + customStep2,
  };
}

function openExternalLinkSafely(url: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function extractHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

interface ResolvedStep2Ad {
  title: string;
  subtitle: string;
  ctaText: string;
  url: string;
  imageUrl?: string;
  adItem?: AdItem;
  sponsorItem?: SponsorItem;
}

export const PreLinkAdModal: React.FC<PreLinkAdModalProps> = ({
  target,
  settings,
  ads,
  sponsors,
  promoVideos,
  distroKidCards = [],
  onClose,
  onOpenVip,
  onClickAd,
  onClickSponsor,
  onClickPromo,
  onClickDistroKidCard,
}) => {
  const durations = useMemo(() => computePreLinkStepDurations(settings), [settings]);
  const hasStep2 = durations.step2Enabled && durations.step2Seconds > 0;
  const requireScroll = settings.preLinkRequireScroll !== false;

  const [stage, setStage] = useState<'step1' | 'step2'>('step1');
  const [step1Remaining, setStep1Remaining] = useState(durations.step1Seconds);
  const [step2Remaining, setStep2Remaining] = useState(durations.step2Seconds);

  // Step 2 real human scroll-tracking state
  const [isScrollingActive, setIsScrollingActive] = useState(false);
  const [scrollDirection, setScrollDirection] = useState<'down' | 'up' | 'idle'>('idle');
  const [scrollDepthPct, setScrollDepthPct] = useState(0);
  const [scrollMovesCount, setScrollMovesCount] = useState(0);
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const autoAdvancedRef = useRef(false);
  const step2ScrollRef = useRef<HTMLDivElement | null>(null);
  const lastScrollTopRef = useRef(0);
  const lastActivityMsRef = useRef(0);
  const activeAccumulatorMsRef = useRef(0);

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

  const preLinkDistroKid = useMemo(() => {
    const eligible = distroKidCards.filter(
      (c) =>
        c.isActive &&
        (c.placement === 'pre_link' || c.placement === 'all') &&
        isItemScheduledNow(c.startDate, c.endDate)
    );
    if (eligible.length === 0) return null;
    return eligible[Math.floor(Math.random() * eligible.length)];
  }, [distroKidCards, target?.movieId, target?.episodeTitle]);

  // All active showcase ads & sponsors for scrollable Step 2 experience
  const showcaseAds = useMemo(
    () => ads.filter((a) => a.isActive && isItemScheduledNow(a.startDate, a.endDate)).slice(0, 4),
    [ads]
  );

  const showcaseSponsors = useMemo(
    () => sponsors.filter((s) => s.isActive).slice(0, 3),
    [sponsors]
  );

  // Pick the best external Ad Website URL for Step 2 visit
  const step2AdTarget = useMemo<ResolvedStep2Ad | null>(() => {
    const preLinkAdUrl =
      preLinkAd && preLinkAd.targetUrl !== '#vip' ? sanitizeExternalUrl(preLinkAd.targetUrl) : '';
    if (preLinkAd && preLinkAdUrl) {
      return {
        title: preLinkAd.title,
        subtitle: 'គេហទំព័រផ្សព្វផ្សាយផ្លូវការ · Official Sponsored Ad',
        ctaText: preLinkAd.ctaText || 'Visit Ad Website',
        url: preLinkAdUrl,
        imageUrl: preLinkAd.imageUrl,
        adItem: preLinkAd,
      };
    }

    const otherExternalAds = ads.filter(
      (a) =>
        a.isActive &&
        a.targetUrl !== '#vip' &&
        isItemScheduledNow(a.startDate, a.endDate) &&
        Boolean(sanitizeExternalUrl(a.targetUrl))
    );
    if (otherExternalAds.length > 0) {
      const picked = otherExternalAds[0];
      return {
        title: picked.title,
        subtitle: 'គេហទំព័រផ្សព្វផ្សាយផ្លូវការ · Sponsored Partner Ad',
        ctaText: picked.ctaText || 'Visit Ad Website',
        url: sanitizeExternalUrl(picked.targetUrl),
        imageUrl: picked.imageUrl,
        adItem: picked,
      };
    }

    const preLinkSponsorUrl = preLinkSponsor ? sanitizeExternalUrl(preLinkSponsor.targetUrl) : '';
    if (preLinkSponsor && preLinkSponsorUrl) {
      return {
        title: preLinkSponsor.name,
        subtitle: preLinkSponsor.tagline || 'Official Channel Sponsor',
        ctaText: 'Visit Sponsor Website',
        url: preLinkSponsorUrl,
        imageUrl: preLinkSponsor.imageUrl,
        sponsorItem: preLinkSponsor,
      };
    }

    const anySponsor = sponsors.find((s) => s.isActive && Boolean(sanitizeExternalUrl(s.targetUrl)));
    if (anySponsor) {
      return {
        title: anySponsor.name,
        subtitle: anySponsor.tagline || 'Official Channel Sponsor',
        ctaText: 'Visit Sponsor Website',
        url: sanitizeExternalUrl(anySponsor.targetUrl),
        imageUrl: anySponsor.imageUrl,
        sponsorItem: anySponsor,
      };
    }

    const fallbackUrl = sanitizeExternalUrl(settings.preLinkStep2FallbackUrl);
    if (fallbackUrl) {
      return {
        title: `${settings.channelName} · Sponsored Website`,
        subtitle: 'សូមអូសចុះឡើងដើម្បីមើលព័ត៌មានផ្សព្វផ្សាយ',
        ctaText: 'Open Sponsored Page',
        url: fallbackUrl,
      };
    }

    return null;
  }, [ads, preLinkAd, preLinkSponsor, settings.channelName, settings.preLinkStep2FallbackUrl, sponsors]);

  const safePrimary = sanitizeExternalUrl(target?.primaryUrl);
  const safeBackup = sanitizeExternalUrl(target?.backupUrl);

  // Reset modal state whenever a new movie/episode target opens
  useEffect(() => {
    if (!target) return;
    setStage('step1');
    setStep1Remaining(durations.step1Seconds);
    setStep2Remaining(durations.step2Seconds);
    setIsScrollingActive(false);
    setScrollDirection('idle');
    setScrollDepthPct(0);
    setScrollMovesCount(0);
    setIframeLoaded(false);
    autoAdvancedRef.current = false;
    lastScrollTopRef.current = 0;
    lastActivityMsRef.current = 0;
    activeAccumulatorMsRef.current = 0;
  }, [target, durations.step1Seconds, durations.step2Seconds]);

  // Step 1 countdown interval
  useEffect(() => {
    if (!target || stage !== 'step1' || durations.step1Seconds <= 0) return;

    const interval = window.setInterval(() => {
      setStep1Remaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [target, stage, durations.step1Seconds]);

  const enterStep2AdVisit = useCallback(() => {
    // Record real click visit on the ad/sponsor
    if (step2AdTarget?.adItem) {
      onClickAd(step2AdTarget.adItem);
    } else if (step2AdTarget?.sponsorItem) {
      onClickSponsor(step2AdTarget.sponsorItem);
    } else if (preLinkAd) {
      onClickAd(preLinkAd);
    }

    setStage('step2');
    setStep2Remaining(durations.step2Seconds);
    setIsScrollingActive(!requireScroll);
    setScrollDirection('idle');
    setScrollDepthPct(0);
    setScrollMovesCount(0);
    setIframeLoaded(false);
    lastScrollTopRef.current = 0;
    lastActivityMsRef.current = requireScroll ? 0 : Date.now();
    activeAccumulatorMsRef.current = 0;

    window.requestAnimationFrame(() => {
      if (step2ScrollRef.current) {
        step2ScrollRef.current.scrollTop = 0;
      }
    });
  }, [durations.step2Seconds, onClickAd, onClickSponsor, preLinkAd, requireScroll, step2AdTarget]);

  // Optional auto-redirect / auto-advance after Step 1 finishes
  useEffect(() => {
    if (
      !target ||
      stage !== 'step1' ||
      step1Remaining > 0 ||
      !settings.autoRedirectAfterCountdown ||
      autoAdvancedRef.current
    ) {
      return;
    }

    autoAdvancedRef.current = true;
    if (hasStep2) {
      enterStep2AdVisit();
    } else if (safePrimary) {
      openExternalLinkSafely(safePrimary);
    }
  }, [
    enterStep2AdVisit,
    hasStep2,
    safePrimary,
    settings.autoRedirectAfterCountdown,
    stage,
    step1Remaining,
    target,
  ]);

  // Step 2 countdown interval (ONLY ticks while actively scrolling when requireScroll is enabled!)
  useEffect(() => {
    if (!target || stage !== 'step2') return;
    if (durations.step2Seconds <= 0) {
      setStep2Remaining(0);
      return;
    }

    const TICK_MS = 250;
    const interval = window.setInterval(() => {
      setStep2Remaining((currentRemaining) => {
        if (currentRemaining <= 0) {
          setIsScrollingActive(false);
          return 0;
        }

        if (!requireScroll) {
          setIsScrollingActive(true);
          activeAccumulatorMsRef.current += TICK_MS;
          if (activeAccumulatorMsRef.current >= 1000) {
            activeAccumulatorMsRef.current -= 1000;
            return Math.max(0, currentRemaining - 1);
          }
          return currentRemaining;
        }

        const elapsedSinceScroll = Date.now() - lastActivityMsRef.current;
        const currentlyActive = lastActivityMsRef.current > 0 && elapsedSinceScroll <= SCROLL_ACTIVE_WINDOW_MS;
        setIsScrollingActive(currentlyActive);

        if (currentlyActive) {
          activeAccumulatorMsRef.current += TICK_MS;
          if (activeAccumulatorMsRef.current >= 1000) {
            activeAccumulatorMsRef.current -= 1000;
            return Math.max(0, currentRemaining - 1);
          }
        } else {
          setScrollDirection('idle');
        }

        return currentRemaining;
      });
    }, TICK_MS);

    return () => window.clearInterval(interval);
  }, [target, stage, durations.step2Seconds, requireScroll]);

  // Real scroll handler for Step 2 container
  const handleStep2Scroll = useCallback(() => {
    const el = step2ScrollRef.current;
    if (!el || step2Remaining <= 0) return;

    const currentTop = el.scrollTop;
    const delta = currentTop - lastScrollTopRef.current;
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    const pct = Math.min(100, Math.max(0, Math.round((currentTop / maxScroll) * 100)));
    setScrollDepthPct(pct);

    if (Math.abs(delta) >= MIN_SCROLL_DELTA_PX) {
      lastScrollTopRef.current = currentTop;
      lastActivityMsRef.current = Date.now();
      setIsScrollingActive(true);
      setScrollDirection(delta > 0 ? 'down' : 'up');
      setScrollMovesCount((c) => c + 1);
    }
  }, [step2Remaining]);

  // Also capture wheel / touch-drag gestures when user reaches top/bottom edge and tries to keep browsing
  const registerBrowseGesture = useCallback(
    (direction: 'down' | 'up') => {
      if (step2Remaining <= 0) return;
      lastActivityMsRef.current = Date.now();
      setIsScrollingActive(true);
      setScrollDirection(direction);
    },
    [step2Remaining]
  );

  // Bottom Back button handler -> auto Continue to Google Drive / TeraBox
  const handleBackAndContinueToVideo = () => {
    if (step2Remaining > 0) return;
    if (safePrimary) {
      openExternalLinkSafely(safePrimary);
    }
    onClose();
  };

  if (!target) return null;

  const providerLabel =
    target.provider === 'google_drive'
      ? 'Google Drive'
      : target.provider === 'terabox'
      ? 'TeraBox'
      : 'External Mirror';

  const step1ProgressPct =
    durations.step1Seconds > 0
      ? Math.min(100, ((durations.step1Seconds - step1Remaining) / durations.step1Seconds) * 100)
      : 100;

  const step2ProgressPct =
    durations.step2Seconds > 0
      ? Math.min(100, ((durations.step2Seconds - step2Remaining) / durations.step2Seconds) * 100)
      : 100;

  const overallProgressPct = hasStep2
    ? stage === 'step1'
      ? step1ProgressPct * 0.5
      : 50 + step2ProgressPct * 0.5
    : step1ProgressPct;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pre-link sponsor screen"
    >
      <div className="w-full sm:max-w-xl h-[94vh] sm:h-auto sm:max-h-[92vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-slate-50 dark:bg-[#17212B] border border-slate-200 dark:border-white/10 shadow-2xl">
        {/* Sticky Modal Top Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-white/95 dark:bg-[#17212B]/95 backdrop-blur border-b border-slate-200 dark:border-white/10">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Preparing {providerLabel} Link</span>
              {hasStep2 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#2AABEE]/15 text-[#0088CC] dark:text-[#2AABEE] font-semibold text-[11px]">
                  {stage === 'step1' ? 'ជំហាន 1/2' : 'ជំហាន 2/2'}
                </span>
              )}
            </div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {target.episodeTitle ? `${target.movieTitle} · ${target.episodeTitle}` : target.movieTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Overall Progress Bar */}
        <div className="shrink-0 h-1.5 w-full bg-slate-200 dark:bg-white/10 overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ease-out ${
              stage === 'step2' && step2Remaining === 0
                ? 'bg-emerald-500'
                : stage === 'step2' && requireScroll && !isScrollingActive
                ? 'bg-amber-500'
                : 'bg-[#2AABEE]'
            }`}
            style={{ width: `${overallProgressPct}%` }}
          />
        </div>

        {/* 2-Step Visual Stepper */}
        {hasStep2 && (
          <div className="shrink-0 px-4 sm:px-5 py-2.5 bg-slate-100/90 dark:bg-[#0E1621]/90 border-b border-slate-200 dark:border-white/10">
            <div className="grid grid-cols-2 gap-2">
              <div
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition-colors ${
                  stage === 'step1'
                    ? 'bg-white dark:bg-[#17212B] border-[#2AABEE]/50 text-slate-900 dark:text-white font-semibold'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-medium'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                    stage === 'step1'
                      ? 'bg-[#0088CC] text-white'
                      : 'bg-emerald-500 text-white'
                  }`}
                >
                  {stage === 'step2' ? '✓' : '1'}
                </span>
                <span className="truncate">
                  Ads ដំបូង ({formatCountdownLabel(durations.step1Seconds)})
                </span>
              </div>

              <div
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition-colors ${
                  stage === 'step2'
                    ? step2Remaining === 0
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-semibold'
                      : 'bg-white dark:bg-[#17212B] border-[#2AABEE]/50 text-slate-900 dark:text-white font-semibold'
                    : 'bg-transparent border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                    stage === 'step2' && step2Remaining === 0
                      ? 'bg-emerald-500 text-white'
                      : stage === 'step2'
                      ? 'bg-[#0088CC] text-white'
                      : 'bg-slate-300 dark:bg-white/15 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {stage === 'step2' && step2Remaining === 0 ? '✓' : '2'}
                </span>
                <span className="truncate">
                  ចូលមើល Ads ({formatCountdownLabel(durations.step2Seconds)})
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ==================== STAGE 1: INITIAL PRE-LINK AD SCREEN ==================== */}
        {stage === 'step1' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Status & VIP Skip Banner */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-[#0E1621] border border-slate-200 dark:border-white/10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#2AABEE]/15 text-[#0088CC] dark:text-[#2AABEE] flex items-center justify-center shrink-0">
                  {step1Remaining > 0 ? (
                    <Timer className="w-5 h-5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-emerald-500" />
                  )}
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                    {step1Remaining > 0
                      ? `រង់ចាំ ${formatCountdownLabel(step1Remaining)}`
                      : hasStep2
                      ? 'ជំហានទី ១ រួចរាល់ — ចុចបន្តដើម្បីមើល Ads ទី ២'
                      : 'Your video link is ready'}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {step1Remaining > 0
                      ? hasStep2
                        ? `បែងចែកពេលវេលា (${durations.splitMode === 'auto_50_50' ? '50% / 50% Auto' : 'Custom'}) · ជួយគាំទ្រ Channel ឥតគិតថ្លៃ`
                        : 'Sponsored message keeps this channel 100% free.'
                      : hasStep2
                      ? `ចុច "Continue to ${providerLabel}" ដើម្បីចូលមើលផ្ទាំងផ្សព្វផ្សាយ (${formatCountdownLabel(durations.step2Seconds)}) រួចចុច Back ទៅមើលរឿង។`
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

            {preLinkDistroKid && (
              <DistroKidPromoCardView
                card={preLinkDistroKid}
                onClickCard={(card) => onClickDistroKidCard?.(card)}
                variant="spotlight"
              />
            )}

            {!preLinkAd && !preLinkSponsor && !preLinkPromo && !preLinkDistroKid && (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0E1621] p-6 text-center space-y-2">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {settings.channelName}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Support the channel by upgrading to Daily or Monthly VIP for instant direct Google Drive &amp; TeraBox links with zero countdown.
                </p>
              </div>
            )}

            {/* Step 1 Action Buttons */}
            <div className="pt-2 space-y-2.5">
              {step1Remaining > 0 ? (
                <button
                  type="button"
                  disabled
                  className="w-full min-h-[48px] rounded-xl bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400 text-sm font-semibold cursor-not-allowed font-mono tabular-nums"
                >
                  Please wait {formatCountdownLabel(step1Remaining)} before continuing...
                </button>
              ) : hasStep2 ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={enterStep2AdVisit}
                    className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-[#0088CC] hover:bg-[#0077B3] text-white text-sm font-semibold shadow-lg shadow-[#0088CC]/20 transition-colors"
                  >
                    <HardDrive className="w-4 h-4" />
                    Continue to {providerLabel}
                    <ExternalLink className="w-4 h-4" />
                  </button>
                  <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                    ចុចប៊ូតុងខាងលើដើម្បីចូលមើលគេហទំព័រផ្សព្វផ្សាយ {formatCountdownLabel(durations.step2Seconds)} រួចចុច Back ចូលមើលវីដេអូដោយស្វ័យប្រវត្តិ
                  </p>
                </div>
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
        )}

        {/* ==================== STAGE 2: AD WEBSITE VISIT WITH SCROLL-REQUIRED TIMER ==================== */}
        {stage === 'step2' && (
          <>
            {/* Sticky Live Engagement & Countdown Status Bar */}
            <div
              className={`shrink-0 px-4 sm:px-5 py-3 border-b transition-colors ${
                step2Remaining === 0
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30'
                  : !requireScroll || isScrollingActive
                  ? 'bg-sky-50 dark:bg-[#0088CC]/15 border-sky-200 dark:border-[#2AABEE]/30'
                  : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      step2Remaining === 0
                        ? 'bg-emerald-500 text-white'
                        : !requireScroll || isScrollingActive
                        ? 'bg-[#0088CC] text-white'
                        : 'bg-amber-500 text-white'
                    }`}
                  >
                    {step2Remaining === 0 ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : !requireScroll || isScrollingActive ? (
                      <PlayCircle className="w-5 h-5" />
                    ) : (
                      <PauseCircle className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {step2Remaining === 0
                        ? 'រួចរាល់! សូមចុចប៊ូតុង Back ខាងក្រោម'
                        : !requireScroll
                        ? `កំពុងមើលគេហទំព័រផ្សព្វផ្សាយ · នៅសល់ ${formatCountdownLabel(step2Remaining)}`
                        : isScrollingActive
                        ? `នាទីកំពុងដើរ! (${scrollDirection === 'up' ? '↑ កំពុងអូសឡើង' : '↓ កំពុងអូសចុះ'})`
                        : 'នាទីត្រូវបានផ្អាក! សូមអូសចុះឡើង (Scroll Down / Up)'}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {step2Remaining === 0
                        ? `ចុច Back ដើម្បីចូលទៅ ${providerLabel} ដោយស្វ័យប្រវត្តិ`
                        : requireScroll
                        ? 'សូមអូសមើលព័ត៌មានផ្សព្វផ្សាយខាងក្រោមចុះឡើងដូចមនុស្សពិត ទើបនាទីបន្តដើរ'
                        : 'សូមរង់ចាំបន្តិចដើម្បីបញ្ចប់ការទស្សនាការផ្សព្វផ្សាយ'}
                    </p>
                  </div>
                </div>

                {/* Live Timer Pill */}
                <div
                  className={`px-3 py-1.5 rounded-xl font-mono tabular-nums text-sm font-bold shrink-0 border ${
                    step2Remaining === 0
                      ? 'bg-emerald-500 text-white border-emerald-400'
                      : !requireScroll || isScrollingActive
                      ? 'bg-white dark:bg-[#0E1621] text-[#0088CC] dark:text-[#2AABEE] border-[#2AABEE]/40'
                      : 'bg-white dark:bg-[#0E1621] text-amber-600 dark:text-amber-300 border-amber-400/50'
                  }`}
                >
                  {step2Remaining === 0 ? '0s ✓' : formatCountdownLabel(step2Remaining)}
                </div>
              </div>

              {/* Scroll Activity Meter */}
              {requireScroll && step2Remaining > 0 && (
                <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <ArrowDownUp className={`w-3.5 h-3.5 ${isScrollingActive ? 'text-emerald-500 animate-bounce' : 'text-amber-500'}`} />
                    {isScrollingActive
                      ? `សកម្មភាពអូសមើល: សកម្ម (${scrollDepthPct}%)`
                      : 'សូមអូសអេក្រង់ចុះក្រោម និងឡើងលើ ដើម្បីឱ្យនាទីដើរ'}
                  </span>
                  <span className="font-mono text-[10px] opacity-80">
                    Scroll: {scrollMovesCount}x
                  </span>
                </div>
              )}
            </div>

            {/* Scrollable Sponsored Website Visit Area */}
            <div
              ref={step2ScrollRef}
              onScroll={handleStep2Scroll}
              onWheel={(e) => {
                if (Math.abs(e.deltaY) >= 4) {
                  registerBrowseGesture(e.deltaY > 0 ? 'down' : 'up');
                }
              }}
              onTouchMove={() => {
                registerBrowseGesture(scrollDirection === 'up' ? 'up' : 'down');
              }}
              className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4 scroll-smooth"
            >
              {/* Simulated In-App Ad Browser Bar */}
              {step2AdTarget && (
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0E1621] overflow-hidden shadow-sm">
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-100 dark:bg-[#17212B] border-b border-slate-200 dark:border-white/10">
                    <div className="flex items-center gap-2 min-w-0">
                      <Globe className="w-4 h-4 text-[#0088CC] dark:text-[#2AABEE] shrink-0" />
                      <span className="text-xs font-mono text-slate-600 dark:text-slate-300 truncate">
                        {extractHostname(step2AdTarget.url)}
                      </span>
                    </div>
                    <a
                      href={step2AdTarget.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        if (step2AdTarget.adItem) onClickAd(step2AdTarget.adItem);
                        if (step2AdTarget.sponsorItem) onClickSponsor(step2AdTarget.sponsorItem);
                        registerBrowseGesture('down');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0088CC] hover:bg-[#0077B3] text-white text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors"
                    >
                      បើក Website
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  {/* Sponsored Banner Header */}
                  <div className="p-3.5 flex items-center justify-between gap-3 border-b border-slate-100 dark:border-white/5">
                    <div className="min-w-0">
                      <div className="text-[11px] uppercase tracking-wider font-semibold text-[#0088CC] dark:text-[#2AABEE]">
                        Sponsored Website Visit
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {step2AdTarget.title}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {step2AdTarget.subtitle}
                      </p>
                    </div>
                    <a
                      href={step2AdTarget.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        if (step2AdTarget.adItem) onClickAd(step2AdTarget.adItem);
                        if (step2AdTarget.sponsorItem) onClickSponsor(step2AdTarget.sponsorItem);
                        registerBrowseGesture('down');
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-white/10 hover:bg-slate-800 dark:hover:bg-white/20 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                    >
                      {step2AdTarget.ctaText}
                    </a>
                  </div>

                  {/* Live Embedded Website Preview */}
                  <div className="relative w-full h-[340px] sm:h-[380px] bg-slate-100 dark:bg-[#0B121B]">
                    {!iframeLoaded && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center gap-2 pointer-events-none">
                        <Globe className="w-7 h-7 text-[#2AABEE] animate-pulse" />
                        <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          កំពុងផ្ទុកគេហទំព័រផ្សព្វផ្សាយ...
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs">
                          សូមអូសចុះឡើងនៅលើទំព័រនេះ ដើម្បីមើលព័ត៌មានផ្សព្វផ្សាយ និងឱ្យនាទីបន្តដើរ។
                        </p>
                      </div>
                    )}
                    <iframe
                      src={step2AdTarget.url}
                      title={step2AdTarget.title}
                      onLoad={() => setIframeLoaded(true)}
                      sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                      referrerPolicy="no-referrer"
                      className="w-full h-full border-0 relative z-10 bg-white"
                    />
                  </div>

                  <div className="px-3.5 py-2 bg-slate-50 dark:bg-[#17212B]/60 border-t border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>ប្រសិនបើគេហទំព័រមិនបង្ហាញក្នុងប្រអប់នេះ អ្នកអាចចុច "បើក Website" ខាងលើ</span>
                    <span className="shrink-0 font-semibold text-[#0088CC] dark:text-[#2AABEE]">↓ អូសចុះក្រោម</span>
                  </div>
                </div>
              )}

              {/* Interactive Reading Prompt Card */}
              <div className="rounded-2xl border border-dashed border-[#2AABEE]/40 bg-[#2AABEE]/5 p-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#2AABEE]/15 text-[#0088CC] dark:text-[#2AABEE] flex items-center justify-center shrink-0">
                  <MousePointerClick className="w-5 h-5" />
                </div>
                <div className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  <strong className="text-slate-900 dark:text-white">ការណែនាំ៖</strong> សូមបន្តអូសចុះក្រោម និងឡើងលើ (Scroll Down / Up) ដើម្បីទស្សនាផ្ទាំងផ្សព្វផ្សាយខាងក្រោមរហូតដល់នាទីអស់ (<span className="font-mono font-bold">0s</span>) បន្ទាប់មកចុចប៊ូតុង <strong className="text-[#0088CC] dark:text-[#2AABEE]">Back</strong> ខាងក្រោមដើម្បីចូលទៅ <strong className="text-slate-900 dark:text-white">{providerLabel}</strong> ដោយស្វ័យប្រវត្តិ។
                </div>
              </div>

              {/* Additional Scrollable Sponsored Ads & Partners (Ensures rich, genuine scroll travel) */}
              {showcaseAds.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    ផ្ទាំងផ្សព្វផ្សាយពិសេស · Featured Promotions
                  </div>
                  {showcaseAds.map((ad) => (
                    <AdBannerCard
                      key={ad.id}
                      ad={ad}
                      onClickAd={(clicked) => {
                        onClickAd(clicked);
                        registerBrowseGesture('down');
                      }}
                      onOpenVip={() => {
                        onClose();
                        onOpenVip();
                      }}
                    />
                  ))}
                </div>
              )}

              {showcaseSponsors.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                    ដៃគូឧបត្ថម្ភផ្លូវការ · Official Sponsors
                  </div>
                  {showcaseSponsors.map((sp) => (
                    <SponsorBannerCard
                      key={sp.id}
                      sponsor={sp}
                      onClickSponsor={(clicked) => {
                        onClickSponsor(clicked);
                        registerBrowseGesture('down');
                      }}
                    />
                  ))}
                </div>
              )}

              {/* VIP Zero-Wait Card inside scrollable view */}
              <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-white to-sky-500/10 dark:from-amber-500/15 dark:via-[#0E1621] dark:to-[#0088CC]/15 p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center">
                      <Crown className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        ចង់មើលរឿងភ្លាមៗ គ្មានផ្ទាំង Ads?
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        VIP Member ចុចភ្លាមចូល Google Drive / TeraBox ភ្លាម មិនបាច់រង់ចាំនាទី!
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenVip();
                    }}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold whitespace-nowrap transition-colors"
                  >
                    Upgrade VIP
                  </button>
                </div>
              </div>

              {/* Bottom-of-Scroll Turnaround Prompt */}
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0E1621] p-4 text-center space-y-2">
                {step2Remaining > 0 ? (
                  <>
                    <div className="text-xs font-bold text-amber-600 dark:text-amber-300">
                      ⬆️ ដល់ផ្នែកខាងក្រោមហើយ! សូមអូសឡើងលើវិញ (Scroll Up)
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      នៅសល់ {formatCountdownLabel(step2Remaining)} ទៀត — សូមបន្តអូសឡើងលើ និងចុះក្រោមដើម្បីបញ្ចប់ការមើល Ads។
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (step2ScrollRef.current) {
                          step2ScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
                          registerBrowseGesture('up');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      ↑ ត្រឡប់ឡើងលើ (Scroll Up)
                    </button>
                  </>
                ) : (
                  <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    ✅ ការមើល Ads បានបញ្ចប់! ចុចប៊ូតុង Back ខាងក្រោមដើម្បីចូលទៅ {providerLabel}។
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Bottom Bar with Back -> Auto-Continue to Google Drive */}
            <div className="shrink-0 p-3.5 sm:p-4 bg-white/95 dark:bg-[#17212B]/95 backdrop-blur border-t border-slate-200 dark:border-white/10 space-y-2">
              {step2Remaining > 0 ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStage('step1')}
                    className="min-h-[46px] px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Step 1
                  </button>
                  <button
                    type="button"
                    disabled
                    className="flex-1 min-h-[46px] px-4 rounded-xl bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400 text-xs sm:text-sm font-semibold cursor-not-allowed inline-flex items-center justify-center gap-2 font-mono tabular-nums"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    {requireScroll && !isScrollingActive
                      ? `Back (ផ្អាក ${formatCountdownLabel(step2Remaining)} · អូសចុះឡើង)`
                      : `Back & Continue (${formatCountdownLabel(step2Remaining)})`}
                  </button>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row gap-2">
                  {safePrimary ? (
                    <button
                      type="button"
                      onClick={handleBackAndContinueToVideo}
                      className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold shadow-lg shadow-emerald-600/25 transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Back · Continue to {providerLabel}
                      <ExternalLink className="w-4 h-4" />
                    </button>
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
          </>
        )}
      </div>
    </div>
  );
};
