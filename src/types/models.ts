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
  coinPrice?: number;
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
  coinPrice?: number;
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

export type DistroKidCardAspectRatio = '9:16' | '1:1' | '4:5' | 'full_width' | 'custom';
export type DistroKidCardPlacement =
  | 'feed_showcase'
  | 'top_banner'
  | 'in_feed'
  | 'sticky_bottom'
  | 'popup'
  | 'pre_link'
  | 'all';

export interface DistroKidPromoCard {
  id: string;
  title: string;
  artistName?: string;
  badgeText?: string;
  ctaText?: string;
  imageUrl: string;
  aspectRatio: DistroKidCardAspectRatio;
  customWidth?: number;
  customHeight?: number;
  primaryUrl: string;
  spotifyUrl?: string;
  appleMusicUrl?: string;
  youtubeUrl?: string;
  placement: DistroKidCardPlacement;
  inFeedInterval?: number;
  cssAnimation?: AdCssAnimation;
  startDate?: string;
  endDate?: string;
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

export type CoinEventRecurrence = 'monthly_auto' | 'weekly_auto' | 'interval_auto' | 'once';
export type CoinEventTargetMode = 'all_coin_movies' | 'selected_movies';
export type CoinEventDiscountMode = 'recommended_auto' | 'custom_percent' | 'custom_fixed';

export interface CoinDiscountEventConfig {
  enabled: boolean;
  title: string;
  startDateIso: string; // e.g. '2026-12-15T18:00'
  durationHours: number; // 1 .. 744
  recurrence: CoinEventRecurrence;
  cooldownHours: number; // 0 .. 8760 (used for interval_auto)
  targetMode: CoinEventTargetMode;
  selectedMovieIds: string[];
  autoRandomEnabled: boolean;
  randomPickCount: number; // 1 .. 50
  randomSeed: number; // 1 .. 999999999
  discountMode: CoinEventDiscountMode;
  discountPercent: number; // 1 .. 90
  discountFixedCoins: number; // 1 .. 100000
  recommendedMinPercent: number; // 5 .. 80
  recommendedMaxPercent: number; // 5 .. 90
}

export type PreLinkTimerSplitMode = 'auto_50_50' | 'custom';

export interface CoinTopUpPackage {
  id: string;
  label: string;
  coins: number;
  bonusCoins: number;
  price: number;
  isRecommended?: boolean;
}

export interface CoinTopUpRequestItem {
  id: string;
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
  status: VipRequestStatus;
  adminNote?: string;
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
  preLinkStep2Enabled?: boolean;
  preLinkTimerSplitMode?: PreLinkTimerSplitMode;
  preLinkStep2Seconds?: number;
  preLinkRequireScroll?: boolean;
  preLinkStep2FallbackUrl?: string;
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
  referralEnabled?: boolean;
  referralRewardCoins?: number;
  referralWelcomeCoins?: number;
  coinLabel?: string;
  coinDiscountEvent?: CoinDiscountEventConfig;
  coinTopUpEnabled?: boolean;
  coinTopUpCurrency?: string;
  coinTopUpPackages?: CoinTopUpPackage[];
  coinTopUpCustomRatePerUnit?: number;
  coinTopUpMinCustomCoins?: number;
  adRewardEnabled?: boolean;
  adRewardCoinsPerClick?: number;
  adRewardDailyLimit?: number;
  adRewardCooldownSeconds?: number;
  adRewardMinViewSeconds?: number;
  updatedAt?: Timestamp | number | string;
}

export type CoinTransactionType =
  | 'referral_reward'
  | 'welcome_bonus'
  | 'video_unlock'
  | 'coin_topup'
  | 'ad_reward'
  | 'admin_grant'
  | 'admin_deduct';

export interface CoinTransaction {
  id: string;
  type: CoinTransactionType;
  amount: number; // positive = earned, negative = spent
  title: string;
  targetKey?: string;
  createdAtMs: number;
}

export interface UserWallet {
  id: string;
  walletCode: string;
  deviceId: string;
  balance: number;
  totalEarned: number;
  totalSpent: number;
  referralCount: number;
  referredByCode?: string;
  adRewardDateKey?: string;
  adRewardDailyCount?: number;
  unlockedItems: string[]; // e.g. 'movie:<id>' or 'ep:<movieId>:<epId>'
  recentTransactions: CoinTransaction[];
  createdAt?: Timestamp | number | string;
  updatedAt?: Timestamp | number | string;
}

export interface ReferralRecord {
  id: string;
  referredDeviceId: string;
  referredWalletCode: string;
  referrerWalletCode: string;
  rewardCoins: number;
  welcomeCoins: number;
  createdAt?: Timestamp | number | string;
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
  episodeId?: string;
  movieTitle: string;
  episodeTitle?: string;
  primaryUrl: string;
  backupUrl?: string;
  provider: VideoProvider;
  isVipOnly: boolean;
  coinPrice?: number;
  originalCoinPrice?: number;
  discountLabel?: string;
  unlockKey?: string;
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
    distrokid_cards?: Array<Record<string, unknown>>;
    announcements: Array<Record<string, unknown>>;
    vip_requests: Array<Record<string, unknown>>;
    vip_passes: Array<Record<string, unknown>>;
    wallets?: Array<Record<string, unknown>>;
    referrals?: Array<Record<string, unknown>>;
    coin_topup_requests?: Array<Record<string, unknown>>;
  };
}
