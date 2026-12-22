import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Database,
  HardDrive,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { AudioAnalysisReport } from '../../lib/geminiKeyPool';
import { formatShortClock } from '../../lib/videoStudioPresets';

export interface RunDiagnostics {
  engine: string;
  model: string;
  chunks: number;
  segmentCount: number;
  elapsedSec: number;
  durationSec: number;
  keyRotations: number;
  cacheHit: boolean;
  timestamp: string;
}

interface CacheEntryInfo {
  cacheName: string;
  count: number;
}

interface StudioCacheAnalysisPanelProps {
  open: boolean;
  analysis: AudioAnalysisReport | null;
  diagnostics: RunDiagnostics | null;
  onRefreshAnalysis: () => void;
  hasVideo: boolean;
}

export const StudioCacheAnalysisPanel: React.FC<StudioCacheAnalysisPanelProps> = ({
  open,
  analysis,
  diagnostics,
  onRefreshAnalysis,
  hasVideo,
}) => {
  const [tab, setTab] = useState<'cache' | 'audio' | 'diagnostics'>('cache');
  const [cachesList, setCachesList] = useState<CacheEntryInfo[]>([]);
  const [usageMb, setUsageMb] = useState(0);
  const [quotaMb, setQuotaMb] = useState(0);
  const [persisted, setPersisted] = useState(false);
  const [loadingCache, setLoadingCache] = useState(false);

  const loadCacheInfo = async () => {
    setLoadingCache(true);
    try {
      if ('caches' in window) {
        const names = await caches.keys();
        const details: CacheEntryInfo[] = [];
        for (const name of names) {
          const c = await caches.open(name);
          const keys = await c.keys();
          details.push({ cacheName: name, count: keys.length });
        }
        setCachesList(details);
      }
      if (navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        setUsageMb(Number(((est.usage || 0) / (1024 * 1024)).toFixed(1)));
        setQuotaMb(Number(((est.quota || 0) / (1024 * 1024)).toFixed(0)));
      }
      if (navigator.storage?.persisted) {
        setPersisted(await navigator.storage.persisted());
      }
    } catch {
      // Ignore browser storage query failures.
    } finally {
      setLoadingCache(false);
    }
  };

  useEffect(() => {
    if (open) void loadCacheInfo();
  }, [open]);

  if (!open) return null;

  const handleDeleteCache = async (name: string) => {
    if (!('caches' in window)) return;
    await caches.delete(name);
    await loadCacheInfo();
  };

  const handleClearAllCaches = async () => {
    if (!('caches' in window)) return;
    const names = await caches.keys();
    await Promise.all(names.map((n) => caches.delete(n)));
    await loadCacheInfo();
  };

  const pctUsed = quotaMb > 0 ? Math.min(100, (usageMb / quotaMb) * 100) : 0;
  const speedRatio =
    diagnostics && diagnostics.elapsedSec > 0 && diagnostics.durationSec > 0
      ? (diagnostics.durationSec / diagnostics.elapsedSec).toFixed(1)
      : '—';

  return (
    <div className="rounded-xl bg-[#0B111A] border border-white/15 p-3 space-y-3 text-xs">
      {/* 3 Sub-Tabs matching reference screenshot */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-[#131B2E] border border-white/10 p-0.5 gap-0.5">
          <button
            type="button"
            onClick={() => setTab('cache')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${
              tab === 'cache' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>Model Cache</span>
            <span className="px-1.5 rounded bg-black/30 font-mono text-[10px]">
              {cachesList.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('audio')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${
              tab === 'audio' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Audio Analysis</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('diagnostics')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${
              tab === 'diagnostics' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Diagnostics</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            if (tab === 'audio') onRefreshAnalysis();
            void loadCacheInfo();
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#131B2E] border border-white/10 text-[11px] font-semibold text-slate-300 hover:text-white"
        >
          <RefreshCw className={`w-3 h-3 ${loadingCache ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* TAB 1: MODEL CACHE */}
      {tab === 'cache' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2.5">
              <div className="text-[10px] text-slate-400">Saved Caches</div>
              <div className="text-base font-mono font-bold text-white">{cachesList.length}</div>
            </div>
            <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2.5">
              <div className="text-[10px] text-slate-400">Cache Used</div>
              <div className="text-base font-mono font-bold text-white">{usageMb} MB</div>
            </div>
            <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2.5">
              <div className="text-[10px] text-slate-400">Storage Lock</div>
              <div className="text-xs font-bold text-emerald-300 mt-1">
                {persisted ? 'Locked' : 'Standard'}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>Browser Storage Estimate</span>
              <span className="font-mono">
                {usageMb} MB / {quotaMb || '—'} MB
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#131B2E] overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full transition-all"
                style={{ width: `${Math.max(1, pctUsed)}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-blue-400" />
              Cached Whisper / ONNX Models
            </span>
            <button
              type="button"
              disabled={!cachesList.length}
              onClick={() => void handleClearAllCaches()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-500/35 text-[10px] font-bold text-rose-200 disabled:opacity-40"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear All</span>
            </button>
          </div>

          {cachesList.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#131B2E] p-3 text-center text-[11px] text-slate-400">
              No cached Whisper models yet. First Whisper Web run caches models here automatically.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {cachesList.map((entry) => (
                <div
                  key={entry.cacheName}
                  className="flex items-center justify-between rounded-lg bg-[#131B2E] border border-white/10 px-2.5 py-1.5 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-white truncate">{entry.cacheName}</div>
                    <div className="text-[10px] text-slate-400">{entry.count} cached item(s)</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCache(entry.cacheName)}
                    className="p-1 rounded hover:bg-rose-500/20 text-rose-400 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: AUDIO ANALYSIS */}
      {tab === 'audio' && (
        <div className="space-y-3">
          {!analysis ? (
            <div className="rounded-xl border border-white/10 bg-[#131B2E] p-5 text-center space-y-2">
              <p className="text-[11px] text-slate-400">
                {hasVideo
                  ? 'Run a transcription or click Refresh to generate a real waveform & audio quality report.'
                  : 'Import a video and run transcription to generate a real waveform & audio quality report.'}
              </p>
              {hasVideo && (
                <button
                  type="button"
                  onClick={onRefreshAnalysis}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Analyze Audio Now</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Real Waveform Bars */}
              <div className="rounded-xl bg-[#131B2E] border border-white/10 p-3">
                <div className="h-16 flex items-center gap-[2px] overflow-hidden">
                  {analysis.peaks.map((pk, idx) => (
                    <div
                      key={idx}
                      className="flex-1 bg-gradient-to-t from-blue-600 to-cyan-300 rounded-full min-h-[2px]"
                      style={{ height: `${Math.max(4, Math.round(pk * 100))}%` }}
                    />
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2">
                  <div className="text-[10px] text-slate-400">Duration</div>
                  <div className="font-mono font-bold text-white">{formatShortClock(analysis.durationSec)}</div>
                </div>
                <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2">
                  <div className="text-[10px] text-slate-400">RMS / Peak</div>
                  <div className="font-mono font-bold text-white">
                    {analysis.rmsDb} / {analysis.peakDb} dB
                  </div>
                </div>
                <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2">
                  <div className="text-[10px] text-slate-400">Est. SNR</div>
                  <div className="font-mono font-bold text-emerald-300">{analysis.estimatedSnrDb} dB</div>
                </div>
                <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2">
                  <div className="text-[10px] text-slate-400">Silence / Rate</div>
                  <div className="font-mono font-bold text-white">
                    {analysis.silentRatioPct}% · {Math.round(analysis.sampleRate / 1000)}kHz
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: DIAGNOSTICS */}
      {tab === 'diagnostics' && (
        <div className="space-y-2">
          {!diagnostics ? (
            <div className="rounded-xl border border-white/10 bg-[#131B2E] p-5 text-center text-[11px] text-slate-400">
              No transcription run recorded yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2.5">
                <div className="text-[10px] text-slate-400">Engine</div>
                <div className="font-mono font-bold text-white truncate">{diagnostics.engine}</div>
              </div>
              <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2.5">
                <div className="text-[10px] text-slate-400">Model</div>
                <div className="font-mono font-bold text-amber-300 truncate">{diagnostics.model}</div>
              </div>
              <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2.5">
                <div className="text-[10px] text-slate-400">Speed</div>
                <div className="font-mono font-bold text-emerald-300">{speedRatio}× realtime</div>
              </div>
              <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2.5">
                <div className="text-[10px] text-slate-400">Chunks / Lines</div>
                <div className="font-mono font-bold text-white">
                  {diagnostics.chunks} / {diagnostics.segmentCount}
                </div>
              </div>
              <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2.5">
                <div className="text-[10px] text-slate-400">Elapsed / Key Rotations</div>
                <div className="font-mono font-bold text-white">
                  {diagnostics.elapsedSec}s / {diagnostics.keyRotations}×
                </div>
              </div>
              <div className="rounded-xl bg-[#131B2E] border border-white/10 p-2.5">
                <div className="text-[10px] text-slate-400">Cache Hit</div>
                <div className="font-mono font-bold text-white">
                  {diagnostics.cacheHit ? 'YES' : 'NO'} · {diagnostics.timestamp}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
