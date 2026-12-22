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
  Languages,
  Layers,
  Maximize2,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Sliders,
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
import { StudioMergerView } from './studio/StudioMergerView';
import { StudioEditorProView } from './studio/StudioEditorProView';

type StudioMode = 'translator' | 'merger' | 'editor';
type SttEngine = 'faster_whisper' | 'sensevoice' | 'whisper_web' | 'web_speech';

interface BuiltInVideoTranslateViewProps {
  title?: string;
}

export const BuiltInVideoTranslateView: React.FC<BuiltInVideoTranslateViewProps> = ({
  title = 'Video Translator Studio',
}) => {
  const [mode, setMode] = useState<StudioMode>('translator');

  // Shared Video
  const [videoUrl, setVideoUrl] = useState('');
  const [videoName, setVideoName] = useState('');
  const [videoSizeMb, setVideoSizeMb] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  // Translator State
  const [previewLang, setPreviewLang] = useState<'original' | 'khmer'>('khmer');
  const [showSubtitleOnVideo, setShowSubtitleOnVideo] = useState(true);
  const [segments, setSegments] = useState<SubtitleSegment[]>([]);
  const [filterText, setFilterText] = useState('');
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [studioResetKey, setStudioResetKey] = useState(0);

  // Step 1 STT Panel
  const [showSttSettings, setShowSttSettings] = useState(true);
  const [sttEngine, setSttEngine] = useState<SttEngine>('whisper_web');
  const [whisperModel, setWhisperModel] = useState('whisper-small');
  const [audioLang, setAudioLang] = useState('zh-CN');
  const [modelProgress, setModelProgress] = useState(0);
  const [transcribeProgress, setTranscribeProgress] = useState(0);
  const [statusText, setStatusText] = useState('Ready');
  const [isTranslating, setIsTranslating] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isDubbing, setIsDubbing] = useState(false);
  const [playingSegId, setPlayingSegId] = useState<string | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [showLogs, setShowLogs] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const srtInputRef = useRef<HTMLInputElement | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const addLog = (msg: string) => {
    const stamp = new Date().toLocaleTimeString([], { hour12: false });
    setLogs((prev) => [`[${stamp}] ${msg}`, ...prev].slice(0, 80));
  };

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const stopAllAudioAndVoice = () => {
    if (videoRef.current) {
      videoRef.current.pause();
    }
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.src = '';
      ttsAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already stopped.
      }
      recognitionRef.current = null;
    }
    setIsPlaying(false);
    setIsDubbing(false);
    setIsListening(false);
    setPlayingSegId(null);
  };

  const handleClearTranscriptOnly = () => {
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

  const handleClearAllWorkspace = () => {
    stopAllAudioAndVoice();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl('');
    setVideoName('');
    setVideoSizeMb(0);
    setDuration(0);
    setCurrentTime(0);
    setSegments([]);
    setFilterText('');
    setModelProgress(0);
    setTranscribeProgress(0);
    setIsTranslating(false);
    setShowExportMenu(false);
    setShowLogs(false);
    setLogs([]);
    setStatusText('Ready');
    if (videoInputRef.current) videoInputRef.current.value = '';
    if (srtInputRef.current) srtInputRef.current.value = '';
    setStudioResetKey((k) => k + 1);
  };

  const handleAddSegment = () => {
    setSegments((prev) => {
      const lastEnd = prev.length ? prev[prev.length - 1].endSec : 0;
      const startSec = Number((lastEnd + 0.2).toFixed(2));
      return [
        ...prev,
        {
          id: `seg_${Date.now()}_${prev.length + 1}`,
          startSec,
          endSec: Number((startSec + 3).toFixed(2)),
          original: '',
          khmer: '',
          dubbed: false,
        },
      ];
    });
  };

  const handleLoadVideoFile = (file?: File | null) => {
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const nextUrl = URL.createObjectURL(file);
    setVideoUrl(nextUrl);
    setVideoName(file.name);
    setVideoSizeMb(Number((file.size / (1024 * 1024)).toFixed(1)));
    addLog(`Loaded video: ${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB)`);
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

  const playKhmerTts = async (text: string, segId?: string): Promise<void> => {
    const clean = text.trim();
    if (!clean) return;
    if (segId) setPlayingSegId(segId);

    try {
      const url = `/api/translate/tts?lang=km&text=${encodeURIComponent(clean.slice(0, 200))}`;
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
      }
      const audio = new Audio(url);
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

  const handleTranslateAll = async () => {
    if (isTranslating) return;
    const targets = segments.filter((s) => s.original.trim());
    if (!targets.length) {
      setStatusText('No original text to translate');
      return;
    }
    setIsTranslating(true);
    setTranscribeProgress(5);
    setStatusText('Translating to Khmer...');
    addLog(`Translating ${targets.length} segment(s) (${audioLang} → Khmer)...`);

    try {
      const next = [...segments];
      const batchSize = 10;
      for (let i = 0; i < next.length; i += batchSize) {
        const slice = next.slice(i, i + batchSize);
        const lines = slice.map((s) => s.original || '');
        const res = await fetch('/api/translate/text', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lines,
            sourceLang: audioLang,
            targetLang: 'km',
          }),
        });
        if (!res.ok) throw new Error(`Translate server error (${res.status})`);
        const data = (await res.json()) as { ok?: boolean; translations?: string[]; engine?: string };
        const trs = data.translations || [];
        slice.forEach((seg, idx) => {
          const translated = (trs[idx] || '').trim();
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
      addLog('Khmer translation complete! Click Play or edge-tts to preview audio.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Translation failed.';
      setStatusText(`Error: ${msg}`);
      addLog(`Translate error: ${msg}`);
    } finally {
      setIsTranslating(false);
    }
  };

  const handleBatchEdgeTts = async () => {
    if (isDubbing) {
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
    setIsDubbing(true);
    setStatusText(`edge-tts playing ${readyRows.length} Khmer lines...`);
    addLog(`Starting edge-tts Khmer voice playback (${readyRows.length} lines).`);
    for (let i = 0; i < readyRows.length; i++) {
      const row = readyRows[i];
      if (videoRef.current) videoRef.current.currentTime = row.startSec;
      await playKhmerTts(row.khmer, row.id);
      setSegments((prev) => prev.map((s) => (s.id === row.id ? { ...s, dubbed: true } : s)));
      if (i < readyRows.length - 1) {
        await new Promise((r) => setTimeout(r, 150));
      }
    }
    setIsDubbing(false);
    setStatusText('edge-tts playback finished');
  };

  const handleStartLiveSpeechTranscribe = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      setStatusText('Stopped live transcription');
      return;
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => { lang: string; continuous: boolean; interimResults: boolean; onresult: (ev: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void; onerror: () => void; onend: () => void; start: () => void; stop: () => void } }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; continuous: boolean; interimResults: boolean; onresult: (ev: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void; onerror: () => void; onend: () => void; start: () => void; stop: () => void } }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setModelProgress(100);
      setStatusText('Browser lacks Web Speech — use Import SRT');
      addLog('Web Speech Recognition not available in this browser. Import an .SRT / .VTT file or paste dialogue.');
      srtInputRef.current?.click();
      return;
    }

    const rec = new SpeechRec();
    rec.lang = audioLang === 'auto' ? 'zh-CN' : audioLang;
    rec.continuous = true;
    rec.interimResults = false;
    setModelProgress(100);
    setTranscribeProgress(20);
    setIsListening(true);
    setStatusText('Listening via Browser Speech...');
    addLog(`Started speech-to-text (${sttEngine} / ${rec.lang}).`);

    rec.onresult = (ev) => {
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        if (!ev.results[i].isFinal) continue;
        const txt = ev.results[i][0]?.transcript?.trim();
        if (!txt) continue;
        setSegments((prev) => {
          const lastEnd = prev.length ? prev[prev.length - 1].endSec : 0;
          const start = videoRef.current?.currentTime ? Number(videoRef.current.currentTime.toFixed(2)) : Number((lastEnd + 0.2).toFixed(2));
          return [
            ...prev,
            {
              id: `mic_${Date.now()}_${i}`,
              startSec: start,
              endSec: Number((start + 2.8).toFixed(2)),
              original: txt,
              khmer: '',
              dubbed: false,
            },
          ];
        });
        addLog(`Transcribed: ${txt}`);
      }
    };
    rec.onerror = () => {
      setIsListening(false);
      setStatusText('Mic permission denied or unavailable.');
    };
    rec.onend = () => {
      setIsListening(false);
      setTranscribeProgress(100);
      setStatusText('Transcription ended');
    };

    recognitionRef.current = rec;
    rec.start();
  };

  const handleExportFormat = (fmt: 'srt_km' | 'srt_orig' | 'srt_both' | 'vtt_km' | 'txt_km') => {
    setShowExportMenu(false);
    const base = (videoName || 'NTB-Drama').replace(/\.[^.]+$/, '');
    if (fmt === 'srt_km') {
      const body = segments
        .map((s, idx) => `${idx + 1}\n${formatSrtTime(s.startSec)} --> ${formatSrtTime(s.endSec)}\n${s.khmer.trim() || s.original.trim()}`)
        .join('\n\n');
      triggerTextDownload(body, `${base}.km.srt`);
    } else if (fmt === 'srt_orig') {
      const body = segments
        .map((s, idx) => `${idx + 1}\n${formatSrtTime(s.startSec)} --> ${formatSrtTime(s.endSec)}\n${s.original.trim()}`)
        .join('\n\n');
      triggerTextDownload(body, `${base}.orig.srt`);
    } else if (fmt === 'srt_both') {
      const body = segments
        .map((s, idx) => `${idx + 1}\n${formatSrtTime(s.startSec)} --> ${formatSrtTime(s.endSec)}\n${s.khmer.trim()}\n${s.original.trim()}`)
        .join('\n\n');
      triggerTextDownload(body, `${base}.bilingual.srt`);
    } else if (fmt === 'vtt_km') {
      const body =
        'WEBVTT\n\n' +
        segments
          .map((s) => `${formatVttTime(s.startSec)} --> ${formatVttTime(s.endSec)}\n${s.khmer.trim() || s.original.trim()}`)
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
        {/* Top Studio Mode Switcher + Import Video (Matches Screenshots) */}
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

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleClearAllWorkspace}
              title="សម្អាតឯកសារ វីដេអូ Transcript និងសម្លេងទាំងអស់"
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-200 text-xs font-bold shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear All</span>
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
                  Preview Monitor <span className="text-slate-400 font-normal">· 16:9</span>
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
                    onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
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
                    <div className="text-xs font-bold">ចុច Import Video ដើម្បីមើល និងបកប្រែរឿងផ្ទាល់</div>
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
                      {videoSizeMb ? `MP4 · ${videoSizeMb} MB` : 'Ready'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Segments Action Bar (Matches Screenshot 11) */}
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
                  onClick={handleStartLiveSpeechTranscribe}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1A243D] hover:bg-[#243254] border border-white/15 text-xs font-bold text-white"
                >
                  <Mic className={`w-3.5 h-3.5 ${isListening ? 'text-rose-400 animate-pulse' : ''}`} />
                  <span>{isListening ? 'Stop Mic' : 'Transcribe'}</span>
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
                  onClick={() => void handleBatchEdgeTts()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-900/70 hover:bg-emerald-800 border border-emerald-500/40 text-xs font-bold text-emerald-200"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{isDubbing ? 'Stop Voice' : 'edge-tts (អានអត្ថបទ · ឥតគិតថ្លៃ)'}</span>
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
                  {showSubtitleOnVideo ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showSubtitleOnVideo ? 'Subtitle បិទ (Video)' : 'Subtitle បើក (Video)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleBatchEdgeTts()}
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
                  onClick={handleAddSegment}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1A243D] hover:bg-[#243254] border border-white/15 text-xs font-bold text-slate-200"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Line</span>
                </button>
                <button
                  type="button"
                  disabled={!segments.length && !isDubbing && !isListening}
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
                    <div className="absolute right-0 mt-1.5 z-20 w-44 rounded-xl bg-[#0B111A] border border-white/15 shadow-xl p-1 text-xs">
                      <button type="button" onClick={() => handleExportFormat('srt_km')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 text-white">SRT Khmer</button>
                      <button type="button" onClick={() => handleExportFormat('srt_both')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 text-white">SRT Bilingual (2 ភាសា)</button>
                      <button type="button" onClick={() => handleExportFormat('srt_orig')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 text-slate-300">SRT Original</button>
                      <button type="button" onClick={() => handleExportFormat('vtt_km')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 text-white">WebVTT (.vtt)</button>
                      <button type="button" onClick={() => handleExportFormat('txt_km')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 text-white">Plain Text (.txt)</button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* STEP 1 · SPEECH-TO-TEXT (Matches Screenshots 9 & 11) */}
            <div className="rounded-2xl bg-[#131B2E] border border-white/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold tracking-wider text-slate-300 uppercase">
                    STEP 1 · SPEECH-TO-TEXT
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold">
                    Free Local / Browser
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSttSettings((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-400 hover:text-blue-300"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>{showSttSettings ? 'Hide Settings' : 'Settings...'}</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0B111A] border border-white/10 text-[11px] text-slate-300">
                  <Activity className="w-3.5 h-3.5 text-emerald-400" />
                  Cache &amp; Analysis
                  <span className="px-1.5 rounded bg-emerald-600/30 text-emerald-300 font-mono text-[10px]">
                    {segments.length}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-500/35 text-[11px] text-emerald-300 font-bold">
                  <Waves className="w-3.5 h-3.5" />
                  VoxPocket v5
                </span>
              </div>

              {showSttSettings && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {([
                      { id: 'faster_whisper', label: 'Faster-Whisper', sub: 'Browser · Free', icon: <Cpu className="w-3.5 h-3.5" /> },
                      { id: 'sensevoice', label: 'SenseVoice', sub: 'Chinese · Free', icon: <Zap className="w-3.5 h-3.5" /> },
                      { id: 'whisper_web', label: 'Whisper Web', sub: 'Browser · Free', icon: <Globe className="w-3.5 h-3.5" /> },
                      { id: 'web_speech', label: 'Live Mic STT', sub: 'Realtime · Free', icon: <Mic className="w-3.5 h-3.5" /> },
                    ] as const).map((eng) => {
                      const active = sttEngine === eng.id;
                      return (
                        <button
                          key={eng.id}
                          type="button"
                          onClick={() => setSttEngine(eng.id)}
                          className={`text-left rounded-xl p-3 border transition-colors ${
                            active
                              ? 'border-blue-500 bg-blue-600/15 ring-1 ring-blue-500/40'
                              : 'border-white/10 bg-[#0B111A] hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                            {eng.icon}
                            <span className="truncate">{eng.label}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{eng.sub}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3.5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-400">Whisper Model</label>
                        <select
                          value={whisperModel}
                          onChange={(e) => setWhisperModel(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#131B2E] border border-white/15 text-xs text-white"
                        >
                          <option value="whisper-tiny">whisper-tiny (Fastest)</option>
                          <option value="whisper-base">whisper-base (Balanced)</option>
                          <option value="whisper-small">whisper-small (Recommended)</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-400">Audio Language</label>
                        <select
                          value={audioLang}
                          onChange={(e) => setAudioLang(e.target.value)}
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

                    <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2.5 text-[11px] text-slate-300">
                      Mobile Safe Mode សកម្ម៖ កាត់ជាកង់ 16s និងរក្សាទុកអត្ថបទស្វ័យប្រវត្តិរៀងរាល់វគ្គ។
                    </div>

                    <div className="space-y-2 text-[11px]">
                      <div className="space-y-1">
                        <div className="flex justify-between text-slate-400">
                          <span>Model: Cached locally after first run</span>
                          <span className="font-mono text-white">{modelProgress}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#131B2E] overflow-hidden">
                          <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${modelProgress}%` }} />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-slate-400">
                          <span>Transcribe: {statusText}</span>
                          <span className="font-mono text-white">{transcribeProgress}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#131B2E] overflow-hidden">
                          <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${transcribeProgress}%` }} />
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleStartLiveSpeechTranscribe}
                      className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>
                        {isListening ? 'Stop Live Transcribe' : 'Transcribe with Whisper Web'}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Segments Table (Matches Screenshots 3 & 5) */}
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
                              មិនទាន់មានឯកសារ Transcript ទេ — សូម Import វីដេអូ ឬ Import SRT ដើម្បីចាប់ផ្ដើម
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => srtInputRef.current?.click()}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1A243D] hover:bg-[#243254] border border-white/15 text-xs font-bold text-white"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Import SRT / TXT</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleAddSegment}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>+ Add Line</span>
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
                                        ? { ...x, khmer: e.target.value, dubbed: Boolean(e.target.value.trim()) }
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
                      {showLogs ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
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
    </div>
  );
};
