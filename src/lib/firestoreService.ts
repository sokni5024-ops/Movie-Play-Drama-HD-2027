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
  Movie,
  PromoVideoItem,
  SponsorItem,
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
      preLinkCountdownSeconds: Math.max(0, Math.min(60, Number(settings.preLinkCountdownSeconds) || 0)),
      autoRedirectAfterCountdown: Boolean(settings.autoRedirectAfterCountdown),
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
      isPinned: Boolean(movie.isPinned),
      primaryUrl: (movie.primaryUrl || '').trim().slice(0, 1000),
      backupUrl: (movie.backupUrl || '').trim().slice(0, 1000),
      provider: movie.provider || 'google_drive',
      episodes: (movie.episodes || []).slice(0, 100),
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

  STARTER_ANNOUNCEMENTS.forEach((ann) => {
    const { id, ...rest } = ann;
    batch.set(doc(db, 'announcements', id), {
      ...rest,
      createdAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
    trackFirestoreOps({ writes: 1 + STARTER_MOVIES.length + STARTER_ADS.length + STARTER_SPONSORS.length + STARTER_PROMO_VIDEOS.length + STARTER_ANNOUNCEMENTS.length });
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
    'announcements',
    'vip_requests',
    'vip_passes',
  ] as const;

  const collectionsData: BackupSnapshot['collections'] = {
    settings: [],
    movies: [],
    ads: [],
    sponsors: [],
    promo_videos: [],
    announcements: [],
    vip_requests: [],
    vip_passes: [],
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
    schemaVersion: 1,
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
    'announcements',
    'vip_requests',
    'vip_passes',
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
      } else if (colName === 'announcements') {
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
  announcements: AnnouncementItem[];
  vipRequests?: VipRequestItem[];
  vipPasses?: VipPassItem[];
  settings?: ChannelSettings;
}): number {
  const bytes = estimateJsonByteSize(data);
  const current = getQuotaUsage();
  if (Math.abs(bytes - current.estimatedStorageBytes) > 4096) {
    trackFirestoreOps({ estimatedStorageBytes: bytes });
  }
  return bytes;
}
