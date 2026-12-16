import React, { useState } from 'react';
import { Film } from 'lucide-react';
import { sanitizeImageSrc } from '../lib/imageUtils';

interface SmartImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  aspectClass?: string;
}

export const SmartImage: React.FC<SmartImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
  aspectClass = 'aspect-video',
}) => {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeImageSrc(src);

  if (!safeSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-200 to-slate-300 dark:from-[#1B2735] dark:to-[#121B26] text-slate-500 dark:text-slate-400 select-none ${aspectClass} ${className}`}
        role="img"
        aria-label={alt}
      >
        <Film className="w-7 h-7 opacity-60" />
        <span className="text-xs font-medium px-3 text-center line-clamp-2 opacity-80">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
