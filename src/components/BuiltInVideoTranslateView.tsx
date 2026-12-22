import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Languages,
  Layers,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  Settings2,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  Waves,
  Zap,
} from 'lucide-react';
import {
  formatShortClock,
  formatSrtTime,
  formatVttTime,
  parseSrtOrText,
  triggerTextDownload,
  type SubtitleSegment,
} from '../lib/videoStudioPresets';
import {
  DEFAULT_SYSTEM_PROMPT,
  decodeAudioToMono16k,
  encodeWav16kChunk,
  getKeyPoolSummary,
  loadGeminiKeys,
  synthesizeGeminiTts,
  transcribeChunkWithGemini,
  translateAndPolishWithGemini,
  type AudioAnalysisReport,
  type GeminiKeyEntry,
  type GeminiVoiceName,
} from '../lib/geminiKeyPool';
import {
  StudioProjectSettingsDrawer,
  type ProjectSettingsState,
  type TtsProvider,
} from './studio/StudioProjectSettingsDrawer';
import { StudioVoiceModal } from './studio/StudioVoiceModal';
import {
  StudioTranscribeModal,
  type SttEngine,
  type TranscribeConfig,
} from './studio/StudioTranscribeModal';
import {
  StudioCacheAnalysisPanel,
  type RunDiagnostics,
} from './studio/StudioCacheAnalysisPanel';
import { StudioMergerView } from './studio/StudioMergerView';
import { StudioEditorProView } from './studio/StudioEditorProView';

type StudioMode = 'translator' | 'merger' | 'editor';

interface BuiltInVideoTranslateViewProps {
  title?: string;
}

const SETTINGS_STORAGE_KEY = 'ntb_vt_project_settings_v1';

const DEFAULT_SETTINGS: ProjectSettingsState = {
  geminiModel: 'gemini-2.5-flash',
  sourceLang: 'zh-CN',
  targetLang: 'km',
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  ttsProvider: 'gemini_tts',
  geminiVoice: 'Kore',
  origVolume: 20,
  muteOriginal: false,
  exportResolution: '720p',
  burnInSubtitles: true,
  includeSrtOnExport: true,
  voxPocketUrl: '',
};

function loadSavedSettings(): ProjectSettingsState {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ProjectSettingsState>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export const BuiltInVideoTranslateView: React.FC<BuiltInVideoTranslateViewProps> = ({
  title = 'Video Translator Studio',
}) => {
  const [mode, setMode] = useState<StudioMode>('translator');

  // Shared Video
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoName, setVideoName] = useState('');
  const [videoSizeMb, setVideoSizeMb] = useState(0);
  const [videoWidth, setVideoWidth] = useState(0);
  const [videoHeight, setVideoHeight] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  // Project Settings + Key Pool
  const [settings, setSettings] = useState<ProjectSettingsState>(() => loadSavedSettings());
  const [geminiKeys, setGeminiKeys] = useState<GeminiKeyEntry[]>(() => loadGeminiKeys());
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [showTranscribeModal, setShowTranscribeModal] = useState(false);
  const [showCachePanel, setShowCachePanel] = useState(false);

  // Translator State
  const [previewLang, setPreviewLang] = useState<'original' | 'khmer'>('khmer');
  const [showSubtitleOnVideo, setShowSubtitleOnVideo] = useState(true);
  const [segments, setSegments] = useState<SubtitleSegment[]>([]);
  const [filterText, setFilterText] = useState('');
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [studioResetKey, setStudioResetKey] = useState(0);

  // Step 1 STT Config & Progress
  const [showSttSettings, setShowSttSettings] = useState(true);
  const [sttConfig, setSttConfig] = useState<TranscribeConfig>({
    engine: loadGeminiKeys().length > 0 ? 'gemini' : 'whisper_web',
    whisperModelId: 'onnx-community/whisper-small',
    geminiModel: settings.geminiModel,
    sourceLang: settings.sourceLang,
    compute: 'auto',
    precision: 'auto',
    beamSize: 5,
    mode: 'single_pass',
    fastModelId: 'onnx-community/whisper-tiny',
    useVad: true,
    deepTranscript: false,
    polishWithGemini: false,
  });
  const [modelProgress, setModelProgress] = useState(0);
  const [transcribeProgress, setTranscribeProgress] = useState(0);
  const [statusText, setStatusText] = useState('Ready');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isDubbing, setIsDubbing] = useState(false);
  const [playingSegId, setPlayingSegId] = useState<string | null>(null);
  const [audioAnalysis, setAudioAnalysis] = useState<AudioAnalysisReport | null>(null);
  const [diagnostics, setDiagnostics] = useState<RunDiagnostics | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [showLogs, setShowLogs] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const srtInputRef = useRef<HTMLInputElement | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsBlobUrlRef = useRef<string | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const abortTranscribeRef = useRef(false);
  const abortDubRef = useRef(false);
  const cachedSamplesRef = useRef<Float32Array | null>(null);

  const keySummary = useMemo(() => getKeyPoolSummary(geminiKeys), [geminiKeys]);

  const addLog = (msg: string) => {
    const stamp = new Date().toLocaleTimeString([], { hour12: false });
    setLogs((prev) => [`[${stamp}] ${msg}`, ...prev].slice(0, 100));
  };

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage failures.
    }
  }, [settings]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = settings.muteOriginal;
      videoRef.current.volume = Math.max(0, Math.min(1, settings.origVolume / 100));
    }
  }, [settings.muteOriginal, settings.origVolume]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      if (ttsBlobUrlRef.current) URL.revokeObjectURL(ttsBlobUrlRef.current);
      if (workerRef.current) workerRef.current.terminate();
    };
  }, [videoUrl]);

  const updateSettings = (patch: Partial<ProjectSettingsState>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    if (patch.geminiModel || patch.sourceLang) {
      setSttConfig((prev) => ({
        ...prev,
        ...(patch.geminiModel ? { geminiModel: patch.geminiModel } : {}),
        ...(patch.sourceLang ? { sourceLang: patch.sourceLang } : {}),
      }));
    }
  };

  const stopActiveTranscription = () => {
    abortTranscribeRef.current = true;
    if (workerRef.current) {
      try {
        workerRef.current.postMessage({ type: 'abort' });
        workerRef.current.terminate();
      } catch {
        // Ignore terminate error.
      }
      workerRef.current = null;
    }
    setIsTranscribing(false);
  };

  const stopAllAudioAndVoice = () => {
    abortDubRef.current = true;
    if (videoRef.current) {
      videoRef.current.pause();
    }
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.src = '';
      ttsAudioRef.current = null;
    }
    if (ttsBlobUrlRef.current) {
      URL.revokeObjectURL(ttsBlobUrlRef.current);
      ttsBlobUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    setIsDubbing(false);
    setPlayingSegId(null);
  };

  const handleClearTranscriptOnly = () => {
    stopActiveTranscription();
    stopAllAudioAndVoice();
    setSegments([]);
    setFilterText('');
    setModelProgress(0);
    setTranscribeProgress(0);
    setShowExportMenu(false);
    if (srtInputRef.current) srtInputRef.current.value = '';
    setStatusText('Cleared transcript & voice');
    addLog('Cleared all transcript rows and stopped voice playback.');
  };

  const handleDeleteVideoOnly = () => {
    stopActiveTranscription();
    stopAllAudioAndVoice();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoFile(null);
    setVideoUrl('');
    setVideoName('');
    setVideoSizeMb(0);
    setVideoWidth(0);
    setVideoHeight(0);
    setDuration(0);
    setCurrentTime(0);
    setAudioAnalysis(null);
    cachedSamplesRef.current = null;
    if (videoInputRef.current) videoInputRef.current.value = '';
    addLog('Removed source video.');
  };

  const handleClearAllWorkspace = () => {
    stopActiveTranscription();
    stopAllAudioAndVoice();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoFile(null);
    setVideoUrl('');
    setVideoName('');
    setVideoSizeMb(0);
    setVideoWidth(0);
    setVideoHeight(0);
    setDuration(0);
    setCurrentTime(0);
    setSegments([]);
    setFilterText('');
    setModelProgress(0);
    setTranscribeProgress(0);
    setIsTranslating(false);
    setAudioAnalysis(null);
    setDiagnostics(null);
    cachedSamplesRef.current = null;
    setShowExportMenu(false);
    setShowLogs(false);
    setLogs([]);
    setStatusText('Ready');
    if (videoInputRef.current) videoInputRef.current.value = '';
    if (srtInputRef.current) srtInputRef.current.value = '';
    setStudioResetKey((k) => k + 1);
  };

  const handleLoadVideoFile = (file?: File | null) => {
    if (!file) return;
    stopActiveTranscription();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const nextUrl = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoUrl(nextUrl);
    setVideoName(file.name);
    setVideoSizeMb(Number((file.size / (1024 * 1024)).toFixed(1)));
    setAudioAnalysis(null);
    cachedSamplesRef.current = null;
    setModelProgress(0);
    setTranscribeProgress(0);
    addLog(`Loaded video: ${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB)`);
    setStatusText(`Loaded: ${file.name}`);
  };

  const ensureAudioDecoded = async (): Promise<{
    samples16k: Float32Array;
    analysis: AudioAnalysisReport;
  }> => {
    if (cachedSamplesRef.current && audioAnalysis) {
      return { samples16k: cachedSamplesRef.current, analysis: audioAnalysis };
    }
    const source = videoFile || videoUrl;
    if (!source) throw new Error('Please import a video file first.');
    setStatusText('Extracting audio track (16kHz mono)...');
    addLog('Decoding video audio to 16kHz mono PCM for fast transcription...');
    const decoded = await decodeAudioToMono16k(source, videoSizeMb);
    cachedSamplesRef.current = decoded.samples16k;
    setAudioAnalysis(decoded.analysis);
    if (!duration && decoded.analysis.durationSec > 0) {
      setDuration(decoded.analysis.durationSec);
    }
    addLog(
      `Audio extracted: ${formatShortClock(decoded.analysis.durationSec)}, RMS ${decoded.analysis.rmsDb} dB, SNR ~${decoded.analysis.estimatedSnrDb} dB.`
    );
    return decoded;
  };

  const handleRefreshAudioAnalysis = async () => {
    if (!videoFile && !videoUrl) return;
    try {
      cachedSamplesRef.current = null;
      await ensureAudioDecoded();
      setStatusText('Audio analysis updated');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to decode audio.';
      setStatusText(`Audio error: ${msg}`);
      addLog(`Audio decode error: ${msg}`);
    }
  };

  const activeSeg = useMemo(
    () => segments.find((s) => currentTime >= s.startSec && currentTime <= s.endSec) || null,
    [segments, currentTime]
  );

  const dubbedCount = useMemo(
    () => segments.filter((s) => s.dubbed && s.khmer.trim()).length,
    [segments]
  );

  const visibleSegments = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return segments;
    return segments.filter(
      (s) => s.original.toLowerCase().includes(q) || s.khmer.toLowerCase().includes(q)
    );
  }, [segments, filterText]);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid || !videoUrl) return;
    if (vid.paused) {
      void vid.play().catch(() => {});
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  const seekBy = (delta: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    const t = Math.max(0, Math.min(duration || 0, vid.currentTime + delta));
    vid.currentTime = t;
    setCurrentTime(t);
  };

  const playKhmerTts = async (
    text: string,
    segId?: string,
    overrideProvider?: TtsProvider,
    overrideVoice?: GeminiVoiceName
  ): Promise<void> => {
    const clean = text.trim();
    if (!clean) return;
    if (segId) setPlayingSegId(segId);

    const activeProvider = overrideProvider || settings.ttsProvider;
    const voice = overrideVoice || settings.geminiVoice;

    try {
      let audioSrc = '';
      if (ttsBlobUrlRef.current) {
        URL.revokeObjectURL(ttsBlobUrlRef.current);
        ttsBlobUrlRef.current = null;
      }

      if (activeProvider === 'gemini_tts' && getKeyPoolSummary(loadGeminiKeys()).ready > 0) {
        try {
          const blobUrl = await synthesizeGeminiTts({
            text: clean,
            voiceName: voice,
            onKeysUpdated: setGeminiKeys,
            onKeyRotated: (from, to, reason) =>
              addLog(`TTS rotated ${from} → ${to} (${reason})`),
          });
          ttsBlobUrlRef.current = blobUrl;
          audioSrc = blobUrl;
        } catch (err) {
          addLog(
            `Gemini TTS unavailable (${err instanceof Error ? err.message : 'fallback'}), using Free TTS.`
          );
        }
      } else if (activeProvider === 'voxpocket' && settings.voxPocketUrl.trim()) {
        try {
          const base = settings.voxPocketUrl.trim().replace(/\/+$/, '');
          const res = await fetch(`${base}/tts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: clean, lang: settings.targetLang }),
          });
          if (res.ok) {
            const blob = await res.blob();
            const blobUrl = URL.createObjectURL(blob);
            ttsBlobUrlRef.current = blobUrl;
            audioSrc = blobUrl;
          }
        } catch {
          addLog('VoxPocket v5 unreachable, falling back to Free TTS.');
        }
      }

      if (!audioSrc) {
        audioSrc = `/api/translate/tts?lang=${encodeURIComponent(settings.targetLang)}&text=${encodeURIComponent(clean.slice(0, 200))}`;
      }

      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
      }
      const audio = new Audio(audioSrc);
      ttsAudioRef.current = audio;
      await new Promise<void>((resolve) => {
        audio.onended = () => resolve();
        audio.onerror = () => resolve();
        void audio.play().catch(() => resolve());
      });
    } catch {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utt = new SpeechSynthesisUtterance(clean);
        utt.lang = 'km-KH';
        window.speechSynthesis.speak(utt);
      }
    } finally {
      if (segId) setPlayingSegId(null);
    }
  };

  const handleImportSrt = async (file?: File | null) => {
    if (!file) return;
    const raw = await file.text();
    const parsed = parseSrtOrText(raw);
    if (!parsed.length) {
      addLog('No valid subtitle lines found in file.');
      setStatusText('Invalid SRT/VTT file');
      return;
    }
    setSegments(parsed);
    setStatusText(`Imported ${parsed.length} segments`);
    addLog(`Imported ${parsed.length} segments from ${file.name}`);
  };

  const handleTranslateAll = async (sourceList?: SubtitleSegment[], polishOnly = false) => {
    if (isTranslating) return;
    const baseList = sourceList || segments;
    const targets = baseList.filter((s) => (polishOnly ? s.khmer.trim() : s.original.trim()));
    if (!targets.length) {
      setStatusText(polishOnly ? 'No Khmer text to polish' : 'No original text to translate');
      return;
    }
    setIsTranslating(true);
    setTranscribeProgress(5);
    setStatusText(polishOnly ? 'Polishing Khmer with Gemini...' : 'Translating to Khmer...');

    const hasKeys = getKeyPoolSummary(loadGeminiKeys()).ready > 0;
    addLog(
      `${polishOnly ? 'Polishing' : 'Translating'} ${targets.length} line(s) via ${
        hasKeys ? `Gemini (${settings.geminiModel}) with auto-rotation` : 'Free Translator Proxy'
      }...`
    );

    try {
      const next = [...baseList];
      const batchSize = hasKeys ? 20 : 10;

      for (let i = 0; i < next.length; i += batchSize) {
        const slice = next.slice(i, i + batchSize);
        const lines = slice.map((s) => (polishOnly ? s.khmer || s.original : s.original || ''));
        let translatedLines: string[] = [];

        if (hasKeys) {
          try {
            translatedLines = await translateAndPolishWithGemini({
              lines,
              sourceLang: settings.sourceLang,
              targetLang: settings.targetLang,
              systemPrompt: settings.systemPrompt,
              model: settings.geminiModel,
              mode: polishOnly ? 'polish' : 'translate',
              onKeysUpdated: setGeminiKeys,
              onKeyRotated: (from, to, reason) =>
                addLog(`Key auto-rotated: ${from} → ${to} (${reason})`),
            });
          } catch (gemErr) {
            if (polishOnly) throw gemErr;
            addLog(
              `Gemini translate failed (${gemErr instanceof Error ? gemErr.message : 'error'}), switching to Free proxy...`
            );
            const res = await fetch('/api/translate/text', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                lines,
                sourceLang: settings.sourceLang,
                targetLang: settings.targetLang,
              }),
            });
            if (!res.ok) throw new Error(`Translate server error (${res.status})`);
            const data = (await res.json()) as { translations?: string[] };
            translatedLines = data.translations || [];
          }
        } else {
          const res = await fetch('/api/translate/text', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              lines,
              sourceLang: settings.sourceLang,
              targetLang: settings.targetLang,
            }),
          });
          if (!res.ok) throw new Error(`Translate server error (${res.status})`);
          const data = (await res.json()) as { translations?: string[] };
          translatedLines = data.translations || [];
        }

        slice.forEach((_, idx) => {
          const translated = (translatedLines[idx] || '').trim();
          if (translated) {
            const globalIdx = i + idx;
            next[globalIdx] = {
              ...next[globalIdx],
              khmer: translated,
              dubbed: true,
            };
          }
        });
        setSegments([...next]);
        setTranscribeProgress(Math.min(100, Math.round(((i + batchSize) / next.length) * 100)));
      }
      setStatusText(`Translated ${next.length} segments to Khmer`);
      addLog('Khmer translation complete! Click Play or edge-tts to preview voice.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Translation failed.';
      setStatusText(`Error: ${msg}`);
      addLog(`Translate error: ${msg}`);
    } finally {
      setIsTranslating(false);
    }
  };

  const runGeminiCloudTranscription = async (config: TranscribeConfig) => {
    const readyCount = getKeyPoolSummary(loadGeminiKeys()).ready;
    if (readyCount === 0) {
      setStatusText('Add a Gemini API key in Settings first');
      addLog('No ready Gemini API keys found. Opening Project Settings → API Key Pool...');
      setShowSettingsDrawer(true);
      return;
    }

    abortTranscribeRef.current = false;
    setIsTranscribing(true);
    setModelProgress(100);
    setTranscribeProgress(5);
    const startedAt = performance.now();
    let rotations = 0;

    try {
      const { samples16k, analysis } = await ensureAudioDecoded();
      const totalDur = analysis.durationSec || duration;
      if (totalDur <= 0.2) throw new Error('Video contains no decodable audio track.');

      const chunkSec = config.deepTranscript ? 45 : 75;
      const totalChunks = Math.max(1, Math.ceil(totalDur / chunkSec));
      const collected: SubtitleSegment[] = [];
      setSegments([]);

      addLog(
        `Starting Gemini (${config.geminiModel}) transcription: ${totalChunks} chunk(s), auto key-rotation enabled (${readyCount} ready keys).`
      );

      for (let c = 0; c < totalChunks; c++) {
        if (abortTranscribeRef.current) {
          setStatusText('Transcription stopped');
          addLog('Transcription aborted by user.');
          return;
        }
        const startSec = c * chunkSec;
        const endSec = Math.min(totalDur, startSec + chunkSec);
        setStatusText(
          `Gemini transcribing chunk ${c + 1}/${totalChunks} (${formatShortClock(startSec)}–${formatShortClock(endSec)})...`
        );

        const wav = encodeWav16kChunk(samples16k, startSec, endSec);
        const batch = await transcribeChunkWithGemini({
          base64Wav: wav.base64,
          startOffsetSec: startSec,
          chunkDurationSec: wav.durationSec,
          sourceLang: config.sourceLang,
          targetLang: settings.targetLang,
          systemPrompt: settings.systemPrompt,
          model: config.geminiModel,
          deepTranscript: config.deepTranscript,
          onKeysUpdated: setGeminiKeys,
          onKeyRotated: (from, to, reason) => {
            rotations += 1;
            addLog(`Auto-switched API key: ${from} → ${to} (${reason})`);
          },
        });

        collected.push(...batch);
        setSegments([...collected]);
        setTranscribeProgress(Math.round(((c + 1) / totalChunks) * 100));
        addLog(`Chunk ${c + 1}/${totalChunks} done (+${batch.length} lines with Khmer).`);
      }

      const elapsedSec = Number(((performance.now() - startedAt) / 1000).toFixed(1));
      setDiagnostics({
        engine: 'Gemini API Cloud',
        model: config.geminiModel,
        chunks: totalChunks,
        segmentCount: collected.length,
        elapsedSec,
        durationSec: totalDur,
        keyRotations: rotations,
        cacheHit: false,
        timestamp: new Date().toLocaleTimeString([], { hour12: false }),
      });
      setStatusText(`Done: ${collected.length} lines in ${elapsedSec}s`);
      addLog(
        `Transcription + Khmer translation finished: ${collected.length} lines in ${elapsedSec}s (${rotations} key rotation(s)).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini transcription failed.';
      setStatusText(`Error: ${msg}`);
      addLog(`Gemini error: ${msg}`);
    } finally {
      setIsTranscribing(false);
    }
  };

  const runWhisperWebTranscription = async (config: TranscribeConfig) => {
    abortTranscribeRef.current = false;
    setIsTranscribing(true);
    setModelProgress(5);
    setTranscribeProgress(0);

    try {
      const { samples16k, analysis } = await ensureAudioDecoded();
      const totalDur = analysis.durationSec || duration;
      if (totalDur <= 0.2) throw new Error('Video contains no decodable audio track.');

      const modelId =
        config.mode === 'fast_hybrid' ? config.fastModelId : config.whisperModelId;
      const engineLabel =
        config.engine === 'faster_whisper'
          ? 'Faster-Whisper (Web)'
          : config.engine === 'sensevoice'
            ? 'SenseVoice (Whisper WASM)'
            : 'Whisper Web (ONNX q8)';

      addLog(`Launching ${engineLabel} worker with ${modelId}...`);
      setStatusText(`Loading ${modelId}...`);
      setSegments([]);

      if (workerRef.current) {
        workerRef.current.terminate();
      }
      const worker = new Worker(new URL('../workers/whisperWorker.ts', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;

      const accumulated: SubtitleSegment[] = [];

      await new Promise<void>((resolve, reject) => {
        worker.onmessage = (
          ev: MessageEvent<{
            type: string;
            message?: string;
            progress?: number;
            file?: string;
            segments?: Array<{ startSec: number; endSec: number; original: string }>;
            chunkIndex?: number;
            totalChunks?: number;
            count?: number;
            chunks?: number;
            elapsedSec?: number;
            cacheHit?: boolean;
            modelId?: string;
          }>
        ) => {
          const d = ev.data;
          if (d.type === 'status' && d.message) {
            setStatusText(d.message);
          } else if (d.type === 'model_progress' && typeof d.progress === 'number') {
            setModelProgress(d.progress);
          } else if (d.type === 'chunk_result' && d.segments?.length) {
            const added = d.segments.map((s, idx) => ({
              id: `wh_${Date.now()}_${d.chunkIndex || 0}_${idx}`,
              startSec: s.startSec,
              endSec: s.endSec,
              original: s.original,
              khmer: '',
              dubbed: false,
            }));
            accumulated.push(...added);
            setSegments([...accumulated]);
            addLog(
              `Chunk ${d.chunkIndex}/${d.totalChunks} transcribed (+${added.length} line(s)).`
            );
          } else if (d.type === 'transcribe_progress' && typeof d.progress === 'number') {
            setTranscribeProgress(d.progress);
            setStatusText(`Transcribing chunk ${d.chunkIndex}/${d.totalChunks}...`);
          } else if (d.type === 'done') {
            setTranscribeProgress(100);
            setDiagnostics({
              engine: engineLabel,
              model: d.modelId || modelId,
              chunks: d.chunks || 1,
              segmentCount: d.count || accumulated.length,
              elapsedSec: d.elapsedSec || 0,
              durationSec: totalDur,
              keyRotations: 0,
              cacheHit: Boolean(d.cacheHit),
              timestamp: new Date().toLocaleTimeString([], { hour12: false }),
            });
            addLog(
              `Whisper finished: ${d.count || accumulated.length} lines in ${d.elapsedSec || 0}s (cache hit: ${d.cacheHit ? 'YES' : 'NO'}).`
            );
            setStatusText(`Done: ${d.count || accumulated.length} lines`);
            resolve();
          } else if (d.type === 'aborted') {
            setStatusText('Transcription stopped');
            resolve();
          } else if (d.type === 'error') {
            reject(new Error(d.message || 'Whisper worker error.'));
          }
        };

        worker.onerror = (err) => {
          reject(new Error(err.message || 'Failed to start Whisper Web Worker.'));
        };

        const transferable = samples16k.slice();
        worker.postMessage(
          {
            type: 'transcribe',
            modelId,
            language: config.sourceLang,
            audio: transferable,
            durationSec: totalDur,
            chunkLengthSec: config.deepTranscript ? 15 : 20,
          },
          [transferable.buffer]
        );
      });

      worker.terminate();
      workerRef.current = null;

      if (!abortTranscribeRef.current && accumulated.length > 0) {
        if (config.polishWithGemini || getKeyPoolSummary(loadGeminiKeys()).ready > 0) {
          addLog('Auto-translating transcribed lines to Khmer...');
          await handleTranslateAll(accumulated, false);
        } else {
          addLog('Click Translate to convert transcribed lines into Khmer.');
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Whisper transcription failed.';
      setStatusText(`Error: ${msg}`);
      addLog(`Whisper error: ${msg}`);
    } finally {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
      setIsTranscribing(false);
    }
  };

  const handleStartTranscription = async (customConfig?: TranscribeConfig) => {
    if (isTranscribing) {
      stopActiveTranscription();
      setStatusText('Stopped');
      return;
    }
    if (!videoFile && !videoUrl) {
      setStatusText('Import a video first');
      videoInputRef.current?.click();
      return;
    }
    const cfg = customConfig || sttConfig;
    if (cfg.engine === 'gemini') {
      await runGeminiCloudTranscription(cfg);
    } else {
      await runWhisperWebTranscription(cfg);
    }
  };

  const handleBatchTts = async () => {
    if (isDubbing) {
      abortDubRef.current = true;
      ttsAudioRef.current?.pause();
      setIsDubbing(false);
      setPlayingSegId(null);
      setStatusText('TTS stopped');
      return;
    }
    const readyRows = segments.filter((s) => s.khmer.trim());
    if (!readyRows.length) {
      setStatusText('Please translate text to Khmer first.');
      return;
    }
    abortDubRef.current = false;
    setIsDubbing(true);
    const providerLabel =
      settings.ttsProvider === 'gemini_tts' && keySummary.ready > 0
        ? `Gemini TTS (${settings.geminiVoice})`
        : settings.ttsProvider === 'voxpocket' && settings.voxPocketUrl
          ? 'VoxPocket v5'
          : 'edge-tts (Free)';
    setStatusText(`${providerLabel} playing ${readyRows.length} Khmer lines...`);
    addLog(`Starting ${providerLabel} voice playback (${readyRows.length} lines).`);
    for (let i = 0; i < readyRows.length; i++) {
      if (abortDubRef.current) break;
      const row = readyRows[i];
      if (videoRef.current) videoRef.current.currentTime = row.startSec;
      await playKhmerTts(row.khmer, row.id);
      setSegments((prev) => prev.map((s) => (s.id === row.id ? { ...s, dubbed: true } : s)));
      if (i < readyRows.length - 1 && !abortDubRef.current) {
        await new Promise((r) => setTimeout(r, 120));
      }
    }
    setIsDubbing(false);
    setStatusText('Voice playback finished');
  };

  const handleExportFormat = (fmt: 'srt_km' | 'srt_orig' | 'srt_both' | 'vtt_km' | 'txt_km') => {
    setShowExportMenu(false);
    const base = (videoName || 'NTB-Drama').replace(/\.[^.]+$/, '');
    if (fmt === 'srt_km') {
      const body = segments
        .map(
          (s, idx) =>
            `${idx + 1}\n${formatSrtTime(s.startSec)} --> ${formatSrtTime(s.endSec)}\n${s.khmer.trim() || s.original.trim()}`
        )
        .join('\n\n');
      triggerTextDownload(body, `${base}.km.srt`);
    } else if (fmt === 'srt_orig') {
      const body = segments
        .map(
          (s, idx) =>
            `${idx + 1}\n${formatSrtTime(s.startSec)} --> ${formatSrtTime(s.endSec)}\n${s.original.trim()}`
        )
        .join('\n\n');
      triggerTextDownload(body, `${base}.orig.srt`);
    } else if (fmt === 'srt_both') {
      const body = segments
        .map(
          (s, idx) =>
            `${idx + 1}\n${formatSrtTime(s.startSec)} --> ${formatSrtTime(s.endSec)}\n${s.khmer.trim()}\n${s.original.trim()}`
        )
        .join('\n\n');
      triggerTextDownload(body, `${base}.bilingual.srt`);
    } else if (fmt === 'vtt_km') {
      const body =
        'WEBVTT\n\n' +
        segments
          .map(
            (s) =>
              `${formatVttTime(s.startSec)} --> ${formatVttTime(s.endSec)}\n${s.khmer.trim() || s.original.trim()}`
          )
          .join('\n\n');
      triggerTextDownload(body, `${base}.km.vtt`, 'text/vtt');
    } else {
      const body = segments.map((s) => s.khmer.trim() || s.original.trim()).join('\n');
      triggerTextDownload(body, `${base}.km.txt`);
    }
    addLog(`Exported ${fmt} for ${base}`);
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-[#0B111A] text-slate-100 p-2.5 sm:p-4">
      <div className="max-w-5xl mx-auto space-y-4 pb-8">
        {/* Top Studio Mode Switcher + API Keys + Gear Settings + Import Video */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-[#131B2E] border border-white/10 p-2.5 sm:px-3.5">
          <div className="inline-flex items-center rounded-xl bg-[#0B111A] border border-white/10 p-1 gap-1">
            <button
              type="button"
              onClick={() => setMode('translator')}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                mode === 'translator'
                  ? 'bg-[#1D2842] text-amber-300 border border-amber-500/35'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Languages className="w-3.5 h-3.5" />
              <span>Translator</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('merger')}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                mode === 'merger'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Merger</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('editor')}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                mode === 'editor'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Editor</span>
              <span className="px-1.5 py-0.5 rounded bg-violet-400/25 text-[9px] font-extrabold uppercase">
                PRO
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowSettingsDrawer(true)}
              title="Manage Gemini API Key Pool & Project Settings"
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold ${
                keySummary.ready > 0
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-[#0B111A] border-white/15 text-slate-300 hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span className="font-mono text-[11px]">
                {keySummary.ready}/{keySummary.total} Keys
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowSettingsDrawer(true)}
              title="Project Settings"
              className="min-h-[38px] w-[38px] inline-flex items-center justify-center rounded-xl bg-[#0B111A] hover:bg-[#1A243D] border border-white/15 text-slate-200"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleClearAllWorkspace}
              title="សម្អាតឯកសារ វីដេអូ Transcript និងសម្លេងទាំងអស់"
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-200 text-xs font-bold shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clear All</span>
            </button>
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Video</span>
            </button>
          </div>
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*,.mkv"
            className="hidden"
            onChange={(e) => handleLoadVideoFile(e.target.files?.[0])}
          />
          <input
            ref={srtInputRef}
            type="file"
            accept=".srt,.vtt,.txt"
            className="hidden"
            onChange={(e) => void handleImportSrt(e.target.files?.[0])}
          />
        </div>

        {mode === 'merger' ? (
          <StudioMergerView key={`merger_${studioResetKey}`} />
        ) : mode === 'editor' ? (
          <StudioEditorProView
            key={`editor_${studioResetKey}`}
            sharedVideoUrl={videoUrl}
            sharedVideoName={videoName}
            onSelectVideo={(f) => handleLoadVideoFile(f)}
          />
        ) : (
          /* ===================== TRANSLATOR TAB ===================== */
          <div className="space-y-4">
            {/* Preview Monitor */}
            <div className="rounded-2xl bg-[#131B2E] border border-white/10 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs sm:text-sm font-bold text-white">
                  Preview Monitor{' '}
                  <span className="text-slate-400 font-normal">
                    · {videoWidth && videoHeight ? `${videoWidth}×${videoHeight}` : '16:9'}
                  </span>
                </div>
                <div className="inline-flex rounded-xl bg-[#0B111A] border border-white/10 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewLang('original')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                      previewLang === 'original' ? 'bg-[#1F2937] text-white' : 'text-slate-400'
                    }`}
                  >
                    Original
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewLang('khmer')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                      previewLang === 'khmer' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    Khmer
                  </button>
                </div>
              </div>

              <div className="relative aspect-video rounded-xl overflow-hidden bg-black flex items-center justify-center border border-white/10">
                {videoUrl ? (
                  <video
                    ref={videoRef}
                    src={videoUrl}
                    playsInline
                    onLoadedMetadata={(e) => {
                      setDuration(e.currentTarget.duration || 0);
                      setVideoWidth(e.currentTarget.videoWidth || 0);
                      setVideoHeight(e.currentTarget.videoHeight || 0);
                      e.currentTarget.muted = settings.muteOriginal;
                      e.currentTarget.volume = Math.max(0, Math.min(1, settings.origVolume / 100));
                    }}
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                    onEnded={() => setIsPlaying(false)}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="text-center space-y-2 p-6 text-slate-400 hover:text-amber-300 transition-colors"
                  >
                    <Upload className="w-8 h-8 mx-auto opacity-80" />
                    <div className="text-xs font-bold">
                      ចុច Import Video ដើម្បីមើល និងបកប្រែរឿងផ្ទាល់
                    </div>
                    <div className="text-[10px] opacity-70">{title} · MP4, MOV, WebM, MKV</div>
                  </button>
                )}

                {showSubtitleOnVideo && activeSeg && (
                  <div className="pointer-events-none absolute bottom-4 left-4 right-4 text-center">
                    <span className="inline-block px-3 py-1.5 rounded-lg bg-black/75 text-white text-xs sm:text-sm font-bold leading-snug shadow-lg">
                      {previewLang === 'khmer'
                        ? activeSeg.khmer || activeSeg.original
                        : activeSeg.original || activeSeg.khmer}
                    </span>
                  </div>
                )}
              </div>

              {/* Monitor Scrub Bar & Transport */}
              <div className="space-y-2">
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, duration)}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => {
                    const t = Number(e.target.value);
                    setCurrentTime(t);
                    if (videoRef.current) videoRef.current.currentTime = t;
                  }}
                  className="w-full accent-amber-500"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => seekBy(-5)}
                      className="p-2 rounded-lg bg-[#0B111A] border border-white/10 text-slate-300 hover:text-white"
                      title="Back 5s"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={togglePlay}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold"
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{isPlaying ? 'Pause' : 'Play'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => seekBy(5)}
                      className="p-2 rounded-lg bg-[#0B111A] border border-white/10 text-slate-300 hover:text-white"
                      title="Forward 5s"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] text-slate-300">
                    <span>
                      {formatShortClock(currentTime)} / {formatShortClock(duration)}
                    </span>
                    <span className="hidden sm:inline text-slate-400">
                      {videoSizeMb ? `${videoSizeMb} MB` : 'Ready'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Segments Action Bar (Add Line button REMOVED as requested) */}
            <div className="rounded-2xl bg-[#131B2E] border border-white/10 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs sm:text-sm font-bold text-white">
                  Segments{' '}
                  <span className="text-slate-400 font-normal">
                    · {segments.length} rows · {dubbedCount} dubbed
                  </span>
                </div>
                <div className="relative flex-1 min-w-[160px] max-w-[260px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="Filter text..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#0B111A] border border-white/15 text-xs text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    isTranscribing ? stopActiveTranscription() : setShowTranscribeModal(true)
                  }
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1A243D] hover:bg-[#243254] border border-white/15 text-xs font-bold text-white"
                >
                  {isTranscribing ? (
                    <Square className="w-3.5 h-3.5 text-rose-400" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  <span>{isTranscribing ? 'Stop Transcribe' : 'Transcribe'}</span>
                </button>
                <button
                  type="button"
                  disabled={isTranslating}
                  onClick={() => void handleTranslateAll()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-bold text-white"
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span>{isTranslating ? 'Translating...' : 'Translate'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportFormat('srt_km')}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700/90 hover:bg-emerald-600 border border-emerald-500/40 text-xs font-bold text-white"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download SRT Khmer</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleBatchTts()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-900/70 hover:bg-emerald-800 border border-emerald-500/40 text-xs font-bold text-emerald-200"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>
                    {isDubbing
                      ? 'Stop Voice'
                      : settings.ttsProvider === 'gemini_tts' && keySummary.ready > 0
                        ? `Play Voice (${settings.geminiVoice})`
                        : 'edge-tts (អានអត្ថបទ · ឥតគិតថ្លៃ)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSubtitleOnVideo((v) => !v)}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold ${
                    showSubtitleOnVideo
                      ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                      : 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                  }`}
                >
                  {showSubtitleOnVideo ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {showSubtitleOnVideo ? 'Subtitle បិទ (Video)' : 'Subtitle បើក (Video)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleBatchTts()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                >
                  <Waves className="w-3.5 h-3.5" />
                  <span>Re-dub</span>
                </button>
                <button
                  type="button"
                  onClick={() => srtInputRef.current?.click()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1A243D] hover:bg-[#243254] border border-white/15 text-xs font-bold text-slate-200"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import SRT</span>
                </button>
                <button
                  type="button"
                  disabled={!segments.length && !isDubbing && !isTranscribing}
                  onClick={handleClearTranscriptOnly}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 disabled:opacity-40 text-xs font-bold text-rose-200"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear Transcript</span>
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowExportMenu((v) => !v)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1A243D] hover:bg-[#243254] border border-white/15 text-xs font-bold text-slate-200"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  {showExportMenu && (
                    <div className="absolute right-0 mt-1.5 z-20 w-48 rounded-xl bg-[#0B111A] border border-white/15 shadow-xl p-1 text-xs">
                      <button
                        type="button"
                        onClick={() => handleExportFormat('srt_km')}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 text-white"
                      >
                        SRT Khmer
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportFormat('srt_both')}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 text-white"
                      >
                        SRT Bilingual (2 ភាសា)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportFormat('srt_orig')}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 text-slate-300"
                      >
                        SRT Original
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportFormat('vtt_km')}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 text-white"
                      >
                        WebVTT (.vtt)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportFormat('txt_km')}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 text-white"
                      >
                        Plain Text (.txt)
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* STEP 1 · SPEECH-TO-TEXT (Matches reference screenshots) */}
            <div className="rounded-2xl bg-[#131B2E] border border-white/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold tracking-wider text-slate-300 uppercase">
                    STEP 1 · SPEECH-TO-TEXT
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold">
                    {sttConfig.engine === 'gemini'
                      ? 'Cloud · Fast Multi-Key'
                      : 'Free Local / Browser'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTranscribeModal(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-400 hover:text-blue-300"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>Settings...</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCachePanel((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] transition-colors ${
                    showCachePanel
                      ? 'bg-blue-600/20 border-blue-500/50 text-blue-200'
                      : 'bg-[#0B111A] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Cache &amp; Analysis</span>
                  <span className="px-1.5 rounded bg-emerald-600/30 text-emerald-300 font-mono text-[10px]">
                    {segments.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowVoiceModal(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-500/35 text-[11px] text-emerald-300 font-bold"
                >
                  <Waves className="w-3.5 h-3.5" />
                  <span>VoxPocket v5</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSttSettings((v) => !v)}
                  className="ml-auto text-[11px] text-slate-400 hover:text-white"
                >
                  {showSttSettings ? 'Hide' : 'Show'}
                </button>
              </div>

              <StudioCacheAnalysisPanel
                open={showCachePanel}
                analysis={audioAnalysis}
                diagnostics={diagnostics}
                onRefreshAnalysis={() => void handleRefreshAudioAnalysis()}
                hasVideo={Boolean(videoFile || videoUrl)}
              />

              {showSttSettings && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {([
                      {
                        id: 'faster_whisper',
                        label: 'Faster-Whisper',
                        sub: 'Browser · Free',
                        icon: <Cpu className="w-3.5 h-3.5" />,
                        gold: false,
                      },
                      {
                        id: 'sensevoice',
                        label: 'SenseVoice',
                        sub: 'Chinese · Free',
                        icon: <Zap className="w-3.5 h-3.5" />,
                        gold: false,
                      },
                      {
                        id: 'whisper_web',
                        label: 'Whisper Web',
                        sub: 'Browser · Free',
                        icon: <Globe className="w-3.5 h-3.5" />,
                        gold: false,
                      },
                      {
                        id: 'gemini',
                        label: 'Gemini API',
                        sub: 'Cloud · Fast',
                        icon: <Sparkles className="w-3.5 h-3.5" />,
                        gold: true,
                      },
                    ] as const).map((eng) => {
                      const active = sttConfig.engine === eng.id;
                      return (
                        <button
                          key={eng.id}
                          type="button"
                          onClick={() =>
                            setSttConfig((prev) => ({ ...prev, engine: eng.id as SttEngine }))
                          }
                          className={`text-left rounded-xl p-3 border transition-colors ${
                            eng.gold
                              ? active
                                ? 'border-amber-400 bg-amber-500/20 ring-1 ring-amber-400/60'
                                : 'border-amber-500/45 bg-amber-500/10 hover:bg-amber-500/15'
                              : active
                                ? 'border-blue-500 bg-blue-600/15 ring-1 ring-blue-500/40'
                                : 'border-white/10 bg-[#0B111A] hover:border-white/25'
                          }`}
                        >
                          <div
                            className={`flex items-center gap-1.5 text-xs font-bold ${
                              eng.gold ? 'text-amber-300' : 'text-white'
                            }`}
                          >
                            {eng.icon}
                            <span className="truncate">{eng.label}</span>
                          </div>
                          <div
                            className={`text-[10px] mt-0.5 ${
                              eng.gold ? 'text-amber-200/80' : 'text-slate-400'
                            }`}
                          >
                            {eng.sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3.5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {sttConfig.engine === 'gemini' ? (
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-amber-300">
                            Gemini Cloud Model (Auto Key Rotation)
                          </label>
                          <select
                            value={sttConfig.geminiModel}
                            onChange={(e) => {
                              setSttConfig((prev) => ({ ...prev, geminiModel: e.target.value }));
                              updateSettings({ geminiModel: e.target.value });
                            }}
                            className="w-full px-3 py-2 rounded-xl bg-[#131B2E] border border-amber-500/35 text-xs text-white"
                          >
                            <option value="gemini-2.5-flash">gemini-2.5-flash (Fastest · Recommended)</option>
                            <option value="gemini-2.5-pro">gemini-2.5-pro (Highest Accuracy)</option>
                            <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                          </select>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-400">
                            Whisper Model (In-Browser ONNX)
                          </label>
                          <select
                            value={sttConfig.whisperModelId}
                            onChange={(e) =>
                              setSttConfig((prev) => ({ ...prev, whisperModelId: e.target.value }))
                            }
                            className="w-full px-3 py-2 rounded-xl bg-[#131B2E] border border-white/15 text-xs text-white"
                          >
                            <option value="onnx-community/whisper-tiny">whisper-tiny (Fastest)</option>
                            <option value="onnx-community/whisper-base">whisper-base (Balanced)</option>
                            <option value="onnx-community/whisper-small">whisper-small (Recommended)</option>
                            <option value="onnx-community/whisper-large-v3-turbo">
                              whisper-large-v3-turbo
                            </option>
                          </select>
                        </div>
                      )}
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-400">
                          Audio Language
                        </label>
                        <select
                          value={sttConfig.sourceLang}
                          onChange={(e) => {
                            setSttConfig((prev) => ({ ...prev, sourceLang: e.target.value }));
                            updateSettings({ sourceLang: e.target.value });
                          }}
                          className="w-full px-3 py-2 rounded-xl bg-[#131B2E] border border-white/15 text-xs text-white"
                        >
                          <option value="zh-CN">Chinese (Mandarin)</option>
                          <option value="en">English</option>
                          <option value="th">Thai</option>
                          <option value="ko">Korean</option>
                          <option value="ja">Japanese</option>
                          <option value="vi">Vietnamese</option>
                          <option value="auto">Auto Detect</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2 text-[11px]">
                      <div className="space-y-1">
                        <div className="flex justify-between text-slate-400">
                          <span>
                            {sttConfig.engine === 'gemini'
                              ? `API Key Pool: ${keySummary.ready}/${keySummary.total} ready`
                              : 'Model: Cached in browser after first run'}
                          </span>
                          <span className="font-mono text-white">{modelProgress}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#131B2E] overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full transition-all"
                            style={{ width: `${modelProgress}%` }}
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-slate-400">
                          <span className="truncate pr-2">Transcribe: {statusText}</span>
                          <span className="font-mono text-white shrink-0">
                            {transcribeProgress}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#131B2E] overflow-hidden">
                          <div
                            className="h-full bg-blue-500 rounded-full transition-all"
                            style={{ width: `${transcribeProgress}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleStartTranscription()}
                        className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold ${
                          isTranscribing
                            ? 'bg-rose-600 hover:bg-rose-500 text-white'
                            : sttConfig.engine === 'gemini'
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                              : 'bg-blue-600 hover:bg-blue-500 text-white'
                        }`}
                      >
                        {isTranscribing ? (
                          <Square className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isTranscribing
                            ? 'Stop Transcription'
                            : sttConfig.engine === 'gemini'
                              ? 'Transcribe & Translate (Gemini)'
                              : 'Transcribe with Whisper Web'}
                        </span>
                      </button>

                      {sttConfig.engine === 'gemini' && keySummary.total === 0 && (
                        <button
                          type="button"
                          onClick={() => setShowSettingsDrawer(true)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1A243D] hover:bg-[#243254] border border-amber-500/35 text-amber-300 text-xs font-bold"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Add API Keys</span>
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Segments Table (Add Line button REMOVED) */}
            <div className="rounded-2xl bg-[#131B2E] border border-white/10 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="bg-[#0B111A] border-b border-white/10 text-[11px] font-semibold text-slate-400">
                      <th className="py-2.5 px-3 w-10">#</th>
                      <th className="py-2.5 px-2 w-24">Start</th>
                      <th className="py-2.5 px-2 w-24">End</th>
                      <th className="py-2.5 px-3">Original</th>
                      <th className="py-2.5 px-2 w-14 text-center">Play</th>
                      <th className="py-2.5 px-3">Khmer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs">
                    {visibleSegments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 px-4 text-center text-slate-400">
                          <div className="space-y-3">
                            <div className="text-xs font-semibold text-slate-300">
                              មិនទាន់មានឯកសារ Transcript ទេ — សូម Import វីដេអូ ហើយចុច Transcribe ឬ Import SRT
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => setShowTranscribeModal(true)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Start Transcribe</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => srtInputRef.current?.click()}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1A243D] hover:bg-[#243254] border border-white/15 text-xs font-bold text-white"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Import SRT / TXT</span>
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      visibleSegments.map((seg, idx) => {
                        const active = activeSeg?.id === seg.id || playingSegId === seg.id;
                        return (
                          <tr
                            key={seg.id}
                            className={active ? 'bg-blue-500/10' : 'hover:bg-white/[0.02]'}
                          >
                            <td className="py-2.5 px-3 font-mono text-slate-400">{idx + 1}</td>
                            <td className="py-2.5 px-2 font-mono text-slate-300">
                              {formatShortClock(seg.startSec)}
                            </td>
                            <td className="py-2.5 px-2 font-mono text-slate-300">
                              {formatShortClock(seg.endSec)}
                            </td>
                            <td className="py-2 px-3">
                              <textarea
                                rows={2}
                                value={seg.original}
                                onChange={(e) =>
                                  setSegments((prev) =>
                                    prev.map((x) =>
                                      x.id === seg.id ? { ...x, original: e.target.value } : x
                                    )
                                  )
                                }
                                placeholder="អត្ថបទដើម..."
                                className="w-full bg-transparent text-slate-100 resize-none focus:outline-none focus:bg-[#0B111A] rounded px-1.5 py-1"
                              />
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  if (videoRef.current) videoRef.current.currentTime = seg.startSec;
                                  setCurrentTime(seg.startSec);
                                  void playKhmerTts(seg.khmer || seg.original, seg.id);
                                }}
                                title="Seek & Play Khmer voice"
                                className="w-8 h-8 rounded-lg bg-[#0B111A] border border-white/15 hover:border-amber-400 text-slate-200 inline-flex items-center justify-center"
                              >
                                {playingSegId === seg.id ? (
                                  <Volume2 className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                                ) : (
                                  <Play className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </td>
                            <td className="py-2 px-3">
                              <textarea
                                rows={2}
                                value={seg.khmer}
                                onChange={(e) =>
                                  setSegments((prev) =>
                                    prev.map((x) =>
                                      x.id === seg.id
                                        ? {
                                            ...x,
                                            khmer: e.target.value,
                                            dubbed: Boolean(e.target.value.trim()),
                                          }
                                        : x
                                    )
                                  )
                                }
                                placeholder="បកប្រែជាខ្មែរ..."
                                className="w-full bg-transparent text-amber-100 resize-none focus:outline-none focus:bg-[#0B111A] rounded px-1.5 py-1"
                              />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Bottom Ready, Clear All & Logs Bar */}
              <div className="px-3.5 py-2.5 bg-[#0B111A] border-t border-white/10 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-300 font-semibold truncate">{statusText}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleClearAllWorkspace}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-xs font-bold text-rose-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear ឯកសារទាំងអស់</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowLogs((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#131B2E] border border-white/10 font-mono text-[11px] text-slate-300 shrink-0"
                    >
                      Logs ({logs.length})
                      {showLogs ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>
                {showLogs && (
                  <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2.5 max-h-36 overflow-y-auto font-mono text-[10px] text-slate-300 space-y-1">
                    {logs.length === 0 ? (
                      <div className="text-slate-500">No logs yet.</div>
                    ) : (
                      logs.map((l, i) => <div key={i}>{l}</div>)
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Drawers & Modals */}
      <StudioProjectSettingsDrawer
        open={showSettingsDrawer}
        onClose={() => setShowSettingsDrawer(false)}
        settings={settings}
        onUpdateSettings={updateSettings}
        onResetDefaults={() => {
          setSettings(DEFAULT_SETTINGS);
          addLog('Project settings reset to defaults.');
        }}
        onNewProject={() => {
          handleClearAllWorkspace();
          setShowSettingsDrawer(false);
        }}
        onOpenVoiceStudio={() => setShowVoiceModal(true)}
        geminiKeys={geminiKeys}
        onKeysChange={setGeminiKeys}
        media={{
          name: videoName,
          sizeMb: videoSizeMb,
          durationSec: duration,
          width: videoWidth,
          height: videoHeight,
        }}
        onReplaceVideo={() => {
          setShowSettingsDrawer(false);
          videoInputRef.current?.click();
        }}
        onDeleteVideo={handleDeleteVideoOnly}
      />

      <StudioVoiceModal
        open={showVoiceModal}
        onClose={() => setShowVoiceModal(false)}
        provider={settings.ttsProvider}
        geminiVoice={settings.geminiVoice}
        voxPocketUrl={settings.voxPocketUrl}
        onSave={(patch) => updateSettings(patch)}
        onPreviewVoice={(v, p) => {
          void playKhmerTts('សួស្តី! នេះជាការសាកល្បងសម្លេងភាសាខ្មែរ។', undefined, p, v);
        }}
      />

      <StudioTranscribeModal
        open={showTranscribeModal}
        onClose={() => setShowTranscribeModal(false)}
        config={sttConfig}
        onChange={(patch) => setSttConfig((prev) => ({ ...prev, ...patch }))}
        onConfirm={() => void handleStartTranscription(sttConfig)}
        readyKeysCount={keySummary.ready}
        totalKeysCount={keySummary.total}
        onOpenApiKeys={() => setShowSettingsDrawer(true)}
        hasVideo={Boolean(videoFile || videoUrl)}
      />
    </div>
  );
};
