import { env, pipeline } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;

type AsrCallable = (
  audio: Float32Array,
  options?: Record<string, unknown>
) => Promise<{
  text?: string;
  chunks?: Array<{ text: string; timestamp: [number | null, number | null] }>;
}>;

let activeModelId = '';
let asrPipeline: AsrCallable | null = null;
let aborted = false;

interface TranscribeRequest {
  type: 'transcribe';
  modelId: string;
  language: string;
  audio: Float32Array;
  durationSec: number;
  chunkLengthSec?: number;
}

interface AbortRequest {
  type: 'abort';
}

function normalizeLang(lang: string): string | undefined {
  const clean = (lang || '').toLowerCase().trim();
  if (!clean || clean === 'auto') return undefined;
  if (clean.startsWith('zh')) return 'chinese';
  if (clean.startsWith('en')) return 'english';
  if (clean.startsWith('th')) return 'thai';
  if (clean.startsWith('ko')) return 'korean';
  if (clean.startsWith('ja')) return 'japanese';
  if (clean.startsWith('vi')) return 'vietnamese';
  if (clean.startsWith('km')) return 'khmer';
  return clean;
}

self.onmessage = async (event: MessageEvent<TranscribeRequest | AbortRequest>) => {
  const msg = event.data;
  if (msg.type === 'abort') {
    aborted = true;
    return;
  }
  if (msg.type !== 'transcribe') return;

  aborted = false;
  const startedAt = performance.now();
  let cacheHit = activeModelId === msg.modelId && Boolean(asrPipeline);

  try {
    if (!asrPipeline || activeModelId !== msg.modelId) {
      self.postMessage({ type: 'status', message: `Loading ${msg.modelId}...` });
      const loaded = await pipeline('automatic-speech-recognition', msg.modelId, {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
          if (info.status === 'progress' && typeof info.progress === 'number') {
            self.postMessage({
              type: 'model_progress',
              progress: Math.round(info.progress),
              file: info.file || '',
            });
          } else if (info.status === 'done') {
            self.postMessage({ type: 'model_progress', progress: 100, file: info.file || '' });
          } else if (info.status === 'ready') {
            cacheHit = true;
          }
        },
      });
      asrPipeline = loaded as unknown as AsrCallable;
      activeModelId = msg.modelId;
    }

    if (aborted) {
      self.postMessage({ type: 'aborted' });
      return;
    }

    self.postMessage({ type: 'model_progress', progress: 100, file: msg.modelId });
    self.postMessage({ type: 'status', message: 'Transcribing audio chunks...' });

    const sampleRate = 16000;
    const chunkSec = Math.max(12, Math.min(30, msg.chunkLengthSec || 20));
    const totalSamples = msg.audio.length;
    const chunkSamples = chunkSec * sampleRate;
    const totalChunks = Math.max(1, Math.ceil(totalSamples / chunkSamples));
    const whisperLang = normalizeLang(msg.language);

    const allSegments: Array<{ startSec: number; endSec: number; original: string }> = [];

    for (let c = 0; c < totalChunks; c++) {
      if (aborted) {
        self.postMessage({ type: 'aborted' });
        return;
      }
      const startSample = c * chunkSamples;
      const endSample = Math.min(totalSamples, startSample + chunkSamples);
      const slice = msg.audio.subarray(startSample, endSample);
      const offsetSec = startSample / sampleRate;
      const sliceDurSec = slice.length / sampleRate;

      const result = await asrPipeline(slice, {
        return_timestamps: true,
        chunk_length_s: 30,
        stride_length_s: 5,
        task: 'transcribe',
        ...(whisperLang ? { language: whisperLang } : {}),
      });

      const batch: Array<{ startSec: number; endSec: number; original: string }> = [];
      if (result.chunks && result.chunks.length > 0) {
        for (const ch of result.chunks) {
          const text = (ch.text || '').trim();
          if (!text) continue;
          const t0 = typeof ch.timestamp?.[0] === 'number' ? ch.timestamp[0] : 0;
          const t1 = typeof ch.timestamp?.[1] === 'number' ? ch.timestamp[1] : Math.min(sliceDurSec, t0 + 2.5);
          batch.push({
            startSec: Number((offsetSec + Math.max(0, t0)).toFixed(2)),
            endSec: Number((offsetSec + Math.max(t0 + 0.5, t1)).toFixed(2)),
            original: text,
          });
        }
      } else if (result.text && result.text.trim()) {
        batch.push({
          startSec: Number(offsetSec.toFixed(2)),
          endSec: Number((offsetSec + sliceDurSec).toFixed(2)),
          original: result.text.trim(),
        });
      }

      if (batch.length) {
        allSegments.push(...batch);
        self.postMessage({ type: 'chunk_result', segments: batch, chunkIndex: c + 1, totalChunks });
      }

      self.postMessage({
        type: 'transcribe_progress',
        progress: Math.round(((c + 1) / totalChunks) * 100),
        chunkIndex: c + 1,
        totalChunks,
      });
    }

    const elapsedSec = Number(((performance.now() - startedAt) / 1000).toFixed(1));
    self.postMessage({
      type: 'done',
      count: allSegments.length,
      chunks: totalChunks,
      elapsedSec,
      cacheHit,
      modelId: msg.modelId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    self.postMessage({ type: 'error', message });
  }
};
