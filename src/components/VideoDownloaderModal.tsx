import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crown,
  Download,
  ExternalLink,
  EyeOff,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { fetchVideoDownloaderTarget } from '../lib/firestoreService';
import {
  buildProtectedLaunchUrl,
  DEFAULT_VIDEO_DOWNLOADER_URL,
  isAiStudioEditorUrl,
  launchProtectedExternalTab,
  normalizeVideoDownloaderConfig,
  verifyDownloaderPin,
} from '../lib/videoDownloaderConfig';
import type { ChannelSettings } from '../types/models';

interface VideoDownloaderModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: ChannelSettings;
  isVip: boolean;
  isAdmin: boolean;
  onOpenVip?: () => void;
}

export const VideoDownloaderModal: React.FC<VideoDownloaderModalProps> = ({
  isOpen,
  onClose,
  settings,
  isVip,
  isAdmin,
  onOpenVip,
}) => {
  const cfg = useMemo(
    () => normalizeVideoDownloaderConfig(settings.videoDownloaderConfig),
    [settings.videoDownloaderConfig]
  );

  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [verifyingPin, setVerifyingPin] = useState(false);

  const [loadingTarget, setLoadingTarget] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [primaryUrl, setPrimaryUrl] = useState('');
  const [backupUrl, setBackupUrl] = useState('');
  const [activeSlot, setActiveSlot] = useState<'primary' | 'backup'>('primary');

  const [deviceMode, setDeviceMode] = useState<'desktop' | 'mobile'>('desktop');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [privacyVeilActive, setPrivacyVeilActive] = useState(false);
  const [forceInlineFrame, setForceInlineFrame] = useState(false);
  const [shieldNotice, setShieldNotice] = useState<string | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // Access gate check
  const isDisabledForUser = !cfg.enabled && !isAdmin;
  const isHiddenForUser = cfg.isHidden && !isAdmin;
  const needsAdmin = cfg.accessMode === 'admin_only' && !isAdmin;
  const needsVip = cfg.accessMode === 'vip_only' && !isVip && !isAdmin;
  const needsPin =
    cfg.accessMode === 'pin_lock' && Boolean(cfg.pinHash) && !pinUnlocked && !isAdmin;
  const canLoadTarget =
    isOpen && !isDisabledForUser && !isHiddenForUser && !needsAdmin && !needsVip && !needsPin;

  // Reset transient states on open/close
  useEffect(() => {
    if (!isOpen) {
      setPrivacyVeilActive(false);
      setShieldNotice(null);
      setPinError(null);
      setForceInlineFrame(false);
      return;
    }
    setActiveSlot('primary');
    setPinInput('');
    setPinError(null);
    setFrameLoaded(false);
  }, [isOpen]);

  // Fetch private target URL strictly on demand after access gates pass
  useEffect(() => {
    if (!canLoadTarget) return;
    let cancelled = false;
    setLoadingTarget(true);
    setLoadError(null);

    void fetchVideoDownloaderTarget()
      .then((res) => {
        if (cancelled) return;
        const resolvedPrimary = res?.targetUrl || DEFAULT_VIDEO_DOWNLOADER_URL;
        const resolvedBackup = res?.backupUrl || '';
        setPrimaryUrl(resolvedPrimary);
        setBackupUrl(resolvedBackup);
        // Auto-prefer backup/deployed URL if primary is an AI Studio editor URL and backup is embeddable
        if (
          resolvedBackup &&
          isAiStudioEditorUrl(resolvedPrimary) &&
          !isAiStudioEditorUrl(resolvedBackup)
        ) {
          setActiveSlot('backup');
        }
      })
      .catch(() => {
        if (cancelled) return;
        if (isAdmin) {
          setPrimaryUrl(DEFAULT_VIDEO_DOWNLOADER_URL);
        } else {
          setLoadError('មិនអាចភ្ជាប់ឧបករណ៍សុវត្ថិភាពបានទេ។ សូមសាកល្បងម្តងទៀតពេលក្រោយ។');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingTarget(false);
      });

    return () => {
      cancelled = true;
    };
  }, [canLoadTarget, isAdmin]);

  // Privacy Veil: blur workspace automatically when switching tabs or losing focus
  useEffect(() => {
    if (!isOpen || !cfg.blurOnInactive || !canLoadTarget) return;

    const handleVisibility = () => {
      if (document.hidden) {
        setPrivacyVeilActive(true);
      }
    };
    const handleWindowBlur = () => {
      // Ignore blur when user clicks into our own embedded iframe
      window.setTimeout(() => {
        if (document.activeElement !== iframeRef.current) {
          setPrivacyVeilActive(true);
        }
      }, 60);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [isOpen, cfg.blurOnInactive, canLoadTarget]);

  // Anti-Copy / Anti-Inspect keyboard guard while modal is open
  useEffect(() => {
    if (!isOpen || !cfg.blockContextMenu) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (
        e.key === 'F12' ||
        (ctrlOrMeta && e.shiftKey && (key === 'i' || key === 'j' || key === 'c')) ||
        (ctrlOrMeta && (key === 'u' || key === 's')) ||
        (!isTextInput && ctrlOrMeta && key === 'c')
      ) {
        e.preventDefault();
        e.stopPropagation();
        setShieldNotice('Privacy Shield បានទប់ស្កាត់ការចម្លង និង Inspect ដើម្បីការពារឯកជនភាព។');
        window.setTimeout(() => setShieldNotice(null), 2600);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, cfg.blockContextMenu, onClose]);

  if (!isOpen) return null;

  const rawActiveUrl = activeSlot === 'backup' && backupUrl ? backupUrl : primaryUrl;
  const activeLaunchUrl = buildProtectedLaunchUrl(rawActiveUrl, cfg.stripAssistantParams);
  const activeIsAiStudioEditor = isAiStudioEditorUrl(activeLaunchUrl);
  const shouldRenderIframe =
    Boolean(activeLaunchUrl) && (!activeIsAiStudioEditor || forceInlineFrame);

  // Reset frameLoaded whenever the effective frame source changes
  const frameKey = `${activeSlot}-${reloadNonce}-${activeLaunchUrl}`;

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinInput.trim();
    if (clean.length < 4) {
      setPinError('សូមបញ្ចូលលេខកូដសម្ងាត់យ៉ាងតិច ៤ ខ្ទង់។');
      return;
    }
    setVerifyingPin(true);
    setPinError(null);
    try {
      const ok = await verifyDownloaderPin(clean, cfg.pinHash);
      if (ok) {
        setPinUnlocked(true);
        setPinInput('');
      } else {
        setPinError('លេខកូដសម្ងាត់មិនត្រឹមត្រូវទេ។ សូមព្យាយាមម្តងទៀត!');
      }
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleProtectedContextMenu = (e: React.MouseEvent) => {
    if (!cfg.blockContextMenu) return;
    e.preventDefault();
    setShieldNotice('Privacy Shield បានបិទម៉ឺនុយចុចស្តាំដើម្បីការពារតំណឯកជន។');
    window.setTimeout(() => setShieldNotice(null), 2200);
  };

  return (
    <div
      className={`fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center ${
        isFullscreen ? 'p-0' : 'p-2 sm:p-4'
      } ${cfg.blockContextMenu ? 'select-none' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={cfg.title}
      onContextMenu={handleProtectedContextMenu}
      onDragStart={(e) => cfg.blockContextMenu && e.preventDefault()}
    >
      <div
        className={`w-full bg-white dark:bg-[#17212B] border border-slate-200 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden transition-all ${
          isFullscreen
            ? 'h-full rounded-none'
            : 'max-w-5xl h-[92vh] sm:h-[88vh] rounded-2xl'
        }`}
      >
        {/* Shielded Top Toolbar — Zero raw URL exposure */}
        <div className="shrink-0 px-3 sm:px-4 py-2.5 bg-slate-50 dark:bg-[#0E1621] border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Download className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {cfg.title}
                </h2>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold shrink-0">
                  <ShieldCheck className="w-3 h-3" />
                  {cfg.hideUrlBar ? 'Protected · URL Masked' : 'Privacy Shield'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {cfg.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {canLoadTarget && backupUrl && (
              <div className="hidden md:inline-flex items-center rounded-lg bg-slate-200/70 dark:bg-white/5 p-0.5 mr-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSlot('primary');
                    setForceInlineFrame(false);
                  }}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors ${
                    activeSlot === 'primary'
                      ? 'bg-white dark:bg-[#17212B] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Server 1
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSlot('backup');
                    setForceInlineFrame(false);
                  }}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors ${
                    activeSlot === 'backup'
                      ? 'bg-white dark:bg-[#17212B] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Server 2
                </button>
              </div>
            )}

            {canLoadTarget && shouldRenderIframe && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setDeviceMode((prev) => (prev === 'desktop' ? 'mobile' : 'desktop'))
                  }
                  title={deviceMode === 'desktop' ? 'Switch to Mobile view' : 'Switch to Desktop view'}
                  className="hidden sm:inline-flex w-9 h-9 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors"
                >
                  {deviceMode === 'desktop' ? (
                    <Smartphone className="w-4 h-4" />
                  ) : (
                    <Monitor className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFrameLoaded(false);
                    setReloadNonce((n) => n + 1);
                  }}
                  title="Reload tool"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Video Downloader"
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-rose-500/15 hover:text-rose-500 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Optional Shield Alert Strip */}
        {shieldNotice && (
          <div className="shrink-0 px-4 py-1.5 bg-amber-500/15 border-b border-amber-500/30 text-[11px] font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{shieldNotice}</span>
          </div>
        )}

        {/* Main Body */}
        <div className="relative flex-1 min-h-0 bg-[#EEF2F6] dark:bg-[#0B111A] flex items-center justify-center overflow-hidden">
          {isDisabledForUser || isHiddenForUser ? (
            <div className="max-w-sm w-full p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-200 dark:bg-white/10 text-slate-500 flex items-center justify-center mx-auto">
                <EyeOff className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ឧបករណ៍នេះត្រូវបានលាក់ ឬបិទបណ្តោះអាសន្ន
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Admin Manager បានបិទ ឬលាក់ផ្នែក Video Downloader សម្រាប់ឯកជនភាព។
              </p>
            </div>
          ) : needsAdmin ? (
            <div className="max-w-sm w-full p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                តំបន់ឯកជន (Admin Only)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ឧបករណ៍នេះត្រូវបានការពារ និងអនុញ្ញាតឱ្យប្រើតែ Admin Manager ប៉ុណ្ណោះ។
              </p>
            </div>
          ) : needsVip ? (
            <div className="max-w-sm w-full p-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-500 flex items-center justify-center mx-auto">
                <Crown className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  សម្រាប់តែសមាជិក VIP Pass
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {cfg.title} ត្រូវបានការពារឯកជនភាព។ សូមបើកកញ្ចប់ VIP ដើម្បីចូលប្រើផ្ទាល់លើវេបសាយ។
                </p>
              </div>
              {onOpenVip && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenVip();
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs sm:text-sm font-bold shadow-sm transition-colors"
                >
                  <Crown className="w-4 h-4" />
                  <span>បើកដំណើរការ VIP Pass</span>
                </button>
              )}
            </div>
          ) : needsPin ? (
            <form
              onSubmit={(e) => void handleVerifyPin(e)}
              className="max-w-xs w-full p-6 rounded-2xl bg-white dark:bg-[#17212B] border border-slate-200 dark:border-white/10 shadow-xl space-y-4 text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#0088CC]/15 text-[#0088CC] dark:text-[#2AABEE] flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  បញ្ចូលលេខកូដសម្ងាត់ (PIN Lock)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  សូមបញ្ចូលលេខកូដសុវត្ថិភាពដើម្បីបើក {cfg.title}
                </p>
              </div>
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                autoFocus
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="••••"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-center font-mono text-lg font-bold tracking-[0.35em] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0088CC]"
              />
              {pinError && <p className="text-xs text-rose-500 font-medium">{pinError}</p>}
              <button
                type="submit"
                disabled={verifyingPin || pinInput.length < 4}
                className="w-full min-h-[44px] rounded-xl bg-[#0088CC] hover:bg-[#0077B3] text-white text-xs font-bold transition-colors disabled:opacity-50"
              >
                {verifyingPin ? 'កំពុងផ្ទៀងផ្ទាត់...' : 'ដោះសោបើកប្រើ (Unlock)'}
              </button>
            </form>
          ) : loadingTarget ? (
            <div className="text-center space-y-2 p-6">
              <RefreshCw className="w-6 h-6 text-[#0088CC] dark:text-[#2AABEE] animate-spin mx-auto" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                កំពុងភ្ជាប់ឧបករណ៍សុវត្ថិភាព ({cfg.title})...
              </p>
            </div>
          ) : loadError || !activeLaunchUrl ? (
            <div className="max-w-sm w-full p-6 text-center space-y-2">
              <p className="text-xs font-semibold text-rose-500">
                {loadError || 'មិនទាន់មានតំណ Video Downloader ត្រូវបានកំណត់នៅឡើយទេ។'}
              </p>
            </div>
          ) : shouldRenderIframe ? (
            <div
              className={`relative w-full h-full flex items-center justify-center transition-all ${
                deviceMode === 'mobile' ? 'py-3 px-2' : ''
              }`}
            >
              {!frameLoaded && (
                <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-[#EEF2F6] dark:bg-[#0B111A]">
                  <RefreshCw className="w-6 h-6 text-emerald-500 animate-spin" />
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    កំពុងបើក {cfg.title} ផ្ទាល់លើវេបសាយ...
                  </p>
                </div>
              )}
              <iframe
                ref={iframeRef}
                key={frameKey}
                src={activeLaunchUrl}
                title={cfg.title}
                referrerPolicy="no-referrer"
                onLoad={() => setFrameLoaded(true)}
                sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-popups allow-popups-to-escape-sandbox"
                allow="fullscreen; clipboard-write; clipboard-read"
                className={`bg-white dark:bg-[#0E1621] border-0 transition-opacity duration-300 ${
                  frameLoaded ? 'opacity-100' : 'opacity-0'
                } ${
                  deviceMode === 'mobile'
                    ? 'w-[390px] max-w-full h-full rounded-2xl border border-slate-300 dark:border-white/15 shadow-2xl'
                    : 'w-full h-full'
                }`}
              />
            </div>
          ) : (
            /* Clear explanation when the configured URL is an AI Studio editor link (X-Frame-Options: DENY) */
            <div className="max-w-md w-full mx-4 rounded-2xl border border-amber-500/35 bg-white dark:bg-[#17212B] p-5 sm:p-6 shadow-xl space-y-4">
              <div className="flex flex-col items-center text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                  <Lock className="w-3 h-3" />
                  តំណប្រភពត្រូវបានលាក់បាំង · Privacy Shield
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                  ត្រូវការតំណ Published ដើម្បីបង្ហាញផ្ទាល់លើអេក្រង់នេះ
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  តំណ <code className="font-mono text-[11px] bg-slate-100 dark:bg-white/10 px-1 py-0.5 rounded">aistudio.google.com/apps/...</code> បច្ចុប្បន្នត្រូវបាន Google បិទមិនឱ្យបង្ហាញក្នុងវេបសាយផ្សេង (<code className="font-mono text-[10px]">X-Frame-Options: DENY</code>) និងបង្ហាញរបារ <strong>Remix</strong> ព្រមទាំង Address Bar។
                </p>
              </div>

              {isAdmin ? (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-[11px] text-amber-900 dark:text-amber-100 space-y-1.5 leading-relaxed">
                  <div className="font-bold">របៀបឱ្យបង្ហាញផ្ទាល់ 100% (គ្មាន Address Bar &amp; គ្មាន Remix):</div>
                  <ol className="list-decimal list-inside space-y-1">
                    <li>បើក Project <strong>NTB Downloader</strong> របស់អ្នកក្នុង AI Studio → ចុច <strong>Share / Deploy</strong></li>
                    <li>ចម្លងតំណ App ដែលបាន Publish (ឧ. <code className="font-mono">*.run.app</code> ឬ <code className="font-mono">*.vercel.app</code>)</li>
                    <li>យកទៅបិទភ្ជាប់ក្នុង <strong>Admin Manager → Video Downloader (NTB)</strong> → Save</li>
                  </ol>
                  <p className="text-[10px] opacity-85 pt-0.5">
                    ភ្លាមៗក្រោយ Save ផ្ទាំង NTB Downloader នឹងបង្ហាញផ្ទាល់នៅទីនេះតែម្តង ដោយមិនបាច់ចុចប៊ូតុងចេញក្រៅឡើយ។
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] p-3 text-[11px] text-slate-600 dark:text-slate-300 text-center">
                  Admin កំពុងភ្ជាប់តំណបង្ហាញផ្ទាល់។ អ្នកអាចចុចប៊ូតុងខាងក្រោមដើម្បីបើកប្រើបណ្តោះអាសន្ន។
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => launchProtectedExternalTab(activeLaunchUrl)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold shadow-md transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>បើកប្រើបណ្តោះអាសន្ន (លាក់តំណ)</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setFrameLoaded(false);
                      setForceInlineFrame(true);
                    }}
                    className="w-full py-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                  >
                    សាកល្បងបើក Inline Frame (Admin Debug)
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Auto-Blur Privacy Veil Overlay */}
          {privacyVeilActive && canLoadTarget && (
            <button
              type="button"
              onClick={() => setPrivacyVeilActive(false)}
              className="absolute inset-0 z-20 bg-slate-950/90 backdrop-blur-xl flex flex-col items-center justify-center gap-3 text-white p-6 text-center cursor-pointer"
            >
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center">
                <EyeOff className="w-7 h-7" />
              </div>
              <div className="text-sm font-bold">Privacy Shield កំពុងបិទបាំងអេក្រង់</div>
              <div className="text-xs text-slate-300 max-w-xs">
                ចុចទីណាមួយលើអេក្រង់ដើម្បីបន្តប្រើ {cfg.title}។
              </div>
            </button>
          )}
        </div>

        {/* Clean Bottom Privacy Footer — Zero raw URL & hides external link when URL masking is ON */}
        <div className="shrink-0 px-3 sm:px-4 py-2 bg-slate-50 dark:bg-[#0E1621] border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span className="truncate">{cfg.privacyNotice}</span>
          </span>
          {canLoadTarget && activeLaunchUrl && shouldRenderIframe && !cfg.hideUrlBar && (
            <button
              type="button"
              onClick={() => launchProtectedExternalTab(activeLaunchUrl)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0088CC] dark:text-[#2AABEE] hover:underline shrink-0"
            >
              <span>បើកពេញផ្ទាំង</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
