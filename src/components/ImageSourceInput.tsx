import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Link2, Upload, X } from 'lucide-react';
import { compressImageFileForFirestore, sanitizeImageSrc } from '../lib/imageUtils';
import { formatBytes } from '../lib/quotaGuard';

interface ImageSourceInputProps {
  label: string;
  value: string;
  onChange: (nextUrlOrBase64: string) => void;
  disabled?: boolean;
  disabledReason?: string;
  maxWidth?: number;
  maxHeight?: number;
  helperText?: string;
  allowUrl?: boolean;
}

export const ImageSourceInput: React.FC<ImageSourceInputProps> = ({
  label,
  value,
  onChange,
  disabled = false,
  disabledReason,
  maxWidth = 960,
  maxHeight = 960,
  helperText,
  allowUrl = true,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const result = await compressImageFileForFirestore(file, { maxWidth, maxHeight });
      onChange(result.dataUrl);
      setStatusMsg(
        result.isGif
          ? `Animated GIF ready (${formatBytes(result.byteSize)})`
          : `Auto-compressed for Spark Free Firestore (${formatBytes(result.byteSize)})`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const safePreview = sanitizeImageSrc(value);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{label}</label>
        {value && !disabled && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setStatusMsg(null);
              setErrorMsg(null);
            }}
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            Clear
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        {allowUrl && (
          <div className="relative flex-1">
            <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={value.startsWith('data:image/') ? '[Uploaded Base64 Image]' : value}
              disabled={disabled || value.startsWith('data:image/')}
              onChange={(e) => {
                setErrorMsg(null);
                setStatusMsg(null);
                onChange(e.target.value);
              }}
              placeholder="Paste Direct Image URL (.jpg, .png, .webp, .gif)"
              className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0E1621] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2AABEE]/40 disabled:opacity-60"
            />
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={handleFileChange}
          disabled={disabled || busy}
          className="hidden"
        />

        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-[#1F2C3A] hover:bg-slate-200 dark:hover:bg-[#263647] text-slate-800 dark:text-slate-100 text-sm font-medium whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 min-h-[44px]"
        >
          <Upload className="w-4 h-4" />
          {busy ? 'Compressing...' : 'Upload Image'}
        </button>
      </div>

      {disabled && disabledReason && (
        <p className="text-xs text-amber-600 dark:text-amber-400">{disabledReason}</p>
      )}
      {helperText && !errorMsg && !statusMsg && (
        <p className="text-xs text-slate-500 dark:text-slate-400">{helperText}</p>
      )}
      {statusMsg && <p className="text-xs text-emerald-600 dark:text-emerald-400">{statusMsg}</p>}
      {errorMsg && <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>}

      {safePreview && (
        <div className="mt-2 rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#0E1621] max-w-xs">
          <img
            src={safePreview}
            alt={label}
            referrerPolicy="no-referrer"
            className="w-full max-h-40 object-contain"
          />
          <div className="px-3 py-1.5 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 border-t border-slate-200 dark:border-white/10">
            <ImageIcon className="w-3.5 h-3.5" />
            <span>
              {value.startsWith('data:image/')
                ? `Firestore Base64 · ${formatBytes(value.length)}`
                : 'External Direct URL'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
