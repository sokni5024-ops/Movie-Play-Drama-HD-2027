import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  Download,
  Film,
  FolderPlus,
  History,
  Layers,
  Plus,
  Settings,
  Trash2,
  Upload,
} from 'lucide-react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import {
  formatHmsClock,
  naturalSortByName,
  triggerBlobDownload,
} from '../../lib/videoStudioPresets';

interface QueuedVideo {
  id: string;
  name: string;
  file: File;
  url: string;
  sizeMb: number;
  durationSec: number;
  width: number;
  height: number;
}

interface ExportRecord {
  id: string;
  filename: string;
  count: number;
  resolution: string;
  durationSec: number;
  mode: string;
  elapsedSec: number;
  createdAt: string;
}

const RES_OPTIONS = [
  { label: 'Match First / Auto (Fastest -c copy)', w: 0, h: 0 },
  { label: '1080 × 1920 (9:16 Vertical Full HD)', w: 1080, h: 1920 },
  { label: '1920 × 1080 (16:9 Full HD)', w: 1920, h: 1080 },
  { label: '720 × 1280 (9:16 HD Fast)', w: 720, h: 1280 },
  { label: '1280 × 720 (16:9 HD Fast)', w: 1280, h: 720 },
  { label: '1080 × 1080 (1:1 Square)', w: 1080, h: 1080 },
];

const FFMPEG_CORE_BASES = [
  'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm',
  'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm',
];

function probeVideoMeta(
  file: File
): Promise<{ url: string; durationSec: number; width: number; height: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.src = url;
    const done = () => {
      resolve({
        url,
        durationSec: Number.isFinite(v.duration) ? v.duration : 0,
        width: v.videoWidth || 0,
        height: v.videoHeight || 0,
      });
    };
    v.onloadedmetadata = done;
    v.onerror = done;
    window.setTimeout(done, 4000);
  });
}

function fileExt(name: string): string {
  const m = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : 'mp4';
}

export const StudioMergerView: React.FC = () => {
  const [subTab, setSubTab] = useState<'queue' | 'history' | 'settings'>('queue');
  const [queue, setQueue] = useState<QueuedVideo[]>([]);
  const [history, setHistory] = useState<ExportRecord[]>([]);
  const [outputName, setOutputName] = useState('merged_output.mp4');
  const [resIdx, setResIdx] = useState(0);
  const [fps, setFps] = useState(30);
  const [preset, setPreset] = useState('ultrafast');
  const [crf, setCrf] = useState(23);

  const [isExporting, setIsExporting] = useState(false);
  const [engineState, setEngineState] = useState<'Idle' | 'Loading' | 'Merging' | 'Encoding'>('Idle');
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState('Waiting to start');
  const [logs, setLogs] = useState<string[]>([
    'FFmpeg WASM Merger ready. Same-format episodes merge in seconds (-c copy).',
  ]);
  const [showLogs, setShowLogs] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const ffmpegRef = useRef<FFmpeg | null>(null);

  const addLog = (msg: string) => {
    const stamp = new Date().toLocaleTimeString([], { hour12: false });
    setLogs((prev) => [`[${stamp}] ${msg}`, ...prev].slice(0, 80));
  };

  const selectedRes = RES_OPTIONS[resIdx] || RES_OPTIONS[0];

  const totalDuration = useMemo(
    () => queue.reduce((acc, q) => acc + (q.durationSec || 0), 0),
    [queue]
  );

  const loadFfmpeg = async (): Promise<FFmpeg> => {
    if (ffmpegRef.current && ffmpegRef.current.loaded) {
      return ffmpegRef.current;
    }
    setEngineState('Loading');
    setStatusLabel('Loading FFmpeg WASM engine (first run only)...');

    const ff = new FFmpeg();
    ff.on('progress', ({ progress: p }) => {
      if (Number.isFinite(p) && p >= 0) {
        setProgress(Math.min(99, Math.max(5, Math.round(p * 100))));
      }
    });
    ff.on('log', ({ message }) => {
      if (message && (message.includes('frame=') || message.includes('time=') || message.includes('Error') || message.includes('Output'))) {
        addLog(message.slice(0, 140));
      }
    });

    let lastErr: unknown = null;
    for (const base of FFMPEG_CORE_BASES) {
      try {
        addLog(`Fetching FFmpeg core from ${base.includes('unpkg') ? 'unpkg' : 'jsDelivr'}...`);
        const coreURL = await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript');
        const wasmURL = await toBlobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm');
        await ff.load({ coreURL, wasmURL });
        ffmpegRef.current = ff;
        addLog('FFmpeg WASM ready!');
        return ff;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Could not load FFmpeg WASM core.');
  };

  const handleAddFiles = async (fileList: FileList | null) => {
    if (!fileList || !fileList.length) return;
    const valid = Array.from(fileList).filter(
      (f) => f.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v)$/i.test(f.name)
    );
    if (!valid.length) {
      addLog('No supported video files detected.');
      return;
    }
    const items: QueuedVideo[] = [];
    for (const f of valid) {
      const meta = await probeVideoMeta(f);
      items.push({
        id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: f.name,
        file: f,
        url: meta.url,
        sizeMb: Number((f.size / (1024 * 1024)).toFixed(1)),
        durationSec: meta.durationSec,
        width: meta.width,
        height: meta.height,
      });
    }
    setQueue((prev) => naturalSortByName([...prev, ...items]));
    addLog(`Added ${items.length} video(s) and auto-sorted naturally.`);
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    setQueue((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const removeItem = (id: string) => {
    setQueue((prev) => {
      const hit = prev.find((q) => q.id === id);
      if (hit) URL.revokeObjectURL(hit.url);
      return prev.filter((q) => q.id !== id);
    });
  };

  const runCanvasFallbackMerge = async (targetW: number, targetH: number): Promise<Blob> => {
    setEngineState('Encoding');
    setStatusLabel('Fallback: Canvas real-time merge...');
    addLog('Using browser Canvas+MediaRecorder fallback.');

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const audioCtx = new AudioCtx();
    const dest = audioCtx.createMediaStreamDestination();
    const canvasStream = canvas.captureStream(fps);
    const combined = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...dest.stream.getAudioTracks(),
    ]);

    const preferredTypes = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const mimeType =
      preferredTypes.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) || '';
    const bitrate = Math.round((32 - crf) * 350_000);
    const recorder = new MediaRecorder(
      combined,
      mimeType ? { mimeType, videoBitsPerSecond: bitrate } : { videoBitsPerSecond: bitrate }
    );
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    const stopped = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
    });
    recorder.start(500);

    let elapsedBase = 0;
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      setStatusLabel(`Fallback encoding ${i + 1}/${queue.length}: ${item.name}`);
      const vid = document.createElement('video');
      vid.src = item.url;
      vid.playsInline = true;
      vid.crossOrigin = 'anonymous';
      const srcNode = audioCtx.createMediaElementSource(vid);
      srcNode.connect(dest);

      await new Promise<void>((resolve) => {
        vid.oncanplay = () => resolve();
        vid.onerror = () => resolve();
        vid.load();
      });
      if (audioCtx.state === 'suspended') await audioCtx.resume().catch(() => {});
      await vid.play().catch(() => {});

      await new Promise<void>((resolve) => {
        let rafId = 0;
        const draw = () => {
          if (vid.ended || vid.paused) {
            cancelAnimationFrame(rafId);
            resolve();
            return;
          }
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          if (vid.videoWidth && vid.videoHeight) {
            const scale = Math.min(canvas.width / vid.videoWidth, canvas.height / vid.videoHeight);
            const dw = vid.videoWidth * scale;
            const dh = vid.videoHeight * scale;
            ctx.drawImage(vid, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
          }
          if (totalDuration > 0) {
            setProgress(Math.min(98, Math.round(((elapsedBase + vid.currentTime) / totalDuration) * 100)));
          }
          rafId = requestAnimationFrame(draw);
        };
        vid.onended = () => {
          cancelAnimationFrame(rafId);
          resolve();
        };
        rafId = requestAnimationFrame(draw);
      });
      srcNode.disconnect();
      elapsedBase += item.durationSec || 0;
    }

    recorder.stop();
    const blob = await stopped;
    await audioCtx.close().catch(() => {});
    return blob;
  };

  const handleMergeExport = async () => {
    if (!queue.length || isExporting) return;
    setIsExporting(true);
    setProgress(3);
    const startedAt = performance.now();
    const baseName = (outputName.trim() || 'merged_output').replace(/\.(mp4|webm|mkv|mov)$/i, '');
    const firstW = queue[0].width || 720;
    const firstH = queue[0].height || 1280;
    const targetW = selectedRes.w || firstW;
    const targetH = selectedRes.h || firstH;

    const allSameDims = queue.every(
      (q) => !q.width || !firstW || (q.width === firstW && q.height === firstH)
    );
    const allMp4Compat = queue.every((q) => ['mp4', 'm4v', 'mov'].includes(fileExt(q.name)));
    const wantStreamCopy = selectedRes.w === 0 && allSameDims && allMp4Compat;

    let finalBlob: Blob | null = null;
    let finalExt = 'mp4';
    let modeUsed = 'FFmpeg -c copy';
    const writtenFiles: string[] = [];

    try {
      const ff = await loadFfmpeg();
      setEngineState('Merging');
      setStatusLabel(`Loading ${queue.length} episode(s) into FFmpeg...`);
      setProgress(12);

      const listLines: string[] = [];
      for (let i = 0; i < queue.length; i++) {
        const ext = fileExt(queue[i].name);
        const virtualName = `in_${String(i).padStart(3, '0')}.${ext}`;
        await ff.writeFile(virtualName, await fetchFile(queue[i].file));
        writtenFiles.push(virtualName);
        listLines.push(`file '${virtualName}'`);
        setProgress(12 + Math.round(((i + 1) / queue.length) * 20));
      }
      await ff.writeFile('list.txt', new TextEncoder().encode(listLines.join('\n')));
      writtenFiles.push('list.txt');

      let copySucceeded = false;
      if (wantStreamCopy) {
        setStatusLabel('Fast merging with FFmpeg stream copy (-c copy)...');
        addLog('Trying instant stream copy (-f concat -safe 0 -c copy -movflags +faststart)...');
        try {
          const code = await ff.exec([
            '-f',
            'concat',
            '-safe',
            '0',
            '-i',
            'list.txt',
            '-c',
            'copy',
            '-movflags',
            '+faststart',
            'out.mp4',
          ]);
          if (code === 0) {
            copySucceeded = true;
            modeUsed = 'FFmpeg -c copy (Instant)';
          } else {
            addLog(`Stream copy returned code ${code}, falling back to fast encode...`);
          }
        } catch {
          addLog('Stream copy failed on mismatched codecs, falling back to fast encode...');
        }
      }

      if (!copySucceeded) {
        setEngineState('Encoding');
        setStatusLabel(`Fast encoding (${targetW}×${targetH}, ${preset})...`);
        addLog(`Re-encoding ${queue.length} clip(s) -> ${targetW}×${targetH} @ ${fps}fps (${preset}, CRF ${crf}).`);
        modeUsed = `FFmpeg libx264 (${preset})`;

        const inputArgs: string[] = [];
        for (let i = 0; i < queue.length; i++) {
          const ext = fileExt(queue[i].name);
          inputArgs.push('-i', `in_${String(i).padStart(3, '0')}.${ext}`);
        }
        const vfParts = queue
          .map(
            (_, i) =>
              `[${i}:v]scale=${targetW}:${targetH}:force_original_aspect_ratio=decrease,pad=${targetW}:${targetH}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${fps}[v${i}]`
          )
          .join(';');
        const concatPairs = queue.map((_, i) => `[v${i}][${i}:a?]`).join('');
        const filterComplex = `${vfParts};${concatPairs}concat=n=${queue.length}:v=1:a=1[outv][outa]`;

        const code = await ff.exec([
          ...inputArgs,
          '-filter_complex',
          filterComplex,
          '-map',
          '[outv]',
          '-map',
          '[outa]',
          '-c:v',
          'libx264',
          '-preset',
          preset,
          '-crf',
          String(crf),
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-ar',
          '44100',
          '-ac',
          '2',
          '-movflags',
          '+faststart',
          'out.mp4',
        ]);

        if (code !== 0) {
          throw new Error(`FFmpeg encoding exited with code ${code}.`);
        }
      }

      const rawOut = await ff.readFile('out.mp4');
      writtenFiles.push('out.mp4');
      const uint8 =
        typeof rawOut === 'string'
          ? new TextEncoder().encode(rawOut)
          : new Uint8Array(rawOut);
      finalBlob = new Blob([uint8], { type: 'video/mp4' });
      finalExt = 'mp4';

      for (const name of writtenFiles) {
        await ff.deleteFile(name).catch(() => {});
      }
    } catch (ffErr) {
      addLog(
        `FFmpeg WASM unavailable (${ffErr instanceof Error ? ffErr.message : 'error'}), using Canvas fallback...`
      );
      finalBlob = await runCanvasFallbackMerge(targetW, targetH);
      finalExt = finalBlob.type.includes('mp4') ? 'mp4' : 'webm';
      modeUsed = 'Canvas Fallback';
    }

    try {
      if (!finalBlob) throw new Error('No output produced.');
      const finalName = `${baseName}.${finalExt}`;
      triggerBlobDownload(finalBlob, finalName);
      const elapsedSec = Number(((performance.now() - startedAt) / 1000).toFixed(1));

      setHistory((prev) => [
        {
          id: `exp_${Date.now()}`,
          filename: finalName,
          count: queue.length,
          resolution: `${targetW} × ${targetH}`,
          durationSec: totalDuration,
          mode: modeUsed,
          elapsedSec,
          createdAt: new Date().toLocaleTimeString([], { hour12: false }),
        },
        ...prev,
      ]);
      setProgress(100);
      setStatusLabel(`Completed in ${elapsedSec}s: ${finalName} (${modeUsed})`);
      addLog(
        `Export finished in ${elapsedSec}s (${(finalBlob.size / (1024 * 1024)).toFixed(1)} MB) -> ${finalName} [${modeUsed}]`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed.';
      setStatusLabel(`Error: ${msg}`);
      addLog(`Error: ${msg}`);
    } finally {
      setEngineState('Idle');
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubTab('queue')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
            subTab === 'queue'
              ? 'bg-blue-600 text-white'
              : 'bg-[#131B2E] text-slate-300 border border-white/10 hover:bg-[#1A243D]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Video Queue</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('history')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
            subTab === 'history'
              ? 'bg-blue-600 text-white'
              : 'bg-[#131B2E] text-slate-300 border border-white/10 hover:bg-[#1A243D]'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Export History</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('settings')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
            subTab === 'settings'
              ? 'bg-blue-600 text-white'
              : 'bg-[#131B2E] text-slate-300 border border-white/10 hover:bg-[#1A243D]'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Merger Settings</span>
        </button>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#131B2E] border border-white/10 text-[11px] font-mono text-slate-300">
          <Cpu
            className={`w-3.5 h-3.5 ${
              engineState !== 'Idle' ? 'text-amber-400 animate-spin' : 'text-emerald-400'
            }`}
          />
          FFmpeg: {engineState}
        </span>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#131B2E] border border-white/10 p-4 space-y-1">
          <div className="text-[11px] text-slate-400">Total Videos</div>
          <div className="text-2xl font-bold font-mono text-white">{queue.length}</div>
        </div>
        <div className="rounded-2xl bg-[#131B2E] border border-white/10 p-4 space-y-1">
          <div className="text-[11px] text-slate-400">Total Duration</div>
          <div className="text-xl font-bold font-mono text-white">{formatHmsClock(totalDuration)}</div>
        </div>
        <div className="rounded-2xl bg-[#131B2E] border border-white/10 p-4 space-y-1">
          <div className="text-[11px] text-slate-400">Output Resolution</div>
          <div className="text-lg font-bold font-mono text-white">
            {selectedRes.w ? `${selectedRes.w} × ${selectedRes.h}` : 'Auto (-c copy)'}
          </div>
        </div>
        <div className="rounded-2xl bg-[#131B2E] border border-white/10 p-4 space-y-1">
          <div className="text-[11px] text-slate-400">Export Status</div>
          <div className="inline-flex items-center gap-1.5 text-lg font-bold text-slate-100">
            <Clock className="w-4 h-4 text-blue-400" />
            <span>{isExporting ? `${progress}%` : 'Ready'}</span>
          </div>
        </div>
      </div>

      {subTab === 'history' ? (
        <div className="rounded-2xl bg-[#131B2E] border border-white/10 p-5 space-y-3">
          <h4 className="text-sm font-bold text-white">Export History</h4>
          {!history.length ? (
            <p className="text-xs text-slate-400">មិនទាន់មានឯកសារ Merge ដែលបាន Export នៅឡើយទេ។</p>
          ) : (
            <div className="space-y-2">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0B111A] border border-white/10 p-3 text-xs"
                >
                  <div>
                    <div className="font-mono font-bold text-white">{h.filename}</div>
                    <div className="text-[11px] text-slate-400">
                      {h.count} videos · {h.resolution} · {formatHmsClock(h.durationSec)} ·{' '}
                      <span className="text-emerald-300">{h.mode}</span> ({h.elapsedSec}s)
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-400">{h.createdAt}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Add Controls + Drop Zone */}
          {subTab === 'queue' && (
            <div className="rounded-2xl bg-[#131B2E] border border-white/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Video</span>
                </button>
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1A243D] hover:bg-[#233052] border border-white/10 text-slate-200 text-xs font-bold"
                >
                  <FolderPlus className="w-4 h-4" />
                  <span>Add Folder</span>
                </button>
                <button
                  type="button"
                  disabled={!queue.length}
                  onClick={() => {
                    setQueue((prev) => naturalSortByName(prev));
                    addLog('Sorted queue naturally (EP01, EP02, EP10).');
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1A243D] hover:bg-[#233052] border border-white/10 text-slate-200 text-xs font-bold disabled:opacity-40"
                >
                  <ArrowUpDown className="w-4 h-4" />
                  <span>Sort by Name</span>
                </button>
                <button
                  type="button"
                  disabled={!queue.length && !history.length && logs.length === 0}
                  onClick={() => {
                    queue.forEach((item) => URL.revokeObjectURL(item.url));
                    setQueue([]);
                    setHistory([]);
                    setProgress(0);
                    setStatusLabel('Waiting to start');
                    setLogs([]);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                    if (folderInputRef.current) folderInputRef.current.value = '';
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900/80 border border-rose-500/35 text-rose-200 text-xs font-bold disabled:opacity-40"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Clear All</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/*,.mkv"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleAddFiles(e.target.files)}
                />
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  webkitdirectory=""
                  className="hidden"
                  onChange={(e) => void handleAddFiles(e.target.files)}
                />
              </div>

              <div className="hidden sm:grid grid-cols-12 gap-2 px-3 pt-2 text-[11px] font-semibold text-slate-400 border-b border-white/10 pb-2">
                <div className="col-span-6">File</div>
                <div className="col-span-2">Resolution</div>
                <div className="col-span-2">Duration</div>
                <div className="col-span-2 text-right">Actions</div>
              </div>

              {!queue.length ? (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    void handleAddFiles(e.dataTransfer.files);
                  }}
                  className="rounded-2xl border-2 border-dashed border-white/15 bg-[#0B111A] p-8 text-center space-y-3"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#1A243D] text-slate-300 flex items-center justify-center mx-auto">
                    <Film className="w-6 h-6" />
                  </div>
                  <div className="text-sm font-bold text-white">Drop videos or folders here</div>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Fast FFmpeg WASM engine: same-format MP4 episodes concatenate instantly via stream copy (-c copy) in seconds!
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Add Videos</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {queue.map((item, idx) => (
                    <div
                      key={item.id}
                      className="grid grid-cols-12 items-center gap-2 rounded-xl bg-[#0B111A] border border-white/10 p-2.5 text-xs"
                    >
                      <div className="col-span-12 sm:col-span-6 flex items-center gap-2 min-w-0">
                        <span className="px-2 py-0.5 rounded bg-blue-600/20 text-blue-300 font-mono text-[10px] font-bold shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-white font-medium truncate">{item.name}</span>
                        <span className="text-[10px] text-slate-500 shrink-0">{item.sizeMb}MB</span>
                      </div>
                      <div className="col-span-4 sm:col-span-2 font-mono text-[11px] text-slate-300">
                        {item.width ? `${item.width}×${item.height}` : '—'}
                      </div>
                      <div className="col-span-4 sm:col-span-2 font-mono text-[11px] text-slate-300">
                        {formatHmsClock(item.durationSec)}
                      </div>
                      <div className="col-span-4 sm:col-span-2 flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          className="p-1 rounded bg-white/5 hover:bg-white/10 text-slate-300"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          className="p-1 rounded bg-white/5 hover:bg-white/10 text-slate-300"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="p-1 rounded bg-white/5 hover:bg-rose-500/20 text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Export Settings */}
          <div className="rounded-2xl bg-[#131B2E] border border-white/10 p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <h4 className="text-sm font-bold text-white">Export Settings</h4>
              <span className="text-xs font-mono text-emerald-400">FFmpeg WASM · H.264 / AAC</span>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 font-semibold">Output filename</label>
              <input
                type="text"
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B111A] border border-white/15 text-xs font-mono text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 font-semibold">Resolution</label>
              <select
                value={resIdx}
                onChange={(e) => setResIdx(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B111A] border border-white/15 text-xs font-mono text-white"
              >
                {RES_OPTIONS.map((r, i) => (
                  <option key={r.label} value={i}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-slate-300 font-semibold">FPS</label>
                <select
                  value={fps}
                  onChange={(e) => setFps(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0B111A] border border-white/15 text-xs font-mono text-white"
                >
                  <option value={24}>24 fps</option>
                  <option value={30}>30 fps</option>
                  <option value={60}>60 fps</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-300 font-semibold">Preset</label>
                <select
                  value={preset}
                  onChange={(e) => setPreset(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0B111A] border border-white/15 text-xs font-mono text-white"
                >
                  <option value="ultrafast">ultrafast</option>
                  <option value="veryfast">veryfast</option>
                  <option value="fast">fast</option>
                  <option value="medium">medium</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-semibold">Video Quality (CRF)</span>
                <span className="font-mono font-bold text-white">{crf}</span>
              </div>
              <input
                type="range"
                min={18}
                max={28}
                value={crf}
                onChange={(e) => setCrf(Number(e.target.value))}
                className="w-full accent-blue-500"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>18 (Higher quality)</span>
                <span>28 (Smaller file)</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3">
                <div className="text-[10px] text-slate-400">Video Codec</div>
                <div className="text-xs font-mono font-bold text-white mt-0.5">H.264 / libx264</div>
              </div>
              <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3">
                <div className="text-[10px] text-slate-400">Audio Codec</div>
                <div className="text-xs font-mono font-bold text-white mt-0.5">AAC · 44.1kHz · 2ch</div>
              </div>
            </div>

            <button
              type="button"
              disabled={!queue.length || isExporting}
              onClick={() => void handleMergeExport()}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-blue-900/40 disabled:text-slate-400 text-white text-sm font-bold transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>{isExporting ? `Merging... ${progress}%` : 'Export MP4'}</span>
            </button>
          </div>
        </>
      )}

      {/* Progress & Logs */}
      <div className="rounded-2xl bg-[#131B2E] border border-white/10 p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-white truncate">{statusLabel}</span>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-base font-mono font-bold text-white">{progress}%</span>
            <button
              type="button"
              onClick={() => setShowLogs((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B111A] border border-white/10 text-[11px] font-mono text-slate-300"
            >
              Logs ({logs.length})
              {showLogs ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>
        </div>
        <div className="w-full h-2 rounded-full bg-[#0B111A] overflow-hidden">
          <div
            className="h-full bg-blue-500 rounded-full transition-all"
            style={{ width: `${Math.max(2, progress)}%` }}
          />
        </div>
        {showLogs && (
          <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3 max-h-36 overflow-y-auto font-mono text-[10px] text-slate-300 space-y-1">
            {logs.map((l, idx) => (
              <div key={idx}>{l}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
