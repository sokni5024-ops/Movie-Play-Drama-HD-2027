import type { SubtitleSegment } from './videoStudioPresets';

export type GeminiKeyStatus = 'ready' | 'active' | 'exhausted' | 'invalid';

export interface GeminiKeyEntry {
  id: string;
  label: string;
  key: string;
  status: GeminiKeyStatus;
  lastError?: string;
  usedCount: number;
  cooldownUntilMs?: number;
}

export interface AudioAnalysisReport {
  durationSec: number;
  sampleRate: number;
  channels: number;
  rmsDb: number;
  peakDb: number;
  silentRatioPct: number;
  estimatedSnrDb: number;
  peaks: number[];
  sizeMb: number;
  sampleCount: number;
}

export interface DecodedAudioResult {
  samples16k: Float32Array;
  analysis: AudioAnalysisReport;
}

export type GeminiVoiceName = 'Kore' | 'Puck' | 'Aoede' | 'Charon' | 'Fenrir' | 'Zephyr';

export const GEMINI_VOICES: Array<{ id: GeminiVoiceName; label: string; style: string }> = [
  { id: 'Kore', label: 'Kore', style: 'Firm · Clear narration' },
  { id: 'Aoede', label: 'Aoede', style: 'Warm · Soft female' },
  { id: 'Zephyr', label: 'Zephyr', style: 'Bright · Natural' },
  { id: 'Puck', label: 'Puck', style: 'Upbeat · Male lead' },
  { id: 'Charon', label: 'Charon', style: 'Deep · Dramatic' },
  { id: 'Fenrir', label: 'Fenrir', style: 'Bold · Action' },
];

export const DEFAULT_SYSTEM_PROMPT =
  'You are a professional short-drama film translator. Transcribe every spoken line accurately with precise start/end timestamps and translate into natural, conversational, emotional Khmer (ភាសាខ្មែរ) suitable for voice dubbing. Preserve speaker names and dramatic tone.';

const STORAGE_KEY = 'ntb_vt_gemini_keys_v1';
const COOLDOWN_MS = 60_000;

export function maskApiKey(key: string): string {
  const clean = key.trim();
  if (clean.length <= 10) return '••••••••';
  return `${clean.slice(0, 6)}••••••${clean.slice(-4)}`;
}

export function loadGeminiKeys(): GeminiKeyEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed
      .filter((x): x is GeminiKeyEntry => Boolean(x && typeof x.key === 'string' && x.key.trim()))
      .map((item, idx) => ({
        id: item.id || `gk_${Date.now()}_${idx}`,
        label: item.label || `Key #${idx + 1}`,
        key: item.key.trim(),
        status:
          item.status === 'exhausted' && item.cooldownUntilMs && now > item.cooldownUntilMs
            ? 'ready'
            : item.status || 'ready',
        lastError: item.lastError,
        usedCount: Number.isFinite(item.usedCount) ? item.usedCount : 0,
        cooldownUntilMs: item.cooldownUntilMs,
      }));
  } catch {
    return [];
  }
}

export function saveGeminiKeys(keys: GeminiKeyEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // Ignore storage quota issues.
  }
}

export function parseAndAddKeysBulk(
  existing: GeminiKeyEntry[],
  rawInput: string
): { keys: GeminiKeyEntry[]; addedCount: number; skippedCount: number } {
  const tokens = rawInput
    .split(/[\r\n,;\s]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 16);

  const seen = new Set(existing.map((e) => e.key));
  const next = [...existing];
  let addedCount = 0;
  let skippedCount = 0;

  tokens.forEach((tok) => {
    if (seen.has(tok)) {
      skippedCount += 1;
      return;
    }
    seen.add(tok);
    next.push({
      id: `gk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      label: `Key #${next.length + 1}`,
      key: tok,
      status: 'ready',
      usedCount: 0,
    });
    addedCount += 1;
  });

  saveGeminiKeys(next);
  return { keys: next, addedCount, skippedCount };
}

export function getKeyPoolSummary(keys: GeminiKeyEntry[]): {
  total: number;
  ready: number;
  active: number;
  exhausted: number;
  invalid: number;
} {
  const now = Date.now();
  let ready = 0;
  let active = 0;
  let exhausted = 0;
  let invalid = 0;
  for (const k of keys) {
    if (k.status === 'invalid') {
      invalid += 1;
    } else if (k.status === 'exhausted' && (!k.cooldownUntilMs || now < k.cooldownUntilMs)) {
      exhausted += 1;
    } else if (k.status === 'active') {
      active += 1;
      ready += 1;
    } else {
      ready += 1;
    }
  }
  return { total: keys.length, ready, active, exhausted, invalid };
}

export function resetAllKeyStatuses(keys: GeminiKeyEntry[]): GeminiKeyEntry[] {
  const next = keys.map((k) => ({
    ...k,
    status: 'ready' as GeminiKeyStatus,
    lastError: undefined,
    cooldownUntilMs: undefined,
  }));
  saveGeminiKeys(next);
  return next;
}

function classifyGeminiError(status: number, bodyText: string): 'exhausted' | 'invalid' | 'other' {
  const lower = bodyText.toLowerCase();
  if (
    status === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return 'exhausted';
  }
  if (
    status === 401 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    (status === 403 && lower.includes('key'))
  ) {
    return 'invalid';
  }
  return 'other';
}

export async function testGeminiKey(
  apiKey: string,
  model = 'gemini-2.5-flash'
): Promise<{ ok: boolean; status: GeminiKeyStatus; message: string }> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) return { ok: false, status: 'invalid', message: 'Empty API key' };
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cleanKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }],
        generationConfig: { maxOutputTokens: 8, temperature: 0 },
      }),
    });
    if (res.ok) {
      return { ok: true, status: 'ready', message: 'Valid & ready' };
    }
    const text = await res.text();
    const kind = classifyGeminiError(res.status, text);
    if (kind === 'exhausted') {
      return { ok: false, status: 'exhausted', message: `Quota/rate limit (${res.status})` };
    }
    if (kind === 'invalid') {
      return { ok: false, status: 'invalid', message: `Invalid key (${res.status})` };
    }
    return { ok: false, status: 'ready', message: `HTTP ${res.status}` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return { ok: false, status: 'ready', message: msg };
  }
}

export async function runWithKeyRotation<T>(
  executor: (apiKey: string, entry: GeminiKeyEntry) => Promise<T>,
  options?: {
    onKeysUpdated?: (keys: GeminiKeyEntry[]) => void;
    onKeyRotated?: (fromLabel: string, toLabel: string, reason: string) => void;
  }
): Promise<T> {
  const keys = loadGeminiKeys();
  if (!keys.length) {
    throw new Error('No Gemini API keys added. Open Settings → API Key Pool to add 1 or more keys.');
  }

  const now = Date.now();
  const candidates = keys
    .map((k, idx) => ({ k, idx }))
    .filter(({ k }) => {
      if (k.status === 'invalid') return false;
      if (k.status === 'exhausted' && k.cooldownUntilMs && now < k.cooldownUntilMs) return false;
      return true;
    })
    // Prefer currently active key first, then ready keys
    .sort((a, b) => (a.k.status === 'active' ? -1 : b.k.status === 'active' ? 1 : a.idx - b.idx));

  if (!candidates.length) {
    // Allow trying exhausted keys whose cooldown passed or fall back cleanly
    throw new Error(
      'All Gemini API keys are currently exhausted or invalid. Add more keys or click Reset Status in Settings.'
    );
  }

  let lastErr: unknown = null;
  for (let i = 0; i < candidates.length; i++) {
    const { idx } = candidates[i];
    const current = keys[idx];
    try {
      const result = await executor(current.key, current);
      const updated = keys.map((item, j) => {
        if (j === idx) {
          return {
            ...item,
            status: 'active' as GeminiKeyStatus,
            usedCount: (item.usedCount || 0) + 1,
            lastError: undefined,
            cooldownUntilMs: undefined,
          };
        }
        return item.status === 'active' ? { ...item, status: 'ready' as GeminiKeyStatus } : item;
      });
      saveGeminiKeys(updated);
      options?.onKeysUpdated?.(updated);
      return result;
    } catch (err) {
      lastErr = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      const httpStatus = (err as { httpStatus?: number })?.httpStatus || 0;
      const kind = classifyGeminiError(httpStatus, errMsg);

      const nextEntry = candidates[i + 1]?.k;
      if (kind === 'exhausted' || kind === 'invalid') {
        keys[idx] = {
          ...keys[idx],
          status: kind,
          lastError: errMsg.slice(0, 140),
          cooldownUntilMs: kind === 'exhausted' ? Date.now() + COOLDOWN_MS : undefined,
        };
        saveGeminiKeys(keys);
        options?.onKeysUpdated?.([...keys]);
        if (nextEntry) {
          options?.onKeyRotated?.(current.label, nextEntry.label, kind);
        }
        continue;
      }

      // Non-key error (e.g. network blip or malformed response) — still rotate if another key exists
      keys[idx] = { ...keys[idx], lastError: errMsg.slice(0, 140) };
      saveGeminiKeys(keys);
      options?.onKeysUpdated?.([...keys]);
      if (nextEntry && httpStatus >= 500) {
        options?.onKeyRotated?.(current.label, nextEntry.label, `HTTP ${httpStatus}`);
        continue;
      }
      throw err;
    }
  }

  const finalMsg = lastErr instanceof Error ? lastErr.message : 'All Gemini API keys failed.';
  throw new Error(finalMsg);
}

// ---------- Audio Decode, Analysis & WAV Chunking ----------

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export async function decodeAudioToMono16k(
  source: File | string,
  sizeMbHint = 0
): Promise<DecodedAudioResult> {
  let arrayBuf: ArrayBuffer;
  let sizeMb = sizeMbHint;
  if (source instanceof File) {
    sizeMb = Number((source.size / (1024 * 1024)).toFixed(2));
    arrayBuf = await source.arrayBuffer();
  } else {
    const res = await fetch(source);
    arrayBuf = await res.arrayBuffer();
    if (!sizeMb) sizeMb = Number((arrayBuf.byteLength / (1024 * 1024)).toFixed(2));
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
  } finally {
    await ctx.close().catch(() => {});
  }

  const targetRate = 16000;
  const durationSec = decoded.duration || 0;
  const frameCount = Math.max(1, Math.ceil(durationSec * targetRate));
  const offline = new OfflineAudioContext(1, frameCount, targetRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();
  const samples16k = rendered.getChannelData(0).slice();

  // Compute waveform & quality metrics
  let sumSq = 0;
  let peak = 0;
  let silentSamples = 0;
  const silenceThreshold = 0.015;
  const bucketCount = 120;
  const bucketSize = Math.max(1, Math.floor(samples16k.length / bucketCount));
  const peaks: number[] = [];

  for (let b = 0; b < bucketCount; b++) {
    const start = b * bucketSize;
    const end = Math.min(samples16k.length, start + bucketSize);
    let maxInBucket = 0;
    for (let i = start; i < end; i++) {
      const a = Math.abs(samples16k[i]);
      if (a > maxInBucket) maxInBucket = a;
      if (a > peak) peak = a;
      sumSq += samples16k[i] * samples16k[i];
      if (a < silenceThreshold) silentSamples += 1;
    }
    peaks.push(Number(maxInBucket.toFixed(4)));
  }

  const rms = Math.sqrt(sumSq / Math.max(1, samples16k.length));
  const rmsDb = rms > 0 ? Number((20 * Math.log10(rms)).toFixed(1)) : -96;
  const peakDb = peak > 0 ? Number((20 * Math.log10(peak)).toFixed(1)) : -96;
  const silentRatioPct = Number(((silentSamples / Math.max(1, samples16k.length)) * 100).toFixed(1));
  const estimatedSnrDb = Number(Math.max(0, Math.min(48, peakDb - rmsDb + 12)).toFixed(1));

  return {
    samples16k,
    analysis: {
      durationSec,
      sampleRate: decoded.sampleRate,
      channels: decoded.numberOfChannels,
      rmsDb,
      peakDb,
      silentRatioPct,
      estimatedSnrDb,
      peaks,
      sizeMb,
      sampleCount: samples16k.length,
    },
  };
}

export function encodeWav16kChunk(
  samples16k: Float32Array,
  startSec: number,
  endSec: number
): { blob: Blob; base64: string; durationSec: number } {
  const sampleRate = 16000;
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const endIdx = Math.min(samples16k.length, Math.ceil(endSec * sampleRate));
  const length = Math.max(1, endIdx - startIdx);

  const buffer = new ArrayBuffer(44 + length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, length * 2, true);

  let offset = 44;
  for (let i = startIdx; i < endIdx; i++) {
    const s = Math.max(-1, Math.min(1, samples16k[i] || 0));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  return {
    blob: new Blob([bytes], { type: 'audio/wav' }),
    base64: bytesToBase64(bytes),
    durationSec: length / sampleRate,
  };
}

// ---------- Gemini REST: Multimodal Audio Transcribe + Translate ----------

function extractJsonPayload(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const firstBracket = trimmed.indexOf('[');
  const firstBrace = trimmed.indexOf('{');
  if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
    return trimmed.slice(firstBrace);
  }
  if (firstBracket !== -1) return trimmed.slice(firstBracket);
  return trimmed;
}

export async function transcribeChunkWithGemini(params: {
  base64Wav: string;
  startOffsetSec: number;
  chunkDurationSec: number;
  sourceLang: string;
  targetLang: string;
  systemPrompt: string;
  model: string;
  deepTranscript?: boolean;
  onKeysUpdated?: (keys: GeminiKeyEntry[]) => void;
  onKeyRotated?: (fromLabel: string, toLabel: string, reason: string) => void;
}): Promise<SubtitleSegment[]> {
  const langHint =
    params.sourceLang === 'auto' ? 'auto-detect spoken language' : `source language is ${params.sourceLang}`;
  const targetLabel = params.targetLang === 'km' ? 'Khmer (ភាសាខ្មែរ)' : params.targetLang;

  const prompt = [
    params.systemPrompt || DEFAULT_SYSTEM_PROMPT,
    `This audio clip is ${params.chunkDurationSec.toFixed(1)} seconds long (${langHint}).`,
    params.deepTranscript
      ? 'Capture every spoken phrase carefully including short exclamations and overlapping replies.'
      : 'Segment cleanly into natural subtitle lines of 1.5s to 5s.',
    `Return ONLY valid JSON in this exact format: {"segments":[{"startSec":0.0,"endSec":2.5,"original":"...","khmer":"..."}]}.`,
    `Timestamps startSec and endSec MUST be relative to the start of THIS audio clip (0.0 to ${params.chunkDurationSec.toFixed(1)}).`,
    `Translate each line naturally into ${targetLabel} in the "khmer" field. If the clip has only silence or music, return {"segments":[]}.`,
  ].join('\n');

  return runWithKeyRotation(
    async (apiKey) => {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: 'audio/wav',
                    data: params.base64Wav,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.15,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!res.ok) {
        const errBody = await res.text();
        const err = new Error(`Gemini error (${res.status}): ${errBody.slice(0, 220)}`) as Error & {
          httpStatus?: number;
        };
        err.httpStatus = res.status;
        throw err;
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      if (!rawText.trim()) return [];

      const jsonStr = extractJsonPayload(rawText);
      const parsed = JSON.parse(jsonStr) as
        | { segments?: Array<{ startSec?: number; endSec?: number; original?: string; khmer?: string }> }
        | Array<{ startSec?: number; endSec?: number; original?: string; khmer?: string }>;
      const list = Array.isArray(parsed) ? parsed : parsed.segments || [];

      return list
        .filter((item) => Boolean(item && ((item.original || '').trim() || (item.khmer || '').trim())))
        .map((item, idx) => {
          const s = Math.max(0, Number(item.startSec) || 0);
          const e = Math.max(s + 0.5, Number(item.endSec) || s + 2.5);
          return {
            id: `gem_${Date.now()}_${Math.round(params.startOffsetSec)}_${idx}`,
            startSec: Number((params.startOffsetSec + s).toFixed(2)),
            endSec: Number((params.startOffsetSec + e).toFixed(2)),
            original: (item.original || '').trim(),
            khmer: (item.khmer || '').trim(),
            dubbed: Boolean((item.khmer || '').trim()),
          };
        });
    },
    {
      onKeysUpdated: params.onKeysUpdated,
      onKeyRotated: params.onKeyRotated,
    }
  );
}

export async function translateAndPolishWithGemini(params: {
  lines: string[];
  sourceLang: string;
  targetLang: string;
  systemPrompt: string;
  model: string;
  mode?: 'translate' | 'polish';
  onKeysUpdated?: (keys: GeminiKeyEntry[]) => void;
  onKeyRotated?: (fromLabel: string, toLabel: string, reason: string) => void;
}): Promise<string[]> {
  const targetLabel = params.targetLang === 'km' ? 'Khmer (ភាសាខ្មែរ)' : params.targetLang;
  const instruction =
    params.mode === 'polish'
      ? `Polish these ${targetLabel} drama subtitle lines so they sound natural, emotional, and concise for Khmer dubbing. Keep the exact array length (${params.lines.length}).`
      : `Translate these ${params.sourceLang} drama subtitle lines into natural ${targetLabel} suitable for voice dubbing. Keep the exact array length (${params.lines.length}).`;

  const prompt = [
    params.systemPrompt || DEFAULT_SYSTEM_PROMPT,
    instruction,
    'Return ONLY JSON: {"translations":["...", "..."]}',
    JSON.stringify({ lines: params.lines }),
  ].join('\n');

  return runWithKeyRotation(
    async (apiKey) => {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
      });
      if (!res.ok) {
        const errBody = await res.text();
        const err = new Error(`Gemini error (${res.status}): ${errBody.slice(0, 220)}`) as Error & {
          httpStatus?: number;
        };
        err.httpStatus = res.status;
        throw err;
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      const parsed = JSON.parse(extractJsonPayload(rawText)) as { translations?: string[] } | string[];
      const arr = Array.isArray(parsed) ? parsed : parsed.translations || [];
      return params.lines.map((orig, i) => (typeof arr[i] === 'string' && arr[i].trim() ? arr[i].trim() : orig));
    },
    {
      onKeysUpdated: params.onKeysUpdated,
      onKeyRotated: params.onKeyRotated,
    }
  );
}

// ---------- Gemini TTS (PCM -> Playable WAV Blob URL) ----------

function pcm16ToWavBlobUrl(base64Pcm: string, sampleRate = 24000): string {
  const binary = atob(base64Pcm);
  const pcmBytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) pcmBytes[i] = binary.charCodeAt(i);

  const wavBuffer = new ArrayBuffer(44 + pcmBytes.length);
  const view = new DataView(wavBuffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmBytes.length, true);
  new Uint8Array(wavBuffer, 44).set(pcmBytes);

  return URL.createObjectURL(new Blob([wavBuffer], { type: 'audio/wav' }));
}

export async function synthesizeGeminiTts(params: {
  text: string;
  voiceName: GeminiVoiceName;
  onKeysUpdated?: (keys: GeminiKeyEntry[]) => void;
  onKeyRotated?: (fromLabel: string, toLabel: string, reason: string) => void;
}): Promise<string> {
  return runWithKeyRotation(
    async (apiKey) => {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: params.text }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: params.voiceName || 'Kore' },
              },
            },
          },
        }),
      });
      if (!res.ok) {
        const errBody = await res.text();
        const err = new Error(`Gemini TTS (${res.status}): ${errBody.slice(0, 200)}`) as Error & {
          httpStatus?: number;
        };
        err.httpStatus = res.status;
        throw err;
      }
      const data = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }>;
          };
        }>;
      };
      const inline = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (!inline?.data) {
        throw new Error('Gemini TTS returned no audio data.');
      }
      const mime = inline.mimeType || 'audio/pcm';
      if (mime.includes('wav') || mime.includes('mpeg') || mime.includes('mp3')) {
        const bin = atob(inline.data);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return URL.createObjectURL(new Blob([bytes], { type: mime }));
      }
      const rateMatch = mime.match(/rate=(\d+)/i);
      const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
      return pcm16ToWavBlobUrl(inline.data, sampleRate);
    },
    {
      onKeysUpdated: params.onKeysUpdated,
      onKeyRotated: params.onKeyRotated,
    }
  );
}
