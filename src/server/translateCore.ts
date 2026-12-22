const ALLOWED_LANGS = new Set([
  'auto',
  'zh',
  'zh-CN',
  'zh-TW',
  'en',
  'km',
  'th',
  'ko',
  'ja',
  'vi',
  'fr',
  'es',
  'id',
  'ms',
]);

export function sanitizeLang(raw: unknown, fallback = 'km'): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (s === 'zh') return 'zh-CN';
  if (ALLOWED_LANGS.has(s)) return s;
  return fallback;
}

async function translateViaGoogleGtx(
  text: string,
  sourceLang: string,
  targetLang: string
): Promise<string | null> {
  try {
    const sl = sourceLang === 'auto' ? 'auto' : sourceLang;
    const url =
      `https://translate.googleapis.com/translate_a/single?client=gtx` +
      `&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as unknown;
    if (!Array.isArray(json) || !Array.isArray(json[0])) return null;
    const parts = (json[0] as unknown[])
      .map((chunk) => (Array.isArray(chunk) && typeof chunk[0] === 'string' ? chunk[0] : ''))
      .join('')
      .trim();
    return parts || null;
  } catch {
    return null;
  }
}

async function translateViaMyMemory(
  text: string,
  sourceLang: string,
  targetLang: string
): Promise<string | null> {
  try {
    const sl = sourceLang === 'auto' ? detectBasicSourceLang(text) : sourceLang;
    const url =
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}` +
      `&langpair=${encodeURIComponent(`${sl}|${targetLang}`)}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      responseData?: { translatedText?: string };
      responseStatus?: number;
    };
    const out = data?.responseData?.translatedText?.trim();
    if (!out || /MYMEMORY WARNING/i.test(out)) return null;
    return out;
  } catch {
    return null;
  }
}

function detectBasicSourceLang(text: string): string {
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh-CN';
  if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
  if (/[\u3040-\u30FF]/.test(text)) return 'ja';
  if (/[\u0E00-\u0E7F]/.test(text)) return 'th';
  if (/[\u1780-\u17FF]/.test(text)) return 'km';
  if (/[ăâđêôơưĂÂĐÊÔƠƯ]/.test(text)) return 'vi';
  return 'en';
}

export async function translateTextLines(
  rawLines: string[],
  rawSourceLang: string,
  rawTargetLang: string
): Promise<{ translations: string[]; engine: string }> {
  const sourceLang = sanitizeLang(rawSourceLang, 'auto');
  const targetLang = sanitizeLang(rawTargetLang, 'km');
  const lines = rawLines.slice(0, 25).map((l) => String(l || '').trim().slice(0, 500));
  const translations: string[] = [];
  let usedEngine = 'none';

  for (const line of lines) {
    if (!line) {
      translations.push('');
      continue;
    }
    const mm = await translateViaMyMemory(line, sourceLang, targetLang);
    if (mm) {
      translations.push(mm);
      usedEngine = 'mymemory';
      continue;
    }
    const gtx = await translateViaGoogleGtx(line, sourceLang, targetLang);
    if (gtx) {
      translations.push(gtx);
      usedEngine = 'gtx';
      continue;
    }
    translations.push(line);
  }

  return { translations, engine: usedEngine };
}

export async function fetchFreeTtsAudio(
  rawText: string,
  rawLang: string
): Promise<{ buffer: Buffer; contentType: string }> {
  const cleanText = String(rawText || '').trim().slice(0, 220);
  if (!cleanText) {
    throw new Error('Empty TTS text.');
  }
  const tl = sanitizeLang(rawLang, 'km');
  const ttsLang = tl === 'auto' ? 'km' : tl === 'zh-CN' ? 'zh-CN' : tl;
  const url =
    `https://translate.google.com/translate_tts?ie=UTF-8` +
    `&tl=${encodeURIComponent(ttsLang)}&client=tw-ob&q=${encodeURIComponent(cleanText)}`;

  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      Referer: 'https://translate.google.com/',
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`TTS upstream error (${res.status}).`);
  }
  const arr = await res.arrayBuffer();
  return {
    buffer: Buffer.from(arr),
    contentType: res.headers.get('content-type') || 'audio/mpeg',
  };
}
