import React, { useState } from 'react';
import { Edit3, Plus, Timer, Trash2, X } from 'lucide-react';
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
import { ImageSourceInput } from '../ImageSourceInput';
import type {
  AdCssAnimation,
  AdItem,
  AdPlacement,
  AdSizePreset,
  ChannelSettings,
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

export const AdminMonetizationTab: React.FC<AdminMonetizationTabProps> = ({
  settings,
  ads,
  sponsors,
  promoVideos,
}) => {
  const [subTab, setSubTab] = useState<'ads' | 'sponsors' | 'promos'>('ads');
  const [countdown, setCountdown] = useState(settings.preLinkCountdownSeconds);
  const [autoRedirect, setAutoRedirect] = useState(Boolean(settings.autoRedirectAfterCountdown));
  const [savingTimer, setSavingTimer] = useState(false);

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
    try {
      await saveChannelSettings({
        ...settings,
        preLinkCountdownSeconds: countdown,
        autoRedirectAfterCountdown: autoRedirect,
      });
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
      {/* Pre-Link Ad Countdown Global Config */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#2AABEE]/15 text-[#0088CC] dark:text-[#2AABEE] flex items-center justify-center shrink-0">
            <Timer className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Pre-Link Ad Countdown Timer
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Applies when Free Users click any movie or episode title. VIP users always skip immediately.
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-medium">
            <span>Seconds:</span>
            <input
              type="number"
              min={0}
              max={60}
              value={countdown}
              onChange={(e) => setCountdown(Number(e.target.value))}
              className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] font-mono text-sm"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              checked={autoRedirect}
              onChange={(e) => setAutoRedirect(e.target.checked)}
            />
            <span>Auto-open link after countdown</span>
          </label>
          <button
            type="button"
            disabled={savingTimer}
            onClick={() => void handleSavePreLinkTimer()}
            className="px-4 py-2 rounded-xl bg-[#0088CC] hover:bg-[#0077B3] text-white text-xs font-semibold whitespace-nowrap"
          >
            {savingTimer ? 'Saving...' : 'Save Timer'}
          </button>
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
