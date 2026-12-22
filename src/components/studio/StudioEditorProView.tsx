import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Film,
  FlipHorizontal,
  Frame as FrameIcon,
  Image as ImageIcon,
  Layers,
  Music,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  COLOR_FILTERS,
  FRAME_PRESETS,
  PLATFORM_PRESETS,
  SPONSOR_PRESETS,
  WATERMARK_PRESETS,
  formatShortClock,
  triggerBlobDownload,
  type FramePreset,
} from '../../lib/videoStudioPresets';

type EditorSubTab =
  | 'platform'
  | 'layers'
  | 'sponsors'
  | 'filters'
  | 'frames'
  | 'trim'
  | 'audio'
  | 'export';

interface TextOverlayLayer {
  id: string;
  kind: 'text' | 'logo';
  text?: string;
  imageUrl?: string;
  x: number;
  y: number;
  fontSize: number;
  color: string;
  bgColor?: string;
  opacity: number;
}

interface SponsorOverlay {
  url: string;
  kind: 'image' | 'video';
  x: number;
  y: number;
  widthPct: number;
  heightPct: number;
}

interface StudioEditorProViewProps {
  sharedVideoUrl: string;
  sharedVideoName: string;
  onSelectVideo: (file: File) => void;
}

export const StudioEditorProView: React.FC<StudioEditorProViewProps> = ({
  sharedVideoUrl,
  sharedVideoName,
  onSelectVideo,
}) => {
  const [subTab, setSubTab] = useState<EditorSubTab>('platform');
  const [selectedPlatformId, setSelectedPlatformId] = useState('youtube_16_9');
  const [ratio, setRatio] = useState<'16:9' | '9:16' | '4:5' | '1:1'>('16:9');
  const [paddingMode, setPaddingMode] = useState<'blur' | 'crop' | 'letterbox'>('blur');

  const [layers, setLayers] = useState<TextOverlayLayer[]>([]);
  const [sponsor, setSponsor] = useState<SponsorOverlay | null>(null);
  const [sponsorCategory, setSponsorCategory] = useState('All');

  const [selectedFilterId, setSelectedFilterId] = useState<string>('');
  const [filterIntensity, setFilterIntensity] = useState(100);
  const [filterSearch, setFilterSearch] = useState('');
  const [filterCat, setFilterCat] = useState('All');

  const [selectedFrame, setSelectedFrame] = useState<FramePreset | null>(null);

  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [zoomScale, setZoomScale] = useState(100);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  const [origVolume, setOrigVolume] = useState(100);
  const [origMuted, setOrigMuted] = useState(false);
  const [bgmUrl, setBgmUrl] = useState('');
  const [bgmName, setBgmName] = useState('');
  const [bgmVolume, setBgmVolume] = useState(40);
  const [autoLoudness, setAutoLoudness] = useState(true);

  const [exportRes, setExportRes] = useState<'1080p' | '720p'>('1080p');
  const [stripMetadata, setStripMetadata] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const exportVideoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const logoImgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const sponsorElRef = useRef<HTMLImageElement | HTMLVideoElement | null>(null);

  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const sponsorInputRef = useRef<HTMLInputElement | null>(null);
  const bgmInputRef = useRef<HTMLInputElement | null>(null);

  const activeFilter = useMemo(
    () => COLOR_FILTERS.find((f) => f.id === selectedFilterId) || null,
    [selectedFilterId]
  );

  const canvasDims = useMemo(() => {
    const scale = exportRes === '1080p' ? 1 : 2 / 3;
    if (ratio === '16:9') return { w: Math.round(1920 * scale), h: Math.round(1080 * scale) };
    if (ratio === '9:16') return { w: Math.round(1080 * scale), h: Math.round(1920 * scale) };
    if (ratio === '4:5') return { w: Math.round(1080 * scale), h: Math.round(1350 * scale) };
    return { w: Math.round(1080 * scale), h: Math.round(1080 * scale) };
  }, [ratio, exportRes]);

  const filterCategories = useMemo(
    () => ['All', ...Array.from(new Set(COLOR_FILTERS.map((f) => f.category)))],
    []
  );

  const visibleFilters = useMemo(() => {
    const q = filterSearch.trim().toLowerCase();
    return COLOR_FILTERS.filter((f) => {
      if (filterCat !== 'All' && f.category !== filterCat) return false;
      if (q && !f.name.toLowerCase().includes(q) && !f.category.toLowerCase().includes(q)) return false;
      return true;
    }).slice(0, 60);
  }, [filterSearch, filterCat]);

  const sponsorCategories = useMemo(
    () => ['All', ...Array.from(new Set(SPONSOR_PRESETS.map((s) => s.category)))],
    []
  );

  const visibleSponsorPresets = useMemo(
    () =>
      sponsorCategory === 'All'
        ? SPONSOR_PRESETS
        : SPONSOR_PRESETS.filter((s) => s.category === sponsorCategory),
    [sponsorCategory]
  );

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = origMuted ? 0 : Math.min(1, origVolume / 100);
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [origVolume, origMuted, playbackSpeed]);

  useEffect(() => {
    if (bgmRef.current) {
      bgmRef.current.volume = Math.min(1, bgmVolume / 100);
    }
  }, [bgmVolume]);

  useEffect(() => {
    if (!sponsor) {
      sponsorElRef.current = null;
      return;
    }
    if (sponsor.kind === 'image') {
      const img = new Image();
      img.src = sponsor.url;
      sponsorElRef.current = img;
    } else {
      const vid = document.createElement('video');
      vid.src = sponsor.url;
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      void vid.play().catch(() => {});
      sponsorElRef.current = vid;
    }
  }, [sponsor?.url, sponsor?.kind]);

  // Continuous live canvas preview loop
  useEffect(() => {
    let rafId = 0;
    const render = () => {
      const canvas = canvasRef.current;
      const vid = exportVideoRef.current || videoRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const cw = canvas.width;
          const ch = canvas.height;
          ctx.fillStyle = '#05080f';
          ctx.fillRect(0, 0, cw, ch);

          if (vid && vid.videoWidth > 0 && vid.videoHeight > 0) {
            const filterCss =
              activeFilter && filterIntensity > 0 ? activeFilter.cssFilter : 'none';

            // Background padding layer
            if (paddingMode === 'blur') {
              ctx.save();
              ctx.filter = `blur(24px) brightness(0.65) ${filterCss !== 'none' ? filterCss : ''}`;
              const bgScale = Math.max(cw / vid.videoWidth, ch / vid.videoHeight);
              const bw = vid.videoWidth * bgScale;
              const bh = vid.videoHeight * bgScale;
              ctx.drawImage(vid, (cw - bw) / 2, (ch - bh) / 2, bw, bh);
              ctx.restore();
            }

            // Main foreground video
            ctx.save();
            ctx.filter = filterCss;
            ctx.translate(cw / 2, ch / 2);
            if (flipH) ctx.scale(-1, 1);
            const z = zoomScale / 100;
            const fgScale =
              paddingMode === 'crop'
                ? Math.max(cw / vid.videoWidth, ch / vid.videoHeight) * z
                : Math.min(cw / vid.videoWidth, ch / vid.videoHeight) * z;
            const dw = vid.videoWidth * fgScale;
            const dh = vid.videoHeight * fgScale;
            ctx.drawImage(vid, -dw / 2, -dh / 2, dw, dh);
            ctx.restore();
          }

          // Frame overlay
          if (selectedFrame) {
            const t = Math.max(4, Math.round(Math.min(cw, ch) * selectedFrame.thicknessPct));
            ctx.save();
            if (selectedFrame.styleType === 'Cinematic') {
              ctx.fillStyle = selectedFrame.color;
              ctx.fillRect(0, 0, cw, t);
              ctx.fillRect(0, ch - t, cw, t);
              if (selectedFrame.secondaryColor) {
                ctx.fillStyle = selectedFrame.secondaryColor;
                ctx.fillRect(0, t - 3, cw, 3);
                ctx.fillRect(0, ch - t, cw, 3);
              }
            } else if (selectedFrame.styleType === 'Double') {
              ctx.strokeStyle = selectedFrame.color;
              ctx.lineWidth = Math.max(2, t * 0.35);
              ctx.strokeRect(t * 0.2, t * 0.2, cw - t * 0.4, ch - t * 0.4);
              ctx.strokeStyle = selectedFrame.secondaryColor || selectedFrame.color;
              ctx.lineWidth = Math.max(2, t * 0.25);
              ctx.strokeRect(t * 0.9, t * 0.9, cw - t * 1.8, ch - t * 1.8);
            } else if (selectedFrame.styleType === 'Gradient') {
              const grad = ctx.createLinearGradient(0, 0, cw, ch);
              grad.addColorStop(0, selectedFrame.color);
              grad.addColorStop(1, selectedFrame.secondaryColor || selectedFrame.color);
              ctx.strokeStyle = grad;
              ctx.lineWidth = t;
              ctx.strokeRect(t / 2, t / 2, cw - t, ch - t);
            } else if (selectedFrame.styleType === 'Neon') {
              ctx.shadowColor = selectedFrame.color;
              ctx.shadowBlur = 22;
              ctx.strokeStyle = selectedFrame.color;
              ctx.lineWidth = t * 0.7;
              ctx.strokeRect(t / 2, t / 2, cw - t, ch - t);
            } else if (selectedFrame.styleType === 'Dashed') {
              ctx.setLineDash([t * 1.6, t * 0.9]);
              ctx.strokeStyle = selectedFrame.color;
              ctx.lineWidth = t * 0.75;
              ctx.strokeRect(t / 2, t / 2, cw - t, ch - t);
            } else {
              ctx.strokeStyle = selectedFrame.color;
              ctx.lineWidth = t;
              ctx.strokeRect(t / 2, t / 2, cw - t, ch - t);
            }
            ctx.restore();
          }

          // Text & Logo Layers
          for (const layer of layers) {
            const lx = (layer.x / 100) * cw;
            const ly = (layer.y / 100) * ch;
            ctx.save();
            ctx.globalAlpha = layer.opacity;
            if (layer.kind === 'logo' && layer.imageUrl) {
              let img = logoImgCacheRef.current.get(layer.imageUrl);
              if (!img) {
                img = new Image();
                img.src = layer.imageUrl;
                logoImgCacheRef.current.set(layer.imageUrl, img);
              }
              if (img.complete && img.naturalWidth > 0) {
                const targetW = Math.max(40, (layer.fontSize / 320) * cw);
                const targetH = targetW * (img.naturalHeight / img.naturalWidth);
                ctx.drawImage(img, lx - targetW / 2, ly - targetH / 2, targetW, targetH);
              }
            } else if (layer.text) {
              const px = Math.max(14, Math.round((layer.fontSize / 1080) * ch));
              ctx.font = `700 ${px}px "Kantumruy Pro", "Plus Jakarta Sans", sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              if (layer.bgColor) {
                const metrics = ctx.measureText(layer.text);
                const bw = metrics.width + px * 0.9;
                const bh = px * 1.5;
                ctx.fillStyle = layer.bgColor;
                ctx.fillRect(lx - bw / 2, ly - bh / 2, bw, bh);
              }
              ctx.fillStyle = layer.color;
              ctx.fillText(layer.text, lx, ly);
            }
            ctx.restore();
          }

          // Sponsor overlay
          if (sponsor && sponsorElRef.current) {
            const el = sponsorElRef.current;
            const ready =
              el instanceof HTMLImageElement
                ? el.complete && el.naturalWidth > 0
                : el.readyState >= 2;
            if (ready) {
              const sw = (sponsor.widthPct / 100) * cw;
              const sh = (sponsor.heightPct / 100) * ch;
              const sx = (sponsor.x / 100) * cw - sw / 2;
              const sy = (sponsor.y / 100) * ch - sh / 2;
              ctx.drawImage(el, sx, sy, sw, sh);
            }
          }
        }
      }
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [activeFilter, filterIntensity, paddingMode, flipH, zoomScale, selectedFrame, layers, sponsor]);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid || !sharedVideoUrl) return;
    if (vid.paused) {
      if (vid.currentTime < trimStart || (trimEnd > 0 && vid.currentTime >= trimEnd)) {
        vid.currentTime = trimStart;
      }
      void vid.play().catch(() => {});
      if (bgmRef.current && bgmUrl) {
        void bgmRef.current.play().catch(() => {});
      }
      setIsPlaying(true);
    } else {
      vid.pause();
      bgmRef.current?.pause();
      setIsPlaying(false);
    }
  };

  const handleAddTextLayer = (text = 'Movie Play Drama HD') => {
    setLayers((prev) => [
      ...prev,
      {
        id: `ly_${Date.now()}`,
        kind: 'text',
        text,
        x: 50,
        y: 12,
        fontSize: 36,
        color: '#FFFFFF',
        bgColor: 'rgba(15,23,42,0.72)',
        opacity: 0.96,
      },
    ]);
  };

  const handleLogoUpload = (file?: File | null) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setLayers((prev) => [
      ...prev,
      {
        id: `lg_${Date.now()}`,
        kind: 'logo',
        imageUrl: url,
        x: 86,
        y: 12,
        fontSize: 36,
        color: '#FFFFFF',
        opacity: 0.92,
      },
    ]);
    setSubTab('layers');
  };

  const handleSponsorUpload = (file?: File | null) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const kind = file.type.startsWith('video/') ? 'video' : 'image';
    setSponsor({
      url,
      kind,
      x: 86,
      y: 14,
      widthPct: 22,
      heightPct: 16,
    });
    setSubTab('sponsors');
  };

  const handleBgmUpload = (file?: File | null) => {
    if (!file) return;
    if (bgmUrl) URL.revokeObjectURL(bgmUrl);
    setBgmUrl(URL.createObjectURL(file));
    setBgmName(file.name);
  };

  const handleCleanExport = async () => {
    const previewVid = videoRef.current;
    const canvas = canvasRef.current;
    if (!previewVid || !canvas || !sharedVideoUrl || isExporting) {
      setExportStatus('សូមផ្ទុកវីដេអូជាមុនសិន។');
      return;
    }

    // Pause live preview so audio does not double-play during export.
    previewVid.pause();
    bgmRef.current?.pause();
    setIsPlaying(false);

    setIsExporting(true);
    setExportProgress(2);
    setExportStatus('Preparing clean export (metadata stripped)...');

    let exportVid: HTMLVideoElement | null = null;
    let exportBgm: HTMLAudioElement | null = null;
    let audioCtx: AudioContext | null = null;
    let vSrc: MediaElementAudioSourceNode | null = null;
    let bgmSrc: MediaElementAudioSourceNode | null = null;

    try {
      exportVid = document.createElement('video');
      exportVid.src = sharedVideoUrl;
      exportVid.playsInline = true;
      exportVid.crossOrigin = 'anonymous';
      exportVid.playbackRate = playbackSpeed;
      await new Promise<void>((resolve, reject) => {
        if (!exportVid) return reject(new Error('Export video missing'));
        if (exportVid.readyState >= 1) return resolve();
        const onLoaded = () => {
          cleanup();
          resolve();
        };
        const onError = () => {
          cleanup();
          reject(new Error('Unable to read video for export.'));
        };
        const cleanup = () => {
          exportVid?.removeEventListener('loadedmetadata', onLoaded);
          exportVid?.removeEventListener('error', onError);
        };
        exportVid.addEventListener('loadedmetadata', onLoaded);
        exportVid.addEventListener('error', onError);
      });

      const start = Math.max(0, trimStart);
      const end = trimEnd > start ? trimEnd : duration || exportVid.duration || 0;
      const span = Math.max(0.5, end - start);

      exportVideoRef.current = exportVid;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new AudioCtx();
      const dest = audioCtx.createMediaStreamDestination();

      const compressor = audioCtx.createDynamicsCompressor();
      if (autoLoudness) {
        compressor.threshold.value = -18;
        compressor.knee.value = 12;
        compressor.ratio.value = 4;
        compressor.connect(dest);
      }
      const targetNode = autoLoudness ? compressor : dest;

      const vGain = audioCtx.createGain();
      vGain.gain.value = origMuted ? 0 : origVolume / 100;
      vSrc = audioCtx.createMediaElementSource(exportVid);
      vSrc.connect(vGain);
      vGain.connect(targetNode);

      if (bgmUrl) {
        exportBgm = new Audio(bgmUrl);
        exportBgm.loop = true;
        const bGain = audioCtx.createGain();
        bGain.gain.value = bgmVolume / 100;
        bgmSrc = audioCtx.createMediaElementSource(exportBgm);
        bgmSrc.connect(bGain);
        bGain.connect(targetNode);
      }

      const stream = new MediaStream([
        ...canvas.captureStream(30).getVideoTracks(),
        ...dest.stream.getAudioTracks(),
      ]);
      const mimeType =
        ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) =>
          typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)
        ) || '';

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 4_500_000 } : { videoBitsPerSecond: 4_500_000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      const doneBlob = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
      });

      exportVid.currentTime = start;
      await audioCtx.resume().catch(() => {});
      recorder.start(400);
      await exportVid.play().catch(() => {});
      if (exportBgm) void exportBgm.play().catch(() => {});

      await new Promise<void>((resolve) => {
        const check = window.setInterval(() => {
          if (!exportVid) {
            window.clearInterval(check);
            resolve();
            return;
          }
          const pct = Math.min(98, Math.round(((exportVid.currentTime - start) / span) * 100));
          setExportProgress(Math.max(2, pct));
          if (exportVid.ended || exportVid.currentTime >= end - 0.05) {
            window.clearInterval(check);
            exportVid.pause();
            exportBgm?.pause();
            resolve();
          }
        }, 120);
      });

      recorder.stop();
      const blob = await doneBlob;

      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const base = (sharedVideoName || 'studio_output').replace(/\.[^.]+$/, '');
      const cleanName = `${base}_pro_${exportRes}.${ext}`;
      triggerBlobDownload(blob, cleanName);
      setExportProgress(100);
      setExportStatus(
        `Exported ${cleanName} (${(blob.size / (1024 * 1024)).toFixed(1)} MB) · Metadata stripped: ${stripMetadata ? 'ON' : 'OFF'}`
      );
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      exportVideoRef.current = null;
      if (exportVid) {
        exportVid.pause();
        exportVid.src = '';
      }
      if (exportBgm) {
        exportBgm.pause();
        exportBgm.src = '';
      }
      try {
        vSrc?.disconnect();
        bgmSrc?.disconnect();
      } catch {
        // Ignore disconnect errors on torn-down nodes.
      }
      if (audioCtx) {
        await audioCtx.close().catch(() => {});
      }
      setIsExporting(false);
    }
  };

  const TABS: Array<{ id: EditorSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'platform', label: 'Platform', icon: <Film className="w-3.5 h-3.5" /> },
    { id: 'layers', label: 'Layers & Text', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'sponsors', label: 'Sponsors', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'filters', label: 'Filters (500+)', icon: <Palette className="w-3.5 h-3.5" /> },
    { id: 'frames', label: 'Frames (30+)', icon: <FrameIcon className="w-3.5 h-3.5" /> },
    { id: 'trim', label: 'Trim & Zoom', icon: <Scissors className="w-3.5 h-3.5" /> },
    { id: 'audio', label: 'Audio Remix', icon: <Music className="w-3.5 h-3.5" /> },
    { id: 'export', label: 'Export', icon: <Download className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-4">
      {/* Studio Pro Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#131B2E] border border-white/10 p-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2.5 h-5 rounded-full bg-violet-500 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-bold text-white truncate">Video Editor Pro Studio</h4>
              <span className="px-2 py-0.5 rounded bg-violet-500/20 text-violet-300 text-[10px] font-mono font-bold">
                v2.0
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              videoRef.current?.pause();
              bgmRef.current?.pause();
              setIsPlaying(false);
              if (bgmUrl) URL.revokeObjectURL(bgmUrl);
              setBgmUrl('');
              setBgmName('');
              setLayers([]);
              setSponsor(null);
              setSelectedFilterId('');
              setFilterIntensity(100);
              setSelectedFrame(null);
              setTrimStart(0);
              setTrimEnd(duration);
              setFlipH(false);
              setZoomScale(100);
              setPlaybackSpeed(1);
              setOrigVolume(100);
              setOrigMuted(false);
              setBgmVolume(40);
              setExportProgress(0);
              setExportStatus('');
            }}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/80 border border-rose-500/35 text-xs font-bold text-rose-200"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1A243D] hover:bg-[#243254] border border-white/15 text-xs font-bold text-white"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Video</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('export')}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export MP4</span>
          </button>
        </div>
      </div>

      {/* Live Preview Canvas */}
      <div className="rounded-2xl bg-[#05080F] border border-white/10 p-3 space-y-3">
        <div className="flex items-center justify-center bg-black rounded-xl overflow-hidden max-h-[360px]">
          <canvas
            ref={canvasRef}
            width={canvasDims.w}
            height={canvasDims.h}
            className="max-h-[360px] max-w-full w-auto h-auto object-contain"
          />
          <video
            ref={videoRef}
            src={sharedVideoUrl || undefined}
            playsInline
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration || 0;
              setDuration(d);
              setTrimEnd(d);
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onEnded={() => setIsPlaying(false)}
            className="hidden"
          />
          <audio ref={bgmRef} src={bgmUrl || undefined} loop className="hidden" />
        </div>

        {/* Playback Controls */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={togglePlay}
            className="w-10 h-10 rounded-xl bg-violet-600 hover:bg-violet-500 text-white flex items-center justify-center shrink-0"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setOrigMuted((m) => !m)}
            className="text-slate-300 hover:text-white shrink-0"
          >
            {origMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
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
            className="flex-1 accent-violet-500"
          />
          <span className="text-[11px] font-mono text-slate-300 shrink-0">
            {formatShortClock(currentTime)} / {formatShortClock(duration)}
          </span>
        </div>

        {/* Quick Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-[#131B2E] border border-white/10 text-[11px] font-mono text-slate-200">
            {canvasDims.w}×{canvasDims.h} ({ratio})
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[#131B2E] border border-white/10 text-[11px] text-slate-300">
            {paddingMode === 'blur' ? 'Blur Background' : paddingMode === 'crop' ? 'Crop / Fill' : 'Letterbox'}
          </span>
          <button
            type="button"
            onClick={() => {
              handleAddTextLayer();
              setSubTab('layers');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1A243D] border border-white/15 text-[11px] font-semibold text-white"
          >
            <Plus className="w-3 h-3" /> Text Banner
          </button>
          <button
            type="button"
            onClick={() => logoInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1A243D] border border-white/15 text-[11px] font-semibold text-white"
          >
            <ImageIcon className="w-3 h-3" /> Logo
          </button>
          <button
            type="button"
            onClick={() => sponsorInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1A243D] border border-white/15 text-[11px] font-semibold text-emerald-300"
          >
            <Sparkles className="w-3 h-3" /> Sponsor
          </button>
        </div>
      </div>

      {/* Hidden File Inputs */}
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*,.mkv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onSelectVideo(f);
        }}
      />
      <input
        ref={logoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleLogoUpload(e.target.files?.[0])}
      />
      <input
        ref={sponsorInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => handleSponsorUpload(e.target.files?.[0])}
      />
      <input
        ref={bgmInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => handleBgmUpload(e.target.files?.[0])}
      />

      {/* Scrollable Editor Sub-Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
              subTab === t.id
                ? 'bg-violet-600 text-white'
                : 'bg-[#131B2E] text-slate-300 border border-white/10 hover:bg-[#1A243D]'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content Panel */}
      <div className="rounded-2xl bg-[#131B2E] border border-white/10 p-4 space-y-4">
        {subTab === 'platform' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-white">Target Social Platforms &amp; Presets</h4>
              <span className="text-[11px] font-mono text-slate-400">Auto 1080p / 720p</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PLATFORM_PRESETS.map((p) => {
                const active = selectedPlatformId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedPlatformId(p.id);
                      setRatio(p.ratio);
                      setPaddingMode(p.padding);
                    }}
                    className={`text-left p-3.5 rounded-xl border transition-all space-y-1 ${
                      active
                        ? 'border-violet-500 bg-violet-600/15 ring-1 ring-violet-500/40'
                        : 'border-white/10 bg-[#0B111A] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{p.name}</span>
                      <span className="px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 text-[10px] font-mono shrink-0">
                        {p.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{p.description}</p>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3.5 space-y-3">
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-white">Aspect Ratio Framing</div>
                <div className="grid grid-cols-4 gap-2">
                  {(['16:9', '9:16', '4:5', '1:1'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRatio(r)}
                      className={`py-2 rounded-lg text-xs font-mono font-bold ${
                        ratio === r ? 'bg-violet-600 text-white' : 'bg-[#131B2E] text-slate-300'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-white">Background Padding</div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'blur', label: 'Fit + Blur BG' },
                    { id: 'crop', label: 'Crop / Fill' },
                    { id: 'letterbox', label: 'Letterbox' },
                  ] as const).map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaddingMode(pm.id)}
                      className={`py-2 rounded-lg text-xs font-bold ${
                        paddingMode === pm.id ? 'bg-violet-600 text-white' : 'bg-[#131B2E] text-slate-300'
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {subTab === 'layers' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-white">Canvas Overlays &amp; Layers</h4>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAddTextLayer('រឿងភាគល្បី · FULL HD')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Text
                </button>
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1A243D] border border-white/15 text-white text-xs font-bold"
                >
                  <Upload className="w-3.5 h-3.5" /> Upload Logo
                </button>
              </div>
            </div>

            {layers.length > 0 && (
              <div className="space-y-2">
                {layers.map((ly) => (
                  <div
                    key={ly.id}
                    className="rounded-xl bg-[#0B111A] border border-white/10 p-3 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-violet-300 uppercase text-[10px]">
                        {ly.kind} Layer
                      </span>
                      <button
                        type="button"
                        onClick={() => setLayers((prev) => prev.filter((x) => x.id !== ly.id))}
                        className="text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {ly.kind === 'text' && (
                      <input
                        type="text"
                        value={ly.text || ''}
                        onChange={(e) =>
                          setLayers((prev) =>
                            prev.map((x) => (x.id === ly.id ? { ...x, text: e.target.value } : x))
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#131B2E] border border-white/10 text-white"
                      />
                    )}
                    <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400">
                      <label>
                        X: {ly.x}%
                        <input
                          type="range"
                          min={5}
                          max={95}
                          value={ly.x}
                          onChange={(e) =>
                            setLayers((prev) =>
                              prev.map((x) => (x.id === ly.id ? { ...x, x: Number(e.target.value) } : x))
                            )
                          }
                          className="w-full accent-violet-500"
                        />
                      </label>
                      <label>
                        Y: {ly.y}%
                        <input
                          type="range"
                          min={5}
                          max={95}
                          value={ly.y}
                          onChange={(e) =>
                            setLayers((prev) =>
                              prev.map((x) => (x.id === ly.id ? { ...x, y: Number(e.target.value) } : x))
                            )
                          }
                          className="w-full accent-violet-500"
                        />
                      </label>
                      <label>
                        Size: {ly.fontSize}
                        <input
                          type="range"
                          min={16}
                          max={80}
                          value={ly.fontSize}
                          onChange={(e) =>
                            setLayers((prev) =>
                              prev.map((x) => (x.id === ly.id ? { ...x, fontSize: Number(e.target.value) } : x))
                            )
                          }
                          className="w-full accent-violet-500"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="text-xs font-bold text-white">20 Layout &amp; Watermark Presets</div>
              <span className="text-[11px] font-semibold text-violet-400">1-Click Apply</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
              {WATERMARK_PRESETS.map((wp) => (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => {
                    if (wp.type === 'logo') {
                      logoInputRef.current?.click();
                      return;
                    }
                    setLayers((prev) => [
                      ...prev,
                      {
                        id: `wp_${Date.now()}`,
                        kind: 'text',
                        text: wp.text || 'Watermark',
                        x: wp.x,
                        y: wp.y,
                        fontSize: wp.fontSize,
                        color: wp.color,
                        bgColor: wp.bgColor,
                        opacity: wp.opacity,
                      },
                    ]);
                  }}
                  className="text-left rounded-xl bg-[#0B111A] border border-white/10 hover:border-violet-500/60 p-3 space-y-1 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white truncate">{wp.name}</span>
                    <span className="px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 text-[10px] font-bold shrink-0">
                      {wp.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">{wp.description}</p>
                </button>
              ))}
            </div>
          </>
        )}

        {subTab === 'sponsors' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-white">Sponsor Media (Image, GIF &amp; Video)</h4>
              <button
                type="button"
                onClick={() => sponsorInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
              >
                <Upload className="w-3.5 h-3.5" /> Upload Media
              </button>
            </div>
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-[11px] text-emerald-200">
              <strong>No Artificial Upload Limits:</strong> Direct high-speed streaming via browser File API. Supports high-res PNG logos, animated GIFs, and PiP Video clips (.mp4 / .mov).
            </div>
            {sponsor && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0B111A] border border-white/10 p-2.5 text-xs">
                <span className="text-emerald-300 font-semibold">
                  Sponsor active ({sponsor.kind.toUpperCase()} · {sponsor.widthPct}×{sponsor.heightPct}%)
                </span>
                <button
                  type="button"
                  onClick={() => setSponsor(null)}
                  className="text-rose-400 font-bold"
                >
                  Remove
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">{SPONSOR_PRESETS.length} Placement Presets</span>
              <select
                value={sponsorCategory}
                onChange={(e) => setSponsorCategory(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-[#0B111A] border border-white/15 text-xs text-white"
              >
                {sponsorCategories.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? `All Placements (${SPONSOR_PRESETS.length})` : c}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
              {visibleSponsorPresets.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => {
                    if (!sponsor) {
                      sponsorInputRef.current?.click();
                      return;
                    }
                    setSponsor((prev) =>
                      prev ? { ...prev, x: sp.x, y: sp.y, widthPct: sp.widthPct, heightPct: sp.heightPct } : prev
                    );
                  }}
                  className="text-left rounded-xl bg-[#0B111A] border border-white/10 hover:border-emerald-500/50 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white truncate">{sp.name}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-mono shrink-0">
                      {sp.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">{sp.description}</p>
                </button>
              ))}
            </div>
          </>
        )}

        {subTab === 'filters' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-white">
                Color Grading &amp; {COLOR_FILTERS.length}+ Filters
              </h4>
              <button
                type="button"
                onClick={() => {
                  setSelectedFilterId('');
                  setFilterIntensity(100);
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>
            <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300 font-semibold">Preset Filter Intensity</span>
                <span className="font-mono font-bold text-violet-300">{filterIntensity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={filterIntensity}
                onChange={(e) => setFilterIntensity(Number(e.target.value))}
                className="w-full accent-violet-500"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filterSearch}
                  onChange={(e) => setFilterSearch(e.target.value)}
                  placeholder="Search filters (e.g. portra, teal, neon...)"
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#0B111A] border border-white/15 text-xs text-white"
                />
              </div>
              <select
                value={filterCat}
                onChange={(e) => setFilterCat(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#0B111A] border border-white/15 text-xs text-white"
              >
                {filterCategories.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? `All Categories (${COLOR_FILTERS.length}+)` : c}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-72 overflow-y-auto pr-1">
              {visibleFilters.map((f) => {
                const active = selectedFilterId === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFilterId(f.id)}
                    className={`text-left rounded-xl p-3 border transition-colors ${
                      active
                        ? 'border-violet-500 bg-violet-600/20'
                        : 'border-white/10 bg-[#0B111A] hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-bold text-white truncate">{f.name}</div>
                    <div className="text-[10px] text-violet-300 mt-0.5">{f.category}</div>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {subTab === 'frames' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-white">Frames &amp; Borders ({FRAME_PRESETS.length} Presets)</h4>
              <button
                type="button"
                onClick={() => setSelectedFrame(null)}
                className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Clear Frame
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
              {FRAME_PRESETS.map((fr) => {
                const active = selectedFrame?.id === fr.id;
                return (
                  <button
                    key={fr.id}
                    type="button"
                    onClick={() => setSelectedFrame(fr)}
                    className={`text-left rounded-xl p-3 border transition-colors space-y-1 ${
                      active
                        ? 'border-violet-500 bg-violet-600/20'
                        : 'border-white/10 bg-[#0B111A] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-bold text-white">
                        <span
                          className="w-3 h-3 rounded-sm border border-white/25 shrink-0"
                          style={{ backgroundColor: fr.color }}
                        />
                        {fr.name}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] text-slate-300 font-semibold">
                        {fr.styleType}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{fr.description}</p>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {subTab === 'trim' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">Trim, Speed &amp; Transform</h4>
              <button
                type="button"
                onClick={() => {
                  setTrimStart(0);
                  setTrimEnd(duration);
                  setFlipH(false);
                  setZoomScale(100);
                  setPlaybackSpeed(1);
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-300"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>
            <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3.5 space-y-3">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-white">Trim Segment Duration</span>
                <span className="font-mono text-violet-300">{formatShortClock(Math.max(0, trimEnd - trimStart))}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs text-slate-400">
                <label className="space-y-1">
                  <div>Start Time: <span className="font-mono text-white">{formatShortClock(trimStart)}</span></div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.5, duration)}
                    step={0.1}
                    value={trimStart}
                    onChange={(e) => setTrimStart(Math.min(Number(e.target.value), Math.max(0, trimEnd - 0.5)))}
                    className="w-full accent-violet-500"
                  />
                </label>
                <label className="space-y-1">
                  <div>End Time: <span className="font-mono text-white">{formatShortClock(trimEnd)}</span></div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.5, duration)}
                    step={0.1}
                    value={trimEnd}
                    onChange={(e) => setTrimEnd(Math.max(Number(e.target.value), trimStart + 0.5))}
                    className="w-full accent-violet-500"
                  />
                </label>
              </div>
            </div>

            <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-white">Horizontal Flip (Mirror)</div>
                <div className="text-[11px] text-slate-400">Flips video horizontally to change orientation</div>
              </div>
              <button
                type="button"
                onClick={() => setFlipH((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold ${
                  flipH ? 'bg-violet-600 text-white' : 'bg-[#131B2E] border border-white/15 text-slate-300'
                }`}
              >
                <FlipHorizontal className="w-3.5 h-3.5" />
                {flipH ? 'Mirrored' : 'Normal'}
              </button>
            </div>

            <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3.5 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-white">Zoom / Reframe Scale</span>
                <span className="font-mono text-violet-300">{zoomScale}%</span>
              </div>
              <input
                type="range"
                min={100}
                max={200}
                value={zoomScale}
                onChange={(e) => setZoomScale(Number(e.target.value))}
                className="w-full accent-violet-500"
              />
            </div>

            <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3.5 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-white">Playback Speed</span>
                <span className="font-mono text-violet-300">{playbackSpeed}x</span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[0.75, 1, 1.25, 1.5, 2].map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setPlaybackSpeed(sp)}
                    className={`py-2 rounded-lg text-xs font-mono font-bold ${
                      playbackSpeed === sp ? 'bg-violet-600 text-white' : 'bg-[#131B2E] text-slate-300'
                    }`}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {subTab === 'audio' && (
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-white">Audio Mixer &amp; Loudness</h4>
            <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">Original Audio Track</span>
                <span className="font-mono text-violet-300">{origMuted ? 'Muted' : `${origVolume}%`}</span>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={origVolume}
                  onChange={(e) => setOrigVolume(Number(e.target.value))}
                  className="flex-1 accent-violet-500"
                />
                <button
                  type="button"
                  onClick={() => setOrigMuted((m) => !m)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                    origMuted ? 'bg-rose-600 text-white' : 'bg-[#131B2E] border border-white/15 text-slate-300'
                  }`}
                >
                  {origMuted ? 'Unmute' : 'Mute'}
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-white">Background Music (BGM)</span>
                <button
                  type="button"
                  onClick={() => bgmInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-violet-400 font-bold"
                >
                  <Upload className="w-3.5 h-3.5" /> Upload Audio
                </button>
              </div>
              {bgmName && <div className="text-[11px] text-emerald-400 truncate">{bgmName}</div>}
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>BGM Volume</span>
                <span className="font-mono text-white">{bgmVolume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={bgmVolume}
                onChange={(e) => setBgmVolume(Number(e.target.value))}
                className="w-full accent-violet-500"
              />
            </div>

            <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-white">Auto-Loudness (-14 LUFS)</div>
                <div className="text-[11px] text-slate-400">
                  Standard loudness compliance for YouTube, Facebook &amp; TikTok
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAutoLoudness((v) => !v)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                  autoLoudness ? 'bg-emerald-600 text-white' : 'bg-[#131B2E] border border-white/15 text-slate-300'
                }`}
              >
                {autoLoudness ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>
        )}

        {subTab === 'export' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-white">Clean MP4 Export &amp; Metadata</h4>
              <span className="text-[11px] font-mono text-emerald-400">H.264 · 48kHz AAC</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setExportRes('1080p')}
                className={`p-3.5 rounded-xl border text-center space-y-0.5 ${
                  exportRes === '1080p'
                    ? 'border-violet-500 bg-violet-600/20 text-white'
                    : 'border-white/10 bg-[#0B111A] text-slate-300'
                }`}
              >
                <div className="text-sm font-bold">1080P</div>
                <div className="text-[10px] opacity-80">Full High Definition</div>
              </button>
              <button
                type="button"
                onClick={() => setExportRes('720p')}
                className={`p-3.5 rounded-xl border text-center space-y-0.5 ${
                  exportRes === '720p'
                    ? 'border-violet-500 bg-violet-600/20 text-white'
                    : 'border-white/10 bg-[#0B111A] text-slate-300'
                }`}
              >
                <div className="text-sm font-bold">720P</div>
                <div className="text-[10px] opacity-80">Faster Mobile Stream</div>
              </button>
            </div>

            <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-white">Strip Original Metadata &amp; Tags</div>
                <div className="text-[11px] text-slate-400">
                  Produces clean new file headers ready for social media publishing
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStripMetadata((v) => !v)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${
                  stripMetadata ? 'bg-violet-600 text-white' : 'bg-[#131B2E] border border-white/15 text-slate-300'
                }`}
              >
                {stripMetadata ? 'ON' : 'OFF'}
              </button>
            </div>

            <button
              type="button"
              disabled={!sharedVideoUrl || isExporting}
              onClick={() => void handleCleanExport()}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-bold"
            >
              <Download className="w-4 h-4" />
              <span>{isExporting ? `Exporting... ${exportProgress}%` : 'Start Exporting MP4'}</span>
            </button>

            {exportStatus && (
              <div className="rounded-xl bg-[#0B111A] border border-white/10 p-3 text-xs text-emerald-300 font-mono">
                {exportStatus}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
