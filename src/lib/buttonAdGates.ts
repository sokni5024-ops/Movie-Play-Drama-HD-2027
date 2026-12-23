import type {
  AdItem,
  ButtonAdGateKey,
  ButtonAdGateRule,
  ButtonAdGatesConfig,
  PromoVideoItem,
  SponsorItem,
} from '../types/models';

export interface ButtonAdGateCatalogEntry {
  key: ButtonAdGateKey;
  labelKm: string;
  labelEn: string;
  descriptionKm: string;
  group: 'features' | 'navigation';
  defaultCountdownSeconds: number;
  defaultCooldownMinutes: number;
}

export const BUTTON_AD_GATE_CATALOG: ButtonAdGateCatalogEntry[] = [
  {
    key: 'video_downloader',
    labelKm: 'Video Downloader (ទាញយកវីដេអូ)',
    labelEn: 'Video Downloader',
    descriptionKm: 'បង្ហាញ Ads & Promotion Video មុនពេល User បើកប្រើមុខងារ Downloader',
    group: 'features',
    defaultCountdownSeconds: 10,
    defaultCooldownMinutes: 0,
  },
  {
    key: 'video_translate',
    labelKm: 'NTB Video Translate (បកប្រែវីដេអូ)',
    labelEn: 'NTB Video Translate',
    descriptionKm: 'បង្ហាញ Ads & Promotion Video មុនពេល User បើកប្រើមុខងារ Video Translate',
    group: 'features',
    defaultCountdownSeconds: 10,
    defaultCooldownMinutes: 0,
  },
  {
    key: 'coin_wallet',
    labelKm: 'កាបូបកាក់មាស / Top-Up',
    labelEn: 'Coin Wallet / Top-Up',
    descriptionKm: 'ប៊ូតុងកាបូបកាក់មាសលើ Header និង Top-Up លើ Sidebar',
    group: 'navigation',
    defaultCountdownSeconds: 5,
    defaultCooldownMinutes: 15,
  },
  {
    key: 'earn_ads',
    labelKm: 'រកកាក់ Ads',
    labelEn: 'Earn from Ads',
    descriptionKm: 'ប៊ូតុងចូលទំព័រមើល Ads ដើម្បីទទួលកាក់មាស',
    group: 'navigation',
    defaultCountdownSeconds: 5,
    defaultCooldownMinutes: 10,
  },
  {
    key: 'invite_friends',
    labelKm: 'Invite Friends / ណែនាំមិត្ត',
    labelEn: 'Invite Friends',
    descriptionKm: 'ប៊ូតុង Invite Friends ខាងក្រោម និងលើ Sidebar',
    group: 'navigation',
    defaultCountdownSeconds: 5,
    defaultCooldownMinutes: 30,
  },
  {
    key: 'get_vip',
    labelKm: 'Get VIP / ទិញ VIP',
    labelEn: 'Get VIP Pass',
    descriptionKm: 'ប៊ូតុង Get VIP លើ Header និងរបារខាងក្រោម',
    group: 'navigation',
    defaultCountdownSeconds: 5,
    defaultCooldownMinutes: 30,
  },
  {
    key: 'community_tab',
    labelKm: 'ស្នាដៃរឿង User (Community)',
    labelEn: 'Community Tab',
    descriptionKm: 'ប៊ូតុងប្តូរទៅមើលបញ្ជីរឿងទូទៅរបស់ User',
    group: 'navigation',
    defaultCountdownSeconds: 5,
    defaultCooldownMinutes: 15,
  },
  {
    key: 'episode_detail',
    labelKm: 'មើលភាគ / ព័ត៌មានរឿង',
    labelEn: 'Drama Details & Episodes',
    descriptionKm: 'ប៊ូតុងបើកផ្ទាំងព័ត៌មានរឿង និងបញ្ជីភាគ',
    group: 'navigation',
    defaultCountdownSeconds: 5,
    defaultCooldownMinutes: 15,
  },
  {
    key: 'how_to_watch',
    labelKm: 'របៀបមើល (Guide)',
    labelEn: 'How to Watch Guide',
    descriptionKm: 'ប៊ូតុងរបៀបប្រើប្រាស់ និងមើលរឿង',
    group: 'navigation',
    defaultCountdownSeconds: 5,
    defaultCooldownMinutes: 30,
  },
  {
    key: 'notifications',
    labelKm: 'ការជូនដំណឹង (Bell)',
    labelEn: 'Notifications',
    descriptionKm: 'ប៊ូតុងកណ្តឹងជូនដំណឹងរឿងថ្មីៗ',
    group: 'navigation',
    defaultCountdownSeconds: 5,
    defaultCooldownMinutes: 30,
  },
];

export const DEFAULT_BUTTON_AD_GATE_RULE: ButtonAdGateRule = {
  enabled: false,
  showAds: true,
  showSponsors: true,
  showPromoVideos: true,
  selectedAdIds: [],
  selectedSponsorIds: [],
  selectedPromoIds: [],
  countdownSeconds: 10,
  cooldownMinutes: 0,
  vipBypass: true,
  adminBypass: true,
};

export function createDefaultButtonAdGateRule(key: ButtonAdGateKey): ButtonAdGateRule {
  const entry = BUTTON_AD_GATE_CATALOG.find((item) => item.key === key);
  return {
    ...DEFAULT_BUTTON_AD_GATE_RULE,
    countdownSeconds: entry?.defaultCountdownSeconds ?? 10,
    cooldownMinutes: entry?.defaultCooldownMinutes ?? 0,
    selectedAdIds: [],
    selectedSponsorIds: [],
    selectedPromoIds: [],
  };
}

export const DEFAULT_BUTTON_AD_GATES_CONFIG: ButtonAdGatesConfig = {
  enabled: false,
  rules: {},
};

function sanitizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter((item) => item.length > 0 && item.length <= 120)
    )
  ).slice(0, 100);
}

export function normalizeButtonAdGateRule(
  key: ButtonAdGateKey,
  raw?: Partial<ButtonAdGateRule> | null
): ButtonAdGateRule {
  const fallback = createDefaultButtonAdGateRule(key);
  if (!raw || typeof raw !== 'object') return fallback;
  return {
    enabled: Boolean(raw.enabled),
    showAds: raw.showAds !== false,
    showSponsors: raw.showSponsors !== false,
    showPromoVideos: raw.showPromoVideos !== false,
    selectedAdIds: sanitizeStringArray(raw.selectedAdIds),
    selectedSponsorIds: sanitizeStringArray(raw.selectedSponsorIds),
    selectedPromoIds: sanitizeStringArray(raw.selectedPromoIds),
    countdownSeconds: Math.max(0, Math.min(180, Math.floor(Number(raw.countdownSeconds ?? fallback.countdownSeconds) || 0))),
    cooldownMinutes: Math.max(0, Math.min(1440, Math.floor(Number(raw.cooldownMinutes ?? fallback.cooldownMinutes) || 0))),
    vipBypass: raw.vipBypass !== false,
    adminBypass: raw.adminBypass !== false,
  };
}

export function normalizeButtonAdGates(
  raw?: Partial<ButtonAdGatesConfig> | null
): ButtonAdGatesConfig {
  const rules: Partial<Record<ButtonAdGateKey, ButtonAdGateRule>> = {};
  const rawRules = raw?.rules && typeof raw.rules === 'object' ? raw.rules : {};
  for (const entry of BUTTON_AD_GATE_CATALOG) {
    if (rawRules[entry.key]) {
      rules[entry.key] = normalizeButtonAdGateRule(entry.key, rawRules[entry.key]);
    }
  }
  return {
    enabled: Boolean(raw?.enabled),
    rules,
  };
}

export function getButtonAdGateRule(
  config: ButtonAdGatesConfig | undefined | null,
  key: ButtonAdGateKey
): ButtonAdGateRule {
  return normalizeButtonAdGateRule(key, config?.rules?.[key]);
}

const COOLDOWN_STORAGE_PREFIX = 'mpdhd_btn_ad_cd_v1_';

export function shouldRunButtonAdGate(
  config: ButtonAdGatesConfig | undefined | null,
  key: ButtonAdGateKey,
  options: { isVip: boolean; isAdmin: boolean }
): boolean {
  if (!config?.enabled) return false;
  const rule = getButtonAdGateRule(config, key);
  if (!rule.enabled) return false;
  if (!rule.showAds && !rule.showSponsors && !rule.showPromoVideos) return false;
  if (rule.vipBypass && options.isVip) return false;
  if (rule.adminBypass && options.isAdmin) return false;

  if (rule.cooldownMinutes > 0 && typeof window !== 'undefined') {
    try {
      const saved = Number(localStorage.getItem(`${COOLDOWN_STORAGE_PREFIX}${key}`) || 0);
      if (saved > 0 && Date.now() - saved < rule.cooldownMinutes * 60_000) {
        return false;
      }
    } catch {
      // ignore storage errors
    }
  }
  return true;
}

export function markButtonAdGateCompleted(key: ButtonAdGateKey): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${COOLDOWN_STORAGE_PREFIX}${key}`, String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

export function getButtonAdGateEntry(key: ButtonAdGateKey): ButtonAdGateCatalogEntry {
  return (
    BUTTON_AD_GATE_CATALOG.find((item) => item.key === key) || BUTTON_AD_GATE_CATALOG[0]
  );
}

export function pickButtonGateCreatives(
  rule: ButtonAdGateRule,
  ads: AdItem[],
  sponsors: SponsorItem[],
  promoVideos: PromoVideoItem[],
  rotationEpoch: number
): {
  ad: AdItem | null;
  sponsor: SponsorItem | null;
  promo: PromoVideoItem | null;
} {
  const activeAds = ads.filter((a) => a.isActive);
  const activeSponsors = sponsors.filter((s) => s.isActive);
  const activePromos = promoVideos.filter((p) => p.isActive);

  const adPool =
    rule.selectedAdIds.length > 0
      ? activeAds.filter((a) => rule.selectedAdIds.includes(a.id))
      : activeAds;
  const sponsorPool =
    rule.selectedSponsorIds.length > 0
      ? activeSponsors.filter((s) => rule.selectedSponsorIds.includes(s.id))
      : activeSponsors;
  const promoPool =
    rule.selectedPromoIds.length > 0
      ? activePromos.filter((p) => rule.selectedPromoIds.includes(p.id))
      : activePromos;

  const idx = Math.abs(Math.floor(rotationEpoch || 0));

  return {
    ad: rule.showAds && adPool.length > 0 ? adPool[idx % adPool.length] : null,
    sponsor:
      rule.showSponsors && sponsorPool.length > 0 ? sponsorPool[idx % sponsorPool.length] : null,
    promo:
      rule.showPromoVideos && promoPool.length > 0 ? promoPool[idx % promoPool.length] : null,
  };
}
