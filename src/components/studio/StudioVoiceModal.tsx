import React, { useState } from 'react';
import { CheckCircle2, Globe, Sparkles, Volume2, Waves, X } from 'lucide-react';
import { GEMINI_VOICES, type GeminiVoiceName } from '../../lib/geminiKeyPool';
import type { TtsProvider } from './StudioProjectSettingsDrawer';

interface StudioVoiceModalProps {
  open: boolean;
  onClose: () => void;
  provider: TtsProvider;
  geminiVoice: GeminiVoiceName;
  voxPocketUrl: string;
  onSave: (patch: {
    ttsProvider: TtsProvider;
    geminiVoice: GeminiVoiceName;
    voxPocketUrl: string;
  }) => void;
  onPreviewVoice: (voiceName: GeminiVoiceName, provider: TtsProvider) => void;
}

export const StudioVoiceModal: React.FC<StudioVoiceModalProps> = ({
  open,
  onClose,
  provider,
  geminiVoice,
  voxPocketUrl,
  onSave,
  onPreviewVoice,
}) => {
  const [draftProvider, setDraftProvider] = useState<TtsProvider>(provider);
  const [draftVoice, setDraftVoice] = useState<GeminiVoiceName>(geminiVoice);
  const [draftUrl, setDraftUrl] = useState(voxPocketUrl);
  const [pingStatus, setPingStatus] = useState('');

  if (!open) return null;

  const handleTestServer = async () => {
    const clean = draftUrl.trim().replace(/\/+$/, '');
    if (!clean) {
      setPingStatus('Enter your VoxPocket v5 Colab or server URL first.');
      return;
    }
    setPingStatus('Checking server...');
    try {
      const res = await fetch(`${clean}/health`, { method: 'GET' });
      setPingStatus(res.ok ? 'Connected to VoxPocket v5 server!' : `Server responded HTTP ${res.status}`);
    } catch {
      setPingStatus('Could not reach server (check CORS or Colab tunnel URL).');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-[#0F172A] border border-white/15 shadow-2xl overflow-hidden">
        <div className="px-4 py-3.5 bg-[#0B111A] border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Waves className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Voice Studio · TTS Provider</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          {/* Provider Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setDraftProvider('gemini_tts')}
              className={`text-left rounded-xl p-3 border transition-colors ${
                draftProvider === 'gemini_tts'
                  ? 'border-amber-500 bg-amber-500/15'
                  : 'border-white/10 bg-[#131B2E]'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Gemini TTS</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">ក្នុងកម្មវិធី · Natural HD</div>
            </button>

            <button
              type="button"
              onClick={() => setDraftProvider('voxpocket')}
              className={`text-left rounded-xl p-3 border transition-colors ${
                draftProvider === 'voxpocket'
                  ? 'border-emerald-500 bg-emerald-500/15'
                  : 'border-white/10 bg-[#131B2E]'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Waves className="w-3.5 h-3.5 text-emerald-400" />
                <span>VoxPocket v5</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">Colab / Custom Clone</div>
            </button>

            <button
              type="button"
              onClick={() => setDraftProvider('free_tts')}
              className={`text-left rounded-xl p-3 border transition-colors ${
                draftProvider === 'free_tts'
                  ? 'border-blue-500 bg-blue-500/15'
                  : 'border-white/10 bg-[#131B2E]'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Globe className="w-3.5 h-3.5 text-blue-400" />
                <span>Free TTS</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">ឥតគិតថ្លៃ · No Key</div>
            </button>
          </div>

          {draftProvider === 'voxpocket' ? (
            <div className="rounded-xl bg-[#131B2E] border border-white/10 p-3.5 space-y-2.5">
              <label className="text-[11px] font-bold text-emerald-300">
                VoxPocket v5 Server / Google Colab Tunnel URL
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={draftUrl}
                  onChange={(e) => setDraftUrl(e.target.value)}
                  placeholder="https://xxxx.trycloudflare.com or https://xxxx.ngrok.app"
                  className="flex-1 px-3 py-2 rounded-xl bg-[#0B111A] border border-white/15 font-mono text-[11px] text-white"
                />
                <button
                  type="button"
                  onClick={() => void handleTestServer()}
                  className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[11px] shrink-0"
                >
                  Test
                </button>
              </div>
              {pingStatus && <div className="text-[11px] text-slate-300">{pingStatus}</div>}
              <p className="text-[10px] text-slate-400">
                ប្រសិនបើមិនមាន Server URL ប្រព័ន្ធនឹងប្ដូរទៅប្រើ Free TTS ដោយស្វ័យប្រវត្តិ។
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-[#131B2E] border border-white/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-200">Select Khmer Voice Profile</span>
                <button
                  type="button"
                  onClick={() => onPreviewVoice(draftVoice, draftProvider)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>Preview Sample</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {GEMINI_VOICES.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setDraftVoice(v.id)}
                    className={`text-left rounded-xl p-2.5 border transition-colors ${
                      draftVoice === v.id
                        ? 'border-amber-400 bg-amber-500/15'
                        : 'border-white/10 bg-[#0B111A]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white text-[11px]">{v.label}</span>
                      {draftVoice === v.id && <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />}
                    </div>
                    <div className="text-[10px] text-slate-400">{v.style}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 bg-[#0B111A] border-t border-white/10 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-[#1A243D] text-slate-200 text-xs font-bold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave({
                ttsProvider: draftProvider,
                geminiVoice: draftVoice,
                voxPocketUrl: draftUrl.trim(),
              });
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
          >
            Save Voice
          </button>
        </div>
      </div>
    </div>
  );
};
