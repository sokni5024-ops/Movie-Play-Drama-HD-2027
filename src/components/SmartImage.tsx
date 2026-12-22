import React, { useEffect, useMemo, useState } from 'react';
import { Film } from 'lucide-react';
import { getImageFallbackCandidates } from '../lib/imageUtils';

interface SmartImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  aspectClass?: string;
  naturalAspect?: boolean;
  /** Render image uncropped (object-contain) inside a uniform frame backed by a soft blurred ambient copy. */
  ambientContain?: boolean;
}

export const SmartImage: React.FC<SmartImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
  aspectClass = 'aspect-[3/4]',
  naturalAspect = false,
  ambientContain = false,
}) => {
  const candidates = useMemo(() => getImageFallbackCandidates(src), [src]);
  const [attemptIdx, setAttemptIdx] = useState(0);

  // Reset retry state whenever src changes
  useEffect(() => {
    setAttemptIdx(0);
  }, [src]);

  const activeSrc = candidates[attemptIdx] || '';

  if (!activeSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-200 to-slate-300 dark:from-[#1B2230] dark:to-[#11151E] text-slate-500 dark:text-slate-400 select-none ${
          ambientContain ? 'w-full h-full' : aspectClass
        } ${className}`}
        role="img"
        aria-label={alt}
      >
        <Film className="w-7 h-7 opacity-55" />
        <span className="text-xs font-medium px-3 text-center line-clamp-2 opacity-80">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  if (ambientContain) {
    return (
      <div className="relative w-full h-full overflow-hidden bg-slate-200/80 dark:bg-[#0D1017]">
        {/* Soft blurred ambient backdrop eliminates empty letterbox bars */}
        <img
          src={activeSrc}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          loading="lazy"
          draggable={false}
          className="absolute inset-0 w-full h-full object-cover scale-115 blur-xl opacity-55 dark:opacity-45 brightness-95 dark:brightness-75 pointer-events-none select-none"
        />
        {/* Crisp foreground image preserving exact natural aspect ratio without cropping */}
        <img
          src={activeSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          draggable={false}
          onError={() => {
            setAttemptIdx((prev) => prev + 1);
          }}
          className={`relative z-[1] w-full h-full object-contain object-center ${className}`}
        />
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      draggable={false}
      onError={() => {
        setAttemptIdx((prev) => prev + 1);
      }}
      className={
        naturalAspect
          ? `w-full h-auto block ${className}`
          : className
      }
    />
  );
};
