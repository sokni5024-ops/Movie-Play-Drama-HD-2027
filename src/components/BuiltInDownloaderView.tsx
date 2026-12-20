import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  CheckSquare,
  ClipboardPaste,
  Clock,
  Cookie,
  FileText,
  Film,
  Globe,
  ListOrdered,
  Loader2,
  Music,
  Play,
  RefreshCw,
  SearchCheck,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

type PlatformId =
  | 'douyin'
  | 'kuaishou'
  | 'tiktok'
  | 'hongguo'
  | 'youtube'
  | 'facebook'
  | 'instagram'
  | 'dailymotion'
  | 'x';

interface ResolvedVideoItem {
  id: string;
  platform?: PlatformId;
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

type QualityMode = 'hd' | 'mp4' | 'mp3';
type ListInsertMode = 'append' | 'replace';
type QueueFilter = 'all' | 'ready' | 'downloaded' | 'error';

interface QueueEntry {
  url: string;
  platform: PlatformId;
  status: 'pending' | 'loading' | 'done' | 'error';
  selected: boolean;
  downloaded: boolean;
  item?: ResolvedVideoItem;
  error?: string;
}

interface BuiltInDownloaderViewProps {
  title: string;
  onNotify?: (msg: string) => void;
}

interface StoredCookiesPayload {
  raw: string;
  expiresAt: number;
  savedAt: number;
}

const COOKIE_STORAGE_KEY = 'ntb_downloader_local_cookies_v1';
const COOKIE_TTL_MS = 60 * 60 * 1000; // 1 hour auto-expiry
const SAMPLE_DOUYIN_LINK = 'https://v.douyin.com/UfVgc_amN3E/';

const PLATFORM_META: Array<{
  id: PlatformId;
  label: string;
  colorClass: string;
  direct: boolean;
  usesCookies?: boolean;
  badgeText: string;
  hosts: string[];
}> = [
  {
    id: 'douyin',
    label: 'Douyin',
    colorClass: 'text-rose-600 dark:text-rose-400',
    direct: true,
    usesCookies: false,
    badgeText: 'No Cookies',
    hosts: ['v.douyin.com', 'www.douyin.com', 'douyin.com', 'iesdouyin.com', 'www.iesdouyin.com', 'm.douyin.com'],
  },
  {
    id: 'kuaishou',
    label: 'Kuaishou',
    colorClass: 'text-amber-600 dark:text-amber-400',
    direct: true,
    usesCookies: false,
    badgeText: 'No Cookies',
    hosts: ['v.kuaishou.com', 'www.kuaishou.com', 'kuaishou.com', 'm.kuaishou.com', 'live.kuaishou.com'],
  },
  {
    id: 'tiktok',
    label: 'TikTok Drama',
    colorClass: 'text-slate-900 dark:text-white',
    direct: true,
    usesCookies: true,
    badgeText: 'HD / Cookies',
    hosts: ['vt.tiktok.com', 'vm.tiktok.com', 'www.tiktok.com', 'tiktok.com', 'm.tiktok.com'],
  },
  {
    id: 'hongguo',
    label: 'Hongguo',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    direct: false,
    usesCookies: true,
    badgeText: 'Cookies',
    hosts: ['hongguoduanju.com', 'www.hongguoduanju.com', 'm.hongguoduanju.com', 'novelquickapp.com', 'www.novelquickapp.com'],
  },
  {
    id: 'youtube',
    label: 'YouTube',
    colorClass: 'text-red-600 dark:text-red-400',
    direct: false,
    usesCookies: false,
    badgeText: 'Beta',
    hosts: ['www.youtube.com', 'youtube.com', 'm.youtube.com', 'youtu.be'],
  },
  {
    id: 'facebook',
    label: 'Facebook',
    colorClass: 'text-blue-600 dark:text-blue-400',
    direct: false,
    usesCookies: false,
    badgeText: 'Beta',
    hosts: ['www.facebook.com', 'facebook.com', 'm.facebook.com', 'fb.watch'],
  },
  {
    id: 'instagram',
    label: 'Instagram',
    colorClass: 'text-pink-600 dark:text-pink-400',
    direct: false,
    usesCookies: false,
    badgeText: 'Beta',
    hosts: ['www.instagram.com', 'instagram.com'],
  },
  {
    id: 'dailymotion',
    label: 'Dailymotion',
    colorClass: 'text-sky-600 dark:text-sky-400',
    direct: true,
    usesCookies: false,
    badgeText: 'No Cookies',
    hosts: ['www.dailymotion.com', 'dailymotion.com', 'dai.ly'],
  },
  {
    id: 'x',
    label: 'X Downloader',
    colorClass: 'text-teal-600 dark:text-teal-400',
    direct: true,
    usesCookies: false,
    badgeText: 'No Cookies',
    hosts: ['x.com', 'www.x.com', 'mobile.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com', 'fxtwitter.com', 'vxtwitter.com'],
  },
];

const HOST_TO_PLATFORM = new Map<string, PlatformId>();
const PLATFORM_MAP = new Map<PlatformId, (typeof PLATFORM_META)[number]>();
for (const meta of PLATFORM_META) {
  PLATFORM_MAP.set(meta.id, meta);
  for (const h of meta.hosts) HOST_TO_PLATFORM.set(h, meta.id);
}

interface AnalyzedLinksResult {
  links: Array<{ url: string; platform: PlatformId }>;
  duplicates: number;
  unsupported: number;
  byPlatform: Record<string, number>;
}

function analyzeInputLinks(text: string): AnalyzedLinksResult {
  if (!text) return { links: [], duplicates: 0, unsupported: 0, byPlatform: {} };
  const matches = text.match(/https?:\/\/[^\s"'<>\]\)]+/gi) || [];
  const seen = new Set<string>();
  const links: Array<{ url: string; platform: PlatformId }> = [];
  const byPlatform: Record<string, number> = {};
  let duplicates = 0;
  let unsupported = 0;

  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;!?，。；！？、]+$/g, '');
    try {
      const parsed = new URL(cleaned);
      const host = parsed.hostname.toLowerCase();
      const platform = HOST_TO_PLATFORM.get(host);
      if (!platform) {
        unsupported++;
        continue;
      }
      parsed.protocol = 'https:';
      const normalized = parsed.toString();
      if (seen.has(normalized)) {
        duplicates++;
        continue;
      }
      seen.add(normalized);
      links.push({ url: normalized, platform });
      byPlatform[platform] = (byPlatform[platform] || 0) + 1;
    } catch {
      unsupported++;
    }
  }
  return { links, duplicates, unsupported, byPlatform };
}

function summarizeCookiesInfo(raw: string): { pairCount: number; domains: string[] } {
  const input = (raw || '').trim();
  if (!input) return { pairCount: 0, domains: [] };
  const lines = input.split(/\r?\n/);
  const domains = new Set<string>();
  let pairCount = 0;

  const looksNetscape = lines.some(
    (l) => !l.trim().startsWith('#') && l.includes('\t') && l.split('\t').length >= 7
  );
  if (looksNetscape) {
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || (line.startsWith('#') && !line.startsWith('#HttpOnly_'))) continue;
      const parts = line.replace(/^#HttpOnly_/, '').split('\t');
      if (parts.length < 7) continue;
      const dom = parts[0].replace(/^\./, '').toLowerCase();
      if (parts[5]?.trim() && parts[6]?.trim()) {
        pairCount++;
        if (dom) domains.add(dom);
      }
    }
  } else {
    for (const seg of input.split(';')) {
      if (seg.includes('=')) pairCount++;
    }
    if (pairCount > 0) domains.add('custom');
  }
  return { pairCount, domains: Array.from(domains).slice(0, 6) };
}

function sanitizeFileSegment(raw: string, fallback: string): string {
  const clean = (raw || '')
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return clean || fallback;
}

function formatEpisodeFileBase(
  namingEnabled: boolean,
  seriesName: string,
  startEp: number,
  indexInList: number,
  fallbackId: string
): string {
  if (!namingEnabled) {
    return `ntb_${indexInList + 1}_${sanitizeFileSegment(fallbackId, String(Date.now()))}`;
  }
  const base = sanitizeFileSegment(seriesName, 'NTB-Downloader');
  const epNum = Math.max(1, Math.floor(startEp || 1)) + indexInList;
  const padded = String(epNum).padStart(2, '0');
  return `${base}-EP${padded}`;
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

async function resolveVideoUrl(
  sourceUrl: string,
  localCookies: string
): Promise<ResolvedVideoItem> {
  const res = await fetch('/api/downloader/resolve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: sourceUrl,
      cookies: localCookies ? localCookies.slice(0, 64000) : '',
    }),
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
    throw new Error(data.error || 'មិនអាចដោះស្រាយតំណវីដេអូបានទេ។');
  }

  // Fallback only for Douyin/TikTok if static host lacks /api routes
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
    throw new Error(payload.msg || 'មិនអាចស្វែងរកវីដេអូគ្មាន Logo ពីតំណនេះទេ។');
  }
  const d = payload.data;
  const playUrl = sanitizeHttps(d.play);
  const hdPlayUrl = sanitizeHttps(d.hdplay) || playUrl;
  if (!playUrl && !hdPlayUrl) {
    throw new Error('រកមិនឃើញឯកសារវីដេអូសម្រាប់ទាញយកទេ។');
  }
  return {
    id: String(d.id || Date.now()),
    title: (d.title || 'Video').slice(0, 220),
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

function getTargetMediaForQuality(
  item: ResolvedVideoItem,
  quality: QualityMode
): { url: string; ext: 'mp4' | 'mp3' } {
  if (quality === 'mp3' && item.musicUrl) {
    return { url: item.musicUrl, ext: 'mp3' };
  }
  if (quality === 'mp4') {
    return { url: item.playUrl || item.hdPlayUrl, ext: 'mp4' };
  }
  return { url: item.hdPlayUrl || item.playUrl, ext: 'mp4' };
}

function buildProxyMediaUrl(
  targetUrl: string,
  name: string,
  ext: 'mp4' | 'mp3',
  inline = false
): string {
  const safeName = (name || 'ntb_video').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 72) || 'ntb_video';
  return `/api/downloader/file?url=${encodeURIComponent(targetUrl)}&name=${encodeURIComponent(
    safeName
  )}&ext=${ext}${inline ? '&inline=1' : ''}`;
}

function triggerDownloadUrl(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener noreferrer';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export const BuiltInDownloaderView: React.FC<BuiltInDownloaderViewProps> = ({
  title,
  onNotify,
}) => {
  const [lang, setLang] = useState<'km' | 'en'>('km');
  const [activeSection, setActiveSection] = useState<'downloader' | 'queue'>('downloader');
  const [rawInput, setRawInput] = useState('');
  const [entries, setEntries] = useState<QueueEntry[]>([]);

  // Local Multi-Site Cookies (1-hour auto-expire, never stored in Firestore)
  const [cookieText, setCookieText] = useState('');
  const [autoSaveCookies1h, setAutoSaveCookies1h] = useState(true);
  const [cookieExpiresAt, setCookieExpiresAt] = useState<number | null>(null);
  const [showCookiePasteBox, setShowCookiePasteBox] = useState(false);
  const [cookieDraft, setCookieDraft] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Series Naming & Episode Numbering (Screenshot 2)
  const [namingEnabled, setNamingEnabled] = useState(true);
  const [seriesName, setSeriesName] = useState('');
  const [startEpisode, setStartEpisode] = useState<number>(1);

  // Batch & Quality Settings
  const [batchPreset, setBatchPreset] = useState<number>(0); // 0 = All, -1 = Custom
  const [customCount, setCustomCount] = useState<string>('10');
  const [qualityMode, setQualityMode] = useState<QualityMode>('hd');
  const [concurrency, setConcurrency] = useState<1 | 3 | 5>(3);
  const [insertMode, setInsertMode] = useState<ListInsertMode>('append');
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');

  const [fetching, setFetching] = useState(false);
  const [fetchProgress, setFetchProgress] = useState({ done: 0, total: 0 });
  const [zipping, setZipping] = useState(false);
  const [zipProgress, setZipProgress] = useState({ done: 0, total: 0, bytes: 0 });
  const [zipMessage, setZipMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null
  );
  const [batchDownloading, setBatchDownloading] = useState(false);
  const [downloadingUrl, setDownloadingUrl] = useState<string | null>(null);
  const [previewEntry, setPreviewEntry] = useState<QueueEntry | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cookieFileInputRef = useRef<HTMLInputElement | null>(null);
  const inputBoxRef = useRef<HTMLTextAreaElement | null>(null);
  const queueSectionRef = useRef<HTMLDivElement | null>(null);

  // Load saved local cookies on mount & auto-purge if expired (> 1h)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(COOKIE_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredCookiesPayload;
      if (parsed && typeof parsed.raw === 'string' && typeof parsed.expiresAt === 'number') {
        if (Date.now() < parsed.expiresAt) {
          setCookieText(parsed.raw);
          setCookieExpiresAt(parsed.expiresAt);
        } else {
          localStorage.removeItem(COOKIE_STORAGE_KEY);
        }
      }
    } catch {
      try {
        localStorage.removeItem(COOKIE_STORAGE_KEY);
      } catch {
        // ignore storage restrictions
      }
    }
  }, []);

  // Live 30s tick for 1-hour cookie expiry countdown
  useEffect(() => {
    if (!cookieExpiresAt) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      if (now >= cookieExpiresAt) {
        setCookieText('');
        setCookieExpiresAt(null);
        try {
          localStorage.removeItem(COOKIE_STORAGE_KEY);
        } catch {
          // ignore
        }
        setStatusNotice(
          lang === 'km'
            ? 'Cookies បានផុតកំណត់ ១ ម៉ោង និងត្រូវបានលុបស្វ័យប្រវត្តិ។'
            : 'Local cookies expired after 1 hour and were cleared automatically.'
        );
      }
    }, 30000);
    return () => window.clearInterval(id);
  }, [cookieExpiresAt, lang]);

  const persistLocalCookies = (raw: string, save1h: boolean) => {
    const clean = raw.trim().slice(0, 64000);
    setCookieText(clean);
    if (!clean) {
      setCookieExpiresAt(null);
      try {
        localStorage.removeItem(COOKIE_STORAGE_KEY);
      } catch {
        // ignore
      }
      return;
    }
    if (save1h) {
      const exp = Date.now() + COOKIE_TTL_MS;
      setCookieExpiresAt(exp);
      setNowTick(Date.now());
      try {
        const payload: StoredCookiesPayload = { raw: clean, savedAt: Date.now(), expiresAt: exp };
        localStorage.setItem(COOKIE_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // ignore quota errors
      }
    } else {
      setCookieExpiresAt(null);
      try {
        localStorage.removeItem(COOKIE_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  };

  const cookieInfo = useMemo(() => summarizeCookiesInfo(cookieText), [cookieText]);
  const cookieRemainingMins = cookieExpiresAt
    ? Math.max(0, Math.ceil((cookieExpiresAt - nowTick) / 60000))
    : 0;

  const analysis = useMemo(() => analyzeInputLinks(rawInput), [rawInput]);
  const detectedLinks = analysis.links;

  const effectiveBatchLimit = useMemo(() => {
    if (batchPreset === 0) return 0;
    if (batchPreset === -1) {
      const parsed = Math.floor(Number(customCount));
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    }
    return batchPreset;
  }, [batchPreset, customCount]);

  const counts = useMemo(() => {
    let ready = 0;
    let downloaded = 0;
    let error = 0;
    let selected = 0;
    for (const e of entries) {
      if (e.status === 'done' && e.item) ready++;
      if (e.downloaded) downloaded++;
      if (e.status === 'error') error++;
      if (e.selected && e.status === 'done' && e.item) selected++;
    }
    return { all: entries.length, ready, downloaded, error, selected };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    if (queueFilter === 'ready') return entries.filter((e) => e.status === 'done' && e.item);
    if (queueFilter === 'downloaded') return entries.filter((e) => e.downloaded);
    if (queueFilter === 'error') return entries.filter((e) => e.status === 'error');
    return entries;
  }, [entries, queueFilter]);

  const previewExt = qualityMode === 'mp3' ? 'mp3' : 'mp4';
  const previewEp1 = `${formatEpisodeFileBase(true, seriesName, startEpisode, 0, 'id')}.${previewExt}`;
  const previewEp2 = `${formatEpisodeFileBase(true, seriesName, startEpisode, 1, 'id')}.${previewExt}`;

  const handleUploadCookieFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      persistLocalCookies(text, autoSaveCookies1h);
      const info = summarizeCookiesInfo(text);
      setStatusNotice(
        lang === 'km'
          ? `បានបញ្ចូល Cookies ដោយសុវត្ថិភាព (${info.pairCount} តម្លៃ · លើឧបករណ៍នេះប៉ុណ្ណោះ)។`
          : `Loaded ${info.pairCount} local cookie(s).`
      );
    } finally {
      e.target.value = '';
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setRawInput((prev) => (prev.trim() ? `${prev.trim()}\n${text.trim()}` : text.trim()));
        const res = analyzeInputLinks(text);
        setStatusNotice(
          lang === 'km'
            ? `បានបិទភ្ជាប់អត្ថបទ និងរកឃើញ ${res.links.length} Link ត្រឹមត្រូវ!`
            : `Pasted clipboard and found ${res.links.length} valid link(s)!`
        );
      }
    } catch {
      inputBoxRef.current?.focus();
      setStatusNotice(
        lang === 'km'
          ? 'សូម Paste ដោយផ្ទាល់ក្នុងប្រអប់ខាងក្រោម (Browser មិនទាន់អនុញ្ញាត Clipboard)។'
          : 'Please paste directly into the box below.'
      );
    }
  };

  const handleUploadTxt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setRawInput((prev) => (prev.trim() ? `${prev.trim()}\n${text.trim()}` : text.trim()));
      const n = analyzeInputLinks(text).links.length;
      setStatusNotice(
        lang === 'km'
          ? `បានអានឯកសារ .txt និងរកឃើញ ${n} Link ត្រឹមត្រូវ!`
          : `Loaded .txt file with ${n} valid link(s)!`
      );
    } finally {
      e.target.value = '';
    }
  };

  const runFetchWorkerPool = async (urlsToFetch: string[]) => {
    if (urlsToFetch.length === 0) return;
    setFetching(true);
    setFetchProgress({ done: 0, total: urlsToFetch.length });
    setStatusNotice(null);
    setZipMessage(null);

    let cursor = 0;
    let completed = 0;

    const worker = async () => {
      while (cursor < urlsToFetch.length) {
        const myIndex = cursor++;
        const url = urlsToFetch[myIndex];

        setEntries((prev) =>
          prev.map((e) => (e.url === url ? { ...e, status: 'loading', error: undefined } : e))
        );

        try {
          const resolved = await resolveVideoUrl(url, cookieText);
          setEntries((prev) =>
            prev.map((e) =>
              e.url === url
                ? {
                    ...e,
                    status: 'done',
                    item: resolved,
                    platform: (resolved.platform as PlatformId) || e.platform,
                    selected: true,
                    error: undefined,
                  }
                : e
            )
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Failed to resolve video.';
          setEntries((prev) =>
            prev.map((e) => (e.url === url ? { ...e, status: 'error', error: msg } : e))
          );
        } finally {
          completed++;
          setFetchProgress({ done: completed, total: urlsToFetch.length });
        }
      }
    };

    const workers = Array.from({ length: Math.min(concurrency, urlsToFetch.length) }, () => worker());
    await Promise.all(workers);
    setFetching(false);
    onNotify?.(
      lang === 'km'
        ? `បានទាញយកទិន្នន័យរួចរាល់ ${urlsToFetch.length} Link!`
        : `Finished resolving ${urlsToFetch.length} link(s)!`
    );
  };

  const handleFetchData = async () => {
    const incoming = analyzeInputLinks(rawInput).links;
    const cappedIncoming =
      effectiveBatchLimit > 0 ? incoming.slice(0, effectiveBatchLimit) : incoming;

    let nextEntries: QueueEntry[];
    if (insertMode === 'replace' && incoming.length > 0) {
      nextEntries = cappedIncoming.map(({ url, platform }) => ({
        url,
        platform,
        status: 'pending',
        selected: true,
        downloaded: false,
      }));
    } else {
      const existingSet = new Set(entries.map((e) => e.url));
      const newOnes: QueueEntry[] = cappedIncoming
        .filter(({ url }) => !existingSet.has(url))
        .map(({ url, platform }) => ({
          url,
          platform,
          status: 'pending',
          selected: true,
          downloaded: false,
        }));
      nextEntries = [...entries, ...newOnes];
    }

    setEntries(nextEntries);
    if (incoming.length > 0) setRawInput('');

    const pendingUrls = nextEntries
      .filter((e) => e.status === 'pending' || e.status === 'error')
      .map((e) => e.url);

    const targetUrls =
      effectiveBatchLimit > 0 ? pendingUrls.slice(0, effectiveBatchLimit) : pendingUrls;

    if (targetUrls.length === 0) {
      setStatusNotice(
        lang === 'km'
          ? 'សូម Paste Link វីដេអូយ៉ាងតិច ១ ជាមុនសិន!'
          : 'Please paste at least 1 valid video link first!'
      );
      return;
    }

    queueSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    await runFetchWorkerPool(targetUrls);
  };

  const getEpisodeBaseForEntry = (entry: QueueEntry, fallbackIndex = 0) => {
    const idx = entries.findIndex((e) => e.url === entry.url);
    return formatEpisodeFileBase(
      namingEnabled,
      seriesName,
      startEpisode,
      idx >= 0 ? idx : fallbackIndex,
      entry.item?.id || String(Date.now())
    );
  };

  const handleDownloadEntry = async (entry: QueueEntry, fallbackIndex = 0) => {
    if (!entry.item) return;
    const { url: mediaUrl, ext } = getTargetMediaForQuality(entry.item, qualityMode);
    if (!mediaUrl) return;
    setDownloadingUrl(entry.url);
    const baseName = getEpisodeBaseForEntry(entry, fallbackIndex);
    const proxyUrl = buildProxyMediaUrl(mediaUrl, baseName, ext, false);
    try {
      triggerDownloadUrl(proxyUrl, `${baseName}.${ext}`);
      setEntries((prev) =>
        prev.map((e) => (e.url === entry.url ? { ...e, downloaded: true } : e))
      );
    } finally {
      window.setTimeout(() => setDownloadingUrl(null), 500);
    }
  };

  const handleDownloadSelected = async () => {
    const targets = entries.filter((e) => e.selected && e.status === 'done' && e.item);
    if (targets.length === 0) return;
    setBatchDownloading(true);
    for (let i = 0; i < targets.length; i++) {
      await handleDownloadEntry(targets[i], i);
      await new Promise((r) => window.setTimeout(r, 700));
    }
    setBatchDownloading(false);
  };

  const handleDownloadZip = async () => {
    const targets = entries.filter((e) => e.selected && e.status === 'done' && e.item);
    if (targets.length === 0) {
      setZipMessage({
        tone: 'error',
        text:
          lang === 'km'
            ? 'សូមធីកជ្រើសរើសវីដេអូយ៉ាងតិច ១ ដែលរួចរាល់ជាមុនសិន។'
            : 'Select at least 1 ready video first.',
      });
      return;
    }

    setZipping(true);
    setZipProgress({ done: 0, total: targets.length, bytes: 0 });
    setZipMessage(null);
    try {
      const zip = new JSZip();
      let successCount = 0;
      let totalBytes = 0;
      const errors: string[] = [];

      for (let i = 0; i < targets.length; i++) {
        const entry = targets[i];
        const item = entry.item!;
        const { url: mediaUrl, ext } = getTargetMediaForQuality(item, qualityMode);
        const baseName = getEpisodeBaseForEntry(entry, i);
        const fileName = `${baseName}.${ext}`;
        const proxyUrl = buildProxyMediaUrl(mediaUrl, baseName, ext, false);

        try {
          const res = await fetch(proxyUrl, { cache: 'no-store' });
          if (!res.ok) {
            errors.push(`${fileName}: HTTP ${res.status}`);
          } else {
            const buf = await res.arrayBuffer();
            if (buf.byteLength < 1024) {
              errors.push(`${fileName}: ឯកសារទទេ ឬតូចខុសប្រក្រតី (${buf.byteLength}B)`);
            } else {
              zip.file(fileName, buf, { binary: true, compression: 'STORE' });
              totalBytes += buf.byteLength;
              successCount++;
              setEntries((prev) =>
                prev.map((e) => (e.url === entry.url ? { ...e, downloaded: true } : e))
              );
            }
          }
        } catch (err) {
          errors.push(
            `${fileName}: ${err instanceof Error ? err.message : 'Network error'}`
          );
        }

        setZipProgress({ done: i + 1, total: targets.length, bytes: totalBytes });
      }

      if (successCount === 0) {
        setZipMessage({
          tone: 'error',
          text:
            lang === 'km'
              ? `មិនអាចបង្កើតឯកសារ ZIP បានទេ (${errors[0] || 'Unknown error'})។ សូមសាកទាញយកម្តងមួយៗ ឬពិនិត្យបណ្តាញអ៊ីនធឺណិត។`
              : `Failed to build ZIP (${errors[0] || 'Unknown error'}). Try individual download.`,
        });
        return;
      }

      const zipBlob = await zip.generateAsync({
        type: 'blob',
        compression: 'STORE',
      });
      const firstBase = namingEnabled
        ? sanitizeFileSegment(seriesName, 'NTB-Downloader')
        : 'NTB-Downloader';
      const epStart = Math.max(1, Math.floor(startEpisode || 1));
      const zipFileName = namingEnabled
        ? `${firstBase}_EP${String(epStart).padStart(2, '0')}-EP${String(
            epStart + successCount - 1
          ).padStart(2, '0')}.zip`
        : `NTB_Downloader_${successCount}_files.zip`;

      const blobUrl = URL.createObjectURL(zipBlob);
      triggerDownloadUrl(blobUrl, zipFileName);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);

      setZipMessage({
        tone: 'success',
        text:
          lang === 'km'
            ? `✓ បានទាញយក ZIP រួចរាល់: ${zipFileName} (${successCount}/${targets.length} ឯកសារ · ${formatBytes(
                totalBytes
              )})${errors.length > 0 ? ` — រំលង ${errors.length} ឯកសារ` : ''}`
            : `✓ Downloaded ${zipFileName} (${successCount}/${targets.length} files · ${formatBytes(
                totalBytes
              )})`,
      });
    } catch (err) {
      setZipMessage({
        tone: 'error',
        text:
          lang === 'km'
            ? `បញ្ហាបង្កើត ZIP៖ ${err instanceof Error ? err.message : 'Memory/Browser limit'}`
            : `ZIP error: ${err instanceof Error ? err.message : 'Failed to zip'}`,
      });
    } finally {
      setZipping(false);
    }
  };

  const allReadySelected = counts.ready > 0 && counts.selected === counts.ready;
  const toggleSelectAll = () => {
    setEntries((prev) =>
      prev.map((e) => (e.status === 'done' && e.item ? { ...e, selected: !allReadySelected } : e))
    );
  };

  const platformEntries = Object.entries(analysis.byPlatform);

  return (
    <div className="w-full h-full overflow-y-auto bg-[#F4F6F9] dark:bg-[#0B111A] text-slate-900 dark:text-slate-100">
      {/* Top Sticky Sub-Header (mirrors Screenshot 1–4) */}
      <div className="sticky top-0 z-10 bg-white/95 dark:bg-[#17212B]/95 backdrop-blur-md border-b border-slate-200 dark:border-white/10 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
            {title}
          </span>
          <div className="hidden sm:flex items-center gap-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveSection('downloader')}
              className={`px-2.5 py-1 rounded-lg transition-colors ${
                activeSection === 'downloader'
                  ? 'bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              {lang === 'km' ? 'ទាញយក' : 'Downloader'}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveSection('queue');
                queueSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className={`px-2.5 py-1 rounded-lg transition-colors ${
                activeSection === 'queue'
                  ? 'bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              {lang === 'km' ? 'បញ្ជីវីដេអូ' : 'Queue'} ({counts.all})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:inline-flex items-center rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] p-0.5 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setLang('km')}
              className={`px-2 py-1 rounded-md ${
                lang === 'km'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'text-slate-500'
              }`}
            >
              ខ្មែរ
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-2 py-1 rounded-md ${
                lang === 'en'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'text-slate-500'
              }`}
            >
              <Globe className="w-3 h-3 inline mr-0.5" />
              EN
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handlePasteClipboard()}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm shrink-0 transition-colors"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span>{lang === 'km' ? 'បិទភ្ជាប់ Link' : 'Paste Link'}</span>
          </button>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-4">
        {/* CARD 1: Cookies Multi-Site (Get cookies.txt LOCALLY) — matches Screenshot 1 */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <Cookie className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                  Cookies (TikTok Short Drama &amp; Hongguo)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {lang === 'km'
                    ? 'ប្រើសម្រាប់តែ TikTok Short Drama Video និង Hongguo ប៉ុណ្ណោះ — ចំណែក Kuaishou, Douyin, X និង Dailymotion មិនប្រើ Cookies ឡើយ។'
                    : 'Used strictly for TikTok Short Drama Video and Hongguo only. Kuaishou and Douyin never use cookies.'}
                </p>
                <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Kuaishou &amp; Douyin: No Cookies Needed ✓</span>
                </div>
              </div>
            </div>
            {cookieInfo.pairCount > 0 && (
              <button
                type="button"
                onClick={() => persistLocalCookies('', false)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-rose-500 hover:bg-rose-500/10 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{lang === 'km' ? 'លុប' : 'Clear'}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => cookieFileInputRef.current?.click()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-amber-500" />
              <span>{lang === 'km' ? 'បញ្ចូល cookies.txt' : 'Upload cookies.txt'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCookieDraft(cookieText);
                setShowCookiePasteBox((v) => !v);
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-[#0088CC]" />
              <span>{lang === 'km' ? 'Paste ផ្ទាល់' : 'Paste Directly'}</span>
            </button>
            <input
              ref={cookieFileInputRef}
              type="file"
              accept=".txt,text/plain"
              className="hidden"
              onChange={(e) => void handleUploadCookieFile(e)}
            />

            {cookieInfo.pairCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                {cookieInfo.pairCount} cookies
                {cookieExpiresAt ? ` · ${cookieRemainingMins}m left` : ' · Session'}
              </span>
            )}
          </div>

          {showCookiePasteBox && (
            <div className="space-y-2 p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]">
              <textarea
                rows={4}
                value={cookieDraft}
                onChange={(e) => setCookieDraft(e.target.value)}
                placeholder="# Netscape HTTP Cookie File ឬ name=value; name2=value2"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#17212B] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCookiePasteBox(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-200/70 dark:hover:bg-white/10"
                >
                  {lang === 'km' ? 'បោះបង់' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    persistLocalCookies(cookieDraft, autoSaveCookies1h);
                    setShowCookiePasteBox(false);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold"
                >
                  {lang === 'km' ? 'រក្សាទុកលើឧបករណ៍' : 'Save Locally'}
                </button>
              </div>
            </div>
          )}

          {cookieInfo.domains.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
              {cookieInfo.domains.map((dom) => (
                <span
                  key={dom}
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                >
                  {dom}
                </span>
              ))}
            </div>
          )}

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {lang === 'km'
              ? 'សុវត្ថិភាព៖ ទិន្នន័យ និង Cookies ត្រូវបានរក្សាទុកស្វ័យប្រវត្តិរយៈពេល ១ ម៉ោងលើឧបករណ៍នេះ រួចលុបចោលដោយស្វ័យប្រវត្តិ (មិនរក្សាទុកលើ Database ឡើយ)។'
              : 'Security: Cookies stay strictly local in this browser and auto-expire after 1 hour.'}
          </p>

          <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] cursor-pointer">
            <input
              type="checkbox"
              checked={autoSaveCookies1h}
              onChange={(e) => {
                const checked = e.target.checked;
                setAutoSaveCookies1h(checked);
                if (cookieText) persistLocalCookies(cookieText, checked);
              }}
              className="w-4 h-4 accent-[#0088CC]"
            />
            <Clock className="w-4 h-4 text-rose-500 shrink-0" />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {lang === 'km' ? 'រក្សាទុកស្វ័យប្រវត្តិ ១ ម៉ោង' : 'Auto-save locally for 1 hour'}
            </span>
          </label>
        </section>

        {/* CARD 2: Series Naming & Episode Numbering — matches Screenshot 2 */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4 sm:p-5 shadow-sm space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <ListOrdered className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                  {lang === 'km'
                    ? 'ដាក់ឈ្មោះ & បង់លេខរៀងភាគរឿង'
                    : 'Series Naming & Episode Numbering'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {lang === 'km'
                    ? 'ទោះទាញមុនឬក្រោយក៏ដោយ ឯកសារនឹងដាក់ឈ្មោះ NTB-Downloader ជាមួយលេខរៀងភាគត្រឹមត្រូវ (ទាំង Single និង ZIP)។'
                    : 'Automatically names downloaded files and ZIP entries with sequential episode numbers.'}
                </p>
              </div>
            </div>

            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={namingEnabled}
                onChange={(e) => setNamingEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#0088CC]"
              />
              <span>{namingEnabled ? 'On' : 'Off'}</span>
            </label>
          </div>

          {namingEnabled && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {lang === 'km' ? 'ឈ្មោះរឿង (ស្រេចចិត្ត)' : 'Series Name (Optional)'}
                  </label>
                  <input
                    type="text"
                    maxLength={48}
                    value={seriesName}
                    onChange={(e) => setSeriesName(e.target.value)}
                    placeholder={lang === 'km' ? 'ឧ. LoveDrama' : 'e.g. LoveDrama'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/35"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {lang === 'km' ? 'ចាប់ពីភាគទី' : 'Start Episode'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={9999}
                    value={startEpisode}
                    onChange={(e) =>
                      setStartEpisode(Math.max(1, Math.min(9999, Math.round(Number(e.target.value) || 1))))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-xs sm:text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/35"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] px-3.5 py-2.5 space-y-1">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {lang === 'km' ? 'គំរូឈ្មោះឯកសារ៖' : 'Filename preview:'}
                </div>
                <div className="font-mono text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                  <div>{previewEp1}</div>
                  <div>{previewEp2}</div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* CARD 3: Multi-Site Link Input & Live Check-in / Analyse — matches Screenshot 3 */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePasteClipboard()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-[#0088CC]" />
              <span>{lang === 'km' ? 'Paste ពី Clipboard' : 'Paste Clipboard'}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-emerald-500" />
              <span>Upload .txt</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setRawInput((prev) =>
                  prev.includes(SAMPLE_DOUYIN_LINK)
                    ? prev
                    : prev.trim()
                    ? `${prev.trim()}\n${SAMPLE_DOUYIN_LINK}`
                    : SAMPLE_DOUYIN_LINK
                )
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
            >
              <span>{lang === 'km' ? '+ សាកល្បង Link គំរូ' : '+ Sample Link'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,text/plain"
              className="hidden"
              onChange={(e) => void handleUploadTxt(e)}
            />
          </div>

          {/* Supported platforms row (matches Screenshot 3) */}
          <div className="text-[11px] leading-relaxed flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              {lang === 'km' ? 'គាំទ្រ៖' : 'Supported:'}
            </span>
            {PLATFORM_META.map((p, i) => (
              <React.Fragment key={p.id}>
                <span className={`font-semibold ${p.colorClass}`}>{p.label}</span>
                {i < PLATFORM_META.length - 1 && (
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                )}
              </React.Fragment>
            ))}
          </div>

          <textarea
            ref={inputBoxRef}
            rows={5}
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder={
              lang === 'km'
                ? 'Paste Link វីដេអូ Douyin / Kuaishou / TikTok Drama / Hongguo / YouTube / Facebook / Instagram / Dailymotion / X Downloader ចូលទីនេះ (អាច Paste ម្តងច្រើន Link ឬអត្ថបទ Share ផ្ទាល់)...\nឧទាហរណ៍៖\nhttps://v.douyin.com/UfVgc_amN3E/\nhttps://www.kuaishou.com/short-video/3x89v6et6kaxnd4'
                : 'Paste multiple video links or full share text here...'
            }
            className="w-full px-3.5 py-3 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-xs sm:text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-rose-500/35 resize-y"
          />

          {/* Live Check-in & Link Analyse Bar */}
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                <SearchCheck className="w-4 h-4 text-[#0088CC]" />
                {lang === 'km' ? 'រកឃើញ' : 'Detected'}{' '}
                <span className="font-mono text-rose-600 dark:text-rose-400">
                  {detectedLinks.length}
                </span>{' '}
                {lang === 'km' ? 'Link ត្រឹមត្រូវ' : 'valid link(s)'}
              </span>
              <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {analysis.duplicates > 0 && <span>Dup: {analysis.duplicates}</span>}
                {analysis.unsupported > 0 && (
                  <span className="text-amber-600 dark:text-amber-400">
                    Skip: {analysis.unsupported}
                  </span>
                )}
              </div>
            </div>

            {platformEntries.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {platformEntries.map(([platId, count]) => {
                  const meta = PLATFORM_MAP.get(platId as PlatformId);
                  if (!meta) return null;
                  return (
                    <span
                      key={platId}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                        meta.direct
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {meta.label}: {count}{' '}
                      <span className="opacity-80">({meta.badgeText})</span>
                    </span>
                  );
                })}
              </div>
            )}

            {statusNotice && (
              <div className="text-[11px] font-medium text-[#0088CC] dark:text-[#2AABEE]">
                {statusNotice}
              </div>
            )}
          </div>
        </section>

        {/* CARD 4: Batch Count & Quality Settings */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4 sm:p-5 shadow-sm space-y-4">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
            {lang === 'km' ? 'កំណត់ចំនួន និងគុណភាពទាញយក' : 'Batch Count & Quality Settings'}
          </h2>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span>
                {lang === 'km'
                  ? 'ជ្រើសរើសចំនួនវីដេអូត្រូវទាញយក'
                  : 'Select number of videos to fetch'}
              </span>
              <span className="font-mono">
                {effectiveBatchLimit > 0
                  ? `${Math.min(effectiveBatchLimit, detectedLinks.length || counts.all)}/${detectedLinks.length || counts.all}`
                  : `${detectedLinks.length || counts.all}/${detectedLinks.length || counts.all}`}
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {[
                { val: 0, label: lang === 'km' ? 'ទាំងអស់' : 'All' },
                { val: 5, label: '5' },
                { val: 10, label: '10' },
                { val: 20, label: '20' },
                { val: 50, label: '50' },
                { val: -1, label: lang === 'km' ? 'កំណត់ចំនួន' : 'Custom' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setBatchPreset(opt.val)}
                  className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                    batchPreset === opt.val
                      ? 'bg-rose-600 border-rose-600 text-white shadow-sm'
                      : 'bg-slate-50 dark:bg-[#0E1621] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {batchPreset === -1 && (
              <input
                type="number"
                min={1}
                max={9999}
                value={customCount}
                onChange={(e) => setCustomCount(e.target.value)}
                placeholder="ឧ. 15"
                className="w-full sm:w-40 px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              {
                id: 'hd' as QualityMode,
                label: lang === 'km' ? 'ច្បាស់បំផុត (HD)' : 'Best Quality (HD)',
                icon: <Film className="w-3.5 h-3.5" />,
              },
              {
                id: 'mp4' as QualityMode,
                label: 'H.264 MP4',
                icon: <DownloadIcon />,
              },
              {
                id: 'mp3' as QualityMode,
                label: lang === 'km' ? 'សំឡេង MP3' : 'Audio MP3',
                icon: <Music className="w-3.5 h-3.5" />,
              },
            ].map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setQualityMode(q.id)}
                className={`min-h-[38px] px-3 py-2 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition-colors ${
                  qualityMode === q.id
                    ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                    : 'bg-slate-50 dark:bg-[#0E1621] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                }`}
              >
                {q.icon}
                <span>{q.label}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {lang === 'km' ? 'ល្បឿនទាញយកព្រមគ្នា' : 'Parallel Speed'}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {([1, 3, 5] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setConcurrency(n)}
                    className={`min-h-[34px] rounded-xl text-xs font-bold border transition-colors ${
                      concurrency === n
                        ? 'bg-[#0088CC] border-[#0088CC] text-white'
                        : 'bg-slate-50 dark:bg-[#0E1621] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {n}×
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {lang === 'km' ? 'របៀបបញ្ចូលបញ្ជី' : 'Queue Mode'}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'append' as ListInsertMode, label: lang === 'km' ? 'បន្ថែមចូលបញ្ជី' : 'Append' },
                  { id: 'replace' as ListInsertMode, label: lang === 'km' ? 'ជំនួសបញ្ជីចាស់' : 'Replace' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setInsertMode(m.id)}
                    className={`min-h-[34px] rounded-xl text-xs font-bold border transition-colors ${
                      insertMode === m.id
                        ? 'bg-[#0088CC] border-[#0088CC] text-white'
                        : 'bg-slate-50 dark:bg-[#0E1621] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={fetching || (detectedLinks.length === 0 && counts.all === 0)}
            onClick={() => void handleFetchData()}
            className="w-full min-h-[46px] rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-45 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            {fetching ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {lang === 'km' ? 'កំពុងទាញយកទិន្នន័យ...' : 'Fetching...'} ({fetchProgress.done}/
                  {fetchProgress.total})
                </span>
              </>
            ) : (
              <>
                <DownloadIcon />
                <span>
                  {lang === 'km' ? 'ទាញយកទិន្នន័យវីដេអូ' : 'Fetch Video Details'}
                  {detectedLinks.length > 0 ? ` (${detectedLinks.length})` : ''}
                </span>
              </>
            )}
          </button>
        </section>

        {/* CARD 5: Video Queue & Fixed ZIP Archive Builder — matches Screenshot 4 */}
        <section
          ref={queueSectionRef}
          className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4 sm:p-5 shadow-sm space-y-4"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {lang === 'km' ? 'បញ្ជីវីដេអូត្រៀមទាញយក' : 'Video Download Queue'}
          </h2>

          {/* Horizontally scrollable filter pills for mobile */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              { id: 'all' as QueueFilter, label: `${lang === 'km' ? 'ទាំងអស់' : 'All'} (${counts.all})` },
              { id: 'ready' as QueueFilter, label: `${lang === 'km' ? 'រួចរាល់' : 'Ready'} (${counts.ready})` },
              {
                id: 'downloaded' as QueueFilter,
                label: `${lang === 'km' ? 'បានទាញយក' : 'Downloaded'} (${counts.downloaded})`,
              },
              { id: 'error' as QueueFilter, label: `${lang === 'km' ? 'មានបញ្ហា' : 'Errors'} (${counts.error})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQueueFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  queueFilter === tab.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Batch Action Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={zipping || counts.selected === 0}
              onClick={() => void handleDownloadZip()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-45 text-xs font-bold text-slate-800 dark:text-slate-100 transition-colors"
            >
              {zipping ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />
              ) : (
                <Archive className="w-3.5 h-3.5 text-amber-500" />
              )}
              <span>
                {zipping
                  ? `ZIP ${zipProgress.done}/${zipProgress.total}${
                      zipProgress.bytes > 0 ? ` · ${formatBytes(zipProgress.bytes)}` : ''
                    }`
                  : `${lang === 'km' ? 'ទាញយកជា ZIP' : 'Download ZIP'} (${counts.selected})`}
              </span>
            </button>

            <button
              type="button"
              disabled={batchDownloading || counts.selected === 0}
              onClick={() => void handleDownloadSelected()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-bold transition-colors"
            >
              {batchDownloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <DownloadIcon />
              )}
              <span>
                {lang === 'km' ? 'ទាញយកដែលបានជ្រើស' : 'Download Selected'} ({counts.selected})
              </span>
            </button>

            {counts.ready > 0 && (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
              >
                {allReadySelected ? (
                  <CheckSquare className="w-3.5 h-3.5 text-[#0088CC]" />
                ) : (
                  <Square className="w-3.5 h-3.5" />
                )}
                <span>{lang === 'km' ? 'ជ្រើសទាំងអស់' : 'Select All'}</span>
              </button>
            )}

            {counts.all > 0 && (
              <button
                type="button"
                onClick={() => {
                  setEntries([]);
                  setZipMessage(null);
                }}
                className="ml-auto min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{lang === 'km' ? 'សម្អាត' : 'Clear'}</span>
              </button>
            )}
          </div>

          {zipMessage && (
            <div
              className={`rounded-xl border p-3 text-xs font-medium flex items-start gap-2 ${
                zipMessage.tone === 'success'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-200'
              }`}
            >
              {zipMessage.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{zipMessage.text}</span>
            </div>
          )}

          {filteredEntries.length === 0 ? (
            <div className="py-10 px-4 rounded-xl border border-dashed border-slate-200 dark:border-white/10 text-center space-y-2">
              <Film className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
              <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
                {lang === 'km' ? 'មិនទាន់មានវីដេអូក្នុងបញ្ជីនៅឡើយទេ' : 'No videos in queue yet'}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                {lang === 'km'
                  ? 'សូម Paste Link វីដេអូ Douyin ឬ Kuaishou នៅប្រអប់ខាងលើ រួចជ្រើសរើសចំនួនវីដេអូ និងចុច “ទាញយកទិន្នន័យវីដេអូ”។'
                  : 'Paste video links above and click Fetch Video Details.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredEntries.map((entry, idx) => {
                const epLabel = namingEnabled
                  ? formatEpisodeFileBase(true, seriesName, startEpisode, idx, entry.item?.id || '')
                  : '';
                const platMeta = PLATFORM_MAP.get(entry.platform);
                return (
                  <div
                    key={entry.url}
                    className="p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] flex flex-col sm:flex-row sm:items-center gap-3"
                  >
                    <div className="flex items-center gap-2.5 shrink-0">
                      {entry.status === 'done' && entry.item ? (
                        <button
                          type="button"
                          onClick={() =>
                            setEntries((prev) =>
                              prev.map((e) =>
                                e.url === entry.url ? { ...e, selected: !e.selected } : e
                              )
                            )
                          }
                          aria-label="Toggle select video"
                          className="text-slate-500 hover:text-[#0088CC]"
                        >
                          {entry.selected ? (
                            <CheckSquare className="w-4 h-4 text-[#0088CC]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      ) : entry.status === 'loading' ? (
                        <Loader2 className="w-4 h-4 text-[#0088CC] animate-spin" />
                      ) : (
                        <span className="w-4 h-4" />
                      )}

                      <div className="relative w-20 h-14 rounded-lg bg-slate-900 overflow-hidden shrink-0">
                        {entry.item?.cover ? (
                          <img
                            src={entry.item.cover}
                            alt={entry.item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-600">
                            <Film className="w-5 h-5" />
                          </div>
                        )}
                        {entry.item && entry.item.duration > 0 && (
                          <span className="absolute bottom-1 right-1 px-1 rounded bg-black/75 text-white text-[9px] font-mono">
                            {formatDuration(entry.item.duration)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      {epLabel && (
                        <div className="text-[10px] font-mono font-bold text-rose-600 dark:text-rose-400">
                          {epLabel}.{previewExt}
                        </div>
                      )}
                      <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                        {entry.item?.title || entry.url}
                      </div>
                      {entry.item ? (
                        <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                          {platMeta && <span className={platMeta.colorClass}>{platMeta.label}</span>}
                          <span>@{entry.item.author}</span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold uppercase">
                            {qualityMode === 'mp3'
                              ? 'MP3'
                              : qualityMode === 'hd'
                              ? 'HD · No Logo'
                              : 'MP4'}
                          </span>
                          {entry.item.sizeBytes ? (
                            <span className="font-mono">{formatBytes(entry.item.sizeBytes)}</span>
                          ) : null}
                          {entry.downloaded && (
                            <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              {lang === 'km' ? 'រួចរាល់' : 'Done'}
                            </span>
                          )}
                        </div>
                      ) : entry.error ? (
                        <div className="text-[11px] font-medium text-rose-500">{entry.error}</div>
                      ) : (
                        <div className="text-[11px] text-slate-400">
                          {entry.status === 'loading' ? 'Loading...' : 'Pending'}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {entry.item && (
                        <>
                          <button
                            type="button"
                            onClick={() => setPreviewEntry(entry)}
                            className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#17212B] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                          >
                            <Play className="w-3 h-3" />
                            <span className="hidden sm:inline">
                              {lang === 'km' ? 'មើលសាកល្បង' : 'Preview'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={downloadingUrl === entry.url}
                            onClick={() => void handleDownloadEntry(entry, idx)}
                            className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1"
                          >
                            {downloadingUrl === entry.url ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <DownloadIcon />
                            )}
                            <span>{lang === 'km' ? 'ទាញយក' : 'Save'}</span>
                          </button>
                        </>
                      )}
                      {entry.status === 'error' && (
                        <button
                          type="button"
                          onClick={() => void runFetchWorkerPool([entry.url])}
                          className="min-h-[34px] px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>{lang === 'km' ? 'សាកម្តងទៀត' : 'Retry'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEntries((prev) => prev.filter((e) => e.url !== entry.url))}
                        aria-label="Remove item"
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-500"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Inline Video Preview Sub-Modal */}
      {previewEntry?.item && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewEntry(null)}
        >
          <div
            className="max-w-sm w-full rounded-2xl bg-[#0E1621] border border-white/15 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-white/10">
              <div className="text-xs font-bold text-white truncate">{previewEntry.item.title}</div>
              <button
                type="button"
                onClick={() => setPreviewEntry(null)}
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
              poster={previewEntry.item.cover}
              src={buildProxyMediaUrl(
                previewEntry.item.hdPlayUrl || previewEntry.item.playUrl,
                getEpisodeBaseForEntry(previewEntry, 0),
                'mp4',
                true
              )}
              className="w-full max-h-[70vh] bg-black"
            />
            <div className="p-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => void handleDownloadEntry(previewEntry, 0)}
                className="w-full min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <DownloadIcon />
                <span>{lang === 'km' ? 'ទាញយកវីដេអូ' : 'Download Video'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const DownloadIcon: React.FC = () => (
  <svg
    className="w-3.5 h-3.5 shrink-0"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);
