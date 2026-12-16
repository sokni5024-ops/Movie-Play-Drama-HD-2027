import type { Timestamp } from 'firebase/firestore';

export type VideoProvider = 'google_drive' | 'terabox' | 'external';
export type AdSizePreset = '728x90' | '300x250' | '320x50' | 'square' | 'full_width' | 'popup' | 'custom';
export type AdPlacement = 'pre_link' | 'top_banner' | 'in_feed' | 'sticky_bottom' | 'popup';
export type AdCssAnimation = 'none' | 'subtle_pulse' | 'float' | 'shimmer';
export type SponsorTier = 'platinum' | 'gold' | 'silver' | 'partner';
export type PromoPlacement = 'pre_link' | 'in_feed' | 'both';
export type AnnouncementKind = 'new_movie' | 'new_episode' | 'announcement' | 'vip_promo';
export type VipPlanType = 'daily' | 'monthly';
export type VipRequestStatus = 'pending' | 'approved' | 'rejected';
export type BackupFrequency = 'daily' | 'every_3_days' | 'weekly';
export type QuotaAlertLevel = 'normal' | 'warn_70' | 'urgent_85' | 'critical_95';

export interface Episode {
  id: string;
  episodeNumber: number;
  title: string; // e.g., រឿងភាគ ក១
  primaryUrl: string;
  backupUrl?: string;
  provider: VideoProvider;
  duration?: string;
  isVipOnly: boolean;
}

export interface Movie {
  id: string;
  title: string;
  khmerTitle?: string;
  description?: string;
  thumbnail?: string;
  type: 'movie' | 'series';
  category: string;
  tags?: string[];
  year?: number;
  quality?: string;
  isVipOnly: boolean;
  isPinned: boolean;
  primaryUrl?: string;
  backupUrl?: string;
  provider?: VideoProvider;
  episodes?: Episode[];
  views: number;
  createdAt?: Timestamp | number | string;
  updatedAt?: Timestamp | number | string;
}

export interface AdItem {
  id: string;
  title: string;
  imageUrl?: string;
  targetUrl: string;
  ctaText?: string;
  sizePreset: AdSizePreset;
  customWidth?: number;
  customHeight?: number;
  placement: AdPlacement;
  inFeedInterval?: number;
  cssAnimation?: AdCssAnimation;
  isActive: boolean;
  startDate?: string;
  endDate?: string;
  clicks: number;
  createdAt?: Timestamp | number | string;
  updatedAt?: Timestamp | number | string;
}

export interface SponsorItem {
  id: string;
  name: string;
  tagline?: string;
  tier: SponsorTier;
  imageUrl?: string;
  targetUrl: string;
  sizePreset: AdSizePreset;
  customWidth?: number;
  customHeight?: number;
  placement: AdPlacement;
  inFeedInterval?: number;
  isActive: boolean;
  clicks: number;
  createdAt?: Timestamp | number | string;
  updatedAt?: Timestamp | number | string;
}

export interface PromoVideoItem {
  id: string;
  title: string;
  description?: string;
  videoUrl: string;
  embedUrl?: string;
  thumbnailUrl?: string;
  placement: PromoPlacement;
  isActive: boolean;
  clicks: number;
  createdAt?: Timestamp | number | string;
  updatedAt?: Timestamp | number | string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  kind: AnnouncementKind;
  movieId?: string;
  createdAt?: Timestamp | number | string;
}

export interface VipRequestItem {
  id: string;
  deviceId: string;
  planType: VipPlanType;
  amount: number;
  currency: string;
  receiptImage: string;
  note?: string;
  status: VipRequestStatus;
  vipCode: string;
  expiresAtMs?: number;
  adminNote?: string;
  createdAt?: Timestamp | number | string;
  updatedAt?: Timestamp | number | string;
}

export interface VipPassItem {
  id: string;
  vipCode: string;
  deviceId: string;
  planType: VipPlanType;
  status: 'active' | 'revoked';
  requestId?: string;
  expiresAtMs: number;
  note?: string;
  createdAt?: Timestamp | number | string;
  updatedAt?: Timestamp | number | string;
}

export interface ChannelSettings {
  channelName: string;
  channelHandle: string;
  channelDescription?: string;
  channelLogo?: string;
  subscriberCountLabel?: string;
  supportLink?: string;
  supportQrUrl?: string;
  preLinkCountdownSeconds: number;
  autoRedirectAfterCountdown?: boolean;
  dailyVipPrice: number;
  dailyVipCurrency?: string;
  dailyVipDurationHours?: number;
  monthlyVipPrice: number;
  monthlyVipCurrency?: string;
  monthlyVipDurationDays?: number;
  paymentQrUrl?: string;
  paymentAccountName?: string;
  paymentInstructions?: string;
  safeModeEnabled: boolean;
  safeModeAutoThreshold: number;
  cacheTtlMinutes?: number;
  backupFrequency: BackupFrequency;
  updatedAt?: Timestamp | number | string;
}

export interface QuotaMetricDoc {
  dateKey: string;
  reads: number;
  writes: number;
  deletes: number;
  estimatedStorageBytes: number;
  alertLevel: QuotaAlertLevel;
  updatedAt?: Timestamp | number | string;
}

export interface LocalVipSession {
  vipCode: string;
  planType: VipPlanType;
  expiresAtMs: number;
  restoredAtMs: number;
}

export interface WatchTarget {
  movieId: string;
  movieTitle: string;
  episodeTitle?: string;
  primaryUrl: string;
  backupUrl?: string;
  provider: VideoProvider;
  isVipOnly: boolean;
}

export interface BackupSnapshot {
  id: string;
  schemaVersion: number;
  exportedAt: string;
  source: 'manual' | 'scheduled_auto' | 'pre_import';
  counts: Record<string, number>;
  collections: {
    settings: Array<Record<string, unknown>>;
    movies: Array<Record<string, unknown>>;
    ads: Array<Record<string, unknown>>;
    sponsors: Array<Record<string, unknown>>;
    promo_videos: Array<Record<string, unknown>>;
    announcements: Array<Record<string, unknown>>;
    vip_requests: Array<Record<string, unknown>>;
    vip_passes: Array<Record<string, unknown>>;
  };
}
