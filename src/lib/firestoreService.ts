import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  clearAllCachedCollections,
  computeQuotaSummary,
  estimateJsonByteSize,
  getQuotaUsage,
  getTodayDateKey,
  readCachedCollection,
  trackFirestoreOps,
  writeCachedCollection,
} from './quotaGuard';
import {
  DEFAULT_CHANNEL_SETTINGS,
  STARTER_ADS,
  STARTER_ANNOUNCEMENTS,
  STARTER_DISTROKID_CARDS,
  STARTER_MOVIES,
  STARTER_PROMO_VIDEOS,
  STARTER_SPONSORS,
} from './seedData';
import { generateDocumentId, generateVipRecoveryCode } from './deviceVip';
import type {
  AdItem,
  AnnouncementItem,
  BackupSnapshot,
  ChannelSettings,
  CoinTopUpPackage,
  CoinTopUpRequestItem,
  CoinTransaction,
  DistroKidPromoCard,
  Movie,
  PromoVideoItem,
  ReferralRecord,
  SponsorItem,
  UserWallet,
  VipPassItem,
  VipPlanType,
  VipRequestItem,
} from '../types/models';

export function timestampToMs(ts: Timestamp | number | string | undefined | null): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object' && 'toMillis' in ts && typeof ts.toMillis === 'function') {
    return ts.toMillis();
  }
  return 0;
}

export function formatRelativeDate(ts: Timestamp | number | string | undefined): string {
  const ms = timestampToMs(ts);
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const d = new Date(ms);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ==================== SETTINGS ====================
export async function fetchChannelSettings(cacheTtlMinutes = 20, forceFresh = false): Promise<ChannelSettings> {
  if (!forceFresh) {
    const cached = readCachedCollection<ChannelSettings>('settings_channel', cacheTtlMinutes);
    if (cached) return cached;
  }
  const path = 'settings/channel';
  try {
    const snap = await getDoc(doc(db, 'settings', 'channel'));
    trackFirestoreOps({ reads: 1 });
    if (snap.exists()) {
      const merged = { ...DEFAULT_CHANNEL_SETTINGS, ...(snap.data() as ChannelSettings) };
      writeCachedCollection('settings_channel', merged);
      return merged;
    }
    return DEFAULT_CHANNEL_SETTINGS;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeChannelSettings(
  safeMode: boolean,
  cacheTtlMinutes: number,
  onData: (settings: ChannelSettings) => void,
  onError?: (err: Error) => void
): () => void {
  if (safeMode) {
    void fetchChannelSettings(cacheTtlMinutes, false)
      .then(onData)
      .catch((err) => onError?.(err instanceof Error ? err : new Error(String(err))));
    return () => {};
  }
  const path = 'settings/channel';
  return onSnapshot(
    doc(db, 'settings', 'channel'),
    (snap) => {
      trackFirestoreOps({ reads: 1 });
      if (snap.exists()) {
        const merged = { ...DEFAULT_CHANNEL_SETTINGS, ...(snap.data() as ChannelSettings) };
        writeCachedCollection('settings_channel', merged);
        onData(merged);
      } else {
        onData(DEFAULT_CHANNEL_SETTINGS);
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveChannelSettings(settings: ChannelSettings): Promise<void> {
  const path = 'settings/channel';
  try {
    const payload = {
      channelName: settings.channelName.trim().slice(0, 120),
      channelHandle: settings.channelHandle.trim().slice(0, 80),
      channelDescription: (settings.channelDescription || '').trim().slice(0, 500),
      channelLogo: (settings.channelLogo || '').slice(0, 450000),
      subscriberCountLabel: (settings.subscriberCountLabel || '').trim().slice(0, 40),
      supportLink: (settings.supportLink || '').trim().slice(0, 500),
      supportQrUrl: (settings.supportQrUrl || '').slice(0, 450000),
      preLinkCountdownSeconds: Math.max(0, Math.min(600, Math.floor(Number(settings.preLinkCountdownSeconds) || 0))),
      autoRedirectAfterCountdown: Boolean(settings.autoRedirectAfterCountdown),
      preLinkStep2Enabled: settings.preLinkStep2Enabled !== false,
      preLinkTimerSplitMode: settings.preLinkTimerSplitMode === 'custom' ? 'custom' : 'auto_50_50',
      preLinkStep2Seconds: Math.max(0, Math.min(600, Math.floor(Number(settings.preLinkStep2Seconds ?? 10) || 0))),
      preLinkRequireScroll: settings.preLinkRequireScroll !== false,
      preLinkStep2FallbackUrl: (settings.preLinkStep2FallbackUrl || '').trim().slice(0, 1000),
      dailyVipPrice: Math.max(0, Number(settings.dailyVipPrice) || 0),
      dailyVipCurrency: (settings.dailyVipCurrency || 'USD').trim().slice(0, 12),
      dailyVipDurationHours: Math.max(1, Math.min(720, Number(settings.dailyVipDurationHours) || 24)),
      monthlyVipPrice: Math.max(0, Number(settings.monthlyVipPrice) || 0),
      monthlyVipCurrency: (settings.monthlyVipCurrency || 'USD').trim().slice(0, 12),
      monthlyVipDurationDays: Math.max(1, Math.min(3650, Number(settings.monthlyVipDurationDays) || 30)),
      paymentQrUrl: (settings.paymentQrUrl || '').slice(0, 450000),
      paymentAccountName: (settings.paymentAccountName || '').trim().slice(0, 120),
      paymentInstructions: (settings.paymentInstructions || '').trim().slice(0, 600),
      safeModeEnabled: Boolean(settings.safeModeEnabled),
      safeModeAutoThreshold: Math.max(50, Math.min(99, Number(settings.safeModeAutoThreshold) || 85)),
      cacheTtlMinutes: Math.max(1, Math.min(1440, Number(settings.cacheTtlMinutes) || 20)),
      backupFrequency: settings.backupFrequency || 'daily',
      referralEnabled: settings.referralEnabled !== false,
      referralRewardCoins: Math.max(0, Math.min(100000, Math.floor(Number(settings.referralRewardCoins ?? 10) || 0))),
      referralWelcomeCoins: Math.max(0, Math.min(100000, Math.floor(Number(settings.referralWelcomeCoins ?? 0) || 0))),
      coinLabel: (settings.coinLabel || 'កាក់មាស').trim().slice(0, 40) || 'កាក់មាស',
      coinTopUpEnabled: settings.coinTopUpEnabled !== false,
      coinTopUpCurrency: (settings.coinTopUpCurrency || 'USD').trim().slice(0, 12) || 'USD',
      ...(Array.isArray(settings.coinTopUpPackages)
        ? {
            coinTopUpPackages: settings.coinTopUpPackages.slice(0, 12).map((p: CoinTopUpPackage, idx: number) => ({
              id: (p.id || `pack_${idx + 1}`).trim().slice(0, 64),
              label: (p.label || `Pack ${idx + 1}`).trim().slice(0, 80),
              coins: Math.max(1, Math.min(10000000, Math.floor(Number(p.coins) || 1))),
              bonusCoins: Math.max(0, Math.min(10000000, Math.floor(Number(p.bonusCoins) || 0))),
              price: Math.max(0, Math.min(10000000, Number(p.price) || 0)),
              isRecommended: Boolean(p.isRecommended),
            })),
          }
        : {}),
      coinTopUpCustomRatePerUnit: Math.max(
        0,
        Math.min(100000, Math.floor(Number(settings.coinTopUpCustomRatePerUnit ?? 50) || 0))
      ),
      coinTopUpMinCustomCoins: Math.max(
        1,
        Math.min(100000, Math.floor(Number(settings.coinTopUpMinCustomCoins ?? 25) || 1))
      ),
      adRewardEnabled: settings.adRewardEnabled !== false,
      adRewardCoinsPerClick: Math.max(
        1,
        Math.min(10000, Math.floor(Number(settings.adRewardCoinsPerClick ?? 2) || 1))
      ),
      adRewardDailyLimit: Math.max(
        1,
        Math.min(500, Math.floor(Number(settings.adRewardDailyLimit ?? 10) || 1))
      ),
      adRewardCooldownSeconds: Math.max(
        0,
        Math.min(3600, Math.floor(Number(settings.adRewardCooldownSeconds ?? 15) || 0))
      ),
      adRewardMinViewSeconds: Math.max(
        0,
        Math.min(120, Math.floor(Number(settings.adRewardMinViewSeconds ?? 5) || 0))
      ),
      ...(settings.coinDiscountEvent
        ? {
            coinDiscountEvent: {
              enabled: Boolean(settings.coinDiscountEvent.enabled),
              title: (settings.coinDiscountEvent.title || 'Event បញ្ចុះតម្លៃកាក់មាស')
                .trim()
                .slice(0, 120),
              startDateIso: (settings.coinDiscountEvent.startDateIso || '').trim().slice(0, 40),
              durationHours: Math.max(
                1,
                Math.min(744, Math.floor(Number(settings.coinDiscountEvent.durationHours) || 72))
              ),
              recurrence: (
                ['monthly_auto', 'weekly_auto', 'interval_auto', 'once'] as const
              ).includes(settings.coinDiscountEvent.recurrence)
                ? settings.coinDiscountEvent.recurrence
                : 'monthly_auto',
              cooldownHours: Math.max(
                0,
                Math.min(8760, Math.floor(Number(settings.coinDiscountEvent.cooldownHours) || 0))
              ),
              targetMode:
                settings.coinDiscountEvent.targetMode === 'selected_movies'
                  ? 'selected_movies'
                  : 'all_coin_movies',
              selectedMovieIds: Array.isArray(settings.coinDiscountEvent.selectedMovieIds)
                ? settings.coinDiscountEvent.selectedMovieIds
                    .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
                    .slice(0, 100)
                : [],
              autoRandomEnabled: Boolean(settings.coinDiscountEvent.autoRandomEnabled),
              randomPickCount: Math.max(
                1,
                Math.min(50, Math.floor(Number(settings.coinDiscountEvent.randomPickCount) || 3))
              ),
              randomSeed: Math.max(
                1,
                Math.min(999999999, Math.floor(Number(settings.coinDiscountEvent.randomSeed) || 202612))
              ),
              discountMode: (
                ['recommended_auto', 'custom_percent', 'custom_fixed'] as const
              ).includes(settings.coinDiscountEvent.discountMode)
                ? settings.coinDiscountEvent.discountMode
                : 'recommended_auto',
              discountPercent: Math.max(
                1,
                Math.min(90, Math.floor(Number(settings.coinDiscountEvent.discountPercent) || 30))
              ),
              discountFixedCoins: Math.max(
                1,
                Math.min(100000, Math.floor(Number(settings.coinDiscountEvent.discountFixedCoins) || 5))
              ),
              recommendedMinPercent: Math.max(
                5,
                Math.min(80, Math.floor(Number(settings.coinDiscountEvent.recommendedMinPercent) || 20))
              ),
              recommendedMaxPercent: Math.max(
                5,
                Math.min(90, Math.floor(Number(settings.coinDiscountEvent.recommendedMaxPercent) || 50))
              ),
            },
          }
        : {}),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'settings', 'channel'), payload);
    trackFirestoreOps({ writes: 1 });
    clearAllCachedCollections();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ==================== GENERIC PUBLIC COLLECTION SUBSCRIBER (SAFE-MODE AWARE) ====================
function subscribePublicCollection<T extends { id: string }>(
  collectionName: string,
  cacheKey: string,
  safeMode: boolean,
  cacheTtlMinutes: number,
  maxDocs: number,
  onData: (items: T[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, collectionName), orderBy('createdAt', 'desc'), limit(maxDocs));

  if (safeMode) {
    const cached = readCachedCollection<T[]>(cacheKey, cacheTtlMinutes);
    if (cached) {
      onData(cached);
      return () => {};
    }
    void getDocs(q)
      .then((snap) => {
        trackFirestoreOps({ reads: Math.max(1, snap.size) });
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
        writeCachedCollection(cacheKey, list);
        onData(list);
      })
      .catch((error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, collectionName);
        } catch (wrapped) {
          onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      });
    return () => {};
  }

  return onSnapshot(
    q,
    (snap) => {
      trackFirestoreOps({ reads: Math.max(1, snap.size) });
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
      writeCachedCollection(cacheKey, list);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, collectionName);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export const subscribeMovies = (
  safeMode: boolean,
  cacheTtlMinutes: number,
  onData: (items: Movie[]) => void,
  onError?: (err: Error) => void
) => subscribePublicCollection<Movie>('movies', 'movies', safeMode, cacheTtlMinutes, 120, onData, onError);

export const subscribeAds = (
  safeMode: boolean,
  cacheTtlMinutes: number,
  onData: (items: AdItem[]) => void,
  onError?: (err: Error) => void
) => subscribePublicCollection<AdItem>('ads', 'ads', safeMode, cacheTtlMinutes, 100, onData, onError);

export const subscribeSponsors = (
  safeMode: boolean,
  cacheTtlMinutes: number,
  onData: (items: SponsorItem[]) => void,
  onError?: (err: Error) => void
) => subscribePublicCollection<SponsorItem>('sponsors', 'sponsors', safeMode, cacheTtlMinutes, 100, onData, onError);

export const subscribePromoVideos = (
  safeMode: boolean,
  cacheTtlMinutes: number,
  onData: (items: PromoVideoItem[]) => void,
  onError?: (err: Error) => void
) => subscribePublicCollection<PromoVideoItem>('promo_videos', 'promo_videos', safeMode, cacheTtlMinutes, 80, onData, onError);

export const subscribeDistroKidCards = (
  safeMode: boolean,
  cacheTtlMinutes: number,
  onData: (items: DistroKidPromoCard[]) => void,
  onError?: (err: Error) => void
) => subscribePublicCollection<DistroKidPromoCard>('distrokid_cards', 'distrokid_cards', safeMode, cacheTtlMinutes, 80, onData, onError);

export const subscribeAnnouncements = (
  safeMode: boolean,
  cacheTtlMinutes: number,
  onData: (items: AnnouncementItem[]) => void,
  onError?: (err: Error) => void
) => subscribePublicCollection<AnnouncementItem>('announcements', 'announcements', safeMode, cacheTtlMinutes, 50, onData, onError);

// ==================== MOVIES CRUD ====================
export async function upsertMovie(movie: Omit<Movie, 'createdAt' | 'updatedAt'>, isNew: boolean): Promise<string> {
  const id = movie.id || generateDocumentId('mov');
  const path = `movies/${id}`;
  try {
    const cleanPayload = {
      title: movie.title.trim().slice(0, 200),
      khmerTitle: (movie.khmerTitle || '').trim().slice(0, 200),
      description: (movie.description || '').trim().slice(0, 2000),
      thumbnail: (movie.thumbnail || '').slice(0, 450000),
      type: movie.type,
      category: movie.category.trim().slice(0, 60),
      tags: (movie.tags || []).map((t) => t.trim()).filter(Boolean).slice(0, 15),
      year: Math.max(1900, Math.min(2100, Number(movie.year) || new Date().getFullYear())),
      quality: (movie.quality || '1080p HD').trim().slice(0, 30),
      isVipOnly: Boolean(movie.isVipOnly),
      coinPrice: Math.max(0, Math.min(1000000, Math.floor(Number(movie.coinPrice) || 0))),
      isPinned: Boolean(movie.isPinned),
      primaryUrl: (movie.primaryUrl || '').trim().slice(0, 1000),
      backupUrl: (movie.backupUrl || '').trim().slice(0, 1000),
      provider: movie.provider || 'google_drive',
      episodes: (movie.episodes || []).slice(0, 100).map((ep) => ({
        ...ep,
        coinPrice: Math.max(0, Math.min(1000000, Math.floor(Number(ep.coinPrice) || 0))),
      })),
      views: Math.max(0, Number(movie.views) || 0),
      updatedAt: serverTimestamp(),
    };

    if (isNew) {
      await setDoc(doc(db, 'movies', id), {
        ...cleanPayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'movies', id), cleanPayload);
    }
    trackFirestoreOps({ writes: 1 });
    clearAllCachedCollections();
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteMovie(id: string): Promise<void> {
  const path = `movies/${id}`;
  try {
    await deleteDoc(doc(db, 'movies', id));
    trackFirestoreOps({ deletes: 1 });
    clearAllCachedCollections();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function incrementMovieViews(id: string, safeMode: boolean): Promise<void> {
  if (safeMode) return;
  try {
    await updateDoc(doc(db, 'movies', id), { views: increment(1) });
    trackFirestoreOps({ writes: 1 });
  } catch {
    // Non-blocking counter failure should never interrupt playback
  }
}

// ==================== ADS, SPONSORS & PROMO VIDEOS CRUD ====================
export async function upsertAd(ad: Omit<AdItem, 'createdAt' | 'updatedAt'>, isNew: boolean): Promise<string> {
  const id = ad.id || generateDocumentId('ad');
  const path = `ads/${id}`;
  try {
    const payload = {
      title: ad.title.trim().slice(0, 160),
      imageUrl: (ad.imageUrl || '').slice(0, 450000),
      targetUrl: ad.targetUrl.trim().slice(0, 1000),
      ctaText: (ad.ctaText || 'Visit Link').trim().slice(0, 60),
      sizePreset: ad.sizePreset,
      customWidth: Math.max(0, Math.min(3000, Number(ad.customWidth) || 0)),
      customHeight: Math.max(0, Math.min(3000, Number(ad.customHeight) || 0)),
      placement: ad.placement,
      inFeedInterval: Math.max(1, Math.min(50, Number(ad.inFeedInterval) || 3)),
      cssAnimation: ad.cssAnimation || 'none',
      isActive: Boolean(ad.isActive),
      startDate: (ad.startDate || '').slice(0, 40),
      endDate: (ad.endDate || '').slice(0, 40),
      clicks: Math.max(0, Number(ad.clicks) || 0),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(doc(db, 'ads', id), { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(doc(db, 'ads', id), payload);
    }
    trackFirestoreOps({ writes: 1 });
    clearAllCachedCollections();
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteAd(id: string): Promise<void> {
  const path = `ads/${id}`;
  try {
    await deleteDoc(doc(db, 'ads', id));
    trackFirestoreOps({ deletes: 1 });
    clearAllCachedCollections();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function incrementAdClicks(id: string, safeMode: boolean): Promise<void> {
  if (safeMode) return;
  try {
    await updateDoc(doc(db, 'ads', id), { clicks: increment(1) });
    trackFirestoreOps({ writes: 1 });
  } catch {
    // non-blocking
  }
}

export async function upsertSponsor(sponsor: Omit<SponsorItem, 'createdAt' | 'updatedAt'>, isNew: boolean): Promise<string> {
  const id = sponsor.id || generateDocumentId('spn');
  const path = `sponsors/${id}`;
  try {
    const payload = {
      name: sponsor.name.trim().slice(0, 160),
      tagline: (sponsor.tagline || '').trim().slice(0, 240),
      tier: sponsor.tier,
      imageUrl: (sponsor.imageUrl || '').slice(0, 450000),
      targetUrl: sponsor.targetUrl.trim().slice(0, 1000),
      sizePreset: sponsor.sizePreset,
      customWidth: Math.max(0, Math.min(3000, Number(sponsor.customWidth) || 0)),
      customHeight: Math.max(0, Math.min(3000, Number(sponsor.customHeight) || 0)),
      placement: sponsor.placement,
      inFeedInterval: Math.max(1, Math.min(50, Number(sponsor.inFeedInterval) || 3)),
      isActive: Boolean(sponsor.isActive),
      clicks: Math.max(0, Number(sponsor.clicks) || 0),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(doc(db, 'sponsors', id), { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(doc(db, 'sponsors', id), payload);
    }
    trackFirestoreOps({ writes: 1 });
    clearAllCachedCollections();
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteSponsor(id: string): Promise<void> {
  const path = `sponsors/${id}`;
  try {
    await deleteDoc(doc(db, 'sponsors', id));
    trackFirestoreOps({ deletes: 1 });
    clearAllCachedCollections();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function incrementSponsorClicks(id: string, safeMode: boolean): Promise<void> {
  if (safeMode) return;
  try {
    await updateDoc(doc(db, 'sponsors', id), { clicks: increment(1) });
    trackFirestoreOps({ writes: 1 });
  } catch {
    // non-blocking
  }
}

export async function upsertPromoVideo(
  promo: Omit<PromoVideoItem, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<string> {
  const id = promo.id || generateDocumentId('prm');
  const path = `promo_videos/${id}`;
  try {
    const payload = {
      title: promo.title.trim().slice(0, 160),
      description: (promo.description || '').trim().slice(0, 400),
      videoUrl: promo.videoUrl.trim().slice(0, 1000),
      embedUrl: (promo.embedUrl || '').trim().slice(0, 1000),
      thumbnailUrl: (promo.thumbnailUrl || '').slice(0, 450000),
      placement: promo.placement,
      isActive: Boolean(promo.isActive),
      clicks: Math.max(0, Number(promo.clicks) || 0),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(doc(db, 'promo_videos', id), { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(doc(db, 'promo_videos', id), payload);
    }
    trackFirestoreOps({ writes: 1 });
    clearAllCachedCollections();
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deletePromoVideo(id: string): Promise<void> {
  const path = `promo_videos/${id}`;
  try {
    await deleteDoc(doc(db, 'promo_videos', id));
    trackFirestoreOps({ deletes: 1 });
    clearAllCachedCollections();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function incrementPromoClicks(id: string, safeMode: boolean): Promise<void> {
  if (safeMode) return;
  try {
    await updateDoc(doc(db, 'promo_videos', id), { clicks: increment(1) });
    trackFirestoreOps({ writes: 1 });
  } catch {
    // non-blocking
  }
}

// ==================== DISTROKID PROMO CARDS ====================
export async function upsertDistroKidCard(
  card: Omit<DistroKidPromoCard, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<string> {
  const id = card.id || generateDocumentId('dk');
  const path = `distrokid_cards/${id}`;
  try {
    const payload = {
      title: card.title.trim().slice(0, 160),
      artistName: (card.artistName || '').trim().slice(0, 120),
      badgeText: (card.badgeText || 'NEW RELEASE').trim().slice(0, 40),
      ctaText: (card.ctaText || 'Listen Now').trim().slice(0, 60),
      imageUrl: (card.imageUrl || '').slice(0, 450000),
      aspectRatio: (['9:16', '1:1', '4:5', 'full_width', 'custom'] as const).includes(card.aspectRatio)
        ? card.aspectRatio
        : '9:16',
      customWidth: Math.max(0, Math.min(3000, Math.floor(Number(card.customWidth) || 0))),
      customHeight: Math.max(0, Math.min(3000, Math.floor(Number(card.customHeight) || 0))),
      primaryUrl: card.primaryUrl.trim().slice(0, 1000),
      spotifyUrl: (card.spotifyUrl || '').trim().slice(0, 1000),
      appleMusicUrl: (card.appleMusicUrl || '').trim().slice(0, 1000),
      youtubeUrl: (card.youtubeUrl || '').trim().slice(0, 1000),
      placement: (
        ['feed_showcase', 'top_banner', 'in_feed', 'sticky_bottom', 'popup', 'pre_link', 'all'] as const
      ).includes(card.placement)
        ? card.placement
        : 'all',
      inFeedInterval: Math.max(1, Math.min(50, Math.floor(Number(card.inFeedInterval) || 3))),
      cssAnimation: (['none', 'subtle_pulse', 'float', 'shimmer'] as const).includes(
        card.cssAnimation || 'none'
      )
        ? card.cssAnimation || 'none'
        : 'none',
      startDate: (card.startDate || '').trim().slice(0, 40),
      endDate: (card.endDate || '').trim().slice(0, 40),
      isActive: Boolean(card.isActive),
      clicks: Math.max(0, Number(card.clicks) || 0),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(doc(db, 'distrokid_cards', id), { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(doc(db, 'distrokid_cards', id), payload);
    }
    trackFirestoreOps({ writes: 1 });
    clearAllCachedCollections();
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteDistroKidCard(id: string): Promise<void> {
  const path = `distrokid_cards/${id}`;
  try {
    await deleteDoc(doc(db, 'distrokid_cards', id));
    trackFirestoreOps({ deletes: 1 });
    clearAllCachedCollections();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function incrementDistroKidCardClicks(id: string, safeMode: boolean): Promise<void> {
  if (safeMode) return;
  try {
    await updateDoc(doc(db, 'distrokid_cards', id), { clicks: increment(1) });
    trackFirestoreOps({ writes: 1 });
  } catch {
    // non-blocking
  }
}

// ==================== ANNOUNCEMENTS (USER NOTIFICATION BELL) ====================
export async function createAnnouncement(
  item: Omit<AnnouncementItem, 'id' | 'createdAt'>
): Promise<string> {
  const id = generateDocumentId('ann');
  const path = `announcements/${id}`;
  try {
    await setDoc(doc(db, 'announcements', id), {
      title: item.title.trim().slice(0, 160),
      message: item.message.trim().slice(0, 600),
      kind: item.kind,
      movieId: (item.movieId || '').slice(0, 128),
      createdAt: serverTimestamp(),
    });
    trackFirestoreOps({ writes: 1 });
    clearAllCachedCollections();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAnnouncement(id: string): Promise<void> {
  const path = `announcements/${id}`;
  try {
    await deleteDoc(doc(db, 'announcements', id));
    trackFirestoreOps({ deletes: 1 });
    clearAllCachedCollections();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==================== ZERO-LOGIN VIP QR PAYMENT & RECOVERY ====================
export async function submitVipPaymentRequest(params: {
  deviceId: string;
  planType: VipPlanType;
  amount: number;
  currency: string;
  receiptImage: string;
  note?: string;
}): Promise<string> {
  const requestId = generateDocumentId('vipreq');
  const path = `vip_requests/${requestId}`;
  try {
    await setDoc(doc(db, 'vip_requests', requestId), {
      deviceId: params.deviceId,
      planType: params.planType,
      amount: Math.max(0, Number(params.amount) || 0),
      currency: (params.currency || 'USD').slice(0, 12),
      receiptImage: params.receiptImage.slice(0, 450000),
      note: (params.note || '').trim().slice(0, 300),
      status: 'pending',
      vipCode: '',
      expiresAtMs: 0,
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    trackFirestoreOps({ writes: 1 });
    return requestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeOwnVipRequest(
  requestId: string,
  onUpdate: (req: VipRequestItem | null) => void
): () => void {
  const path = `vip_requests/${requestId}`;
  return onSnapshot(
    doc(db, 'vip_requests', requestId),
    (snap) => {
      trackFirestoreOps({ reads: 1 });
      if (!snap.exists()) {
        onUpdate(null);
      } else {
        onUpdate({ id: snap.id, ...(snap.data() as Omit<VipRequestItem, 'id'>) });
      }
    },
    (error) => {
      console.error(`Error listening to ${path}:`, error);
    }
  );
}

export async function lookupVipPassByCode(rawCode: string): Promise<VipPassItem | null> {
  const normalized = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,40}$/.test(normalized)) {
    return null;
  }
  const path = `vip_passes/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'vip_passes', normalized));
    trackFirestoreOps({ reads: 1 });
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<VipPassItem, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// ==================== ADMIN VIP APPROVAL & PASS MANAGEMENT ====================
export function subscribeAllVipRequestsAdmin(
  onData: (items: VipRequestItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'vip_requests'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      trackFirestoreOps({ reads: Math.max(1, snap.size) });
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VipRequestItem, 'id'>) })));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'vip_requests');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeAllVipPassesAdmin(
  onData: (items: VipPassItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'vip_passes'), orderBy('createdAt', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      trackFirestoreOps({ reads: Math.max(1, snap.size) });
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VipPassItem, 'id'>) })));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'vip_passes');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function approveVipRequest(
  request: VipRequestItem,
  settings: ChannelSettings,
  adminNote = ''
): Promise<{ vipCode: string; expiresAtMs: number }> {
  const vipCode = generateVipRecoveryCode();
  const durationMs =
    request.planType === 'daily'
      ? (settings.dailyVipDurationHours || 24) * 60 * 60 * 1000
      : (settings.monthlyVipDurationDays || 30) * 24 * 60 * 60 * 1000;
  const expiresAtMs = Date.now() + durationMs;

  const batch = writeBatch(db);
  const reqRef = doc(db, 'vip_requests', request.id);
  const passRef = doc(db, 'vip_passes', vipCode);

  batch.update(reqRef, {
    status: 'approved',
    vipCode,
    expiresAtMs,
    adminNote: adminNote.trim().slice(0, 300),
    updatedAt: serverTimestamp(),
  });

  batch.set(passRef, {
    vipCode,
    deviceId: request.deviceId,
    planType: request.planType,
    status: 'active',
    requestId: request.id,
    expiresAtMs,
    note: adminNote.trim().slice(0, 300),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    trackFirestoreOps({ writes: 2 });
    return { vipCode, expiresAtMs };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `vip_requests/${request.id}`);
  }
}

export async function rejectVipRequest(requestId: string, adminNote: string): Promise<void> {
  const path = `vip_requests/${requestId}`;
  try {
    await updateDoc(doc(db, 'vip_requests', requestId), {
      status: 'rejected',
      adminNote: adminNote.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
    trackFirestoreOps({ writes: 1 });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createManualVipPass(params: {
  planType: VipPlanType;
  durationHours: number;
  note?: string;
}): Promise<string> {
  const vipCode = generateVipRecoveryCode();
  const path = `vip_passes/${vipCode}`;
  const expiresAtMs = Date.now() + Math.max(1, params.durationHours) * 60 * 60 * 1000;
  try {
    await setDoc(doc(db, 'vip_passes', vipCode), {
      vipCode,
      deviceId: 'manual_admin_mint',
      planType: params.planType,
      status: 'active',
      requestId: '',
      expiresAtMs,
      note: (params.note || 'Created by Admin').trim().slice(0, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    trackFirestoreOps({ writes: 1 });
    return vipCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function setVipPassStatus(vipCode: string, status: 'active' | 'revoked'): Promise<void> {
  const path = `vip_passes/${vipCode}`;
  try {
    await updateDoc(doc(db, 'vip_passes', vipCode), {
      status,
      updatedAt: serverTimestamp(),
    });
    trackFirestoreOps({ writes: 1 });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVipPass(vipCode: string): Promise<void> {
  const path = `vip_passes/${vipCode}`;
  try {
    await deleteDoc(doc(db, 'vip_passes', vipCode));
    trackFirestoreOps({ deletes: 1 });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==================== GOLD COIN WALLET, REFERRALS & VIDEO UNLOCK ====================
const WALLET_CACHE_PREFIX = 'cinestream_wallet_cache_v1_';

function normalizeWalletCode(raw: string | undefined | null): string {
  const cleaned = (raw || '').trim().toUpperCase();
  return /^[A-Z0-9-]{4,40}$/.test(cleaned) ? cleaned : '';
}

function isOfflineFirestoreError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code || '').toLowerCase() : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    msg.includes('client is offline') ||
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('could not reach cloud firestore')
  );
}

export function readCachedWallet(walletCode: string): UserWallet | null {
  const code = normalizeWalletCode(walletCode);
  if (!code || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${WALLET_CACHE_PREFIX}${code}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserWallet;
    if (!parsed || parsed.walletCode !== code) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedWallet(wallet: UserWallet | null): void {
  if (!wallet || !wallet.walletCode || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${WALLET_CACHE_PREFIX}${wallet.walletCode}`, JSON.stringify(wallet));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

export function subscribeUserWallet(
  walletCode: string,
  onData: (wallet: UserWallet | null) => void,
  onError?: (err: Error) => void
): () => void {
  const code = normalizeWalletCode(walletCode);
  if (!code) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'wallets', code),
    (snap) => {
      trackFirestoreOps({ reads: 1 });
      if (!snap.exists()) {
        onData(null);
      } else {
        const nextWallet = { id: snap.id, ...(snap.data() as Omit<UserWallet, 'id'>) };
        writeCachedWallet(nextWallet);
        onData(nextWallet);
      }
    },
    (error) => {
      if (isOfflineFirestoreError(error)) {
        const cached = readCachedWallet(code);
        if (cached) onData(cached);
        return;
      }
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function lookupWalletByCode(rawCode: string): Promise<UserWallet | null> {
  const code = normalizeWalletCode(rawCode);
  if (!code) return null;
  const path = `wallets/${code}`;
  try {
    const snap = await getDoc(doc(db, 'wallets', code));
    trackFirestoreOps({ reads: 1 });
    if (!snap.exists()) return null;
    const found = { id: snap.id, ...(snap.data() as Omit<UserWallet, 'id'>) };
    writeCachedWallet(found);
    return found;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserWalletAndClaimReferral(params: {
  walletCode: string;
  deviceId: string;
  referrerCode?: string | null;
  settings: ChannelSettings;
}): Promise<{
  wallet: UserWallet | null;
  referralAwarded: boolean;
  welcomeCoins: number;
  offline: boolean;
}> {
  const code = normalizeWalletCode(params.walletCode);
  if (!code) return { wallet: null, referralAwarded: false, welcomeCoins: 0, offline: false };

  const refCode = normalizeWalletCode(params.referrerCode);
  const referralEnabled = params.settings.referralEnabled !== false;
  const rewardCoins = Math.max(0, Math.floor(Number(params.settings.referralRewardCoins ?? 10) || 0));
  const welcomeCoins = Math.max(0, Math.floor(Number(params.settings.referralWelcomeCoins ?? 0) || 0));

  try {
    const walletRef = doc(db, 'wallets', code);
    const existingSnap = await getDoc(walletRef);
    trackFirestoreOps({ reads: 1 });

    let canClaimReferral = false;
    let referrerWallet: UserWallet | null = null;

    if (referralEnabled && refCode && refCode !== code) {
      const [existingRefClaim, referrerSnap] = await Promise.all([
        getDoc(doc(db, 'referrals', params.deviceId)),
        getDoc(doc(db, 'wallets', refCode)),
      ]);
      trackFirestoreOps({ reads: 2 });
      if (!existingRefClaim.exists() && referrerSnap.exists()) {
        const refData = referrerSnap.data() as Omit<UserWallet, 'id'>;
        // Block self-referral even if walletCode differs on same device
        if (refData.deviceId !== params.deviceId) {
          canClaimReferral = true;
          referrerWallet = { id: referrerSnap.id, ...refData };
        }
      }
    }

    const nowMs = Date.now();
    const batch = writeBatch(db);
    let writeOps = 0;
    let appliedWelcome = 0;

    if (!existingSnap.exists()) {
      const initialBalance = canClaimReferral ? welcomeCoins : 0;
      appliedWelcome = initialBalance;
      const initialTransactions: CoinTransaction[] =
        initialBalance > 0
          ? [
              {
                id: generateDocumentId('tx'),
                type: 'welcome_bonus',
                amount: initialBalance,
                title: `Welcome Bonus from ${refCode}`,
                createdAtMs: nowMs,
              },
            ]
          : [];

      batch.set(walletRef, {
        walletCode: code,
        deviceId: params.deviceId,
        balance: initialBalance,
        totalEarned: initialBalance,
        totalSpent: 0,
        referralCount: 0,
        referredByCode: canClaimReferral ? refCode : '',
        unlockedItems: [],
        recentTransactions: initialTransactions,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      writeOps++;
    }

    if (canClaimReferral && referrerWallet) {
      const referralDocRef = doc(db, 'referrals', params.deviceId);
      batch.set(referralDocRef, {
        referredDeviceId: params.deviceId,
        referredWalletCode: code,
        referrerWalletCode: refCode,
        rewardCoins,
        welcomeCoins,
        createdAt: serverTimestamp(),
      });
      writeOps++;

      const inviterTx: CoinTransaction = {
        id: generateDocumentId('tx'),
        type: 'referral_reward',
        amount: rewardCoins,
        title: `Invited Friend (${code})`,
        createdAtMs: nowMs,
      };
      const nextInviterTransactions = [inviterTx, ...(referrerWallet.recentTransactions || [])].slice(0, 50);

      batch.update(doc(db, 'wallets', refCode), {
        balance: (referrerWallet.balance || 0) + rewardCoins,
        totalEarned: (referrerWallet.totalEarned || 0) + rewardCoins,
        referralCount: (referrerWallet.referralCount || 0) + 1,
        recentTransactions: nextInviterTransactions,
        updatedAt: serverTimestamp(),
      });
      writeOps++;
    }

    if (writeOps > 0) {
      await batch.commit();
      trackFirestoreOps({ writes: writeOps });
    }

    const latestSnap = await getDoc(walletRef);
    trackFirestoreOps({ reads: 1 });
    const resolvedWallet = latestSnap.exists()
      ? ({ id: latestSnap.id, ...(latestSnap.data() as Omit<UserWallet, 'id'>) } as UserWallet)
      : null;
    if (resolvedWallet) writeCachedWallet(resolvedWallet);
    return {
      wallet: resolvedWallet,
      referralAwarded: canClaimReferral,
      welcomeCoins: appliedWelcome,
      offline: false,
    };
  } catch (error) {
    if (isOfflineFirestoreError(error)) {
      return {
        wallet: readCachedWallet(code),
        referralAwarded: false,
        welcomeCoins: 0,
        offline: true,
      };
    }
    throw error;
  }
}

export async function unlockVideoWithCoins(params: {
  wallet: UserWallet;
  unlockKey: string;
  title: string;
  coinPrice: number;
}): Promise<UserWallet> {
  const cost = Math.max(1, Math.floor(params.coinPrice));
  if (params.wallet.unlockedItems.includes(params.unlockKey)) {
    return params.wallet;
  }
  if (params.wallet.balance < cost) {
    throw new Error('Not enough Gold Coins in your wallet.');
  }

  const nextBalance = params.wallet.balance - cost;
  const nextTotalSpent = (params.wallet.totalSpent || 0) + cost;
  const nextUnlocked = [...params.wallet.unlockedItems, params.unlockKey].slice(-500);
  const tx: CoinTransaction = {
    id: generateDocumentId('tx'),
    type: 'video_unlock',
    amount: -cost,
    title: params.title.slice(0, 140),
    targetKey: params.unlockKey,
    createdAtMs: Date.now(),
  };
  const nextTransactions = [tx, ...(params.wallet.recentTransactions || [])].slice(0, 50);

  const path = `wallets/${params.wallet.walletCode}`;
  try {
    await updateDoc(doc(db, 'wallets', params.wallet.walletCode), {
      balance: nextBalance,
      totalSpent: nextTotalSpent,
      unlockedItems: nextUnlocked,
      recentTransactions: nextTransactions,
      updatedAt: serverTimestamp(),
    });
    trackFirestoreOps({ writes: 1 });
    const updatedWallet: UserWallet = {
      ...params.wallet,
      balance: nextBalance,
      totalSpent: nextTotalSpent,
      unlockedItems: nextUnlocked,
      recentTransactions: nextTransactions,
    };
    writeCachedWallet(updatedWallet);
    return updatedWallet;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function claimAdRewardCoins(params: {
  wallet: UserWallet;
  settings: ChannelSettings;
  adTitle: string;
}): Promise<UserWallet> {
  if (params.settings.adRewardEnabled === false) {
    throw new Error('កម្មវិធីរកកាក់មាសពីការមើល Ads ត្រូវបានបិទបណ្តោះអាសន្ន។');
  }
  const reward = Math.max(1, Math.min(10000, Math.floor(Number(params.settings.adRewardCoinsPerClick ?? 2) || 1)));
  const dailyLimit = Math.max(1, Math.min(500, Math.floor(Number(params.settings.adRewardDailyLimit ?? 10) || 1)));
  const todayKey = getTodayDateKey();

  const currentCount = params.wallet.adRewardDateKey === todayKey ? params.wallet.adRewardDailyCount || 0 : 0;
  if (currentCount >= dailyLimit) {
    throw new Error(`អ្នកបានឈានដល់ដែនកំណត់រកកាក់ពី Ads ប្រចាំថ្ងៃ (${dailyLimit}/${dailyLimit} ដង) ហើយ។ សូមសាកល្បងម្តងទៀតថ្ងៃស្អែក!`);
  }

  const nextDailyCount = currentCount + 1;
  const nextBalance = (params.wallet.balance || 0) + reward;
  const nextTotalEarned = (params.wallet.totalEarned || 0) + reward;
  const tx: CoinTransaction = {
    id: generateDocumentId('tx'),
    type: 'ad_reward',
    amount: reward,
    title: `មើល Ads: ${params.adTitle}`.slice(0, 140),
    createdAtMs: Date.now(),
  };
  const nextTransactions = [tx, ...(params.wallet.recentTransactions || [])].slice(0, 50);

  const path = `wallets/${params.wallet.walletCode}`;
  try {
    await updateDoc(doc(db, 'wallets', params.wallet.walletCode), {
      balance: nextBalance,
      totalEarned: nextTotalEarned,
      adRewardDateKey: todayKey,
      adRewardDailyCount: nextDailyCount,
      recentTransactions: nextTransactions,
      updatedAt: serverTimestamp(),
    });
    trackFirestoreOps({ writes: 1 });
    const updatedWallet: UserWallet = {
      ...params.wallet,
      balance: nextBalance,
      totalEarned: nextTotalEarned,
      adRewardDateKey: todayKey,
      adRewardDailyCount: nextDailyCount,
      recentTransactions: nextTransactions,
    };
    writeCachedWallet(updatedWallet);
    return updatedWallet;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ==================== GOLD COIN TOP-UP REQUESTS (KHQR PAYMENT FLOW) ====================
export async function submitCoinTopUpRequest(params: {
  walletCode: string;
  deviceId: string;
  packageId?: string;
  packageLabel: string;
  coins: number;
  bonusCoins: number;
  amount: number;
  currency: string;
  receiptImage: string;
  note?: string;
}): Promise<string> {
  const id = generateDocumentId('topup');
  const path = `coin_topup_requests/${id}`;
  try {
    await setDoc(doc(db, 'coin_topup_requests', id), {
      walletCode: normalizeWalletCode(params.walletCode),
      deviceId: params.deviceId,
      packageId: (params.packageId || 'custom').trim().slice(0, 64),
      packageLabel: params.packageLabel.trim().slice(0, 120),
      coins: Math.max(1, Math.min(10000000, Math.floor(Number(params.coins) || 1))),
      bonusCoins: Math.max(0, Math.min(10000000, Math.floor(Number(params.bonusCoins) || 0))),
      amount: Math.max(0, Math.min(10000000, Number(params.amount) || 0)),
      currency: (params.currency || 'USD').trim().slice(0, 12),
      receiptImage: params.receiptImage.slice(0, 450000),
      note: (params.note || '').trim().slice(0, 300),
      status: 'pending',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    trackFirestoreOps({ writes: 1 });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeOwnCoinTopUpRequest(
  requestId: string,
  onData: (item: CoinTopUpRequestItem | null) => void
): () => void {
  return onSnapshot(
    doc(db, 'coin_topup_requests', requestId),
    (snap) => {
      trackFirestoreOps({ reads: 1 });
      if (!snap.exists()) {
        onData(null);
      } else {
        onData({ id: snap.id, ...(snap.data() as Omit<CoinTopUpRequestItem, 'id'>) });
      }
    },
    () => {
      // ignore transient offline/permission listener errors
    }
  );
}

export function subscribeAllCoinTopUpRequestsAdmin(
  onData: (items: CoinTopUpRequestItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'coin_topup_requests'), orderBy('createdAt', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      trackFirestoreOps({ reads: Math.max(1, snap.size) });
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CoinTopUpRequestItem, 'id'>) })));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'coin_topup_requests');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function approveCoinTopUpRequestAdmin(params: {
  request: CoinTopUpRequestItem;
  adminNote?: string;
}): Promise<void> {
  const req = params.request;
  if (req.status !== 'pending') return;

  const totalCredit = Math.max(1, Math.floor((req.coins || 0) + (req.bonusCoins || 0)));
  const walletRef = doc(db, 'wallets', req.walletCode);
  const reqRef = doc(db, 'coin_topup_requests', req.id);

  try {
    const walletSnap = await getDoc(walletRef);
    trackFirestoreOps({ reads: 1 });

    const tx: CoinTransaction = {
      id: generateDocumentId('tx'),
      type: 'coin_topup',
      amount: totalCredit,
      title: `Top-Up: ${req.packageLabel}${req.bonusCoins > 0 ? ` (+${req.bonusCoins} Bonus)` : ''}`.slice(0, 140),
      createdAtMs: Date.now(),
    };

    const batch = writeBatch(db);
    if (walletSnap.exists()) {
      const existing = walletSnap.data() as Omit<UserWallet, 'id'>;
      const nextTransactions = [tx, ...(existing.recentTransactions || [])].slice(0, 50);
      batch.update(walletRef, {
        balance: (existing.balance || 0) + totalCredit,
        totalEarned: (existing.totalEarned || 0) + totalCredit,
        recentTransactions: nextTransactions,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(walletRef, {
        walletCode: req.walletCode,
        deviceId: req.deviceId,
        balance: totalCredit,
        totalEarned: totalCredit,
        totalSpent: 0,
        referralCount: 0,
        referredByCode: '',
        unlockedItems: [],
        recentTransactions: [tx],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(reqRef, {
      status: 'approved',
      adminNote: (params.adminNote || 'Approved & credited').trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    trackFirestoreOps({ writes: 2 });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `coin_topup_requests/${req.id}`);
  }
}

export async function rejectCoinTopUpRequestAdmin(requestId: string, adminNote: string): Promise<void> {
  const path = `coin_topup_requests/${requestId}`;
  try {
    await updateDoc(doc(db, 'coin_topup_requests', requestId), {
      status: 'rejected',
      adminNote: (adminNote || 'Payment receipt could not be verified.').trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
    trackFirestoreOps({ writes: 1 });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeAllWalletsAdmin(
  onData: (items: UserWallet[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'wallets'), orderBy('updatedAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      trackFirestoreOps({ reads: Math.max(1, snap.size) });
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserWallet, 'id'>) })));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'wallets');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeAllReferralsAdmin(
  onData: (items: ReferralRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'referrals'), orderBy('createdAt', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      trackFirestoreOps({ reads: Math.max(1, snap.size) });
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReferralRecord, 'id'>) })));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'referrals');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function adjustUserWalletCoinsAdmin(params: {
  wallet: UserWallet;
  delta: number;
  note: string;
}): Promise<void> {
  const amount = Math.trunc(params.delta);
  if (amount === 0) return;

  const nextBalance = Math.max(0, (params.wallet.balance || 0) + amount);
  const actualDelta = nextBalance - (params.wallet.balance || 0);
  if (actualDelta === 0) return;

  const nextTotalEarned =
    actualDelta > 0 ? (params.wallet.totalEarned || 0) + actualDelta : params.wallet.totalEarned || 0;
  const nextTotalSpent =
    actualDelta < 0 ? (params.wallet.totalSpent || 0) + Math.abs(actualDelta) : params.wallet.totalSpent || 0;

  const tx: CoinTransaction = {
    id: generateDocumentId('tx'),
    type: actualDelta > 0 ? 'admin_grant' : 'admin_deduct',
    amount: actualDelta,
    title: params.note.trim().slice(0, 120) || (actualDelta > 0 ? 'Admin Bonus Coins' : 'Admin Adjustment'),
    createdAtMs: Date.now(),
  };
  const nextTransactions = [tx, ...(params.wallet.recentTransactions || [])].slice(0, 50);

  const path = `wallets/${params.wallet.walletCode}`;
  try {
    await updateDoc(doc(db, 'wallets', params.wallet.walletCode), {
      balance: nextBalance,
      totalEarned: nextTotalEarned,
      totalSpent: nextTotalSpent,
      recentTransactions: nextTransactions,
      updatedAt: serverTimestamp(),
    });
    trackFirestoreOps({ writes: 1 });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ==================== QUOTA TELEMETRY SYNC (ADMIN) ====================
export async function syncQuotaMetricToFirestore(estimatedStorageBytes: number, autoThreshold: number): Promise<void> {
  const usage = trackFirestoreOps({ estimatedStorageBytes });
  const summary = computeQuotaSummary(usage, autoThreshold);
  const dateKey = getTodayDateKey();
  const path = `quota_metrics/${dateKey}`;
  try {
    await setDoc(doc(db, 'quota_metrics', dateKey), {
      dateKey,
      reads: usage.reads,
      writes: usage.writes,
      deletes: usage.deletes,
      estimatedStorageBytes: usage.estimatedStorageBytes,
      alertLevel: summary.alertLevel,
      updatedAt: serverTimestamp(),
    });
    trackFirestoreOps({ writes: 1 });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ==================== 1-CLICK STARTER CATALOG SEED (ADMIN ACTION ONLY) ====================
export async function seedStarterChannelData(): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, 'settings', 'channel'), {
    ...DEFAULT_CHANNEL_SETTINGS,
    updatedAt: serverTimestamp(),
  });

  STARTER_MOVIES.forEach((m) => {
    const { id, ...rest } = m;
    batch.set(doc(db, 'movies', id), {
      ...rest,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  STARTER_ADS.forEach((a) => {
    const { id, ...rest } = a;
    batch.set(doc(db, 'ads', id), {
      ...rest,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  STARTER_SPONSORS.forEach((s) => {
    const { id, ...rest } = s;
    batch.set(doc(db, 'sponsors', id), {
      ...rest,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  STARTER_PROMO_VIDEOS.forEach((p) => {
    const { id, ...rest } = p;
    batch.set(doc(db, 'promo_videos', id), {
      ...rest,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  STARTER_DISTROKID_CARDS.forEach((dk) => {
    const { id, ...rest } = dk;
    batch.set(doc(db, 'distrokid_cards', id), {
      ...rest,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  STARTER_ANNOUNCEMENTS.forEach((ann) => {
    const { id, ...rest } = ann;
    batch.set(doc(db, 'announcements', id), {
      ...rest,
      createdAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
    trackFirestoreOps({
      writes:
        1 +
        STARTER_MOVIES.length +
        STARTER_ADS.length +
        STARTER_SPONSORS.length +
        STARTER_PROMO_VIDEOS.length +
        STARTER_DISTROKID_CARDS.length +
        STARTER_ANNOUNCEMENTS.length,
    });
    clearAllCachedCollections();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedStarterChannelData');
  }
}

// ==================== FULL JSON EXPORT & IMPORT (100% FREE BACKUP) ====================
function serializeDocData(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(data)) {
    if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
      out[key] = (val as Timestamp).toDate().toISOString();
    } else {
      out[key] = val;
    }
  }
  return out;
}

export async function exportFullFirestoreBackup(
  source: BackupSnapshot['source'] = 'manual'
): Promise<BackupSnapshot> {
  const collectionNames = [
    'settings',
    'movies',
    'ads',
    'sponsors',
    'promo_videos',
    'distrokid_cards',
    'announcements',
    'vip_requests',
    'vip_passes',
    'wallets',
    'referrals',
    'coin_topup_requests',
  ] as const;

  const collectionsData: BackupSnapshot['collections'] = {
    settings: [],
    movies: [],
    ads: [],
    sponsors: [],
    promo_videos: [],
    distrokid_cards: [],
    announcements: [],
    vip_requests: [],
    vip_passes: [],
    wallets: [],
    referrals: [],
    coin_topup_requests: [],
  };
  const counts: Record<string, number> = {};
  let totalReads = 0;

  for (const colName of collectionNames) {
    try {
      const snap = await getDocs(query(collection(db, colName), limit(500)));
      totalReads += Math.max(1, snap.size);
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...serializeDocData(d.data() as Record<string, unknown>),
      }));
      collectionsData[colName] = rows;
      counts[colName] = rows.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  }

  const byteSize = estimateJsonByteSize(collectionsData);
  trackFirestoreOps({ reads: totalReads, estimatedStorageBytes: byteSize });

  return {
    id: generateDocumentId('bkp'),
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    source,
    counts,
    collections: collectionsData,
  };
}

export async function importFullFirestoreBackup(snapshot: BackupSnapshot): Promise<number> {
  if (!snapshot || !snapshot.collections || typeof snapshot.collections !== 'object') {
    throw new Error('Invalid backup JSON format: missing collections object.');
  }

  const allowedCollections = [
    'settings',
    'movies',
    'ads',
    'sponsors',
    'promo_videos',
    'distrokid_cards',
    'announcements',
    'vip_requests',
    'vip_passes',
    'wallets',
    'referrals',
    'coin_topup_requests',
  ] as const;

  let restoredCount = 0;
  let batch = writeBatch(db);
  let opsInBatch = 0;

  const flushBatch = async () => {
    if (opsInBatch === 0) return;
    await batch.commit();
    trackFirestoreOps({ writes: opsInBatch });
    batch = writeBatch(db);
    opsInBatch = 0;
  };

  for (const colName of allowedCollections) {
    const items = snapshot.collections[colName];
    if (!Array.isArray(items)) continue;
    for (const rawItem of items) {
      if (!rawItem || typeof rawItem !== 'object' || typeof rawItem.id !== 'string') continue;
      const docId = rawItem.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
      if (!docId) continue;

      const { id: _ignoreId, ...fields } = rawItem as Record<string, unknown>;
      const sanitized: Record<string, unknown> = { ...fields };

      if (colName === 'settings') {
        sanitized.updatedAt = serverTimestamp();
      } else if (colName === 'announcements' || colName === 'referrals') {
        sanitized.createdAt = serverTimestamp();
      } else {
        sanitized.createdAt = serverTimestamp();
        sanitized.updatedAt = serverTimestamp();
      }

      batch.set(doc(db, colName, docId), sanitized);
      opsInBatch++;
      restoredCount++;

      if (opsInBatch >= 350) {
        await flushBatch();
      }
    }
  }

  await flushBatch();
  clearAllCachedCollections();
  return restoredCount;
}

export function getEstimatedStorageFromData(data: {
  movies: Movie[];
  ads: AdItem[];
  sponsors: SponsorItem[];
  promoVideos: PromoVideoItem[];
  distroKidCards?: DistroKidPromoCard[];
  announcements: AnnouncementItem[];
  vipRequests?: VipRequestItem[];
  vipPasses?: VipPassItem[];
  wallets?: UserWallet[];
  referrals?: ReferralRecord[];
  coinTopUpRequests?: CoinTopUpRequestItem[];
  settings?: ChannelSettings;
}): number {
  const bytes = estimateJsonByteSize(data);
  const current = getQuotaUsage();
  if (Math.abs(bytes - current.estimatedStorageBytes) > 4096) {
    trackFirestoreOps({ estimatedStorageBytes: bytes });
  }
  return bytes;
}
