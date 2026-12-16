import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Crown,
  Film,
  HelpCircle,
  KeyRound,
  Lock,
  Moon,
  Pin,
  Search,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import {
  formatRemainingCountdown,
  getLastSeenAnnouncementMs,
  getOrCreateDeviceId,
  getPendingVipRequestId,
  getStoredVipSession,
  savePendingVipRequestId,
  saveStoredVipSession,
  setLastSeenAnnouncementMs,
} from '../lib/deviceVip';
import {
  incrementAdClicks,
  incrementMovieViews,
  incrementPromoClicks,
  incrementSponsorClicks,
  lookupVipPassByCode,
  subscribeAds,
  subscribeAnnouncements,
  subscribeChannelSettings,
  subscribeMovies,
  subscribeOwnVipRequest,
  subscribePromoVideos,
  subscribeSponsors,
  timestampToMs,
} from '../lib/firestoreService';
import { sanitizeExternalUrl, sanitizeImageSrc } from '../lib/imageUtils';
import { isEffectiveSafeMode } from '../lib/quotaGuard';
import { DEFAULT_CHANNEL_SETTINGS } from '../lib/seedData';
import {
  AdBannerCard,
  isItemScheduledNow,
  PromoVideoCard,
  SponsorBannerCard,
} from '../components/AdCreativeSlot';
import { MoviePostCard } from '../components/MoviePostCard';
import { NotificationDrawer } from '../components/NotificationDrawer';
import { PreLinkAdModal } from '../components/PreLinkAdModal';
import { SmartImage } from '../components/SmartImage';
import { VipModal } from '../components/VipModal';
import type {
  AdItem,
  AnnouncementItem,
  ChannelSettings,
  LocalVipSession,
  Movie,
  PromoVideoItem,
  SponsorItem,
  VipRequestItem,
  WatchTarget,
} from '../types/models';

interface ChannelPageProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenAdmin: () => void;
}

export const ChannelPage: React.FC<ChannelPageProps> = ({ theme, onToggleTheme, onOpenAdmin }) => {
  const [deviceId] = useState(() => getOrCreateDeviceId());
  const [settings, setSettings] = useState<ChannelSettings>(DEFAULT_CHANNEL_SETTINGS);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [ads, setAds] = useState<AdItem[]>([]);
  const [sponsors, setSponsors] = useState<SponsorItem[]>([]);
  const [promoVideos, setPromoVideos] = useState<PromoVideoItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [typeFilter, setTypeFilter] = useState<'all' | 'movie' | 'series' | 'vip'>('all');

  const [vipSession, setVipSession] = useState<LocalVipSession | null>(() => getStoredVipSession());
  const [pendingRequestId, setPendingRequestId] = useState<string | null>(() => getPendingVipRequestId());
  const [pendingRequest, setPendingRequest] = useState<VipRequestItem | null>(null);
  const [justUnlockedVipCode, setJustUnlockedVipCode] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [vipModalOpen, setVipModalOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [preLinkTarget, setPreLinkTarget] = useState<WatchTarget | null>(null);
  const [lastSeenAnnMs, setLastSeenAnnMs] = useState(() => getLastSeenAnnouncementMs());
  const [dismissedStickyAd, setDismissedStickyAd] = useState(false);
  const [popupAdOpen, setPopupAdOpen] = useState(false);
  const [popupAdDismissed, setPopupAdDismissed] = useState(false);

  const [quickRestoreCode, setQuickRestoreCode] = useState('');
  const [quickRestoreMsg, setQuickRestoreMsg] = useState<string | null>(null);

  const effectiveSafeMode = isEffectiveSafeMode(settings);
  const cacheTtl = settings.cacheTtlMinutes || 20;
  const isVip = Boolean(vipSession && vipSession.expiresAtMs > nowMs);

  // Live 1s clock for VIP countdown when active
  useEffect(() => {
    if (!vipSession) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (vipSession.expiresAtMs <= t) {
        saveStoredVipSession(null);
        setVipSession(null);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [vipSession]);

  // Verify stored VIP session once on load against Firestore (handles revocations cleanly)
  useEffect(() => {
    const stored = getStoredVipSession();
    if (!stored) return;
    if (stored.expiresAtMs <= Date.now()) {
      saveStoredVipSession(null);
      setVipSession(null);
      return;
    }
    void lookupVipPassByCode(stored.vipCode)
      .then((pass) => {
        if (!pass || pass.status !== 'active' || pass.expiresAtMs <= Date.now()) {
          saveStoredVipSession(null);
          setVipSession(null);
        } else if (pass.expiresAtMs !== stored.expiresAtMs) {
          const synced: LocalVipSession = {
            vipCode: pass.vipCode,
            planType: pass.planType,
            expiresAtMs: pass.expiresAtMs,
            restoredAtMs: Date.now(),
          };
          saveStoredVipSession(synced);
          setVipSession(synced);
        }
      })
      .catch(() => {
        // Keep local VIP session on transient offline state
      });
  }, []);

  // Subscribe to channel settings
  useEffect(() => {
    const unsub = subscribeChannelSettings(
      false,
      cacheTtl,
      (next) => setSettings(next),
      (err) => console.error('Settings sync error:', err)
    );
    return unsub;
  }, [cacheTtl]);

  // Subscribe to public catalog collections (respecting Quota Safe Mode cache)
  useEffect(() => {
    let mounted = true;
    const unsubMovies = subscribeMovies(
      effectiveSafeMode,
      cacheTtl,
      (items) => {
        if (!mounted) return;
        setMovies(items);
        setLoading(false);
      },
      () => {
        if (mounted) setLoading(false);
      }
    );
    const unsubAds = subscribeAds(effectiveSafeMode, cacheTtl, (items) => {
      if (mounted) setAds(items);
    });
    const unsubSponsors = subscribeSponsors(effectiveSafeMode, cacheTtl, (items) => {
      if (mounted) setSponsors(items);
    });
    const unsubPromos = subscribePromoVideos(effectiveSafeMode, cacheTtl, (items) => {
      if (mounted) setPromoVideos(items);
    });
    const unsubAnn = subscribeAnnouncements(effectiveSafeMode, cacheTtl, (items) => {
      if (mounted) setAnnouncements(items);
    });

    return () => {
      mounted = false;
      unsubMovies();
      unsubAds();
      unsubSponsors();
      unsubPromos();
      unsubAnn();
    };
  }, [effectiveSafeMode, cacheTtl]);

  // Real-time automatic VIP unlock listener when user has a pending QR payment
  useEffect(() => {
    if (!pendingRequestId) {
      setPendingRequest(null);
      return;
    }
    const unsub = subscribeOwnVipRequest(pendingRequestId, (req) => {
      setPendingRequest(req);
      if (req && req.status === 'approved' && req.vipCode && req.expiresAtMs && req.expiresAtMs > Date.now()) {
        const unlocked: LocalVipSession = {
          vipCode: req.vipCode,
          planType: req.planType,
          expiresAtMs: req.expiresAtMs,
          restoredAtMs: Date.now(),
        };
        saveStoredVipSession(unlocked);
        setVipSession(unlocked);
        savePendingVipRequestId(null);
        setPendingRequestId(null);
        setJustUnlockedVipCode(req.vipCode);
      }
    });
    return unsub;
  }, [pendingRequestId]);

  // Dwell-gated Popup Ad (never fires on arrival; waits >= 14s and only for Free users)
  const popupAd = useMemo(
    () =>
      ads.find(
        (a) => a.isActive && a.placement === 'popup' && isItemScheduledNow(a.startDate, a.endDate)
      ) || null,
    [ads]
  );

  useEffect(() => {
    if (isVip || !popupAd || popupAdDismissed) return;
    const timer = window.setTimeout(() => {
      setPopupAdOpen(true);
    }, 14_000);
    return () => window.clearTimeout(timer);
  }, [isVip, popupAd, popupAdDismissed]);

  // Computed lists & filters
  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    movies.forEach((m) => {
      if (m.category) set.add(m.category);
    });
    return Array.from(set);
  }, [movies]);

  const pinnedMovies = useMemo(() => movies.filter((m) => m.isPinned), [movies]);

  const filteredMovies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...movies].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return timestampToMs(b.createdAt) - timestampToMs(a.createdAt);
    });
    return sorted.filter((m) => {
      if (selectedCategory !== 'All' && m.category !== selectedCategory) return false;
      if (typeFilter === 'movie' && m.type !== 'movie') return false;
      if (typeFilter === 'series' && m.type !== 'series') return false;
      if (typeFilter === 'vip' && !m.isVipOnly) return false;
      if (!q) return true;
      const haystack = [
        m.title,
        m.khmerTitle || '',
        m.description || '',
        m.category,
        ...(m.tags || []),
        ...(m.episodes || []).map((ep) => ep.title),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [movies, searchQuery, selectedCategory, typeFilter]);

  const activeTopBanners = useMemo(
    () =>
      ads.filter(
        (a) => a.isActive && a.placement === 'top_banner' && isItemScheduledNow(a.startDate, a.endDate)
      ),
    [ads]
  );

  const activeInFeedAds = useMemo(
    () =>
      ads.filter(
        (a) => a.isActive && a.placement === 'in_feed' && isItemScheduledNow(a.startDate, a.endDate)
      ),
    [ads]
  );

  const activeInFeedSponsors = useMemo(
    () => sponsors.filter((s) => s.isActive && s.placement === 'in_feed'),
    [sponsors]
  );

  const activeInFeedPromos = useMemo(
    () => promoVideos.filter((p) => p.isActive && (p.placement === 'in_feed' || p.placement === 'both')),
    [promoVideos]
  );

  const stickyBottomAd = useMemo(
    () =>
      ads.find(
        (a) => a.isActive && a.placement === 'sticky_bottom' && isItemScheduledNow(a.startDate, a.endDate)
      ) || null,
    [ads]
  );

  const unreadAnnouncementCount = useMemo(
    () => announcements.filter((a) => timestampToMs(a.createdAt) > lastSeenAnnMs).length,
    [announcements, lastSeenAnnMs]
  );

  const handleOpenNotifications = () => {
    setNotifOpen(true);
    const newestMs = announcements.reduce((max, a) => Math.max(max, timestampToMs(a.createdAt)), Date.now());
    setLastSeenAnnouncementMs(newestMs);
    setLastSeenAnnMs(newestMs);
  };

  const handleTriggerWatch = (target: WatchTarget) => {
    void incrementMovieViews(target.movieId, effectiveSafeMode);

    if (isVip) {
      const safePrimary = sanitizeExternalUrl(target.primaryUrl);
      if (safePrimary) {
        const link = document.createElement('a');
        link.href = safePrimary;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      return;
    }

    // Free User -> Open Pre-Link Ad / Sponsor / Promotion Screen first
    setPreLinkTarget(target);
  };

  const handleQuickRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickRestoreCode.trim().toUpperCase();
    if (!cleaned) return;
    setQuickRestoreMsg(null);
    try {
      const pass = await lookupVipPassByCode(cleaned);
      if (!pass || pass.status !== 'active' || pass.expiresAtMs <= Date.now()) {
        setQuickRestoreMsg('Invalid, expired, or revoked VIP code.');
        return;
      }
      const next: LocalVipSession = {
        vipCode: pass.vipCode,
        planType: pass.planType,
        expiresAtMs: pass.expiresAtMs,
        restoredAtMs: Date.now(),
      };
      saveStoredVipSession(next);
      setVipSession(next);
      setQuickRestoreCode('');
      setQuickRestoreMsg(`Restored ${pass.vipCode}`);
    } catch {
      setQuickRestoreMsg('Unable to check code right now.');
    }
  };

  const scrollToMovie = (movieId: string) => {
    const el = document.getElementById(`post-${movieId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const supportUrl = sanitizeExternalUrl(settings.supportLink);
  const supportQrSrc = sanitizeImageSrc(settings.supportQrUrl);

  return (
    <div className="min-h-screen bg-[#EEF2F6] dark:bg-[#0E1621] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Compact Sticky Telegram Channel Header (<= 60px, obeys 15% mobile sticky cap) */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 bg-white/95 dark:bg-[#17212B]/95 backdrop-blur-md border-b border-slate-200 dark:border-white/10">
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-3 sm:gap-6">
          {/* Zone 1: Channel Identity */}
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden border border-slate-200 dark:border-white/15 shrink-0 bg-slate-900">
              <SmartImage
                src={settings.channelLogo}
                alt={settings.channelName}
                aspectClass="aspect-square"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate leading-tight">
                {settings.channelName}
              </h1>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
                {settings.subscriberCountLabel?.trim()
                  ? settings.subscriberCountLabel
                  : `${movies.length} ${movies.length === 1 ? 'post' : 'posts'} · ${settings.channelHandle}`}
              </div>
            </div>
          </div>

          {/* Zone 2: Channel Search Bar (Desktop) */}
          <div className="hidden md:flex flex-1 max-w-md relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search movies, series, episodes (រឿងភាគ)..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#0E1621] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2AABEE]/40"
            />
          </div>

          {/* Zone 3: Functional Actions (Notification Bell, Theme Toggle, VIP Pass CTA) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenNotifications}
              aria-label="Channel notifications"
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
            >
              <Bell className="w-5 h-5" />
              {unreadAnnouncementCount > 0 && (
                <span className="absolute top-2 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono flex items-center justify-center">
                  {unreadAnnouncementCount > 9 ? '9+' : unreadAnnouncementCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle dark or light mode"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => setVipModalOpen(true)}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isVip
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35'
                  : 'bg-[#0088CC] hover:bg-[#0077B3] text-white'
              }`}
            >
              <Crown className="w-4 h-4 shrink-0" />
              <span>{isVip ? 'VIP Active' : 'Get VIP'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenAdmin}
              aria-label="Open Admin Manager"
              title="Open Admin Manager"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-[#0E1621] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Admin</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Desktop 2-Column / Mobile 1-Column Telegram Channel Workspace */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col lg:flex-row items-start gap-6 pb-24">
        {/* Left Telegram Channel Info & Filters Sidebar (Desktop) */}
        <aside className="hidden lg:block w-80 shrink-0 sticky top-22 space-y-4">
          {/* Channel Info Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-5 space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 shrink-0 bg-slate-900">
                <SmartImage
                  src={settings.channelLogo}
                  alt={settings.channelName}
                  aspectClass="aspect-square"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  {settings.channelName}
                </h2>
                <div className="text-xs text-[#0088CC] dark:text-[#2AABEE] font-mono truncate">
                  {settings.channelHandle}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                  {settings.subscriberCountLabel?.trim()
                    ? settings.subscriberCountLabel
                    : `${movies.length} ${movies.length === 1 ? 'post' : 'posts'}`}
                </div>
              </div>
            </div>

            {settings.channelDescription && (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {settings.channelDescription}
              </p>
            )}

            {/* Active VIP Status OR Upgrade Prompt */}
            <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-2.5">
              {isVip && vipSession ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-amber-600 dark:text-amber-400">
                    <span className="inline-flex items-center gap-1">
                      <Crown className="w-3.5 h-3.5" />
                      {vipSession.planType === 'daily' ? 'Daily VIP' : 'Monthly VIP'}
                    </span>
                    <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatRemainingCountdown(vipSession.expiresAtMs, nowMs)}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Code: {vipSession.vipCode}
                  </div>
                  <button
                    type="button"
                    onClick={() => setVipModalOpen(true)}
                    className="w-full py-2 text-xs font-medium rounded-xl bg-slate-100 dark:bg-[#0E1621] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-800 dark:text-slate-200 transition-colors"
                  >
                    View VIP Code &amp; Details
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setVipModalOpen(true)}
                    className="w-full py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Crown className="w-4 h-4" />
                    Upgrade VIP · Skip All Ads
                  </button>
                  <form onSubmit={handleQuickRestore} className="flex gap-1.5">
                    <input
                      type="text"
                      value={quickRestoreCode}
                      onChange={(e) => setQuickRestoreCode(e.target.value.toUpperCase())}
                      placeholder="Restore VIP code..."
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono uppercase rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/15 text-xs font-medium text-slate-800 dark:text-slate-200 shrink-0"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                    </button>
                  </form>
                  {quickRestoreMsg && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{quickRestoreMsg}</p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Categories Sidebar List */}
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4 space-y-2.5">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
              Browse Categories
            </div>
            <div className="flex flex-col gap-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                    selectedCategory === cat
                      ? 'bg-[#2AABEE]/15 text-[#0088CC] dark:text-[#2AABEE]'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Channel Support Contact */}
          {(supportUrl || supportQrSrc) && (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <HelpCircle className="w-4 h-4 text-[#0088CC] dark:text-[#2AABEE]" />
                <span>Channel Support</span>
              </div>
              {supportQrSrc && (
                <img
                  src={supportQrSrc}
                  alt="Support QR"
                  referrerPolicy="no-referrer"
                  className="w-32 h-32 object-contain rounded-lg bg-white p-1.5 border border-slate-200 dark:border-white/10"
                />
              )}
              {supportUrl && (
                <a
                  href={supportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-xs font-medium text-[#0088CC] dark:text-[#2AABEE] hover:underline truncate"
                >
                  Contact Support →
                </a>
              )}
            </div>
          )}

          {/* Always-Accessible Admin Manager Shortcut */}
          <button
            type="button"
            onClick={onOpenAdmin}
            className="w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] hover:border-[#2AABEE]/50 px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#0088CC] dark:text-[#2AABEE]" />
              <span>Admin Manager</span>
            </span>
            <span className="text-slate-400">Open →</span>
          </button>
        </aside>

        {/* Main Vertical Telegram Channel Feed */}
        <main className="flex-1 min-w-0 w-full max-w-3xl mx-auto lg:mx-0 space-y-4">
          {/* Auto-Unlocked VIP Toast Banner */}
          {justUnlockedVipCode && (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div className="text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
                  <strong>VIP Unlocked Automatically!</strong> Save your recovery code:{' '}
                  <span className="font-mono font-bold">{justUnlockedVipCode}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setJustUnlockedVipCode(null)}
                className="text-emerald-700 dark:text-emerald-300 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Pending Payment Indicator */}
          {!isVip && pendingRequest && pendingRequest.status === 'pending' && (
            <button
              type="button"
              onClick={() => setVipModalOpen(true)}
              className="w-full text-left rounded-2xl border border-[#2AABEE]/40 bg-[#2AABEE]/10 px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-100">
                <strong className="text-[#0088CC] dark:text-[#2AABEE]">VIP Payment Pending Approval</strong>{' '}
                · Your browser will unlock automatically once Admin confirms.
              </div>
              <span className="text-xs font-semibold text-[#0088CC] dark:text-[#2AABEE] whitespace-nowrap">
                View Status
              </span>
            </button>
          )}

          {/* Mobile Search Input */}
          <div className="md:hidden relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search movies, series, episodes (រឿងភាគ)..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2AABEE]/40"
            />
          </div>

          {/* Pinned Post Bar (Authentic Telegram Channel Pattern) */}
          {pinnedMovies.length > 0 && (
            <button
              type="button"
              onClick={() => scrollToMovie(pinnedMovies[0].id)}
              className="w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] px-4 py-3 flex items-center justify-between gap-3 text-left hover:border-[#2AABEE]/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#2AABEE]/15 text-[#0088CC] dark:text-[#2AABEE] flex items-center justify-center shrink-0">
                  <Pin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#0088CC] dark:text-[#2AABEE]">
                    Pinned Message
                  </div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {pinnedMovies[0].khmerTitle
                      ? `${pinnedMovies[0].khmerTitle} — ${pinnedMovies[0].title}`
                      : pinnedMovies[0].title}
                  </div>
                </div>
              </div>
              <span className="text-xs text-slate-400 shrink-0">Jump</span>
            </button>
          )}

          {/* Interactive Filter Controls (Type Tabs + Mobile Category Row) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#17212B] border border-slate-200 dark:border-white/10">
                {(
                  [
                    { id: 'all', label: 'All Feed' },
                    { id: 'movie', label: 'Movies' },
                    { id: 'series', label: 'Series' },
                    { id: 'vip', label: 'VIP Only' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTypeFilter(tab.id)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                      typeFilter === tab.id
                        ? 'bg-[#0088CC] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {effectiveSafeMode && (
                <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Fast Cached Mode</span>
                </div>
              )}
            </div>

            {/* Mobile Horizontal Category Bar */}
            <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    selectedCategory === cat
                      ? 'border-[#2AABEE] bg-[#2AABEE]/15 text-[#0088CC] dark:text-[#2AABEE]'
                      : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Top Banner Ad Slot (Free Users Only) */}
          {!isVip && activeTopBanners.length > 0 && (
            <AdBannerCard
              ad={activeTopBanners[0]}
              onClickAd={(ad) => void incrementAdClicks(ad.id, effectiveSafeMode)}
              onOpenVip={() => setVipModalOpen(true)}
            />
          )}

          {/* Vertical Channel Feed */}
          {loading ? (
            <div className="space-y-4">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] overflow-hidden animate-pulse"
                >
                  <div className="aspect-video bg-slate-200 dark:bg-white/5" />
                  <div className="p-5 space-y-3">
                    <div className="h-3 w-48 rounded bg-slate-200 dark:bg-white/10" />
                    <div className="h-5 w-3/4 rounded bg-slate-200 dark:bg-white/10" />
                    <div className="h-3 w-full rounded bg-slate-200 dark:bg-white/5" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredMovies.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-10 text-center space-y-3">
              <Film className="w-10 h-10 text-slate-400 mx-auto" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {movies.length === 0 ? 'Channel catalog is being prepared' : 'No matching titles found'}
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {movies.length === 0
                  ? 'New movies and series posted by the channel admin will appear here immediately in real time.'
                  : 'Try clearing your search filter or switching back to All Categories.'}
              </p>
              {movies.length === 0 ? (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0077B3] text-white text-xs font-semibold transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Open Admin Manager
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('All');
                    setTypeFilter('all');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0088CC] text-white text-xs font-semibold"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredMovies.map((movie, idx) => {
                const postNum = idx + 1;
                const matchingInFeedAd = !isVip
                  ? activeInFeedAds.find(
                      (a) => postNum % Math.max(1, a.inFeedInterval || 3) === 0
                    )
                  : null;
                const matchingSponsor = !isVip
                  ? activeInFeedSponsors.find(
                      (s) => postNum % Math.max(1, s.inFeedInterval || 4) === 0
                    )
                  : null;
                const matchingPromo =
                  !isVip && activeInFeedPromos.length > 0 && postNum % 3 === 0
                    ? activeInFeedPromos[Math.floor(idx / 3) % activeInFeedPromos.length]
                    : null;

                return (
                  <React.Fragment key={movie.id}>
                    <MoviePostCard
                      movie={movie}
                      isVip={isVip}
                      onTriggerWatch={handleTriggerWatch}
                      onRequestVip={() => setVipModalOpen(true)}
                    />
                    {matchingInFeedAd && (
                      <AdBannerCard
                        ad={matchingInFeedAd}
                        onClickAd={(ad) => void incrementAdClicks(ad.id, effectiveSafeMode)}
                        onOpenVip={() => setVipModalOpen(true)}
                      />
                    )}
                    {matchingSponsor && (
                      <SponsorBannerCard
                        sponsor={matchingSponsor}
                        onClickSponsor={(sp) => void incrementSponsorClicks(sp.id, effectiveSafeMode)}
                      />
                    )}
                    {matchingPromo && (
                      <PromoVideoCard
                        promo={matchingPromo}
                        onClickPromo={(pr) => void incrementPromoClicks(pr.id, effectiveSafeMode)}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          )}

          {/* Quiet Footer */}
          <footer className="pt-6 pb-4 text-center text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
            <div>
              {settings.channelName} · {settings.channelHandle}
            </div>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <span>Direct Google Drive &amp; TeraBox Index</span>
              <span aria-hidden="true">·</span>
              <span>Zero Login Required</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-[#0088CC] dark:hover:text-[#2AABEE] transition-colors"
              >
                <Lock className="w-3 h-3" />
                Admin Manager
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Compact Sticky Bottom Ad (Free Users Only, Dismissible, Obeys 15% Cap) */}
      {!isVip && stickyBottomAd && !dismissedStickyAd && (
        <div className="fixed bottom-0 left-0 right-0 z-30 p-2 bg-white/95 dark:bg-[#17212B]/95 backdrop-blur border-t border-slate-200 dark:border-white/10">
          <div className="max-w-3xl mx-auto flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <AdBannerCard
                ad={stickyBottomAd}
                compact
                onClickAd={(ad) => void incrementAdClicks(ad.id, effectiveSafeMode)}
                onOpenVip={() => setVipModalOpen(true)}
              />
            </div>
            <button
              type="button"
              onClick={() => setDismissedStickyAd(true)}
              aria-label="Dismiss banner"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Dwell-Gated Popup Ad (Free Users Only, >= 14s dwell) */}
      {!isVip && popupAd && popupAdOpen && !popupAdDismissed && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-md space-y-2">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setPopupAdOpen(false);
                  setPopupAdDismissed(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/90 text-slate-900 text-xs font-semibold"
              >
                <X className="w-3.5 h-3.5" />
                Close
              </button>
            </div>
            <AdBannerCard
              ad={popupAd}
              onClickAd={(ad) => {
                void incrementAdClicks(ad.id, effectiveSafeMode);
                setPopupAdOpen(false);
                setPopupAdDismissed(true);
              }}
              onOpenVip={() => {
                setPopupAdOpen(false);
                setPopupAdDismissed(true);
                setVipModalOpen(true);
              }}
            />
          </div>
        </div>
      )}

      {/* Pre-Link Ad Interstitial Modal */}
      <PreLinkAdModal
        target={preLinkTarget}
        settings={settings}
        ads={ads}
        sponsors={sponsors}
        promoVideos={promoVideos}
        onClose={() => setPreLinkTarget(null)}
        onOpenVip={() => setVipModalOpen(true)}
        onClickAd={(ad) => void incrementAdClicks(ad.id, effectiveSafeMode)}
        onClickSponsor={(sp) => void incrementSponsorClicks(sp.id, effectiveSafeMode)}
        onClickPromo={(pr) => void incrementPromoClicks(pr.id, effectiveSafeMode)}
      />

      {/* Zero-Login VIP & QR Payment Modal */}
      <VipModal
        isOpen={vipModalOpen}
        onClose={() => setVipModalOpen(false)}
        settings={settings}
        deviceId={deviceId}
        vipSession={vipSession}
        pendingRequest={pendingRequest}
        safeMode={effectiveSafeMode}
        onVipSessionChange={setVipSession}
        onPendingRequestIdChange={setPendingRequestId}
      />

      {/* Real-Time User Notification Bell Drawer */}
      <NotificationDrawer
        isOpen={notifOpen}
        onClose={() => setNotifOpen(false)}
        announcements={announcements}
        onSelectMovieId={scrollToMovie}
      />
    </div>
  );
};
