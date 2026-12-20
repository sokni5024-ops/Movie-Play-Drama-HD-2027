// Shared multi-site video resolver helper (used by both Express server.ts and Vercel /api)
export type DownloaderPlatform =
  | 'douyin'
  | 'tiktok'
  | 'kuaishou'
  | 'dailymotion'
  | 'x'
  | 'facebook'
  | 'instagram'
  | 'youtube'
  | 'hongguo';

export interface ResolvedDownloaderItem {
  id: string;
  platform: DownloaderPlatform;
  title: string;
  author: string;
  authorAvatar: string;
  cover: string;
  duration: number;
  playUrl: string;
  hdPlayUrl: string;
  musicUrl: string;
  sizeBytes: number;
  sourceUrl: string;
}

export const ALLOWED_DOWNLOADER_SOURCE_HOSTS = new Set([
  // Douyin (no cookies required)
  'v.douyin.com',
  'www.douyin.com',
  'douyin.com',
  'iesdouyin.com',
  'www.iesdouyin.com',
  'm.douyin.com',
  // TikTok & TikTok Short Drama (cookies supported for drama episodes)
  'vt.tiktok.com',
  'vm.tiktok.com',
  'www.tiktok.com',
  'tiktok.com',
  'm.tiktok.com',
  // Kuaishou (no cookies required)
  'v.kuaishou.com',
  'www.kuaishou.com',
  'kuaishou.com',
  'm.kuaishou.com',
  'live.kuaishou.com',
  // Dailymotion
  'www.dailymotion.com',
  'dailymotion.com',
  'dai.ly',
  // X / Twitter
  'x.com',
  'www.x.com',
  'mobile.x.com',
  'twitter.com',
  'www.twitter.com',
  'mobile.twitter.com',
  'fxtwitter.com',
  'vxtwitter.com',
  // Hongguo (cookies supported)
  'novelquickapp.com',
  'www.novelquickapp.com',
  'hongguoduanju.com',
  'www.hongguoduanju.com',
  'm.hongguoduanju.com',
  // Facebook / Instagram / YouTube (analysis & best-effort)
  'www.facebook.com',
  'facebook.com',
  'm.facebook.com',
  'fb.watch',
  'www.instagram.com',
  'instagram.com',
  'www.youtube.com',
  'youtube.com',
  'm.youtube.com',
  'youtu.be',
]);

export function detectDownloaderPlatform(hostname: string): DownloaderPlatform | null {
  const h = hostname.toLowerCase();
  if (h.includes('douyin.com') || h.includes('iesdouyin.com')) return 'douyin';
  if (h.includes('tiktok.com')) return 'tiktok';
  if (h.includes('kuaishou.com')) return 'kuaishou';
  if (h.includes('dailymotion.com') || h === 'dai.ly') return 'dailymotion';
  if (
    h === 'x.com' ||
    h.endsWith('.x.com') ||
    h.includes('twitter.com') ||
    h === 'fxtwitter.com' ||
    h === 'vxtwitter.com'
  ) {
    return 'x';
  }
  if (h.includes('facebook.com') || h === 'fb.watch') return 'facebook';
  if (h.includes('instagram.com')) return 'instagram';
  if (h.includes('youtube.com') || h === 'youtu.be') return 'youtube';
  if (h.includes('hongguoduanju.com') || h.includes('novelquickapp.com')) return 'hongguo';
  return null;
}

export function isAllowedDownloaderMediaHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'tikwm.com' ||
    h.endsWith('.tikwm.com') ||
    h.endsWith('.tiktokcdn.com') ||
    h.endsWith('.tiktokcdn-us.com') ||
    h.endsWith('.tiktokcdn-eu.com') ||
    h.endsWith('.tiktokv.com') ||
    h.endsWith('.tiktokv.us') ||
    h.endsWith('.douyinvod.com') ||
    h.endsWith('.douyinpic.com') ||
    h.endsWith('.byteoversea.com') ||
    h.endsWith('.ibytedtos.com') ||
    h.endsWith('.ibyteimg.com') ||
    h.endsWith('.byteimg.com') ||
    h.endsWith('.pstatp.com') ||
    h.endsWith('.zjcdn.com') ||
    h.endsWith('.snssdk.com') ||
    h.endsWith('.amemv.com') ||
    h.endsWith('.musical.ly') ||
    // Hongguo CDNs
    h.endsWith('.qznovelvod.com') ||
    h.endsWith('.fqnovelpic.com') ||
    h.endsWith('.hongguoduanju.com') ||
    h.endsWith('.novelquickapp.com') ||
    // Kuaishou CDNs
    h.endsWith('.yximgs.com') ||
    h.endsWith('.kwaicdn.com') ||
    h.endsWith('.kwai.net') ||
    h.endsWith('.kuaishouzt.com') ||
    h.endsWith('.kuaishou.com') ||
    h.endsWith('.kspkg.com') ||
    h.endsWith('.gifshow.com') ||
    // X / Twitter CDN
    h === 'video.twimg.com' ||
    h === 'pbs.twimg.com' ||
    h.endsWith('.twimg.com') ||
    // Dailymotion CDN
    h.endsWith('.dmcdn.net') ||
    h.endsWith('.dailymotion.com') ||
    // Meta CDN
    h.endsWith('.fbcdn.net') ||
    h.endsWith('.cdninstagram.com')
  );
}

export function sanitizeDownloaderHttpsUrl(raw: unknown): string {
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

/**
 * Extracts only cookies matching targetHostname from Netscape cookies.txt or raw Cookie header.
 * Only used for TikTok Short Drama and Hongguo (NEVER sent to Kuaishou or Douyin).
 */
function filterCookieHeaderForHost(rawCookies: string, targetHostname: string): string {
  const input = (rawCookies || '').trim().slice(0, 64000);
  if (!input) return '';
  const target = targetHostname.toLowerCase();
  const pairs: string[] = [];

  const lines = input.split(/\r?\n/);
  const looksNetscape = lines.some(
    (l) => !l.trim().startsWith('#') && l.includes('\t') && l.split('\t').length >= 7
  );

  if (looksNetscape) {
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || (line.startsWith('#') && !line.startsWith('#HttpOnly_'))) continue;
      const cleaned = line.replace(/^#HttpOnly_/, '');
      const parts = cleaned.split('\t');
      if (parts.length < 7) continue;
      const domain = parts[0].toLowerCase().replace(/^\./, '');
      const name = parts[5].trim();
      const val = parts[6].trim();
      if (!name || !val || /[\r\n;]/.test(name + val)) continue;
      if (target === domain || target.endsWith(`.${domain}`)) {
        pairs.push(`${name}=${val}`);
      }
    }
  } else {
    for (const seg of input.split(';')) {
      const idx = seg.indexOf('=');
      if (idx <= 0) continue;
      const k = seg.slice(0, idx).trim();
      const v = seg.slice(idx + 1).trim();
      if (k && v && /^[a-zA-Z0-9._-]+$/.test(k) && !/[\r\n]/.test(v)) {
        pairs.push(`${k}=${v}`);
      }
    }
  }

  return pairs.join('; ').slice(0, 8192);
}

const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function isDouyinSourceHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h.includes('douyin.com') || h.includes('iesdouyin.com');
}

function extractDouyinVideoIdFromUrl(rawUrl: string): string {
  const m =
    rawUrl.match(/\/(?:video|note|share\/video)\/(\d{8,25})/) ||
    rawUrl.match(/[?&](?:modal_id|aweme_id|item_ids)=(\d{8,25})/);
  return m ? m[1] : '';
}

function decodeBasicHtml(raw: string): string {
  return raw
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\\u002F/gi, '/')
    .replace(/\\u0026/gi, '&')
    .replace(/\\u003D/gi, '=')
    .replace(/\\u003F/gi, '?')
    .replace(/\\\//g, '/');
}

function forceHttps(raw: string): string {
  if (!raw) return '';
  return raw.replace(/^http:\/\//i, 'https://');
}

// ==================== DOUYIN (COOKIE-FREE) ====================
async function resolveDouyinDirect(parsedSource: URL): Promise<ResolvedDownloaderItem> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    let awemeId = extractDouyinVideoIdFromUrl(parsedSource.toString());
    if (!awemeId) {
      const headers: Record<string, string> = { 'User-Agent': MOBILE_UA, Accept: 'text/html' };
      const headRes = await fetch(parsedSource.toString(), {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });
      const loc = headRes.headers.get('location') || '';
      awemeId = extractDouyinVideoIdFromUrl(loc);
      if (!awemeId && loc) {
        try {
          const nextParsed = new URL(loc, parsedSource.toString());
          if (nextParsed.protocol === 'https:' && isDouyinSourceHost(nextParsed.hostname)) {
            const followRes = await fetch(nextParsed.toString(), {
              method: 'GET',
              headers,
              redirect: 'follow',
              signal: controller.signal,
            });
            awemeId = extractDouyinVideoIdFromUrl(followRes.url || '');
            if (!awemeId) {
              const body = await followRes.text();
              const parsedFromHtml = parseDouyinShareHtml(body, parsedSource.toString());
              if (parsedFromHtml) return parsedFromHtml;
            }
          }
        } catch {
          // fall through
        }
      }
    }

    if (!awemeId) {
      throw new Error('រកមិនឃើញលេខសម្គាល់វីដេអូ Douyin ពីតំណនេះទេ។');
    }

    const shareUrl = `https://www.iesdouyin.com/share/video/${encodeURIComponent(awemeId)}/`;
    const shareRes = await fetch(shareUrl, {
      method: 'GET',
      headers: {
        'User-Agent': MOBILE_UA,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
      redirect: 'follow',
      signal: controller.signal,
    });

    if (!shareRes.ok) {
      throw new Error(`មិនអាចទាញព័ត៌មានពី Douyin បានទេ (HTTP ${shareRes.status})។`);
    }

    const html = await shareRes.text();
    const parsed = parseDouyinShareHtml(html, parsedSource.toString(), awemeId);
    if (!parsed) {
      throw new Error('Douyin បានផ្លាស់ប្តូរទម្រង់ ឬវីដេអូនេះត្រូវបានដាក់ឯកជន។');
    }
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

function parseDouyinShareHtml(
  html: string,
  sourceUrl: string,
  fallbackId = ''
): ResolvedDownloaderItem | null {
  const routerMatch = html.match(/window\._ROUTER_DATA\s*=\s*(\{[\s\S]*?\})\s*<\/script>/);
  if (!routerMatch) return null;

  let routerData: {
    loaderData?: Record<
      string,
      {
        videoInfoRes?: {
          item_list?: Array<{
            aweme_id?: string;
            desc?: string;
            duration?: number;
            author?: {
              nickname?: string;
              unique_id?: string;
              avatar_thumb?: { url_list?: string[] };
            };
            video?: {
              duration?: number;
              cover?: { url_list?: string[] };
              origin_cover?: { url_list?: string[] };
              play_addr?: { uri?: string; url_list?: string[] };
            };
            music?: {
              play_url?: { url_list?: string[] };
            };
          }>;
        };
      }
    >;
  };

  try {
    routerData = JSON.parse(routerMatch[1]);
  } catch {
    return null;
  }

  const pageNode = Object.values(routerData.loaderData || {}).find(
    (v) => v && typeof v === 'object' && v.videoInfoRes
  );
  const item = pageNode?.videoInfoRes?.item_list?.[0];
  if (!item) return null;

  const rawVidUri = (item.video?.play_addr?.uri || '').trim();
  const rawPlayList = item.video?.play_addr?.url_list || [];
  let playUrl = '';
  let hdPlayUrl = '';

  if (rawVidUri && /^[a-zA-Z0-9_-]{8,120}$/.test(rawVidUri)) {
    playUrl = `https://aweme.snssdk.com/aweme/v1/play/?video_id=${encodeURIComponent(
      rawVidUri
    )}&ratio=720p&line=0`;
    hdPlayUrl = `https://aweme.snssdk.com/aweme/v1/play/?video_id=${encodeURIComponent(
      rawVidUri
    )}&ratio=1080p&line=0`;
  } else if (rawPlayList.length > 0) {
    const cleaned = rawPlayList[0].replace('/playwm/', '/play/');
    playUrl = sanitizeDownloaderHttpsUrl(forceHttps(cleaned));
    hdPlayUrl = playUrl;
  }

  if (!playUrl && !hdPlayUrl) return null;

  const rawDur =
    typeof item.video?.duration === 'number'
      ? item.video.duration
      : typeof item.duration === 'number'
      ? item.duration
      : 0;
  const durationSec = rawDur > 1000 ? Math.round(rawDur / 1000) : Math.round(rawDur);

  const coverRaw =
    item.video?.cover?.url_list?.[0] || item.video?.origin_cover?.url_list?.[0] || '';
  const avatarRaw = item.author?.avatar_thumb?.url_list?.[0] || '';
  const musicRaw = item.music?.play_url?.url_list?.[0] || '';

  return {
    id: String(item.aweme_id || fallbackId || Date.now()),
    platform: 'douyin',
    title: (item.desc || 'Douyin Video').slice(0, 220),
    author: (item.author?.nickname || item.author?.unique_id || 'Douyin Creator').slice(0, 80),
    authorAvatar: sanitizeDownloaderHttpsUrl(forceHttps(avatarRaw)),
    cover: sanitizeDownloaderHttpsUrl(forceHttps(coverRaw)),
    duration: Math.max(0, durationSec),
    playUrl,
    hdPlayUrl,
    musicUrl: sanitizeDownloaderHttpsUrl(forceHttps(musicRaw)),
    sizeBytes: 0,
    sourceUrl,
  };
}

// ==================== TIKTOK & TIKTOK SHORT DRAMA (API + OPTIONAL COOKIES) ====================
async function resolveViaTikWm(
  parsedSource: URL,
  platform: DownloaderPlatform
): Promise<ResolvedDownloaderItem> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const formBody = new URLSearchParams({
      url: parsedSource.toString(),
      hd: '1',
    });
    const upstream = await fetch('https://www.tikwm.com/api/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        Accept: 'application/json',
        'User-Agent': DESKTOP_UA,
      },
      body: formBody.toString(),
      signal: controller.signal,
    });

    if (!upstream.ok) {
      throw new Error(`មិនអាចភ្ជាប់ម៉ាស៊ីនទាញយកបានទេ (HTTP ${upstream.status})។`);
    }

    const payload = (await upstream.json()) as {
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
      throw new Error(payload.msg || 'មិនអាចស្វែងរកវីដេអូគ្មាន Logo ពីតំណនេះបានទេ។');
    }

    const d = payload.data;
    const playUrl = sanitizeDownloaderHttpsUrl(d.play);
    const hdPlayUrl = sanitizeDownloaderHttpsUrl(d.hdplay) || playUrl;
    if (!playUrl && !hdPlayUrl) {
      throw new Error('រកមិនឃើញឯកសារវីដេអូសម្រាប់ទាញយកទេ។');
    }

    return {
      id: String(d.id || Date.now()),
      platform,
      title: (d.title || 'TikTok Video').slice(0, 220),
      author: (d.author?.nickname || d.author?.unique_id || 'Creator').slice(0, 80),
      authorAvatar: sanitizeDownloaderHttpsUrl(d.author?.avatar),
      cover: sanitizeDownloaderHttpsUrl(d.cover) || sanitizeDownloaderHttpsUrl(d.origin_cover),
      duration: typeof d.duration === 'number' && d.duration >= 0 ? d.duration : 0,
      playUrl,
      hdPlayUrl,
      musicUrl: sanitizeDownloaderHttpsUrl(d.music),
      sizeBytes:
        typeof d.hd_size === 'number' && d.hd_size > 0
          ? d.hd_size
          : typeof d.size === 'number' && d.size > 0
          ? d.size
          : 0,
      sourceUrl: parsedSource.toString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function resolveTikTokWithCookies(
  parsedSource: URL,
  cookieHeader: string
): Promise<ResolvedDownloaderItem> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const res = await fetch(parsedSource.toString(), {
      method: 'GET',
      headers: {
        'User-Agent': DESKTOP_UA,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
        Cookie: cookieHeader,
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`TikTok Short Drama HTTP ${res.status}`);
    }
    const html = await res.text();
    const unescaped = decodeBasicHtml(html);

    const rehydration = html.match(
      /<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/i
    );
    if (rehydration?.[1]) {
      try {
        const json = JSON.parse(rehydration[1]) as {
          __DEFAULT_SCOPE__?: Record<string, { itemInfo?: { itemStruct?: Record<string, unknown> } }>;
        };
        const itemStruct =
          json.__DEFAULT_SCOPE__?.['webapp.video-detail']?.itemInfo?.itemStruct;
        if (itemStruct && typeof itemStruct === 'object') {
          const videoObj = itemStruct.video as
            | { playAddr?: string; downloadAddr?: string; cover?: string; duration?: number }
            | undefined;
          const authorObj = itemStruct.author as
            | { nickname?: string; uniqueId?: string; avatarThumb?: string }
            | undefined;
          const playUrl = sanitizeDownloaderHttpsUrl(
            forceHttps(videoObj?.playAddr || videoObj?.downloadAddr || '')
          );
          if (playUrl) {
            return {
              id: String(itemStruct.id || Date.now()),
              platform: 'tiktok',
              title: String(itemStruct.desc || 'TikTok Drama Video').slice(0, 220),
              author: String(authorObj?.nickname || authorObj?.uniqueId || 'TikTok').slice(0, 80),
              authorAvatar: sanitizeDownloaderHttpsUrl(forceHttps(authorObj?.avatarThumb || '')),
              cover: sanitizeDownloaderHttpsUrl(forceHttps(videoObj?.cover || '')),
              duration: Number(videoObj?.duration) || 0,
              playUrl,
              hdPlayUrl: playUrl,
              musicUrl: '',
              sizeBytes: 0,
              sourceUrl: parsedSource.toString(),
            };
          }
        }
      } catch {
        // fall through to regex
      }
    }

    const playMatch =
      unescaped.match(/"playAddr"\s*:\s*"(https:\/\/[^"]+)"/i) ||
      unescaped.match(/"downloadAddr"\s*:\s*"(https:\/\/[^"]+)"/i);
    const playUrl = sanitizeDownloaderHttpsUrl(playMatch?.[1] || '');
    if (!playUrl) {
      throw new Error(
        'TikTok Short Drama នេះមិនទាន់រកឃើញ MP4 ទេ — សូមពិនិត្យ cookies.txt របស់ TikTok ឡើងវិញ ឬសាកល្បង export cookies ថ្មី។'
      );
    }
    const idMatch = (res.url || parsedSource.toString()).match(/\/video\/(\d{8,25})/);
    return {
      id: idMatch?.[1] || `tt_${Date.now()}`,
      platform: 'tiktok',
      title: 'TikTok Short Drama Video',
      author: 'TikTok',
      authorAvatar: '',
      cover: '',
      duration: 0,
      playUrl,
      hdPlayUrl: playUrl,
      musicUrl: '',
      sizeBytes: 0,
      sourceUrl: parsedSource.toString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

// ==================== KUAISHOU (100% COOKIE-FREE) ====================
function extractKuaishouMediaFromHtml(rawHtml: string): {
  mediaUrl: string;
  title: string;
  author: string;
  cover: string;
} {
  const unescaped = decodeBasicHtml(rawHtml);
  const candidates = [
    unescaped.match(/"srcNoMark"\s*:\s*"(https?:\/\/[^"]+)"/i)?.[1],
    unescaped.match(/"photoUrl"\s*:\s*"(https?:\/\/[^"]+\.mp4[^"]*)"/i)?.[1],
    unescaped.match(/"mainMvUrls"\s*:\s*\[\s*\{[^}]*"url"\s*:\s*"(https?:\/\/[^"]+)"/i)?.[1],
    unescaped.match(/"mp4Url"\s*:\s*"(https?:\/\/[^"]+)"/i)?.[1],
    unescaped.match(/"playUrl"\s*:\s*"(https?:\/\/[^"]+\.mp4[^"]*)"/i)?.[1],
    unescaped.match(/"url"\s*:\s*"(https?:\/\/[^"]*(?:yximgs|kwaicdn|kuaishouzt|kspkg|gifshow)[^"]*\.mp4[^"]*)"/i)?.[1],
    unescaped.match(/<meta[^>]+property=["']og:video(?::secure_url)?["'][^>]+content=["'](https?:\/\/[^"]+)["']/i)?.[1],
    unescaped.match(/<video[^>]+src=["'](https?:\/\/[^"]+)["']/i)?.[1],
  ].filter((u): u is string => Boolean(u));

  let mediaUrl = '';
  for (const raw of candidates) {
    const safe = sanitizeDownloaderHttpsUrl(forceHttps(raw));
    if (safe && isAllowedDownloaderMediaHost(new URL(safe).hostname)) {
      mediaUrl = safe;
      break;
    }
  }
  const titleMatch =
    unescaped.match(/"caption"\s*:\s*"([^"]{1,200})"/i) ||
    unescaped.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
  const authorMatch = unescaped.match(/"userName"\s*:\s*"([^"]{1,80})"/i);
  const coverMatch =
    unescaped.match(/"coverUrl"\s*:\s*"(https?:\/\/[^"]+)"/i) ||
    unescaped.match(/<meta[^>]+property=["']og:image["'][^>]+content=["'](https?:\/\/[^"']+)["']/i);

  return {
    mediaUrl,
    title: (titleMatch?.[1] || 'Kuaishou Video').slice(0, 220),
    author: (authorMatch?.[1] || 'Kuaishou Creator').slice(0, 80),
    cover: sanitizeDownloaderHttpsUrl(forceHttps(coverMatch?.[1] || '')),
  };
}

async function resolveKuaishouNoCookies(parsedSource: URL): Promise<ResolvedDownloaderItem> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const mobileHeaders: Record<string, string> = {
      'User-Agent': MOBILE_UA,
      Accept: 'text/html,application/xhtml+xml,application/json',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    };

    let finalUrl = parsedSource.toString();
    let html = '';
    try {
      const res = await fetch(parsedSource.toString(), {
        method: 'GET',
        headers: mobileHeaders,
        redirect: 'follow',
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`មិនអាចបើកតំណ Kuaishou បានទេ (HTTP ${res.status})។`);
      }
      finalUrl = res.url || parsedSource.toString();
      html = await res.text();
    } catch (err) {
      if (err instanceof Error && err.message.includes('HTTP ')) throw err;
      throw new Error(
        'មិនអាចភ្ជាប់ទៅម៉ាស៊ីនមេ Kuaishou បានទេ (Network / Timeout)។ Kuaishou មិនប្រើ Cookies ទេ — សូមសាកចុច Retry ម្តងទៀត។'
      );
    }

    const idMatch = finalUrl.match(/(?:short-video|photo|fw\/photo)\/([a-zA-Z0-9_-]+)/);
    let parsed = extractKuaishouMediaFromHtml(html);

    // Fallback: cookie-free mobile share page on v.m.chenzhongtech.com
    if (!parsed.mediaUrl && idMatch?.[1]) {
      try {
        const mobRes = await fetch(
          `https://v.m.chenzhongtech.com/fw/photo/${encodeURIComponent(idMatch[1])}`,
          {
            method: 'GET',
            headers: mobileHeaders,
            redirect: 'follow',
            signal: controller.signal,
          }
        );
        if (mobRes.ok) {
          parsed = extractKuaishouMediaFromHtml(await mobRes.text());
        }
      } catch {
        // fall through to clear error below
      }
    }

    if (!parsed.mediaUrl) {
      throw new Error(
        'Kuaishou មិនប្រើ Cookies ទេ — រកមិនឃើញ MP4 ពីតំណនេះ (អាចជាតំណគំរូ ឬវីដេអូត្រូវបានលុប/ឯកជន)។ សូមសាក Copy link ថ្មីពី App Kuaishou។'
      );
    }

    return {
      id: idMatch?.[1] || `ks_${Date.now()}`,
      platform: 'kuaishou',
      title: parsed.title,
      author: parsed.author,
      authorAvatar: '',
      cover: parsed.cover,
      duration: 0,
      playUrl: parsed.mediaUrl,
      hdPlayUrl: parsed.mediaUrl,
      musicUrl: '',
      sizeBytes: 0,
      sourceUrl: parsedSource.toString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

// ==================== HONGGUO SHORT DRAMA (REQUIRES COOKIES) ====================
async function resolveHongguoWithCookies(
  parsedSource: URL,
  cookieHeader: string
): Promise<ResolvedDownloaderItem> {
  if (!cookieHeader) {
    throw new Error(
      'Hongguo ត្រូវការ cookies.txt! សូមបញ្ចូល cookies.txt របស់ Hongguo នៅប្រអប់ "Cookies (TikTok Short Drama & Hongguo)" ខាងលើជាមុនសិន។'
    );
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const res = await fetch(parsedSource.toString(), {
      method: 'GET',
      headers: {
        'User-Agent': MOBILE_UA,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        Cookie: cookieHeader,
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`មិនអាចបើកតំណ Hongguo បានទេ (HTTP ${res.status})។`);
    }
    const html = await res.text();
    const unescaped = decodeBasicHtml(html);

    const candidates = [
      unescaped.match(/"main_url"\s*:\s*"(https?:\/\/[^"]+)"/i)?.[1],
      unescaped.match(/"play_url"\s*:\s*"(https?:\/\/[^"]+)"/i)?.[1],
      unescaped.match(/"video_url"\s*:\s*"(https?:\/\/[^"]+)"/i)?.[1],
      unescaped.match(/<meta[^>]+property=["']og:video["'][^>]+content=["'](https?:\/\/[^"]+)["']/i)?.[1],
    ].filter((u): u is string => Boolean(u));

    let mediaUrl = '';
    for (const raw of candidates) {
      const safe = sanitizeDownloaderHttpsUrl(forceHttps(raw));
      if (safe && isAllowedDownloaderMediaHost(new URL(safe).hostname)) {
        mediaUrl = safe;
        break;
      }
    }

    if (!mediaUrl) {
      throw new Error(
        'រកមិនឃើញឯកសារ MP4 ផ្ទាល់ពី Hongguo ទេ។ សូមពិនិត្យថា cookies.txt របស់ Hongguo នៅសុពលភាព (ឬវីដេអូនេះប្រើ DRM stream)។'
      );
    }

    const titleMatch = unescaped.match(
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i
    );
    const coverMatch = unescaped.match(
      /<meta[^>]+property=["']og:image["'][^>]+content=["'](https?:\/\/[^"']+)["']/i
    );

    return {
      id: `hg_${Date.now()}`,
      platform: 'hongguo',
      title: (titleMatch?.[1] || 'Hongguo Short Drama').slice(0, 220),
      author: 'Hongguo',
      authorAvatar: '',
      cover: sanitizeDownloaderHttpsUrl(forceHttps(coverMatch?.[1] || '')),
      duration: 0,
      playUrl: mediaUrl,
      hdPlayUrl: mediaUrl,
      musicUrl: '',
      sizeBytes: 0,
      sourceUrl: parsedSource.toString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

// ==================== X / TWITTER (COOKIE-FREE) ====================
async function resolveXTwitter(parsedSource: URL): Promise<ResolvedDownloaderItem> {
  const m = parsedSource.pathname.match(/\/(?:[a-zA-Z0-9_]+|i)\/status\/(\d{5,25})/);
  if (!m) {
    throw new Error('រកមិនឃើញលេខសម្គាល់ Post ពីតំណ X/Twitter ទេ។');
  }
  const tweetId = m[1];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const res = await fetch(`https://api.fxtwitter.com/status/${encodeURIComponent(tweetId)}`, {
      headers: { Accept: 'application/json', 'User-Agent': DESKTOP_UA },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`មិនអាចទាញទិន្នន័យ X/Twitter បានទេ (HTTP ${res.status})។`);
    }
    const json = (await res.json()) as {
      tweet?: {
        text?: string;
        author?: { name?: string; screen_name?: string; avatar_url?: string };
        media?: {
          videos?: Array<{
            url?: string;
            thumbnail_url?: string;
            duration?: number;
          }>;
        };
      };
    };
    const video = json.tweet?.media?.videos?.[0];
    const mediaUrl = sanitizeDownloaderHttpsUrl(video?.url || '');
    if (!mediaUrl) {
      throw new Error('Post X/Twitter នេះមិនមានវីដេអូសាធារណៈសម្រាប់ទាញយកទេ។');
    }
    return {
      id: tweetId,
      platform: 'x',
      title: (json.tweet?.text || 'X Video').slice(0, 220),
      author: (json.tweet?.author?.screen_name || json.tweet?.author?.name || 'X Creator').slice(
        0,
        80
      ),
      authorAvatar: sanitizeDownloaderHttpsUrl(json.tweet?.author?.avatar_url || ''),
      cover: sanitizeDownloaderHttpsUrl(video?.thumbnail_url || ''),
      duration: typeof video?.duration === 'number' ? Math.round(video.duration) : 0,
      playUrl: mediaUrl,
      hdPlayUrl: mediaUrl,
      musicUrl: '',
      sizeBytes: 0,
      sourceUrl: parsedSource.toString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

// ==================== DAILYMOTION (COOKIE-FREE) ====================
async function resolveDailymotion(parsedSource: URL): Promise<ResolvedDownloaderItem> {
  const m = parsedSource.pathname.match(/\/(?:video\/)?([a-zA-Z0-9]{5,14})(?:$|[/?_])/);
  if (!m) {
    throw new Error('រកមិនឃើញលេខសម្គាល់វីដេអូ Dailymotion ទេ។');
  }
  const vidId = m[1];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const res = await fetch(
      `https://www.dailymotion.com/player/metadata/video/${encodeURIComponent(vidId)}`,
      { headers: { Accept: 'application/json', 'User-Agent': DESKTOP_UA }, signal: controller.signal }
    );
    if (!res.ok) {
      throw new Error(`មិនអាចទាញព័ត៌មាន Dailymotion បានទេ (HTTP ${res.status})។`);
    }
    const meta = (await res.json()) as {
      title?: string;
      duration?: number;
      owner?: { screenname?: string };
      posters?: Record<string, string>;
      qualities?: Record<string, Array<{ type?: string; url?: string }>>;
    };
    const mp4Candidates: string[] = [];
    for (const qKey of ['1080', '720', '480', '380', 'auto']) {
      const list = meta.qualities?.[qKey] || [];
      for (const entry of list) {
        if (entry.type === 'video/mp4' && entry.url) {
          const safe = sanitizeDownloaderHttpsUrl(entry.url);
          if (safe) mp4Candidates.push(safe);
        }
      }
    }
    if (mp4Candidates.length === 0) {
      throw new Error(
        'វីដេអូ Dailymotion នេះប្រើទម្រង់ Stream (HLS) ដែលមិនគាំទ្រការទាញយក MP4/ZIP ផ្ទាល់ទេ។'
      );
    }
    const poster =
      meta.posters?.['720'] || meta.posters?.['480'] || meta.posters?.['360'] || '';
    return {
      id: vidId,
      platform: 'dailymotion',
      title: (meta.title || 'Dailymotion Video').slice(0, 220),
      author: (meta.owner?.screenname || 'Dailymotion').slice(0, 80),
      authorAvatar: '',
      cover: sanitizeDownloaderHttpsUrl(poster),
      duration: typeof meta.duration === 'number' ? Math.round(meta.duration) : 0,
      playUrl: mp4Candidates[mp4Candidates.length - 1],
      hdPlayUrl: mp4Candidates[0],
      musicUrl: '',
      sizeBytes: 0,
      sourceUrl: parsedSource.toString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveDouyinOrTikTokUrl(
  rawUrl: string,
  rawCookies = ''
): Promise<ResolvedDownloaderItem> {
  let parsedSource: URL;
  try {
    parsedSource = new URL(rawUrl.trim());
  } catch {
    throw new Error('ទម្រង់តំណ URL មិនត្រឹមត្រូវទេ។');
  }

  const host = parsedSource.hostname.toLowerCase();
  const platform = detectDownloaderPlatform(host);
  if (
    parsedSource.protocol !== 'https:' ||
    !platform ||
    !ALLOWED_DOWNLOADER_SOURCE_HOSTS.has(host)
  ) {
    throw new Error(
      'គាំទ្រតំណ Douyin, Kuaishou, TikTok Short Drama, Hongguo, X/Twitter, Dailymotion, Facebook, Instagram និង YouTube ប៉ុណ្ណោះ។'
    );
  }

  // Cookie-free platforms (NEVER forward cookies!)
  if (platform === 'douyin') {
    try {
      return await resolveDouyinDirect(parsedSource);
    } catch (directErr) {
      try {
        return await resolveViaTikWm(parsedSource, 'douyin');
      } catch {
        throw directErr;
      }
    }
  }

  if (platform === 'kuaishou') {
    return await resolveKuaishouNoCookies(parsedSource);
  }

  if (platform === 'x') {
    return await resolveXTwitter(parsedSource);
  }

  if (platform === 'dailymotion') {
    return await resolveDailymotion(parsedSource);
  }

  // Cookie-supported platforms: TikTok Short Drama & Hongguo ONLY
  if (platform === 'tiktok') {
    const tikTokCookie = filterCookieHeaderForHost(rawCookies, host);
    try {
      return await resolveViaTikWm(parsedSource, 'tiktok');
    } catch (tikWmErr) {
      if (tikTokCookie) {
        return await resolveTikTokWithCookies(parsedSource, tikTokCookie);
      }
      throw new Error(
        tikWmErr instanceof Error
          ? `${tikWmErr.message} (បើជា TikTok Short Drama សូមដាក់ cookies.txt របស់ TikTok នៅប្រអប់ខាងលើ)`
          : 'មិនអាចទាញ TikTok Short Drama បានទេ។'
      );
    }
  }

  if (platform === 'hongguo') {
    const hongguoCookie = filterCookieHeaderForHost(rawCookies, host);
    return await resolveHongguoWithCookies(parsedSource, hongguoCookie);
  }

  const labelMap: Record<DownloaderPlatform, string> = {
    douyin: 'Douyin',
    tiktok: 'TikTok Drama',
    kuaishou: 'Kuaishou',
    dailymotion: 'Dailymotion',
    x: 'X/Twitter',
    facebook: 'Facebook',
    instagram: 'Instagram',
    youtube: 'YouTube',
    hongguo: 'Hongguo',
  };
  throw new Error(
    `តំណ ${labelMap[platform]} ត្រូវបានវិភាគឃើញហើយ ប៉ុន្តែវីដេអូប្រភេទនេះត្រូវការ yt-dlp server ដើម្បីទាញ MP4 ផ្ទាល់។`
  );
}
