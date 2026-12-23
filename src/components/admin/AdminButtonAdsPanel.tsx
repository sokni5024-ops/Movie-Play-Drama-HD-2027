import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  Eye,
  Film,
  Megaphone,
  Save,
  ShieldCheck,
  Sparkles,
  Timer,
} from 'lucide-react';
import {
  BUTTON_AD_GATE_CATALOG,
  getButtonAdGateRule,
  normalizeButtonAdGates,
} from '../../lib/buttonAdGates';
import { saveChannelSettings } from '../../lib/firestoreService';
import { ButtonAdGateModal } from '../ButtonAdGateModal';
import type {
  AdItem,
  ButtonAdGateKey,
  ButtonAdGateRule,
  ButtonAdGatesConfig,
  ChannelSettings,
  PromoVideoItem,
  SponsorItem,
} from '../../types/models';

interface AdminButtonAdsPanelProps {
  settings: ChannelSettings;
  ads: AdItem[];
  sponsors: SponsorItem[];
  promoVideos: PromoVideoItem[];
  /** When set, shows a compact inline editor strictly for one feature button (e.g. Video Downloader or NTB Video Translate). */
  focusKey?: ButtonAdGateKey;
}

const TIMER_PRESETS = [0, 5, 10, 15, 30, 60];
const COOLDOWN_PRESETS = [
  { label: 'រាល់ដង (0m)', value: 0 },
  { label: '5 នាទី', value: 5 },
  { label: '15 នាទី', value: 15 },
  { label: '30 នាទី', value: 30 },
  { label: '1 ម៉ោង', value: 60 },
];

export const AdminButtonAdsPanel: React.FC<AdminButtonAdsPanelProps> = ({
  settings,
  ads,
  sponsors,
  promoVideos,
  focusKey,
}) => {
  const [config, setConfig] = useState<ButtonAdGatesConfig>(() =>
    normalizeButtonAdGates(settings.buttonAdGates)
  );
  const [expandedKey, setExpandedKey] = useState<ButtonAdGateKey | null>(
    focusKey || 'video_downloader'
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState<ButtonAdGateKey | null>(null);

  useEffect(() => {
    setConfig(normalizeButtonAdGates(settings.buttonAdGates));
  }, [settings.buttonAdGates]);

  const updateRule = (key: ButtonAdGateKey, patch: Partial<ButtonAdGateRule>) => {
    setConfig((prev) => {
      const current = getButtonAdGateRule(prev, key);
      const nextRule: ButtonAdGateRule = { ...current, ...patch };
      return {
        ...prev,
        // Automatically enable master toggle when turning a focused button gate ON
        enabled: patch.enabled ? true : prev.enabled,
        rules: {
          ...prev.rules,
          [key]: nextRule,
        },
      };
    });
  };

  const toggleSelectedId = (
    key: ButtonAdGateKey,
    field: 'selectedAdIds' | 'selectedSponsorIds' | 'selectedPromoIds',
    id: string
  ) => {
    const current = getButtonAdGateRule(config, key);
    const list = current[field];
    const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    updateRule(key, { [field]: next });
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      await saveChannelSettings({
        ...settings,
        buttonAdGates: normalizeButtonAdGates(config),
      });
      setSavedMsg('បានរក្សាទុកការកំណត់ Ads & Promotion Video តាមប៊ូតុងរួចរាល់!');
      setTimeout(() => setSavedMsg(null), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save button ad gates.');
    } finally {
      setSaving(false);
    }
  };

  const entries = focusKey
    ? BUTTON_AD_GATE_CATALOG.filter((e) => e.key === focusKey)
    : BUTTON_AD_GATE_CATALOG;

  const activeAds = ads.filter((a) => a.isActive);
  const activeSponsors = sponsors.filter((s) => s.isActive);
  const activePromos = promoVideos.filter((p) => p.isActive);

  const enabledCount = BUTTON_AD_GATE_CATALOG.filter(
    (e) => getButtonAdGateRule(config, e.key).enabled
  ).length;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Megaphone className="w-4 h-4 text-[#FF2E4D] shrink-0" />
            <span>
              {focusKey
                ? 'Ads & Promotion Video សម្រាប់ប៊ូតុងនេះ'
                : 'Ads & Promotion Video តាមប៊ូតុងសំខាន់ៗ (Button Ad Gates)'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {focusKey
              ? 'ជ្រើសរើស Ads, Sponsors ឬ Promotion Video ដោយសេរី — វានឹងបង្ហាញមុនពេល User ចុចបើកមុខងារនេះ។'
              : `កំណត់ Ads & Promotion Video ដោយសេរីលើប៊ូតុង Feature ទាំង ២ និងគ្រប់ប៊ូតុងសំខាន់ៗ (${enabledCount}/${BUTTON_AD_GATE_CATALOG.length} បើកដំណើរការ)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!focusKey && (
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                className="rounded accent-[#FF2E4D]"
              />
              <span>{config.enabled ? 'Master: ON' : 'Master: OFF'}</span>
            </label>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0088CC] hover:bg-[#0077B3] text-white text-xs font-bold disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Button Ads'}</span>
          </button>
        </div>
      </div>

      {savedMsg && (
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 rounded-xl">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="text-xs font-semibold text-rose-500 bg-rose-500/10 border border-rose-500/25 px-3 py-2 rounded-xl">
          {errorMsg}
        </div>
      )}

      {/* Button Rule Cards */}
      <div className="space-y-3">
        {entries.map((entry) => {
          const rule = getButtonAdGateRule(config, entry.key);
          const isExpanded = Boolean(focusKey) || expandedKey === entry.key;

          return (
            <div
              key={entry.key}
              className={`rounded-2xl border transition-colors ${
                rule.enabled && config.enabled
                  ? 'border-[#FF2E4D]/40 bg-[#FF2E4D]/[0.03]'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0E1621]'
              }`}
            >
              {/* Row Summary */}
              <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    focusKey ? undefined : setExpandedKey(isExpanded ? null : entry.key)
                  }
                  className="flex-1 min-w-[200px] text-left space-y-0.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      {entry.labelKm}
                    </span>
                    {entry.group === 'features' && (
                      <span className="px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-700 dark:text-violet-300 text-[10px] font-bold">
                        Feature
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        rule.enabled && config.enabled
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {rule.enabled && config.enabled
                        ? `ON · ${rule.countdownSeconds}s`
                        : 'OFF'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {entry.descriptionKm}
                  </p>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewKey(entry.key)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] hover:border-[#0088CC]/50 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#0088CC]" />
                    <span>Preview</span>
                  </button>

                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) => updateRule(entry.key, { enabled: e.target.checked })}
                      className="rounded accent-[#FF2E4D]"
                    />
                    <span>{rule.enabled ? 'ON' : 'OFF'}</span>
                  </label>

                  {!focusKey && (
                    <button
                      type="button"
                      onClick={() => setExpandedKey(isExpanded ? null : entry.key)}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10"
                      aria-label="Toggle button settings"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  )}
                </div>
              </div>

              {/* Expanded Configuration */}
              {isExpanded && (
                <div className="px-3.5 pb-4 pt-3 border-t border-slate-200/80 dark:border-white/10 space-y-4">
                  {/* Timing & Bypass */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <Timer className="w-3.5 h-3.5 text-[#FF2E4D]" />
                        <span>រយៈពេលរង់ចាំ (Countdown Seconds)</span>
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={180}
                          value={rule.countdownSeconds}
                          onChange={(e) =>
                            updateRule(entry.key, {
                              countdownSeconds: Math.max(0, Math.min(180, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-20 px-2.5 py-1.5 text-xs font-mono font-bold rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#17212B]"
                        />
                        {TIMER_PRESETS.map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => updateRule(entry.key, { countdownSeconds: sec })}
                            className={`px-2 py-1 rounded-lg text-[11px] font-mono font-semibold border ${
                              rule.countdownSeconds === sec
                                ? 'bg-[#FF2E4D] border-[#FF2E4D] text-white'
                                : 'bg-white dark:bg-[#17212B] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {sec}s
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                        <span>បង្ហាញម្តងទៀតក្រោយ (Cooldown)</span>
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {COOLDOWN_PRESETS.map((preset) => (
                          <button
                            key={preset.value}
                            type="button"
                            onClick={() => updateRule(entry.key, { cooldownMinutes: preset.value })}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                              rule.cooldownMinutes === preset.value
                                ? 'bg-[#0088CC] border-[#0088CC] text-white'
                                : 'bg-white dark:bg-[#17212B] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Bypass & Creative Type Toggles */}
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.showPromoVideos}
                        onChange={(e) => updateRule(entry.key, { showPromoVideos: e.target.checked })}
                        className="rounded accent-[#FF2E4D]"
                      />
                      <Film className="w-3.5 h-3.5 text-[#FF2E4D]" />
                      <span>Promotion Videos ({activePromos.length})</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.showAds}
                        onChange={(e) => updateRule(entry.key, { showAds: e.target.checked })}
                        className="rounded accent-[#0088CC]"
                      />
                      <Megaphone className="w-3.5 h-3.5 text-[#0088CC]" />
                      <span>Ads ({activeAds.length})</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.showSponsors}
                        onChange={(e) => updateRule(entry.key, { showSponsors: e.target.checked })}
                        className="rounded accent-amber-500"
                      />
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Sponsors ({activeSponsors.length})</span>
                    </label>
                    <span className="hidden sm:inline text-slate-300 dark:text-white/15">|</span>
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.vipBypass}
                        onChange={(e) => updateRule(entry.key, { vipBypass: e.target.checked })}
                        className="rounded accent-amber-500"
                      />
                      <Crown className="w-3.5 h-3.5 text-amber-500" />
                      <span>VIP រំលង Ads</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.adminBypass}
                        onChange={(e) => updateRule(entry.key, { adminBypass: e.target.checked })}
                        className="rounded accent-emerald-500"
                      />
                      <span>Admin រំលង Ads</span>
                    </label>
                  </div>

                  {/* Specific Creative Multi-Select Pickers (Empty = Auto-Rotate ALL Active) */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* Promotion Videos Picker */}
                    {rule.showPromoVideos && (
                      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          <span>ជ្រើស Promo Video</span>
                          <button
                            type="button"
                            onClick={() => updateRule(entry.key, { selectedPromoIds: [] })}
                            className="text-[10px] text-[#0088CC] hover:underline"
                          >
                            {rule.selectedPromoIds.length === 0 ? 'Auto ទាំងអស់' : 'Reset Auto'}
                          </button>
                        </div>
                        <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                          {activePromos.length === 0 ? (
                            <p className="text-[11px] text-slate-400">គ្មាន Promo Video សកម្មទេ</p>
                          ) : (
                            activePromos.map((pr) => (
                              <label
                                key={pr.id}
                                className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={rule.selectedPromoIds.includes(pr.id)}
                                  onChange={() =>
                                    toggleSelectedId(entry.key, 'selectedPromoIds', pr.id)
                                  }
                                  className="rounded accent-[#FF2E4D]"
                                />
                                <span className="truncate">{pr.title}</span>
                              </label>
                            ))
                          )}
                        </div>
                      </div>
                    )}

                    {/* Ads Picker */}
                    {rule.showAds && (
                      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          <span>ជ្រើស Ads</span>
                          <button
                            type="button"
                            onClick={() => updateRule(entry.key, { selectedAdIds: [] })}
                            className="text-[10px] text-[#0088CC] hover:underline"
                          >
                            {rule.selectedAdIds.length === 0 ? 'Auto ទាំងអស់' : 'Reset Auto'}
                          </button>
                        </div>
                        <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                          {activeAds.length === 0 ? (
                            <p className="text-[11px] text-slate-400">គ្មាន Ads សកម្មទេ</p>
                          ) : (
                            activeAds.map((ad) => (
                              <label
                                key={ad.id}
                                className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={rule.selectedAdIds.includes(ad.id)}
                                  onChange={() =>
                                    toggleSelectedId(entry.key, 'selectedAdIds', ad.id)
                                  }
                                  className="rounded accent-[#0088CC]"
                                />
                                <span className="truncate">{ad.title}</span>
                              </label>
                            ))
                          )}
                        </div>
                      </div>
                    )}

                    {/* Sponsors Picker */}
                    {rule.showSponsors && (
                      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          <span>ជ្រើស Sponsors</span>
                          <button
                            type="button"
                            onClick={() => updateRule(entry.key, { selectedSponsorIds: [] })}
                            className="text-[10px] text-[#0088CC] hover:underline"
                          >
                            {rule.selectedSponsorIds.length === 0 ? 'Auto ទាំងអស់' : 'Reset Auto'}
                          </button>
                        </div>
                        <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                          {activeSponsors.length === 0 ? (
                            <p className="text-[11px] text-slate-400">គ្មាន Sponsor សកម្មទេ</p>
                          ) : (
                            activeSponsors.map((sp) => (
                              <label
                                key={sp.id}
                                className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={rule.selectedSponsorIds.includes(sp.id)}
                                  onChange={() =>
                                    toggleSelectedId(entry.key, 'selectedSponsorIds', sp.id)
                                  }
                                  className="rounded accent-amber-500"
                                />
                                <span className="truncate">{sp.name}</span>
                              </label>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Live Preview Modal */}
      <ButtonAdGateModal
        open={Boolean(previewKey)}
        gateKey={previewKey}
        rule={previewKey ? getButtonAdGateRule(config, previewKey) : null}
        ads={ads}
        sponsors={sponsors}
        promoVideos={promoVideos}
        rotationEpoch={0}
        previewMode
        onClickAd={() => {}}
        onClickSponsor={() => {}}
        onClickPromo={() => {}}
        onOpenVip={() => {}}
        onProceed={() => setPreviewKey(null)}
        onClose={() => setPreviewKey(null)}
      />
    </div>
  );
};
