import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileText,
  Globe,
  Loader2,
  Play,
  RefreshCw,
  Trash2,
  Video,
  X,
} from 'lucide-react';

interface ResolvedVideoItem {
  id: string;
  title: string;
  author: string;
  authorAvatar?: string;
  cover?: string;
  duration: number;
  playUrl: string;
  hdPlayUrl: string;
  musicUrl?: string;
  sizeBytes?: number;
  sourceUrl: string;
}

interface QueueEntry {
  url: string;
  status: 'pending' | 'loading' | 'done' | 'error';
  item?: ResolvedVideoItem;
  error?: string;
}

interface BuiltInDownloaderViewProps {
  title: string;
  onNotify?: (msg: string) => void;
}

const SUPPORTED_HOSTS = new Set([
  'v.douyin.com',
  'www.douyin.com',
  'douyin.com',
  'iesdouyin.com',
  'm.douyin.com',
  'vt.tiktok.com',
  'vm.tiktok.com',
  'www.tiktok.com',
  'tiktok.com',
  'm.tiktok.com',
]);

function extractSupportedVideoUrls(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/[^\s"'<>\]\)]+/gi) || [];
  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of matches) {
    // Trim common trailing punctuation from share captions
    const cleaned = raw.replace(/[.,;!?，。；！？、]+$/g, '');
    try {
      const parsed = new URL(cleaned);
      const host = parsed.hostname.toLowerCase();
      if (SUPPORTED_HOSTS.has(host)) {
        parsed.protocol = 'https:';
        const normalized = parsed.toString();
        if (!seen.has(normalized)) {
          seen.add(normalized);
          out.push(normalized);
        }
      }
    } catch {
      // Ignore malformed token
    }
  }
  return out;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function sanitizeHttps(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const candidate = trimmed.startsWith('/') ? `https://www.tikwm.com${trimmed}` : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

async function resolveVideoUrl(sourceUrl: string): Promise<ResolvedVideoItem> {
  // 1. Prefer same-origin backend proxy endpoint (no CORS issues, strict host allowlist)
  try {
    const res = await fetch('/api/downloader/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: sourceUrl }),
    });
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const data = (await res.json()) as {
        ok?: boolean;
        item?: ResolvedVideoItem;
        error?: string;
      };
      if (data.ok && data.item) {
        return data.item;
      }
      if (!res.ok && res.status !== 404 && res.status !== 405) {
        throw new Error(data.error || 'មិនអាចស្វែងរកវីដេអូបានទេ។');
      }
    }
  } catch (err) {
    // Only rethrow explicit API validation errors; fall through on static hosting (404/network)
    if (err instanceof Error && !/fetch|network|json/i.test(err.message)) {
      throw err;
    }
  }

  // 2. Static-hosting fallback (e.g. Vercel SPA deployment without Node server.ts)
  const fallbackRes = await fetch(
    `https://www.tikwm.com/api/?url=${encodeURIComponent(sourceUrl)}&hd=1`
  );
  if (!fallbackRes.ok) {
    throw new Error(`មិនអាចភ្ជាប់សេវាទាញយកបានទេ (HTTP ${fallbackRes.status})។`);
  }
  const payload = (await fallbackRes.json()) as {
    code?: number;
    msg?: string;
    data?: {
      id?: string;
      title?: string;
      cover?: string;
      origin_cover?: string;
      duration?: number;
      play?: string;
      hdplay?: string;
      size?: number;
      hd_size?: number;
      music?: string;
      author?: { nickname?: string; unique_id?: string; avatar?: string };
    };
  };

  if (payload.code !== 0 || !payload.data) {
    throw new Error(payload.msg || 'រកមិនឃើញវីដេអូគ្មាន Logo ពីតំណនេះទេ។');
  }
  const d = payload.data;
  const playUrl = sanitizeHttps(d.play);
  const hdPlayUrl = sanitizeHttps(d.hdplay) || playUrl;
  if (!playUrl && !hdPlayUrl) {
    throw new Error('រកមិនឃើញតំណឯកសារវីដេអូសម្រាប់ទាញយកទេ។');
  }

  return {
    id: String(d.id || Date.now()),
    title: (d.title || 'Douyin / TikTok Video').slice(0, 220),
    author: (d.author?.nickname || d.author?.unique_id || 'Creator').slice(0, 80),
    authorAvatar: sanitizeHttps(d.author?.avatar),
    cover: sanitizeHttps(d.cover) || sanitizeHttps(d.origin_cover),
    duration: typeof d.duration === 'number' && d.duration >= 0 ? d.duration : 0,
    playUrl,
    hdPlayUrl,
    musicUrl: sanitizeHttps(d.music),
    sizeBytes:
      typeof d.hd_size === 'number' && d.hd_size > 0
        ? d.hd_size
        : typeof d.size === 'number' && d.size > 0
        ? d.size
        : 0,
    sourceUrl,
  };
}

function triggerFileDownload(url: string, filename: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export const BuiltInDownloaderView: React.FC<BuiltInDownloaderViewProps> = ({
  title,
  onNotify,
}) => {
  const [lang, setLang] = useState<'km' | 'en'>('km');
  const [rawInput, setRawInput] = useState('');
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const [maxBatchCount, setMaxBatchCount] = useState<number>(0); // 0 = All (Unlimited)
  const [fetching, setFetching] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<ResolvedVideoItem | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inputSectionRef = useRef<HTMLDivElement | null>(null);

  const t = useMemo(
    () =>
      lang === 'km'
        ? {
            pasteBtn: 'បិទភ្ជាប់ Link',
            heading: 'ទាញយកវីដេអូ Douyin គ្មាន Logo ជាក្រុម',
            subheading:
              'បិទភ្ជាប់ Link វីដេអូ Douyin / TikTok គ្មានដែនកំណត់ (Unlimited) ជ្រើសរើសចំនួនវីដេអូដែលត្រូវការ ហើយទាញយកព្រមគ្នាក្នុងគុណភាព HD។',
            inputLabel: 'បិទភ្ជាប់ Link វីដេអូ Douyin / TikTok (គ្មានដែនកំណត់)',
            pasteClipboard: 'Paste ពី Clipboard',
            uploadTxt: 'Upload .txt',
            placeholder:
              'Paste តំណ Douyin ឬ TikTok ១ ឬច្រើននៅទីនេះ (អាច Paste អត្ថបទ Share ទាំងមូលបាន)...',
            addLinks: 'បន្ថែមចូលបញ្ជី',
            clearAll: 'លុបទាំងអស់',
            queueCount: 'តំណក្នុងបញ្ជី',
            batchLimitLabel: 'ចំនួនត្រូវទាញយក៖',
            allUnlimited: 'ទាំងអស់',
            fetchBtn: 'ស្វែងរកវីដេអូ HD គ្មាន Logo',
            fetchingBtn: 'កំពុងទាញយកព័ត៌មាន...',
            downloadAllBtn: 'ទាញយកទាំងអស់ (Batch HD)',
            downloadOneBtn: 'ទាញយក HD',
            previewBtn: 'មើលសាកល្បង',
            noLinksFound: 'រកមិនឃើញតំណ Douyin ឬ TikTok ត្រឹមត្រូវទេ។ សូមពិនិត្យម្តងទៀត!',
            addedMsg: (n: number) => `បានបន្ថែម ${n} តំណថ្មីចូលបញ្ជីដោយស្វ័យប្រវត្តិ!`,
            readyCount: (n: number) => `រួចរាល់សម្រាប់ទាញយក: ${n} វីដេអូ HD គ្មាន Logo`,
            nativeBadge: 'Live In-Site · គ្មាន Remix / គ្មានតំណខាងក្រៅ',
          }
        : {
            pasteBtn: 'Paste Links',
            heading: 'Batch Download Douyin Videos Without Watermark',
            subheading:
              'Paste unlimited Douyin or TikTok video links, choose how many videos to grab, and download watermark-free HD MP4 files directly on this site.',
            inputLabel: 'Paste Douyin / TikTok Video Links (Unlimited)',
            pasteClipboard: 'Paste from Clipboard',
            uploadTxt: 'Upload .txt',
            placeholder:
              'Paste one or more Douyin / TikTok links here (full share captions are supported automatically)...',
            addLinks: 'Add to Queue',
            clearAll: 'Clear All',
            queueCount: 'Links in Queue',
            batchLimitLabel: 'Batch count:',
            allUnlimited: 'All',
            fetchBtn: 'Fetch Watermark-Free HD Videos',
            fetchingBtn: 'Resolving Videos...',
            downloadAllBtn: 'Download All (Batch HD)',
            downloadOneBtn: 'Download HD',
            previewBtn: 'Preview',
            noLinksFound: 'No valid Douyin or TikTok links detected. Please check your text.',
            addedMsg: (n: number) => `Automatically added ${n} unique link(s) to queue!`,
            readyCount: (n: number) => `Ready to download: ${n} watermark-free HD video(s)`,
            nativeBadge: 'Live In-Site · Zero Remix / Zero External Redirect',
          },
    [lang]
  );

  const addUrlsFromText = (text: string) => {
    const found = extractSupportedVideoUrls(text);
    if (found.length === 0) {
      setStatusMessage(t.noLinksFound);
      onNotify?.(t.noLinksFound);
      return 0;
    }
    let added = 0;
    setEntries((prev) => {
      const existingSet = new Set(prev.map((e) => e.url));
      const next = [...prev];
      for (const u of found) {
        if (!existingSet.has(u)) {
          existingSet.add(u);
          next.push({ url: u, status: 'pending' });
          added++;
        }
      }
      return next;
    });
    const msg = added > 0 ? t.addedMsg(added) : t.addedMsg(found.length);
    setStatusMessage(msg);
    onNotify?.(msg);
    return added;
  };

  const handlePasteClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        setStatusMessage(t.noLinksFound);
        return;
      }
      setRawInput((prev) => (prev.trim() ? `${prev.trim()}\n${clip.trim()}` : clip.trim()));
      addUrlsFromText(clip);
    } catch {
      inputSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setStatusMessage(
        lang === 'km'
          ? 'សូម Paste ដោយផ្ទាល់ក្នុងប្រអប់ខាងក្រោម (Browser មិនទាន់អនុញ្ញាត Clipboard)។'
          : 'Please paste directly into the box below (Clipboard access denied).'
      );
    }
  };

  const handleUploadTxt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      addUrlsFromText(text);
    } finally {
      e.target.value = '';
    }
  };

  const handleFetchAll = async () => {
    // Auto-ingest anything sitting in the textarea first
    let currentEntries = entries;
    if (rawInput.trim()) {
      const found = extractSupportedVideoUrls(rawInput);
      if (found.length > 0) {
        const existingSet = new Set(entries.map((e) => e.url));
        const extra = found
          .filter((u) => !existingSet.has(u))
          .map<QueueEntry>((url) => ({ url, status: 'pending' }));
        if (extra.length > 0) {
          currentEntries = [...entries, ...extra];
          setEntries(currentEntries);
        }
        setRawInput('');
      }
    }

    const targets = currentEntries
      .map((entry, idx) => ({ entry, idx }))
      .filter(({ entry }) => entry.status === 'pending' || entry.status === 'error');

    const capped = maxBatchCount > 0 ? targets.slice(0, maxBatchCount) : targets;
    if (capped.length === 0) return;

    setFetching(true);
    setProgress({ done: 0, total: capped.length });
    setStatusMessage(null);

    for (let i = 0; i < capped.length; i++) {
      const { entry, idx } = capped[i];
      setEntries((prev) =>
        prev.map((item, pos) => (pos === idx ? { ...item, status: 'loading', error: undefined } : item))
      );
      try {
        const resolved = await resolveVideoUrl(entry.url);
        setEntries((prev) =>
          prev.map((item, pos) =>
            pos === idx ? { ...item, status: 'done', item: resolved, error: undefined } : item
          )
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to resolve video.';
        setEntries((prev) =>
          prev.map((item, pos) => (pos === idx ? { ...item, status: 'error', error: msg } : item))
        );
      }
      setProgress({ done: i + 1, total: capped.length });
    }

    setFetching(false);
  };

  const buildStreamUrl = (item: ResolvedVideoItem, inline = false): string => {
    const target = item.hdPlayUrl || item.playUrl;
    const safeName = (item.id || 'ntb-video').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    return `/api/downloader/file?url=${encodeURIComponent(target)}&name=${encodeURIComponent(
      `ntb_${safeName}`
    )}${inline ? '&inline=1' : ''}`;
  };

  const handleDownloadOne = async (item: ResolvedVideoItem) => {
    setDownloadingId(item.id);
    const filename = `ntb_${item.id || Date.now()}.mp4`;
    try {
      // Probe whether our backend stream route is active (Node/Cloud Run)
      const proxyUrl = buildStreamUrl(item, false);
      const head = await fetch(proxyUrl, { method: 'GET', headers: { Range: 'bytes=0-1' } });
      if (head.ok || head.status === 206) {
        triggerFileDownload(proxyUrl, filename);
        return;
      }
    } catch {
      // Fallback directly on static Vercel hosting
    } finally {
      setDownloadingId(null);
    }
    triggerFileDownload(item.hdPlayUrl || item.playUrl, filename);
  };

  const resolvedItems = useMemo(
    () => entries.filter((e): e is QueueEntry & { item: ResolvedVideoItem } => Boolean(e.item)),
    [entries]
  );

  const handleDownloadAll = async () => {
    if (resolvedItems.length === 0) return;
    setDownloadingAll(true);
    for (let i = 0; i < resolvedItems.length; i++) {
      await handleDownloadOne(resolvedItems[i].item);
      await new Promise((r) => window.setTimeout(r, 650));
    }
    setDownloadingAll(false);
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-[#F8FAFC] dark:bg-[#0B111A] text-slate-900 dark:text-slate-100">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
        {/* In-App Brand Strip & Language Toggle (matching NTB Downloader style) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {title}
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                LIVE
              </span>
            </div>
            <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              {t.nativeBadge}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-0.5">
              <button
                type="button"
                onClick={() => setLang('km')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  lang === 'km'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ខ្មែរ
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  lang === 'en'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Globe className="w-3 h-3" />
                English
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handlePasteClipboard()}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition-colors"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>{t.pasteBtn}</span>
            </button>
          </div>
        </div>

        {/* Hero Section */}
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight text-slate-900 dark:text-white">
            {t.heading}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.subheading}
          </p>
        </div>

        {/* Unlimited Link Paste & Upload Card */}
        <div
          ref={inputSectionRef}
          className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4 sm:p-5 shadow-sm space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              {t.inputLabel}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handlePasteClipboard()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-[#0088CC] dark:text-[#2AABEE]" />
                <span>{t.pasteClipboard}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
              >
                <FileText className="w-3.5 h-3.5 text-emerald-500" />
                <span>{t.uploadTxt}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,text/plain"
                className="hidden"
                onChange={(e) => void handleUploadTxt(e)}
              />
            </div>
          </div>

          <textarea
            rows={4}
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text');
              if (pasted && extractSupportedVideoUrls(pasted).length > 0) {
                window.setTimeout(() => {
                  addUrlsFromText(pasted);
                }, 0);
              }
            }}
            placeholder={t.placeholder}
            className="w-full px-3.5 py-3 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0088CC]/40 resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (addUrlsFromText(rawInput) > 0) {
                    setRawInput('');
                  }
                }}
                disabled={!rawInput.trim()}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold disabled:opacity-40 transition-colors"
              >
                <span>+ {t.addLinks}</span>
              </button>
              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setEntries([]);
                    setRawInput('');
                    setStatusMessage(null);
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.clearAll}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                {t.batchLimitLabel}
              </span>
              {[0, 5, 10, 20].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setMaxBatchCount(num)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    maxBatchCount === num
                      ? 'bg-[#0088CC] text-white'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {num === 0 ? t.allUnlimited : num}
                </button>
              ))}
            </div>
          </div>

          {statusMessage && (
            <div className="rounded-xl bg-[#0088CC]/10 border border-[#0088CC]/25 px-3 py-2 text-xs font-medium text-[#0077B3] dark:text-[#2AABEE]">
              {statusMessage}
            </div>
          )}

          {/* Primary Resolve CTA */}
          <button
            type="button"
            disabled={fetching || (entries.length === 0 && !rawInput.trim())}
            onClick={() => void handleFetchAll()}
            className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            {fetching ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {t.fetchingBtn} ({progress.done}/{progress.total})
                </span>
              </>
            ) : (
              <>
                <Video className="w-4 h-4" />
                <span>
                  {t.fetchBtn}
                  {entries.length > 0 ? ` (${entries.length})` : ''}
                </span>
              </>
            )}
          </button>
        </div>

        {/* Queue List Preview (compact) */}
        {entries.length > 0 && resolvedItems.length < entries.length && (
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4 space-y-2.5">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {t.queueCount}: {entries.length}
            </div>
            <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
              {entries.map((entry, idx) => (
                <div
                  key={entry.url}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0E1621] border border-slate-200/70 dark:border-white/5 text-[11px]"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    {entry.status === 'loading' ? (
                      <Loader2 className="w-3.5 h-3.5 text-[#0088CC] animate-spin shrink-0" />
                    ) : entry.status === 'done' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : entry.status === 'error' ? (
                      <RefreshCw className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-md bg-slate-200 dark:bg-white/10 text-[10px] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-mono text-slate-700 dark:text-slate-300">
                        {entry.item?.title || entry.url}
                      </div>
                      {entry.error && (
                        <div className="text-[10px] text-rose-500 truncate">{entry.error}</div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEntries((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove link"
                    className="p-1 rounded-md text-slate-400 hover:text-rose-500 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Resolved HD Watermark-Free Results */}
        {resolvedItems.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                {t.readyCount(resolvedItems.length)}
              </div>
              {resolvedItems.length > 1 && (
                <button
                  type="button"
                  disabled={downloadingAll}
                  onClick={() => void handleDownloadAll()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#0088CC] hover:bg-[#0077B3] text-white text-xs font-bold disabled:opacity-50 transition-colors"
                >
                  {downloadingAll ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{t.downloadAllBtn}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {resolvedItems.map(({ item }) => (
                <div
                  key={`${item.id}-${item.sourceUrl}`}
                  className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] overflow-hidden shadow-sm flex flex-col"
                >
                  <div className="relative aspect-[16/10] bg-slate-900 overflow-hidden">
                    {item.cover ? (
                      <img
                        src={item.cover}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-500">
                        <Video className="w-8 h-8" />
                      </div>
                    )}
                    <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-emerald-600/90 text-white text-[10px] font-bold">
                      HD · No Logo
                    </div>
                    {item.duration > 0 && (
                      <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-mono font-bold">
                        {formatDuration(item.duration)}
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col gap-2.5">
                    <div className="min-w-0 space-y-0.5">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                        {item.title}
                      </h3>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
                        <span className="truncate">@{item.author}</span>
                        {item.sizeBytes ? (
                          <span className="font-mono shrink-0">{formatBytes(item.sizeBytes)}</span>
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-auto flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{t.previewBtn}</span>
                      </button>
                      <button
                        type="button"
                        disabled={downloadingId === item.id}
                        onClick={() => void handleDownloadOne(item)}
                        className="flex-1 min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        {downloadingId === item.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>{t.downloadOneBtn}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Inline Video Preview Sub-Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="max-w-sm w-full rounded-2xl bg-[#0E1621] border border-white/15 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-white/10">
              <div className="text-xs font-bold text-white truncate">{previewItem.title}</div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Close preview"
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <video
              controls
              autoPlay
              playsInline
              poster={previewItem.cover}
              src={previewItem.hdPlayUrl || previewItem.playUrl}
              className="w-full max-h-[70vh] bg-black"
            />
            <div className="p-3 flex items-center justify-end gap-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => void handleDownloadOne(previewItem)}
                className="w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>{t.downloadOneBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
