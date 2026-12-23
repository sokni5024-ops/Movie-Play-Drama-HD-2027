import React, { useEffect, useMemo, useState } from 'react';
import {
  Crown,
  Eye,
  EyeOff,
  Globe,
  Languages,
  Lock,
  Play,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import {
  fetchVideoTranslateTarget,
  quickToggleVideoTranslateLock,
  resetTranslateDailyUsageAdmin,
  saveChannelSettings,
  saveVideoTranslateTargetAdmin,
  subscribeTranslateDailyUsage,
} from '../../lib/firestoreService';
import { getTodayDateKey } from '../../lib/quotaGuard';
import {
  hashDownloaderPin,
  isAiStudioEditorUrl,
  maskUrlForPreview,
  sanitizeDownloaderTargetUrl,
} from '../../lib/videoDownloaderConfig';
import {
  DEFAULT_VIDEO_TRANSLATE_URL,
  normalizeVideoTranslateConfig,
} from '../../lib/videoTranslateConfig';
import { VideoTranslateModal } from '../VideoTranslateModal';
import { AdminButtonAdsPanel } from './AdminButtonAdsPanel';
import type {
  AdItem,
  ChannelSettings,
  PromoVideoItem,
  SponsorItem,
  VideoDownloaderAccessMode,
  VideoDownloaderConfig,
} from '../../types/models';

interface AdminVideoTranslateTabProps {
  settings: ChannelSettings;
  ads?: AdItem[];
  sponsors?: SponsorItem[];
  promoVideos?: PromoVideoItem[];
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

const ACCESS_MODE_OPTIONS: Array<{
  id: VideoDownloaderAccessMode;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'public',
    label: 'សាធារណៈ (Public)',
    desc: 'អ្នកទស្សនាទាំងអស់អាចបើកប្រើលើវេបសាយ (បើមិនលាក់)។',
    icon: <Globe className="w-4 h-4 text-emerald-500" />,
  },
  {
    id: 'vip_only',
    label: 'សម្រាប់តែ VIP',
    desc: 'តម្រូវឱ្យមាន VIP Pass សកម្មទើបបើកប្រើបាន។',
    icon: <Crown className="w-4 h-4 text-amber-500" />,
  },
  {
    id: 'pin_lock',
    label: 'ចាក់សោ PIN (4–8 ខ្ទង់)',
    desc: 'តម្រូវឱ្យបញ្ចូលលេខកូដសម្ងាត់មុនពេលបើកប្រើ។',
    icon: <Lock className="w-4 h-4 text-violet-500" />,
  },
  {
    id: 'admin_only',
    label: 'សម្រាប់តែ Admin',
    desc: 'ចាក់សោតំណ និងបិទបាំងទាំងស្រុងពីអ្នកទស្សនាទូទៅ។',
    icon: <ShieldAlert className="w-4 h-4 text-rose-500" />,
  },
];

export const AdminVideoTranslateTab: React.FC<AdminVideoTranslateTabProps> = ({
  settings,
  ads = [],
  sponsors = [],
  promoVideos = [],
  onNotify,
}) => {
  const [config, setConfig] = useState<VideoDownloaderConfig>(() =>
    normalizeVideoTranslateConfig(settings.videoTranslateConfig)
  );
  const [targetUrl, setTargetUrl] = useState(DEFAULT_VIDEO_TRANSLATE_URL);
  const [backupUrl, setBackupUrl] = useState('');
  const [showPrimaryUrl, setShowPrimaryUrl] = useState(false);
  const [showBackupUrl, setShowBackupUrl] = useState(false);

  const [newPin, setNewPin] = useState('');
  const [clearPin, setClearPin] = useState(false);

  const [loadingTarget, setLoadingTarget] = useState(true);
  const [saving, setSaving] = useState(false);
  const [togglingLock, setTogglingLock] = useState(false);
  const [resettingDaily, setResettingDaily] = useState(false);
  const [todayKey] = useState(() => getTodayDateKey());
  const [todayUsedCount, setTodayUsedCount] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);

  useEffect(() => {
    setConfig(normalizeVideoTranslateConfig(settings.videoTranslateConfig));
  }, [settings.videoTranslateConfig]);

  useEffect(() => {
    return subscribeTranslateDailyUsage(todayKey, (usage) => {
      setTodayUsedCount(usage.usedCount);
    });
  }, [todayKey]);

  useEffect(() => {
    let cancelled = false;
    setLoadingTarget(true);
    void fetchVideoTranslateTarget()
      .then((res) => {
        if (cancelled) return;
        setTargetUrl(res?.targetUrl || DEFAULT_VIDEO_TRANSLATE_URL);
        setBackupUrl(res?.backupUrl || '');
      })
      .catch(() => {
        if (!cancelled) setTargetUrl(DEFAULT_VIDEO_TRANSLATE_URL);
      })
      .finally(() => {
        if (!cancelled) setLoadingTarget(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const primaryValid = Boolean(sanitizeDownloaderTargetUrl(targetUrl));
  const backupValid = !backupUrl.trim() || Boolean(sanitizeDownloaderTargetUrl(backupUrl));
  const primaryIsAiStudio = isAiStudioEditorUrl(targetUrl);
  const backupIsEmbeddable = Boolean(
    sanitizeDownloaderTargetUrl(backupUrl) && !isAiStudioEditorUrl(backupUrl)
  );

  const previewSettings = useMemo<ChannelSettings>(
    () => ({
      ...settings,
      videoTranslateConfig: config,
    }),
    [settings, config]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLocalSuccess(null);

    const cleanPrimary = sanitizeDownloaderTargetUrl(targetUrl);
    if (!cleanPrimary) {
      setLocalError('សូមបញ្ចូលតំណ HTTPS ត្រឹមត្រូវសម្រាប់ Primary URL (ឧ. https://...)។');
      return;
    }
    const cleanBackup = backupUrl.trim() ? sanitizeDownloaderTargetUrl(backupUrl) : '';
    if (backupUrl.trim() && !cleanBackup) {
      setLocalError('Backup / Deployed URL ត្រូវតែផ្តើមដោយ https:// ។');
      return;
    }

    let nextPinHash = clearPin ? '' : config.pinHash;
    if (newPin.trim()) {
      if (!/^\d{4,8}$/.test(newPin.trim())) {
        setLocalError('លេខកូដ PIN ត្រូវតែជាលេខពី ៤ ដល់ ៨ ខ្ទង់។');
        return;
      }
      nextPinHash = await hashDownloaderPin(newPin.trim());
    }

    if (config.accessMode === 'pin_lock' && !nextPinHash) {
      setLocalError('សូមកំណត់លេខកូដ PIN (4–8 ខ្ទង់) នៅពេលជ្រើសរើស PIN Lock។');
      return;
    }

    const nextConfig = normalizeVideoTranslateConfig({
      ...config,
      pinHash: nextPinHash,
    });

    setSaving(true);
    try {
      await saveVideoTranslateTargetAdmin({
        targetUrl: cleanPrimary,
        backupUrl: cleanBackup,
      });
      await saveChannelSettings({
        ...settings,
        videoTranslateConfig: nextConfig,
      });
      setConfig(nextConfig);
      setNewPin('');
      setClearPin(false);
      const msg = 'បានរក្សាទុកការកំណត់ NTB Video Translate និងតំណឯកជនដោយសុវត្ថិភាព!';
      setLocalSuccess(msg);
      onNotify?.(msg, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'មិនអាចរក្សាទុកការកំណត់បានទេ។';
      setLocalError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const isUnlockedForUsers =
    config.enabled && !config.isHidden && config.accessMode !== 'admin_only';
  const dailyLimitVal = Math.max(1, config.dailyMaxUsers || 100);
  const dailyPct = Math.min(100, Math.round((todayUsedCount / dailyLimitVal) * 100));

  const handleInstantToggleLock = async () => {
    setTogglingLock(true);
    setLocalError(null);
    setLocalSuccess(null);
    try {
      const nextUnlock = !isUnlockedForUsers;
      await quickToggleVideoTranslateLock(settings, nextUnlock);
      setConfig((prev) => ({
        ...prev,
        enabled: nextUnlock ? true : prev.enabled,
        isHidden: !nextUnlock,
        accessMode: nextUnlock
          ? prev.accessMode === 'admin_only'
            ? 'public'
            : prev.accessMode
          : 'admin_only',
      }));
      const msg = nextUnlock
        ? 'បានដោះសោរ! ឥឡូវអ្នកទស្សនាទូទៅអាចឃើញ និងប្រើ NTB Video Translate លើវេបសាយបានហើយ។'
        : 'បានចាក់សោរ! NTB Video Translate ត្រូវបានលាក់ពីអ្នកទស្សនាទូទៅ (Admin នៅតែប្រើបាន)។';
      setLocalSuccess(msg);
      onNotify?.(msg, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'មិនអាចប្តូរស្ថានភាពសោរបានទេ។';
      setLocalError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setTogglingLock(false);
    }
  };

  const handleResetTodayUsage = async () => {
    setResettingDaily(true);
    try {
      await resetTranslateDailyUsageAdmin(todayKey);
      setTodayUsedCount(0);
      const msg = `បាន Reset ចំនួនអ្នកប្រើថ្ងៃនេះ (${todayKey}) ទៅ 0 វិញរួចរាល់!`;
      setLocalSuccess(msg);
      onNotify?.(msg, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'មិនអាច Reset ចំនួនថ្ងៃនេះបានទេ។';
      setLocalError(msg);
    } finally {
      setResettingDaily(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-violet-500/15 border border-violet-500/35 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
            <Languages className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Video Translate Manager (NTB Video Translate)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              គ្រប់គ្រងសោរបើក/បិទឱ្យ User ប្រើ, កំណត់ចំនួនអ្នកប្រើប្រចាំថ្ងៃស្វ័យប្រវត្តិ និងប្រព័ន្ធការពារឯកជនភាព។
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
        >
          <Play className="w-4 h-4" />
          <span>សាកល្បងបើកមើល (Live Preview)</span>
        </button>
      </div>

      {/* 1-Tap Lock / Unlock Master Control */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          isUnlockedForUsers
            ? 'border-emerald-500/40 bg-emerald-500/10'
            : 'border-amber-500/40 bg-amber-500/10'
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              isUnlockedForUsers ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-slate-950'
            }`}
          >
            {isUnlockedForUsers ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {isUnlockedForUsers
                ? '🔓 កំពុងបើកឱ្យ User ប្រើប្រាស់ (Unlocked — Public Visible)'
                : '🔒 កំពុងចាក់សោរ / លាក់ពី User (Locked — Admin Only)'}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {isUnlockedForUsers
                ? 'អ្នកទស្សនាទាំងអស់ឃើញប៊ូតុង Translate ក្បែរ Downloader នៅលើ Header, Sidebar និង Feed Tabs ហើយ។'
                : 'បច្ចុប្បន្ន User ទូទៅមើលមិនឃើញកន្លែង Translate ទេ។ ចុចប៊ូតុងខាងស្តាំដើម្បីដោះសោរភ្លាមៗ!'}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={togglingLock}
          onClick={() => void handleInstantToggleLock()}
          className={`min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-50 ${
            isUnlockedForUsers
              ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
          }`}
        >
          {togglingLock ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : isUnlockedForUsers ? (
            <Lock className="w-4 h-4" />
          ) : (
            <Unlock className="w-4 h-4" />
          )}
          <span>{isUnlockedForUsers ? 'ចាក់សោរពី User' : 'ដោះសោរឱ្យ User ប្រើ'}</span>
        </button>
      </div>

      <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
        {localError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-medium text-rose-700 dark:text-rose-200">
            {localError}
          </div>
        )}
        {localSuccess && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-700 dark:text-emerald-200">
            {localSuccess}
          </div>
        )}

        {/* Daily User Limit */}
        <section className="rounded-2xl border border-violet-500/35 bg-white dark:bg-[#17212B] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-violet-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                កំណត់ចំនួនអ្នកប្រើប្រាស់ប្រចាំថ្ងៃ (Auto Daily Limit &amp; Reset)
              </h3>
            </div>
            <button
              type="button"
              disabled={resettingDaily}
              onClick={() => void handleResetTodayUsage()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] hover:bg-slate-100 dark:hover:bg-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${resettingDaily ? 'animate-spin' : ''}`} />
              <span>Reset ថ្ងៃនេះ</span>
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                អ្នកចូលប្រើថ្ងៃនេះ ({todayKey})
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                {todayUsedCount} / {config.dailyUserLimitEnabled ? dailyLimitVal : '∞'} នាក់
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  !config.dailyUserLimitEnabled
                    ? 'bg-violet-500 w-1/5'
                    : dailyPct >= 100
                    ? 'bg-rose-500'
                    : dailyPct >= 80
                    ? 'bg-amber-500'
                    : 'bg-violet-500'
                }`}
                style={
                  config.dailyUserLimitEnabled ? { width: `${Math.max(4, dailyPct)}%` } : undefined
                }
              />
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {config.dailyUserLimitEnabled
                ? dailyPct >= 100
                  ? '⚠ ពេញកំណត់ថ្ងៃនេះហើយ — ប្រព័ន្ធនឹង Reset ទៅ 0 ដោយស្វ័យប្រវត្តិនៅម៉ោង 00:00 ថ្ងៃស្អែក។'
                  : 'រាប់ 1 ឧបករណ៍ = 1 នាក់/ថ្ងៃ (Reset ស្វ័យប្រវត្តិរៀងរាល់ម៉ោង 00:00)។'
                : 'បច្ចុប្បន្នកំពុងបើកឱ្យចូលប្រើគ្មានដែនកំណត់ (Unlimited)។'}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(config.dailyUserLimitEnabled)}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, dailyUserLimitEnabled: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-violet-600"
              />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  បើកកំណត់ចំនួនមនុស្សប្រចាំថ្ងៃ
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  បិទទ្វារស្វ័យប្រវត្តិពេលគ្រប់ចំនួន ហើយបើកវិញម៉ោង 00:00។
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] cursor-pointer">
              <input
                type="checkbox"
                checked={config.vipBypassDailyLimit !== false}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, vipBypassDailyLimit: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-amber-500"
              />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  សមាជិក VIP ចូលបានជានិច្ច
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  VIP Pass នៅតែប្រើបានទោះចំនួន Free ពេញកំណត់ថ្ងៃនេះ។
                </div>
              </div>
            </label>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              ចំនួនមនុស្សអតិបរមាក្នុង ១ ថ្ងៃ (Unique Users / Day)
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {[20, 50, 100, 300, 500, 1000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      dailyUserLimitEnabled: true,
                      dailyMaxUsers: preset,
                    }))
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border transition-colors ${
                    config.dailyMaxUsers === preset && config.dailyUserLimitEnabled
                      ? 'bg-violet-600 border-violet-600 text-white'
                      : 'bg-slate-50 dark:bg-[#0E1621] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={100000}
                value={config.dailyMaxUsers || 100}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    dailyMaxUsers: Math.max(1, Math.min(100000, Math.round(Number(e.target.value) || 1))),
                  }))
                }
                className="w-28 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
          </div>
        </section>

        {/* 1. Visibility */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            ១. ការបើក / បិទ និងការលាក់បាំង (Visibility)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] cursor-pointer">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => setConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
                className="mt-0.5 w-4 h-4 accent-emerald-600"
              />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  បើកដំណើរការ Feature នេះ
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  បើបិទ អ្នកទស្សនាទូទៅមិនអាចអានតំណ ឬបើកប្រើបានទេ។
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] cursor-pointer">
              <input
                type="checkbox"
                checked={config.isHidden}
                onChange={(e) => setConfig((prev) => ({ ...prev, isHidden: e.target.checked }))}
                className="mt-0.5 w-4 h-4 accent-rose-600"
              />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  លាក់ប៊ូតុងពីមុខវេបសាយ (Hide from Public)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  លាក់ប៊ូតុងចេញពីអ្នកទស្សនាទូទៅ (នៅតែបើកឃើញសម្រាប់ Admin)។
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] cursor-pointer">
              <input
                type="checkbox"
                checked={config.showInHeader}
                onChange={(e) => setConfig((prev) => ({ ...prev, showInHeader: e.target.checked }))}
                className="mt-0.5 w-4 h-4 accent-violet-600"
              />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  បង្ហាញលើ Header Bar
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  បង្ហាញប៊ូតុងខ្លីក្បែរ Downloader លើរបារខាងលើ។
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] cursor-pointer">
              <input
                type="checkbox"
                checked={config.showInSidebar}
                onChange={(e) => setConfig((prev) => ({ ...prev, showInSidebar: e.target.checked }))}
                className="mt-0.5 w-4 h-4 accent-violet-600"
              />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  បង្ហាញកាតលើ Sidebar
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  បង្ហាញកាតបើកប្រើរហ័សនៅក្រោមកាត Downloader។
                </div>
              </div>
            </label>
          </div>
        </section>

        {/* 2. Private URL Vault */}
        <section className="rounded-2xl border border-violet-500/35 bg-white dark:bg-[#17212B] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-violet-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ២. តំណឯកជន (Private URL Vault)
              </h3>
            </div>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-700 dark:text-violet-300">
              {loadingTarget ? 'Loading...' : maskUrlForPreview(targetUrl)}
            </span>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            តំណទាំងនេះត្រូវបានរក្សាទុកដាច់ដោយឡែកក្នុងឯកសារឯកជន (<code className="font-mono">private_tools/video_translate</code>)។ ប្រសិនបើ Admin បិទ លាក់ ឬកំណត់ Admin Only អ្នកដទៃមិនអាចទាញតំណនេះបានឡើយ។
          </p>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              តំណគោល (Primary HTTPS URL)
            </label>
            <div className="flex items-center gap-2">
              <input
                type={showPrimaryUrl ? 'text' : 'password'}
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://..."
                autoComplete="off"
                spellCheck={false}
                className={`flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border bg-slate-50 dark:bg-[#0E1621] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                  primaryValid
                    ? 'border-slate-300 dark:border-white/15 focus:ring-violet-500/40'
                    : 'border-rose-500 focus:ring-rose-500/40'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPrimaryUrl((v) => !v)}
                aria-label={showPrimaryUrl ? 'Hide primary URL' : 'Show primary URL'}
                className="w-10 h-10 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0"
              >
                {showPrimaryUrl ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {!primaryValid && (
              <p className="text-[11px] text-rose-500">តំណត្រូវតែផ្តើមដោយ https:// ត្រឹមត្រូវ។</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              តំណ Published / Vercel URL (ណែនាំបំផុត · បង្ហាញផ្ទាល់ 100% គ្មាន Address Bar &amp; គ្មាន Remix)
            </label>
            <div className="flex items-center gap-2">
              <input
                type={showBackupUrl ? 'text' : 'password'}
                value={backupUrl}
                onChange={(e) => setBackupUrl(e.target.value)}
                placeholder="https://your-translate.run.app ឬ https://your-translate.vercel.app"
                autoComplete="off"
                spellCheck={false}
                className={`flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border bg-slate-50 dark:bg-[#0E1621] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                  backupValid
                    ? 'border-slate-300 dark:border-white/15 focus:ring-violet-500/40'
                    : 'border-rose-500 focus:ring-rose-500/40'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowBackupUrl((v) => !v)}
                aria-label={showBackupUrl ? 'Hide backup URL' : 'Show backup URL'}
                className="w-10 h-10 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0"
              >
                {showBackupUrl ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {(!primaryIsAiStudio && primaryValid) || backupIsEmbeddable ? (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-[11px] text-emerald-800 dark:text-emerald-200 leading-relaxed">
                <strong>✓ រួចរាល់សម្រាប់បង្ហាញផ្ទាល់ 100% លើវេបសាយ!</strong>{' '}
                {primaryIsAiStudio && backupIsEmbeddable
                  ? 'ប្រព័ន្ធនឹងជ្រើសប្រើ Published URL ដោយស្វ័យប្រវត្តិ (គ្មាន Address Bar និងគ្មានប៊ូតុង Remix) ហើយអាចប្តូរមក Built-in បានគ្រប់ពេល។'
                  : 'App របស់អ្នកនឹងបង្ហាញភ្លាមៗក្នុងផ្ទាំងវេបសាយដោយគ្មាន Address Bar និងគ្មានរបារ Remix ឡើយ។'}
              </div>
            ) : (
              <div className="rounded-xl border border-violet-500/35 bg-violet-500/10 p-3.5 text-[11px] text-violet-800 dark:text-violet-200 leading-relaxed space-y-1">
                <div>
                  <strong>✓ កំពុងដំណើរការ Built-in Live Mode (ការពារការលួច Clone / Remix 100%)!</strong>
                </div>
                <p>
                  ដោយសារតំណ <code className="font-mono">ai.studio/apps/...</code> និង <code className="font-mono">aistudio.google.com/apps/...</code> ត្រូវបាន Google បិទមិនឱ្យបង្ហាញក្នុង iframe និងបង្ហាញប៊ូតុង <strong>Remix</strong> ប្រព័ន្ធនឹងបើកផ្ទាំង <strong>NTB Video Translate (Built-in Live)</strong> ផ្ទាល់លើវេបសាយយើងជំនួសវិញ។ បើចង់ Embed កំណែដើមផ្ទាល់ 100% សូម Publish/Deploy ហើយដាក់តំណ <code className="font-mono">*.run.app</code> ឬ <code className="font-mono">*.vercel.app</code> ខាងលើ។
                </p>
              </div>
            )}
          </div>
        </section>

        {/* 3. Access Gate */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            ៣. សិទ្ធិចូលប្រើប្រាស់ (Access Gate)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ACCESS_MODE_OPTIONS.map((opt) => {
              const selected = config.accessMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, accessMode: opt.id }))}
                  className={`text-left p-3.5 rounded-xl border transition-all ${
                    selected
                      ? 'border-violet-500 bg-violet-500/10 ring-1 ring-violet-500/40'
                      : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] hover:border-slate-300 dark:hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    {opt.icon}
                    <span>{opt.label}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          {config.accessMode === 'pin_lock' && (
            <div className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  កំណត់លេខកូដ PIN (4–8 ខ្ទង់ · រក្សាទុកជា One-Way Hash)
                </div>
                {config.pinHash && !clearPin && (
                  <button
                    type="button"
                    onClick={() => setClearPin(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-500 hover:underline"
                  >
                    <Trash2 className="w-3 h-3" />
                    លុប PIN ចាស់
                  </button>
                )}
              </div>
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={newPin}
                onChange={(e) => {
                  setClearPin(false);
                  setNewPin(e.target.value.replace(/\D/g, '').slice(0, 8));
                }}
                placeholder={
                  config.pinHash && !clearPin
                    ? 'PIN ត្រូវបានកំណត់រួច (បញ្ចូលថ្មីបើចង់ប្តូរ)'
                    : 'បញ្ចូលលេខកូដ 4–8 ខ្ទង់ (ឧ. 2027)'
                }
                className="w-full sm:max-w-xs px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0E1621] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
          )}
        </section>

        {/* 4. Privacy Shield */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            ៤. ប្រព័ន្ធការពារ និងបិទបាំងឯកជនភាព (Privacy Shield)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] cursor-pointer">
              <input
                type="checkbox"
                checked={config.hideUrlBar}
                onChange={(e) => setConfig((prev) => ({ ...prev, hideUrlBar: e.target.checked }))}
                className="mt-0.5 w-4 h-4 accent-violet-600"
              />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  លាក់របារតំណ URL (Mask URL)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  មិនបង្ហាញតំណប្រភពលើក្បាលផ្ទាំង ឬ hover link ឡើយ។
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] cursor-pointer">
              <input
                type="checkbox"
                checked={config.stripAssistantParams}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, stripAssistantParams: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-violet-600"
              />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  លុបប៉ារ៉ាម៉ែត្រ Assistant / Preview
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  ដក showAssistant និង showPreview ចេញដោយស្វ័យប្រវត្តិពេលបើក។
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] cursor-pointer">
              <input
                type="checkbox"
                checked={config.blockContextMenu}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, blockContextMenu: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-violet-600"
              />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  ទប់ស្កាត់ Right-Click, Copy &amp; Inspect
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  បិទម៉ឺនុយចុចស្តាំ, Ctrl+C/U/S និង F12 ក្នុងផ្ទាំង Translate។
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] cursor-pointer">
              <input
                type="checkbox"
                checked={config.blurOnInactive}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, blurOnInactive: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-violet-600"
              />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  បាំងអេក្រង់ស្វ័យប្រវត្តិពេលប្តូរ Tab (Auto-Blur Veil)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  បិទបាំងផ្ទាំងឱ្យព្រិលភ្លាមៗពេលអ្នកប្រើចាកចេញពីផ្ទាំងវេបសាយ។
                </div>
              </div>
            </label>
          </div>
        </section>

        {/* 5. Labels */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            ៥. ឈ្មោះ និងសារបង្ហាញលើវេបសាយ (Labels)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                ឈ្មោះឧបករណ៍ (Title)
              </label>
              <input
                type="text"
                maxLength={80}
                value={config.title}
                onChange={(e) => setConfig((prev) => ({ ...prev, title: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                អក្សរលើប៊ូតុង (Button Label)
              </label>
              <input
                type="text"
                maxLength={40}
                value={config.buttonLabel}
                onChange={(e) => setConfig((prev) => ({ ...prev, buttonLabel: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                ពាក្យពណ៌នាខ្លី (Subtitle)
              </label>
              <input
                type="text"
                maxLength={160}
                value={config.subtitle}
                onChange={(e) => setConfig((prev) => ({ ...prev, subtitle: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                សារឯកជនភាពខាងក្រោម (Privacy Notice)
              </label>
              <textarea
                rows={2}
                maxLength={300}
                value={config.privacyNotice}
                onChange={(e) => setConfig((prev) => ({ ...prev, privacyNotice: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
          </div>
        </section>

        {/* Save Bar */}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#17212B] text-slate-800 dark:text-slate-100 text-xs font-bold hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
          >
            <Play className="w-4 h-4 text-violet-500" />
            <span>សាកល្បងបើកមើល</span>
          </button>

          <button
            type="submit"
            disabled={saving || loadingTarget}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors disabled:opacity-50"
          >
            {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកការកំណត់ Translate'}</span>
          </button>
        </div>
      </form>

      {/* Inline Ads & Promotion Video Gate Configuration for NTB Video Translate Button */}
      <AdminButtonAdsPanel
        settings={settings}
        ads={ads}
        sponsors={sponsors}
        promoVideos={promoVideos}
        focusKey="video_translate"
      />

      <VideoTranslateModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        settings={previewSettings}
        isVip={true}
        isAdmin={true}
      />
    </div>
  );
};
