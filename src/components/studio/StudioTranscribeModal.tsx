import React from 'react';
import { Cpu, Globe, KeyRound, Play, Sparkles, X, Zap } from 'lucide-react';

export type SttEngine = 'faster_whisper' | 'sensevoice' | 'whisper_web' | 'gemini';

export interface TranscribeConfig {
  engine: SttEngine;
  whisperModelId: string;
  geminiModel: string;
  sourceLang: string;
  compute: 'auto' | 'cpu' | 'gpu';
  precision: 'auto' | 'q8' | 'fp16';
  beamSize: number;
  mode: 'single_pass' | 'fast_hybrid';
  fastModelId: string;
  useVad: boolean;
  deepTranscript: boolean;
  polishWithGemini: boolean;
}

interface StudioTranscribeModalProps {
  open: boolean;
  onClose: () => void;
  config: TranscribeConfig;
  onChange: (patch: Partial<TranscribeConfig>) => void;
  onConfirm: () => void;
  readyKeysCount: number;
  totalKeysCount: number;
  onOpenApiKeys: () => void;
  hasVideo: boolean;
}

export const StudioTranscribeModal: React.FC<StudioTranscribeModalProps> = ({
  open,
  onClose,
  config,
  onChange,
  onConfirm,
  readyKeysCount,
  totalKeysCount,
  onOpenApiKeys,
  hasVideo,
}) => {
  if (!open) return null;

  const isCloud = config.engine === 'gemini';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs">
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl bg-[#0F172A] border border-white/15 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3.5 bg-[#0B111A] border-b border-white/10 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Step 1 · Speech Recognition</h3>
            <p className="text-[11px] text-slate-400">
              Choose engine, model, language &amp; speed options
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* 1. Speech Engine */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold text-slate-300">1. Speech Engine</label>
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
                const active = config.engine === eng.id;
                return (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() => onChange({ engine: eng.id })}
                    className={`text-left rounded-xl p-2.5 border transition-all ${
                      eng.gold
                        ? active
                          ? 'border-amber-400 bg-amber-500/20 ring-1 ring-amber-400/60'
                          : 'border-amber-500/45 bg-amber-500/10 hover:bg-amber-500/15'
                        : active
                          ? 'border-blue-500 bg-blue-600/20 ring-1 ring-blue-500/40'
                          : 'border-white/10 bg-[#131B2E] hover:border-white/25'
                    }`}
                  >
                    <div
                      className={`flex items-center gap-1.5 font-bold ${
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
          </div>

          {/* Cloud API Key Status Banner */}
          {(isCloud || config.polishWithGemini) && (
            <div className="rounded-xl bg-[#131B2E] border border-amber-500/35 p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px]">
                <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <div className="font-bold text-amber-200">
                    Gemini Key Pool: {readyKeysCount}/{totalKeysCount} ready
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {totalKeysCount === 0
                      ? 'Add 1 or more API keys for fast cloud transcription & auto-rotation.'
                      : 'Auto-rotates to next key if quota (429) is reached.'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenApiKeys();
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px]"
              >
                Manage Keys
              </button>
            </div>
          )}

          {/* 2 & 3 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {isCloud ? (
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-300">2. Gemini Model</label>
                <select
                  value={config.geminiModel}
                  onChange={(e) => onChange({ geminiModel: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#131B2E] border border-white/15 text-white"
                >
                  <option value="gemini-2.5-flash">gemini-2.5-flash (Fastest + Khmer)</option>
                  <option value="gemini-2.5-pro">gemini-2.5-pro (Highest quality)</option>
                  <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                </select>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-300">2. Whisper Model</label>
                <select
                  value={config.whisperModelId}
                  onChange={(e) => onChange({ whisperModelId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#131B2E] border border-white/15 text-white"
                >
                  <option value="onnx-community/whisper-tiny">whisper-tiny (Fastest · ~40MB)</option>
                  <option value="onnx-community/whisper-base">whisper-base (Balanced · ~75MB)</option>
                  <option value="onnx-community/whisper-small">whisper-small (Recommended · ~240MB)</option>
                  <option value="onnx-community/whisper-large-v3-turbo">
                    whisper-large-v3-turbo (High accuracy)
                  </option>
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-300">3. Source Language</label>
              <select
                value={config.sourceLang}
                onChange={(e) => onChange({ sourceLang: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#131B2E] border border-white/15 text-white"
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

          {/* 4, 5, 6 */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">4. Compute</label>
              <select
                value={config.compute}
                onChange={(e) =>
                  onChange({ compute: e.target.value as TranscribeConfig['compute'] })
                }
                className="w-full px-2 py-2 rounded-xl bg-[#131B2E] border border-white/15 text-white text-[11px]"
              >
                <option value="auto">CPU + GPU</option>
                <option value="cpu">CPU (WASM)</option>
                <option value="gpu">GPU (Auto)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">5. Precision</label>
              <select
                value={config.precision}
                onChange={(e) =>
                  onChange({ precision: e.target.value as TranscribeConfig['precision'] })
                }
                className="w-full px-2 py-2 rounded-xl bg-[#131B2E] border border-white/15 text-white text-[11px]"
              >
                <option value="auto">auto</option>
                <option value="q8">int8 / q8</option>
                <option value="fp16">fp16</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">6. Beam Size</label>
              <input
                type="number"
                min={1}
                max={10}
                value={config.beamSize}
                onChange={(e) =>
                  onChange({ beamSize: Math.max(1, Math.min(10, Number(e.target.value) || 1)) })
                }
                className="w-full px-2.5 py-2 rounded-xl bg-[#131B2E] border border-white/15 text-white font-mono text-[11px]"
              />
            </div>
          </div>

          {/* 8 & 9 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">8. Transcription Mode</label>
              <select
                value={config.mode}
                onChange={(e) =>
                  onChange({ mode: e.target.value as TranscribeConfig['mode'] })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#131B2E] border border-white/15 text-white"
              >
                <option value="single_pass">Accurate single pass</option>
                <option value="fast_hybrid">Fast hybrid</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">9. Fast Model</label>
              <select
                value={config.fastModelId}
                onChange={(e) => onChange({ fastModelId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#131B2E] border border-white/15 text-white"
              >
                <option value="onnx-community/whisper-tiny">whisper-tiny</option>
                <option value="onnx-community/whisper-base">whisper-base</option>
              </select>
            </div>
          </div>

          {/* Checkboxes */}
          <div className="rounded-xl bg-[#131B2E] border border-white/10 p-3 space-y-2.5">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.useVad}
                onChange={(e) => onChange({ useVad: e.target.checked })}
                className="accent-blue-500 w-4 h-4"
              />
              <span className="text-slate-200">Use voice activity detection (skip long silence)</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.deepTranscript}
                onChange={(e) => onChange({ deepTranscript: e.target.checked })}
                className="accent-blue-500 w-4 h-4"
              />
              <span className="text-slate-200">Deep transcript (capture short lines accurately)</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.polishWithGemini}
                onChange={(e) => onChange({ polishWithGemini: e.target.checked })}
                className="accent-amber-500 w-4 h-4"
              />
              <span className="text-amber-200">Polish the Khmer text with Gemini</span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-[#0B111A] border-t border-white/10 flex items-center justify-between gap-2">
          <span className="text-[10px] text-slate-400">
            {hasVideo
              ? isCloud
                ? 'Fast Cloud audio transcription + Khmer translation'
                : 'Runs locally in browser (cached after first download)'
              : 'Import a video first to transcribe its audio'}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-[#1A243D] hover:bg-[#243254] text-slate-200 font-bold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!hasVideo}
              onClick={() => {
                onClose();
                onConfirm();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-bold"
            >
              <Play className="w-3.5 h-3.5" />
              <span>OK / Start Transcribe</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
