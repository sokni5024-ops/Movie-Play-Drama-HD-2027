import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileVideo,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Waves,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  DEFAULT_SYSTEM_PROMPT,
  GEMINI_VOICES,
  getKeyPoolSummary,
  maskApiKey,
  parseAndAddKeysBulk,
  resetAllKeyStatuses,
  saveGeminiKeys,
  testGeminiKey,
  type GeminiKeyEntry,
  type GeminiVoiceName,
} from '../../lib/geminiKeyPool';
import { formatShortClock } from '../../lib/videoStudioPresets';

export type TtsProvider = 'gemini_tts' | 'free_tts' | 'voxpocket';

export interface ProjectSettingsState {
  geminiModel: string;
  sourceLang: string;
  targetLang: string;
  systemPrompt: string;
  ttsProvider: TtsProvider;
  geminiVoice: GeminiVoiceName;
  origVolume: number;
  muteOriginal: boolean;
  exportResolution: '720p' | '1080p';
  burnInSubtitles: boolean;
  includeSrtOnExport: boolean;
  voxPocketUrl: string;
}

interface SourceMediaMeta {
  name: string;
  sizeMb: number;
  durationSec: number;
  width: number;
  height: number;
}

interface StudioProjectSettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: ProjectSettingsState;
  onUpdateSettings: (patch: Partial<ProjectSettingsState>) => void;
  onResetDefaults: () => void;
  onNewProject: () => void;
  onOpenVoiceStudio: () => void;
  geminiKeys: GeminiKeyEntry[];
  onKeysChange: (keys: GeminiKeyEntry[]) => void;
  media: SourceMediaMeta;
  onReplaceVideo: () => void;
  onDeleteVideo: () => void;
}

export const StudioProjectSettingsDrawer: React.FC<StudioProjectSettingsDrawerProps> = ({
  open,
  onClose,
  settings,
  onUpdateSettings,
  onResetDefaults,
  onNewProject,
  onOpenVoiceStudio,
  geminiKeys,
  onKeysChange,
  media,
  onReplaceVideo,
  onDeleteVideo,
}) => {
  const [bulkKeysInput, setBulkKeysInput] = useState('');
  const [bulkFeedback, setBulkFeedback] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testingAll, setTestingAll] = useState(false);

  if (!open) return null;

  const summary = getKeyPoolSummary(geminiKeys);

  const handleAddBulkKeys = () => {
    if (!bulkKeysInput.trim()) return;
    const result = parseAndAddKeysBulk(geminiKeys, bulkKeysInput);
    onKeysChange(result.keys);
    setBulkKeysInput('');
    setBulkFeedback(
      result.addedCount > 0
        ? `Added ${result.addedCount} key(s)${result.skippedCount ? ` (${result.skippedCount} duplicate skipped)` : ''}.`
        : 'No new valid keys found (keys must be at least 16 characters).'
    );
  };

  const handleRemoveKey = (id: string) => {
    const next = geminiKeys.filter((k) => k.id !== id);
    saveGeminiKeys(next);
    onKeysChange(next);
  };

  const handleResetStatuses = () => {
    const next = resetAllKeyStatuses(geminiKeys);
    onKeysChange(next);
    setBulkFeedback('All key statuses reset to Ready.');
  };

  const handleTestOne = async (entry: GeminiKeyEntry) => {
    setTestingId(entry.id);
    const res = await testGeminiKey(entry.key, settings.geminiModel);
    const next = geminiKeys.map((k) =>
      k.id === entry.id
        ? {
            ...k,
            status: res.ok ? ('ready' as const) : res.status,
            lastError: res.ok ? undefined : res.message,
            cooldownUntilMs: res.status === 'exhausted' ? Date.now() + 60_000 : undefined,
          }
        : k
    );
    saveGeminiKeys(next);
    onKeysChange(next);
    setTestingId(null);
  };

  const handleTestAll = async () => {
    if (!geminiKeys.length || testingAll) return;
    setTestingAll(true);
    const next = [...geminiKeys];
    for (let i = 0; i < next.length; i++) {
      const res = await testGeminiKey(next[i].key, settings.geminiModel);
      next[i] = {
        ...next[i],
        status: res.ok ? 'ready' : res.status,
        lastError: res.ok ? undefined : res.message,
        cooldownUntilMs: res.status === 'exhausted' ? Date.now() + 60_000 : undefined,
      };
      onKeysChange([...next]);
    }
    saveGeminiKeys(next);
    setTestingAll(false);
    setBulkFeedback('Finished testing all API keys.');
  };

  const aspectLabel =
    media.width && media.height
      ? media.height > media.width
        ? '9:16 Vertical'
        : media.width === media.height
          ? '1:1 Square'
          : '16:9 Landscape'
      : '—';

  const ext = media.name.includes('.') ? media.name.split('.').pop()?.toUpperCase() || 'MP4' : '—';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs">
      <div className="w-full max-w-md h-full bg-[#0F172A] border-l border-white/15 flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between bg-[#0B111A]">
          <div>
            <h3 className="text-sm font-bold text-white">Project Settings</h3>
            <p className="text-[11px] text-slate-400">API Keys, Languages, Voice &amp; Export</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
          {/* MULTI-API KEY POOL MANAGER */}
          <section className="rounded-2xl bg-[#131B2E] border border-amber-500/35 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-amber-300">
                <KeyRound className="w-4 h-4" />
                <span>Gemini API Key Pool</span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 font-mono text-[10px] text-amber-200">
                {summary.ready}/{summary.total} Ready
              </span>
            </div>

            <p className="text-[11px] text-slate-300 leading-relaxed">
              ដាក់ API Key បានច្រើន (១ ជួរ ១ Key ឬកាត់ដោយក្បៀស)។ ពេល Key មួយអស់ Quota (429) ប្រព័ន្ធនឹង
              <span className="text-amber-300 font-semibold"> ប្ដូរទៅ Key បន្ទាប់ដោយស្វ័យប្រវត្តិ</span>។
            </p>

            <div className="rounded-lg bg-[#0B111A] border border-emerald-500/25 p-2 flex items-start gap-2 text-[10px] text-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
              <span>រក្សាទុកតែក្នុង Browser (localStorage) របស់អ្នកប៉ុណ្ណោះ — មិនផ្ញើទៅ Database ទេ។</span>
            </div>

            <div className="space-y-2">
              <textarea
                rows={3}
                value={bulkKeysInput}
                onChange={(e) => setBulkKeysInput(e.target.value)}
                placeholder="Paste 1 or multiple Gemini API keys here (one per line or comma-separated)..."
                className="w-full rounded-xl bg-[#0B111A] border border-white/15 p-2.5 font-mono text-[11px] text-white placeholder:text-slate-500 resize-none focus:outline-none focus:border-amber-400"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddBulkKeys}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Keys</span>
                </button>
                <button
                  type="button"
                  disabled={!geminiKeys.length || testingAll}
                  onClick={() => void handleTestAll()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1A243D] hover:bg-[#243254] border border-white/15 text-slate-200 text-[11px] font-semibold disabled:opacity-40"
                >
                  <RefreshCw className={`w-3 h-3 ${testingAll ? 'animate-spin' : ''}`} />
                  <span>Test All</span>
                </button>
                <button
                  type="button"
                  disabled={!geminiKeys.length}
                  onClick={handleResetStatuses}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1A243D] hover:bg-[#243254] border border-white/15 text-slate-300 text-[11px] disabled:opacity-40"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>
              {bulkFeedback && (
                <div className="text-[11px] text-amber-200">{bulkFeedback}</div>
              )}
            </div>

            {geminiKeys.length > 0 && (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                {geminiKeys.map((entry) => {
                  const revealed = Boolean(revealedIds[entry.id]);
                  const badgeClass =
                    entry.status === 'active'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : entry.status === 'ready'
                        ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                        : entry.status === 'exhausted'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          : 'bg-rose-500/20 text-rose-300 border-rose-500/40';
                  return (
                    <div
                      key={entry.id}
                      className="rounded-xl bg-[#0B111A] border border-white/10 p-2 flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span className="font-bold text-slate-200 text-[11px] shrink-0">{entry.label}</span>
                          <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase ${badgeClass}`}>
                            {entry.status}
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono">
                            {entry.usedCount}x
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedIds((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }))
                            }
                            className="p-1 rounded hover:bg-white/10 text-slate-400"
                            title={revealed ? 'Hide key' : 'Reveal key'}
                          >
                            {revealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          </button>
                          <button
                            type="button"
                            disabled={testingId === entry.id}
                            onClick={() => void handleTestOne(entry)}
                            className="p-1 rounded hover:bg-white/10 text-blue-300 disabled:opacity-40"
                            title="Test key"
                          >
                            {testingId === entry.id ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveKey(entry.id)}
                            className="p-1 rounded hover:bg-rose-500/20 text-rose-400"
                            title="Delete key"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="font-mono text-[10px] text-slate-400 truncate">
                        {revealed ? entry.key : maskApiKey(entry.key)}
                      </div>
                      {entry.lastError && (
                        <div className="flex items-center gap-1 text-[10px] text-rose-300 truncate">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span className="truncate">{entry.lastError}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Transcription & Languages */}
          <section className="rounded-2xl bg-[#131B2E] border border-white/10 p-3.5 space-y-3">
            <div className="flex items-center gap-2 font-bold text-white">
              <Sparkles className="w-4 h-4 text-blue-400" />
              <span>Transcription &amp; Languages</span>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">Gemini Model</label>
              <select
                value={settings.geminiModel}
                onChange={(e) => onUpdateSettings({ geminiModel: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#0B111A] border border-white/15 text-xs text-white"
              >
                <option value="gemini-2.5-flash">gemini-2.5-flash (Fastest · Recommended)</option>
                <option value="gemini-2.5-pro">gemini-2.5-pro (Highest accuracy)</option>
                <option value="gemini-2.0-flash">gemini-2.0-flash (Fallback fast)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Source Speech</label>
                <select
                  value={settings.sourceLang}
                  onChange={(e) => onUpdateSettings({ sourceLang: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#0B111A] border border-white/15 text-xs text-white"
                >
                  <option value="zh-CN">Chinese (中文)</option>
                  <option value="en">English</option>
                  <option value="th">Thai (ไทย)</option>
                  <option value="ko">Korean (한국어)</option>
                  <option value="ja">Japanese (日本語)</option>
                  <option value="vi">Vietnamese</option>
                  <option value="auto">Auto Detect</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Target Language</label>
                <select
                  value={settings.targetLang}
                  onChange={(e) => onUpdateSettings({ targetLang: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#0B111A] border border-white/15 text-xs text-white"
                >
                  <option value="km">Khmer (ភាសាខ្មែរ)</option>
                  <option value="en">English</option>
                  <option value="th">Thai</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-[11px] text-slate-400">System Prompt (Translation Tone)</label>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ systemPrompt: DEFAULT_SYSTEM_PROMPT })}
                  className="text-[10px] text-blue-400 hover:text-blue-300 font-semibold"
                >
                  Reset prompt
                </button>
              </div>
              <textarea
                rows={4}
                value={settings.systemPrompt}
                onChange={(e) => onUpdateSettings({ systemPrompt: e.target.value })}
                placeholder="Write translation instructions only (do NOT paste API keys here)..."
                className="w-full rounded-xl bg-[#0B111A] border border-white/15 p-2.5 text-[11px] text-slate-200 resize-none focus:outline-none focus:border-blue-400"
              />
              <p className="text-[10px] text-slate-500">
                សូមដាក់ API Key នៅក្នុងប្រអប់ <span className="text-amber-300">Gemini API Key Pool</span> ខាងលើ — កុំដាក់ក្នុង System Prompt។
              </p>
            </div>
          </section>

          {/* Khmer TTS & Audio Mixer */}
          <section className="rounded-2xl bg-[#131B2E] border border-white/10 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-white">
                <Volume2 className="w-4 h-4 text-emerald-400" />
                <span>Khmer TTS &amp; Audio Mixer</span>
              </div>
              <button
                type="button"
                onClick={onOpenVoiceStudio}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-950/70 border border-emerald-500/35 text-[10px] font-bold text-emerald-300"
              >
                <Waves className="w-3 h-3" />
                <span>VoxPocket v5</span>
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">TTS Provider</label>
              <select
                value={settings.ttsProvider}
                onChange={(e) => onUpdateSettings({ ttsProvider: e.target.value as TtsProvider })}
                className="w-full px-3 py-2 rounded-xl bg-[#0B111A] border border-white/15 text-xs text-white"
              >
                <option value="gemini_tts">Gemini TTS (km-KH · Exportable)</option>
                <option value="free_tts">Free TTS (edge-tts / Google · No Key)</option>
                <option value="voxpocket">VoxPocket v5 · Voice Design / Clone</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">Voice</label>
              <select
                value={settings.geminiVoice}
                onChange={(e) =>
                  onUpdateSettings({ geminiVoice: e.target.value as GeminiVoiceName })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#0B111A] border border-white/15 text-xs text-white"
              >
                {GEMINI_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} — {v.style}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Original Audio Volume</span>
                <span className="font-mono text-white">{settings.muteOriginal ? '0%' : `${settings.origVolume}%`}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.muteOriginal ? 0 : settings.origVolume}
                onChange={(e) =>
                  onUpdateSettings({ origVolume: Number(e.target.value), muteOriginal: false })
                }
                className="w-full accent-emerald-500"
              />
            </div>

            <label className="flex items-center justify-between gap-2 rounded-xl bg-[#0B111A] border border-white/10 px-3 py-2 cursor-pointer">
              <span className="flex items-center gap-2 text-[11px] text-slate-200 font-semibold">
                <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                Mute original audio
              </span>
              <input
                type="checkbox"
                checked={settings.muteOriginal}
                onChange={(e) => onUpdateSettings({ muteOriginal: e.target.checked })}
                className="accent-emerald-500 w-4 h-4"
              />
            </label>
          </section>

          {/* Export Preferences */}
          <section className="rounded-2xl bg-[#131B2E] border border-white/10 p-3.5 space-y-3">
            <div className="font-bold text-white">Export Preferences</div>
            <div className="grid grid-cols-2 gap-2">
              {(['720p', '1080p'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onUpdateSettings({ exportResolution: r })}
                  className={`py-2 rounded-xl border text-xs font-bold ${
                    settings.exportResolution === r
                      ? 'bg-blue-600/25 border-blue-500 text-blue-200'
                      : 'bg-[#0B111A] border-white/10 text-slate-400'
                  }`}
                >
                  {r === '720p' ? '720p HD (Fast)' : '1080p Full HD'}
                </button>
              ))}
            </div>
            <label className="flex items-center justify-between text-[11px] text-slate-200 cursor-pointer">
              <span>Burn-in Khmer subtitles</span>
              <input
                type="checkbox"
                checked={settings.burnInSubtitles}
                onChange={(e) => onUpdateSettings({ burnInSubtitles: e.target.checked })}
                className="accent-blue-500 w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between text-[11px] text-slate-200 cursor-pointer">
              <span>Include Khmer SRT on export</span>
              <input
                type="checkbox"
                checked={settings.includeSrtOnExport}
                onChange={(e) => onUpdateSettings({ includeSrtOnExport: e.target.checked })}
                className="accent-blue-500 w-4 h-4"
              />
            </label>
          </section>

          {/* Source Media Card */}
          <section className="rounded-2xl bg-[#131B2E] border border-white/10 p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-white">
              <FileVideo className="w-4 h-4 text-amber-400" />
              <span>Source Media</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] rounded-xl bg-[#0B111A] border border-white/10 p-2.5">
              <div>
                <div className="text-slate-500">Format</div>
                <div className="font-mono text-white">{ext}</div>
              </div>
              <div>
                <div className="text-slate-500">Resolution</div>
                <div className="font-mono text-white">
                  {media.width ? `${media.width}×${media.height}` : '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Aspect</div>
                <div className="font-mono text-white">{aspectLabel}</div>
              </div>
              <div>
                <div className="text-slate-500">Duration</div>
                <div className="font-mono text-white">{formatShortClock(media.durationSec)}</div>
              </div>
              <div className="col-span-2">
                <div className="text-slate-500">File size</div>
                <div className="font-mono text-white truncate">
                  {media.name ? `${media.sizeMb} MB · ${media.name}` : 'No video imported'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onReplaceVideo}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#1A243D] hover:bg-[#243254] border border-white/15 text-xs font-bold text-white"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Replace</span>
              </button>
              <button
                type="button"
                disabled={!media.name}
                onClick={onDeleteVideo}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-xs font-bold text-rose-200 disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-white/10 bg-[#0B111A] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onResetDefaults}
            className="px-3 py-2 rounded-xl bg-[#1A243D] hover:bg-[#243254] border border-white/15 text-xs font-bold text-slate-200"
          >
            Reset defaults
          </button>
          <button
            type="button"
            onClick={onNewProject}
            className="px-3.5 py-2 rounded-xl bg-rose-950/80 hover:bg-rose-900 border border-rose-500/40 text-xs font-bold text-rose-200"
          >
            New project
          </button>
        </div>
      </div>
    </div>
  );
};
