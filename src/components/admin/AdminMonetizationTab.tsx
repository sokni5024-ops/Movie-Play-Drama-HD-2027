import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  CheckCircle2,
  Edit3,
  Globe,
  Plus,
  Split,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteAd,
  deletePromoVideo,
  deleteSponsor,
  saveChannelSettings,
  upsertAd,
  upsertPromoVideo,
  upsertSponsor,
} from '../../lib/firestoreService';
import { normalizeEmbedUrl } from '../../lib/imageUtils';
import { computePreLinkStepDurations, formatCountdownLabel } from '../PreLinkAdModal';
import { ImageSourceInput } from '../ImageSourceInput';
import type {
  AdCssAnimation,
  AdItem,
  AdPlacement,
  AdSizePreset,
  ChannelSettings,
  PreLinkTimerSplitMode,
  PromoPlacement,
  PromoVideoItem,
  SponsorItem,
  SponsorTier,
} from '../../types/models';

interface AdminMonetizationTabProps {
  settings: ChannelSettings;
  ads: AdItem[];
  sponsors: SponsorItem[];
  promoVideos: PromoVideoItem[];
}

const TIMER_QUICK_PRESETS = [
  { label: '10s', seconds: 10 },
  { label: '20s', seconds: 20 },
  { label: '30s', seconds: 30 },
  { label: '1 នាទី (60s)', seconds: 60 },
  { label: '2 នាទី (120s)', seconds: 120 },
  { label: '3 នាទី (180s)', seconds: 180 },
];

export const AdminMonetizationTab: React.FC<AdminMonetizationTabProps> = ({
  settings,
  ads,
  sponsors,
  promoVideos,
}) => {
  const [subTab, setSubTab] = useState<'ads' | 'sponsors' | 'promos'>('ads');
  const [countdown, setCountdown] = useState(settings.preLinkCountdownSeconds ?? 10);
  const [autoRedirect, setAutoRedirect] = useState(Boolean(settings.autoRedirectAfterCountdown));
  const [step2Enabled, setStep2Enabled] = useState(settings.preLinkStep2Enabled !== false);
  const [timerSplitMode, setTimerSplitMode] = useState<PreLinkTimerSplitMode>(
    settings.preLinkTimerSplitMode === 'custom' ? 'custom' : 'auto_50_50'
  );
  const [step2Seconds, setStep2Seconds] = useState(settings.preLinkStep2Seconds ?? 10);
  const [requireScroll, setRequireScroll] = useState(settings.preLinkRequireScroll !== false);
  const [step2FallbackUrl, setStep2FallbackUrl] = useState(settings.preLinkStep2FallbackUrl || '');
  const [savingTimer, setSavingTimer] = useState(false);
  const [timerSavedNotice, setTimerSavedNotice] = useState(false);

  useEffect(() => {
    setCountdown(settings.preLinkCountdownSeconds ?? 10);
    setAutoRedirect(Boolean(settings.autoRedirectAfterCountdown));
    setStep2Enabled(settings.preLinkStep2Enabled !== false);
    setTimerSplitMode(settings.preLinkTimerSplitMode === 'custom' ? 'custom' : 'auto_50_50');
    setStep2Seconds(settings.preLinkStep2Seconds ?? 10);
    setRequireScroll(settings.preLinkRequireScroll !== false);
    setStep2FallbackUrl(settings.preLinkStep2FallbackUrl || '');
  }, [settings]);

  const previewDurations = useMemo(
    () =>
      computePreLinkStepDurations({
        ...settings,
        preLinkCountdownSeconds: countdown,
        preLinkStep2Enabled: step2Enabled,
        preLinkTimerSplitMode: timerSplitMode,
        preLinkStep2Seconds: step2Seconds,
      }),
    [settings, countdown, step2Enabled, timerSplitMode, step2Seconds]
  );

  // Ad Form
  const [adForm, setAdForm] = useState<Omit<AdItem, 'createdAt' | 'updatedAt'> | null>(null);
  const [adIsNew, setAdIsNew] = useState(true);

  // Sponsor Form
  const [sponsorForm, setSponsorForm] = useState<Omit<SponsorItem, 'createdAt' | 'updatedAt'> | null>(null);
  const [sponsorIsNew, setSponsorIsNew] = useState(true);

  // Promo Video Form
  const [promoForm, setPromoForm] = useState<Omit<PromoVideoItem, 'createdAt' | 'updatedAt'> | null>(null);
  const [promoIsNew, setPromoIsNew] = useState(true);

  const [savingItem, setSavingItem] = useState(false);

  const handleSavePreLinkTimer = async () => {
    setSavingTimer(true);
    setTimerSavedNotice(false);
    try {
      await saveChannelSettings({
        ...settings,
        preLinkCountdownSeconds: Math.max(0, Math.min(600, Math.floor(Number(countdown) || 0))),
        autoRedirectAfterCountdown: autoRedirect,
        preLinkStep2Enabled: step2Enabled,
        preLinkTimerSplitMode: timerSplitMode,
        preLinkStep2Seconds: Math.max(0, Math.min(600, Math.floor(Number(step2Seconds) || 0))),
        preLinkRequireScroll: requireScroll,
        preLinkStep2FallbackUrl: step2FallbackUrl.trim(),
      });
      setTimerSavedNotice(true);
      window.setTimeout(() => setTimerSavedNotice(false), 3000);
    } finally {
      setSavingTimer(false);
    }
  };

  const handleSaveAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adForm || !adForm.title.trim() || !adForm.targetUrl.trim()) return;
    setSavingItem(true);
    try {
      await upsertAd(adForm, adIsNew);
      setAdForm(null);
    } finally {
      setSavingItem(false);
    }
  };

  const handleSaveSponsor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sponsorForm || !sponsorForm.name.trim() || !sponsorForm.targetUrl.trim()) return;
    setSavingItem(true);
    try {
      await upsertSponsor(sponsorForm, sponsorIsNew);
      setSponsorForm(null);
    } finally {
      setSavingItem(false);
    }
  };

  const handleSavePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoForm || !promoForm.title.trim() || !promoForm.videoUrl.trim()) return;
    setSavingItem(true);
    try {
      const autoEmbed =
        normalizeEmbedUrl(promoForm.embedUrl) || normalizeEmbedUrl(promoForm.videoUrl);
      await upsertPromoVideo(
        {
          ...promoForm,
          embedUrl: autoEmbed || promoForm.embedUrl?.trim() || '',
        },
        promoIsNew
      );
      setPromoForm(null);
    } finally {
      setSavingItem(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 2-Step Pre-Link & Ad Website Visit Timer Configuration */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#2AABEE]/15 text-[#0088CC] dark:text-[#2AABEE] flex items-center justify-center shrink-0">
              <Timer className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Pre-Link Ads &amp; Step 2 Website Visit Timer
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                កំណត់ពេលវេលា Ads ដំបូង + ជំហានទី ២ ចូលមើល Website Ads ពេល User ចុច Continue to Google Drive (VIP រំលងភ្លាមៗ)។
              </div>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] text-xs font-semibold cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={step2Enabled}
              onChange={(e) => setStep2Enabled(e.target.checked)}
              className="accent-[#0088CC]"
            />
            <span>បើកជំហានទី ២ (ចូលមើល Website Ads)</span>
          </label>
        </div>

        {/* Split Mode Selector */}
        {step2Enabled && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setTimerSplitMode('auto_50_50')}
              className={`text-left p-3 rounded-xl border transition-colors ${
                timerSplitMode === 'auto_50_50'
                  ? 'border-[#0088CC] bg-[#2AABEE]/10'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] hover:border-slate-300 dark:hover:border-white/20'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <Split className="w-4 h-4 text-[#0088CC] dark:text-[#2AABEE]" />
                បែងចែក 50% ម្នាក់ដោយស្វ័យប្រវត្តិ (Recommended)
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                បញ្ចូលពេលវេលាសរុបតែម្តង ប្រព័ន្ធនឹងបែងចែក 50% សម្រាប់ Ads ដំបូង និង 50% សម្រាប់ Website Ads ទី ២ ដោយស្វ័យប្រវត្តិ។
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTimerSplitMode('custom')}
              className={`text-left p-3 rounded-xl border transition-colors ${
                timerSplitMode === 'custom'
                  ? 'border-[#0088CC] bg-[#2AABEE]/10'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] hover:border-slate-300 dark:hover:border-white/20'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <Timer className="w-4 h-4 text-amber-500" />
                កំណត់វិនាទី / នាទីដោយសេរី (Custom)
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                កំណត់រយៈពេល Ads ដំបូង និងរយៈពេល Website Ads ទី ២ ដាច់ដោយឡែកពីគ្នាតាមចិត្ត (រហូតដល់ 10 នាទី)។
              </p>
            </button>
          </div>
        )}

        {/* Duration Inputs & Presets */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0E1621] border border-slate-200 dark:border-white/10 space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1 text-xs font-medium">
              <span className="block text-slate-600 dark:text-slate-300">
                {step2Enabled && timerSplitMode === 'auto_50_50'
                  ? 'ពេលវេលាសរុប (វិនាទី · 0-600s)'
                  : 'ជំហានទី ១ · Ads ដំបូង (វិនាទី · 0-600s)'}
              </span>
              <input
                type="number"
                min={0}
                max={600}
                value={countdown}
                onChange={(e) => setCountdown(Math.max(0, Math.min(600, Number(e.target.value) || 0)))}
                className="w-28 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] font-mono text-sm font-semibold"
              />
            </label>

            {step2Enabled && timerSplitMode === 'custom' && (
              <label className="space-y-1 text-xs font-medium">
                <span className="block text-slate-600 dark:text-slate-300">
                  ជំហានទី ២ · ចូលមើល Website Ads (វិនាទី · 0-600s)
                </span>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={step2Seconds}
                  onChange={(e) => setStep2Seconds(Math.max(0, Math.min(600, Number(e.target.value) || 0)))}
                  className="w-28 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] font-mono text-sm font-semibold"
                />
              </label>
            )}

            {/* Live Split Breakdown Preview */}
            <div className="flex-1 min-w-[220px] flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-[#17212B] border border-slate-200 dark:border-white/10 text-xs">
              <span className="font-semibold text-slate-500 dark:text-slate-400">សង្ខេប:</span>
              <span className="px-2 py-0.5 rounded-md bg-[#2AABEE]/15 text-[#0088CC] dark:text-[#2AABEE] font-mono font-bold">
                ជំហាន 1: {formatCountdownLabel(previewDurations.step1Seconds)}
              </span>
              {previewDurations.step2Enabled && (
                <>
                  <span className="text-slate-400">+</span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono font-bold">
                    ជំហាន 2 (Ads Visit): {formatCountdownLabel(previewDurations.step2Seconds)}
                  </span>
                </>
              )}
              <span className="text-slate-400">=</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                សរុប {formatCountdownLabel(previewDurations.totalSeconds)}
              </span>
            </div>
          </div>

          {/* Quick Duration Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">កំណត់រហ័ស:</span>
            {TIMER_QUICK_PRESETS.map((preset) => (
              <button
                key={preset.seconds}
                type="button"
                onClick={() => {
                  setCountdown(preset.seconds);
                  if (timerSplitMode === 'custom') {
                    setStep2Seconds(preset.seconds);
                  }
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] hover:border-[#0088CC] text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scroll Condition + Fallback URL + Save */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
          <div className="space-y-2">
            {step2Enabled && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireScroll}
                  onChange={(e) => setRequireScroll(e.target.checked)}
                  className="mt-0.5 accent-amber-600"
                />
                <span>
                  <span className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1">
                    <ArrowDownUp className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                    តម្រូវឱ្យ User អូសចុះឡើង (Scroll Down / Up) ទើបនាទីដើរ
                  </span>
                  <span className="block text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    ប្រសិនបើ User មិនអូសមើលការផ្សព្វផ្សាយចុះឡើងដូចមនុស្សពិតទេ នាទីនឹងផ្អាកដោយស្វ័យប្រវត្តិ។
                  </span>
                </span>
              </label>
            )}

            <label className="inline-flex items-center gap-2 px-1 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoRedirect}
                onChange={(e) => setAutoRedirect(e.target.checked)}
                className="accent-[#0088CC]"
              />
              <span>Auto-advance / Auto-open link after Step 1 countdown finishes</span>
            </label>
          </div>

          <div className="space-y-2.5">
            {step2Enabled && (
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#0088CC] dark:text-[#2AABEE]" />
                  Fallback Step 2 Ad Website URL (ជម្រើសបន្ថែម)
                </span>
                <input
                  type="url"
                  value={step2FallbackUrl}
                  onChange={(e) => setStep2FallbackUrl(e.target.value)}
                  placeholder="https://your-ad-landing-page.com (ប្រើពេលគ្មាន Ad URL)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] text-xs"
                />
              </label>
            )}

            <div className="flex items-center justify-end gap-3">
              {timerSavedNotice && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  បានរក្សាទុក!
                </span>
              )}
              <button
                type="button"
                disabled={savingTimer}
                onClick={() => void handleSavePreLinkTimer()}
                className="px-5 py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0077B3] text-white text-xs font-semibold whitespace-nowrap shadow-sm transition-colors"
              >
                {savingTimer ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកការកំណត់ Timer'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#17212B] border border-slate-200 dark:border-white/10">
          {(
            [
              { id: 'ads', label: `Unlimited Ads (${ads.length})` },
              { id: 'sponsors', label: `Sponsors (${sponsors.length})` },
              { id: 'promos', label: `Promo Videos (${promoVideos.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                subTab === tab.id
                  ? 'bg-[#0088CC] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            if (subTab === 'ads') {
              setAdIsNew(true);
              setAdForm({
                id: '',
                title: '',
                imageUrl: '',
                targetUrl: 'https://',
                ctaText: 'Visit Now',
                sizePreset: '728x90',
                customWidth: 0,
                customHeight: 0,
                placement: 'pre_link',
                inFeedInterval: 3,
                cssAnimation: 'none',
                isActive: true,
                startDate: '',
                endDate: '',
                clicks: 0,
              });
            } else if (subTab === 'sponsors') {
              setSponsorIsNew(true);
              setSponsorForm({
                id: '',
                name: '',
                tagline: '',
                tier: 'gold',
                imageUrl: '',
                targetUrl: 'https://',
                sizePreset: 'full_width',
                customWidth: 0,
                customHeight: 0,
                placement: 'pre_link',
                inFeedInterval: 3,
                isActive: true,
                clicks: 0,
              });
            } else {
              setPromoIsNew(true);
              setPromoForm({
                id: '',
                title: '',
                description: '',
                videoUrl: 'https://',
                embedUrl: '',
                thumbnailUrl: '',
                placement: 'both',
                isActive: true,
                clicks: 0,
              });
            }
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0077B3] text-white text-xs font-semibold whitespace-nowrap min-h-[42px]"
        >
          <Plus className="w-4 h-4" />
          Add {subTab === 'ads' ? 'Ad' : subTab === 'sponsors' ? 'Sponsor' : 'Promo Video'}
        </button>
      </div>

      {/* ==================== ADS TAB ==================== */}
      {subTab === 'ads' && (
        <div className="space-y-4">
          {adForm && (
            <form
              onSubmit={handleSaveAd}
              className="rounded-2xl border border-[#2AABEE]/40 bg-white dark:bg-[#17212B] p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-2.5">
                <h4 className="text-sm font-semibold">{adIsNew ? 'Create Ad Creative' : 'Edit Ad'}</h4>
                <button type="button" onClick={() => setAdForm(null)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={adForm.title}
                  onChange={(e) => setAdForm({ ...adForm, title: e.target.value })}
                  placeholder="Ad Title *"
                  className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                />
                <input
                  type="text"
                  required
                  value={adForm.targetUrl}
                  onChange={(e) => setAdForm({ ...adForm, targetUrl: e.target.value })}
                  placeholder="Target URL (https://... or #vip) *"
                  className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                />
                <input
                  type="text"
                  value={adForm.ctaText || ''}
                  onChange={(e) => setAdForm({ ...adForm, ctaText: e.target.value })}
                  placeholder="CTA Button Label (e.g. Visit Now)"
                  className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                />
                <select
                  value={adForm.placement}
                  onChange={(e) => setAdForm({ ...adForm, placement: e.target.value as AdPlacement })}
                  className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                >
                  <option value="pre_link">Placement: Pre-Link Ad Screen</option>
                  <option value="top_banner">Placement: Top Banner</option>
                  <option value="in_feed">Placement: In-Feed (every N posts)</option>
                  <option value="sticky_bottom">Placement: Sticky Bottom</option>
                  <option value="popup">Placement: Popup Modal</option>
                </select>
                <select
                  value={adForm.sizePreset}
                  onChange={(e) => setAdForm({ ...adForm, sizePreset: e.target.value as AdSizePreset })}
                  className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                >
                  <option value="full_width">Size: Full-Width</option>
                  <option value="728x90">Size: 728 × 90 Leaderboard</option>
                  <option value="300x250">Size: 300 × 250 Medium Rectangle</option>
                  <option value="320x50">Size: 320 × 50 Mobile Banner</option>
                  <option value="square">Size: Square</option>
                  <option value="popup">Size: Popup</option>
                  <option value="custom">Size: Custom Width × Height</option>
                </select>
                <select
                  value={adForm.cssAnimation || 'none'}
                  onChange={(e) => setAdForm({ ...adForm, cssAnimation: e.target.value as AdCssAnimation })}
                  className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                >
                  <option value="none">Animation: None</option>
                  <option value="subtle_pulse">Animation: Subtle Pulse</option>
                  <option value="float">Animation: Gentle Float</option>
                  <option value="shimmer">Animation: Shimmer Sweep</option>
                </select>
              </div>

              {adForm.sizePreset === 'custom' && (
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    value={adForm.customWidth || 0}
                    onChange={(e) => setAdForm({ ...adForm, customWidth: Number(e.target.value) })}
                    placeholder="Custom Width (px)"
                    className="px-3.5 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                  />
                  <input
                    type="number"
                    value={adForm.customHeight || 0}
                    onChange={(e) => setAdForm({ ...adForm, customHeight: Number(e.target.value) })}
                    placeholder="Custom Height (px)"
                    className="px-3.5 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {adForm.placement === 'in_feed' && (
                  <label className="text-xs space-y-1">
                    <span className="text-slate-500">Show every N posts</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={adForm.inFeedInterval || 3}
                      onChange={(e) => setAdForm({ ...adForm, inFeedInterval: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                    />
                  </label>
                )}
                <label className="text-xs space-y-1">
                  <span className="text-slate-500">Schedule Start (optional)</span>
                  <input
                    type="date"
                    value={adForm.startDate || ''}
                    onChange={(e) => setAdForm({ ...adForm, startDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                  />
                </label>
                <label className="text-xs space-y-1">
                  <span className="text-slate-500">Schedule End (optional)</span>
                  <input
                    type="date"
                    value={adForm.endDate || ''}
                    onChange={(e) => setAdForm({ ...adForm, endDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                  />
                </label>
              </div>

              <ImageSourceInput
                label="Banner Image or Animated .gif (URL or Free Upload)"
                value={adForm.imageUrl || ''}
                onChange={(val) => setAdForm({ ...adForm, imageUrl: val })}
              />

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={adForm.isActive}
                    onChange={(e) => setAdForm({ ...adForm, isActive: e.target.checked })}
                  />
                  <span>Active</span>
                </label>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="px-5 py-2.5 rounded-xl bg-[#0088CC] text-white text-sm font-semibold"
                >
                  {savingItem ? 'Saving...' : 'Save Ad'}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] divide-y divide-slate-200 dark:divide-white/10">
            {ads.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No ads created yet.</div>
            ) : (
              ads.map((ad) => (
                <div key={ad.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {ad.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {ad.placement} · {ad.sizePreset} · {ad.clicks.toLocaleString()} clicks ·{' '}
                      <span className={ad.isActive ? 'text-emerald-500' : 'text-slate-400'}>
                        {ad.isActive ? 'Active' : 'Paused'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void upsertAd({ ...ad, isActive: !ad.isActive }, false)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium"
                    >
                      {ad.isActive ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAdIsNew(false);
                        setAdForm({ ...ad });
                      }}
                      className="p-2 rounded-lg border border-slate-200 dark:border-white/10"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteAd(ad.id)}
                      className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== SPONSORS TAB ==================== */}
      {subTab === 'sponsors' && (
        <div className="space-y-4">
          {sponsorForm && (
            <form
              onSubmit={handleSaveSponsor}
              className="rounded-2xl border border-[#2AABEE]/40 bg-white dark:bg-[#17212B] p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-2.5">
                <h4 className="text-sm font-semibold">
                  {sponsorIsNew ? 'Add Channel Sponsor' : 'Edit Sponsor'}
                </h4>
                <button type="button" onClick={() => setSponsorForm(null)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={sponsorForm.name}
                  onChange={(e) => setSponsorForm({ ...sponsorForm, name: e.target.value })}
                  placeholder="Sponsor Brand Name *"
                  className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                />
                <input
                  type="url"
                  required
                  value={sponsorForm.targetUrl}
                  onChange={(e) => setSponsorForm({ ...sponsorForm, targetUrl: e.target.value })}
                  placeholder="Sponsor Website URL *"
                  className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                />
                <input
                  type="text"
                  value={sponsorForm.tagline || ''}
                  onChange={(e) => setSponsorForm({ ...sponsorForm, tagline: e.target.value })}
                  placeholder="Short sponsor description"
                  className="sm:col-span-2 px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                />
                <select
                  value={sponsorForm.tier}
                  onChange={(e) => setSponsorForm({ ...sponsorForm, tier: e.target.value as SponsorTier })}
                  className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                >
                  <option value="platinum">Tier: Platinum</option>
                  <option value="gold">Tier: Gold</option>
                  <option value="silver">Tier: Silver</option>
                  <option value="partner">Tier: Channel Partner</option>
                </select>
                <select
                  value={sponsorForm.placement}
                  onChange={(e) =>
                    setSponsorForm({ ...sponsorForm, placement: e.target.value as AdPlacement })
                  }
                  className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                >
                  <option value="pre_link">Placement: Pre-Link Screen</option>
                  <option value="in_feed">Placement: In-Feed</option>
                  <option value="top_banner">Placement: Top Banner</option>
                  <option value="sticky_bottom">Placement: Sticky Bottom</option>
                </select>
              </div>
              <ImageSourceInput
                label="Sponsor Logo / Banner / Animated GIF"
                value={sponsorForm.imageUrl || ''}
                onChange={(val) => setSponsorForm({ ...sponsorForm, imageUrl: val })}
              />
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={sponsorForm.isActive}
                    onChange={(e) => setSponsorForm({ ...sponsorForm, isActive: e.target.checked })}
                  />
                  <span>Active</span>
                </label>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="px-5 py-2.5 rounded-xl bg-[#0088CC] text-white text-sm font-semibold"
                >
                  {savingItem ? 'Saving...' : 'Save Sponsor'}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] divide-y divide-slate-200 dark:divide-white/10">
            {sponsors.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No sponsors added yet.</div>
            ) : (
              sponsors.map((sp) => (
                <div key={sp.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {sp.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {sp.tier} · {sp.placement} · {sp.clicks.toLocaleString()} clicks ·{' '}
                      <span className={sp.isActive ? 'text-emerald-500' : 'text-slate-400'}>
                        {sp.isActive ? 'Active' : 'Paused'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void upsertSponsor({ ...sp, isActive: !sp.isActive }, false)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium"
                    >
                      {sp.isActive ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSponsorIsNew(false);
                        setSponsorForm({ ...sp });
                      }}
                      className="p-2 rounded-lg border border-slate-200 dark:border-white/10"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteSponsor(sp.id)}
                      className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== PROMO VIDEOS TAB ==================== */}
      {subTab === 'promos' && (
        <div className="space-y-4">
          {promoForm && (
            <form
              onSubmit={handleSavePromo}
              className="rounded-2xl border border-[#2AABEE]/40 bg-white dark:bg-[#17212B] p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-2.5">
                <h4 className="text-sm font-semibold">
                  {promoIsNew ? 'Add Promotion Video Link' : 'Edit Promotion Video'}
                </h4>
                <button type="button" onClick={() => setPromoForm(null)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={promoForm.title}
                  onChange={(e) => setPromoForm({ ...promoForm, title: e.target.value })}
                  placeholder="Promo Video Title *"
                  className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                />
                <select
                  value={promoForm.placement}
                  onChange={(e) =>
                    setPromoForm({ ...promoForm, placement: e.target.value as PromoPlacement })
                  }
                  className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                >
                  <option value="both">Show In-Feed &amp; Pre-Link Screen</option>
                  <option value="pre_link">Pre-Link Ad Screen Only</option>
                  <option value="in_feed">Channel In-Feed Only</option>
                </select>
                <input
                  type="url"
                  required
                  value={promoForm.videoUrl}
                  onChange={(e) => setPromoForm({ ...promoForm, videoUrl: e.target.value })}
                  placeholder="YouTube / Shorts / TikTok / Promo URL (auto-embeds!) *"
                  className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                />
                <input
                  type="url"
                  value={promoForm.embedUrl || ''}
                  onChange={(e) => setPromoForm({ ...promoForm, embedUrl: e.target.value })}
                  placeholder="Optional Custom Embed URL (auto-converted for YouTube)"
                  className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
                />
              </div>
              <input
                type="text"
                value={promoForm.description || ''}
                onChange={(e) => setPromoForm({ ...promoForm, description: e.target.value })}
                placeholder="Short description"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
              />
              <ImageSourceInput
                label="Fallback Thumbnail (used if no embed iframe URL)"
                value={promoForm.thumbnailUrl || ''}
                onChange={(val) => setPromoForm({ ...promoForm, thumbnailUrl: val })}
              />
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={promoForm.isActive}
                    onChange={(e) => setPromoForm({ ...promoForm, isActive: e.target.checked })}
                  />
                  <span>Active</span>
                </label>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="px-5 py-2.5 rounded-xl bg-[#0088CC] text-white text-sm font-semibold"
                >
                  {savingItem ? 'Saving...' : 'Save Promo Video'}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] divide-y divide-slate-200 dark:divide-white/10">
            {promoVideos.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No promotion video links configured yet.
              </div>
            ) : (
              promoVideos.map((pr) => (
                <div key={pr.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {pr.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {pr.placement} · {pr.clicks.toLocaleString()} clicks ·{' '}
                      <span className={pr.isActive ? 'text-emerald-500' : 'text-slate-400'}>
                        {pr.isActive ? 'Active' : 'Paused'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void upsertPromoVideo({ ...pr, isActive: !pr.isActive }, false)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium"
                    >
                      {pr.isActive ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPromoIsNew(false);
                        setPromoForm({ ...pr });
                      }}
                      className="p-2 rounded-lg border border-slate-200 dark:border-white/10"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deletePromoVideo(pr.id)}
                      className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
