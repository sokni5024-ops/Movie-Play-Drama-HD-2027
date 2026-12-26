import React from 'react';
import type { HolidayArtKey } from '../lib/cambodiaHolidays';

interface HolidayArtworkProps {
  art: HolidayArtKey;
  className?: string;
}

const ART_THEMES: Record<HolidayArtKey, { bg: string; render: () => React.ReactNode }> = {
  christmas: {
    bg: 'from-emerald-700 via-green-700 to-rose-700',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <circle cx="14" cy="14" r="2" fill="#FFF" opacity="0.85" />
        <circle cx="50" cy="16" r="1.8" fill="#FFF" opacity="0.7" />
        <circle cx="48" cy="30" r="1.5" fill="#FFF" opacity="0.6" />
        <circle cx="16" cy="34" r="1.5" fill="#FFF" opacity="0.65" />
        <rect x="28" y="48" width="8" height="8" rx="1.5" fill="#7C2D12" />
        <polygon points="32,12 16,32 48,32" fill="#16A34A" />
        <polygon points="32,20 13,42 51,42" fill="#15803D" />
        <polygon points="32,29 10,50 54,50" fill="#166534" />
        <polygon
          points="32,6 34.6,11.2 40.3,12 36.1,16 37.1,21.7 32,19 26.9,21.7 27.9,16 23.7,12 29.4,11.2"
          fill="#FACC15"
        />
        <circle cx="26" cy="36" r="2.6" fill="#EF4444" />
        <circle cx="38" cy="38" r="2.6" fill="#FACC15" />
        <circle cx="22" cy="45" r="2.6" fill="#38BDF8" />
        <circle cx="34" cy="46" r="2.6" fill="#FB7185" />
        <circle cx="44" cy="45" r="2.4" fill="#FDE047" />
      </svg>
    ),
  },
  new_year: {
    bg: 'from-indigo-900 via-purple-800 to-amber-600',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <g strokeLinecap="round" strokeWidth="2.5">
          <line x1="32" y1="14" x2="32" y2="24" stroke="#FDE047" />
          <line x1="32" y1="40" x2="32" y2="50" stroke="#FDE047" />
          <line x1="14" y1="32" x2="24" y2="32" stroke="#FB7185" />
          <line x1="40" y1="32" x2="50" y2="32" stroke="#38BDF8" />
          <line x1="19" y1="19" x2="26" y2="26" stroke="#F97316" />
          <line x1="45" y1="19" x2="38" y2="26" stroke="#A3E635" />
          <line x1="19" y1="45" x2="26" y2="38" stroke="#38BDF8" />
          <line x1="45" y1="45" x2="38" y2="38" stroke="#FDE047" />
        </g>
        <circle cx="32" cy="32" r="5" fill="#FACC15" />
        <circle cx="15" cy="14" r="2" fill="#FFF" />
        <circle cx="51" cy="15" r="2" fill="#FDE047" />
        <circle cx="50" cy="49" r="2" fill="#FB7185" />
        <circle cx="14" cy="48" r="1.8" fill="#38BDF8" />
      </svg>
    ),
  },
  new_year_eve: {
    bg: 'from-slate-900 via-indigo-900 to-rose-700',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <path
          d="M41 14a14 14 0 1 0 9 24.8A11 11 0 0 1 41 14Z"
          fill="#FDE047"
        />
        <g stroke="#FBBF24" strokeWidth="2.2" strokeLinecap="round">
          <line x1="18" y1="36" x2="18" y2="44" />
          <line x1="14" y1="40" x2="22" y2="40" />
          <line x1="28" y1="44" x2="28" y2="52" stroke="#38BDF8" />
          <line x1="24" y1="48" x2="32" y2="48" stroke="#38BDF8" />
        </g>
        <circle cx="46" cy="46" r="2" fill="#FB7185" />
        <circle cx="16" cy="20" r="1.8" fill="#FFF" />
        <circle cx="26" cy="16" r="1.4" fill="#FDE047" />
      </svg>
    ),
  },
  peace_dove: {
    bg: 'from-sky-500 via-cyan-500 to-blue-700',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <circle cx="32" cy="32" r="22" fill="#FFFFFF" opacity="0.18" />
        <path
          d="M16 36c6-12 18-16 28-12-4 3-7 5-9 8 5-1 10-1 14 2-6 8-15 14-27 12-5-1-8-4-6-10Z"
          fill="#FFFFFF"
        />
        <circle cx="40" cy="26" r="1.6" fill="#0F172A" />
        <path d="M44 25l5 1-5 2z" fill="#FACC15" />
        <path d="M18 44c5 2 10 2 15-1" stroke="#86EFAC" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      </svg>
    ),
  },
  khmer_new_year: {
    bg: 'from-amber-500 via-orange-500 to-rose-600',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <circle cx="32" cy="24" r="14" fill="#FEF08A" opacity="0.45" />
        <rect x="10" y="44" width="44" height="8" rx="2" fill="#7C2D12" />
        <path d="M14 44v-8h8v-6l4-6 4 6v6h4v-10l2-10 2 10v10h4v-6l4-6 4 6v6h4v8z" fill="#FDE047" />
        <rect x="29" y="38" width="6" height="6" fill="#7C2D12" />
      </svg>
    ),
  },
  pchum_ben: {
    bg: 'from-amber-700 via-orange-700 to-stone-900',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <circle cx="32" cy="26" r="16" fill="#FDE68A" opacity="0.3" />
        <path d="M32 10c4 6 6 10 0 14-6-4-4-8 0-14Z" fill="#FACC15" />
        <rect x="26" y="26" width="12" height="14" rx="2" fill="#FEF3C7" />
        <path d="M14 44h36l-4 8H18l-4-8Z" fill="#D97706" />
        <circle cx="24" cy="42" r="3" fill="#FFF" />
        <circle cx="32" cy="41" r="3" fill="#FFF" />
        <circle cx="40" cy="42" r="3" fill="#FFF" />
      </svg>
    ),
  },
  water_festival: {
    bg: 'from-blue-800 via-indigo-700 to-amber-500',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <circle cx="46" cy="18" r="8" fill="#FEF08A" />
        <path
          d="M10 38c14 4 30 4 44-4-2 8-10 12-22 12-10 0-18-3-22-8Z"
          fill="#FACC15"
        />
        <path d="M12 36l-4-7 6 4" stroke="#FDE047" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        <path d="M52 34l4-6-2 7" stroke="#FDE047" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        <path d="M6 50c8-4 14 4 22 0s14 4 22 0 10 2 10 2" stroke="#93C5FD" strokeWidth="3" strokeLinecap="round" fill="none" />
      </svg>
    ),
  },
  lotus_candle: {
    bg: 'from-amber-600 via-rose-500 to-purple-800',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <path d="M32 10c4 5 5 9 0 13-5-4-4-8 0-13Z" fill="#FEF08A" />
        <ellipse cx="32" cy="40" rx="8" ry="12" fill="#FDE047" opacity="0.25" />
        <path d="M32 25c6 6 8 14 0 22-8-8-6-16 0-22Z" fill="#F9A8D4" />
        <path d="M22 30c-6 4-8 12-2 17 6 0 10-3 12-8-2-6-6-9-10-9Z" fill="#F472B6" />
        <path d="M42 30c6 4 8 12 2 17-6 0-10-3-12-8 2-6 6-9 10-9Z" fill="#F472B6" />
        <ellipse cx="32" cy="50" rx="18" ry="4" fill="#4ADE80" opacity="0.85" />
      </svg>
    ),
  },
  royal_crown: {
    bg: 'from-amber-500 via-yellow-600 to-red-700',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <path d="M12 44L16 22l11 10 5-16 5 16 11-10 4 22H12Z" fill="#FDE047" />
        <rect x="12" y="46" width="40" height="6" rx="2" fill="#F59E0B" />
        <circle cx="16" cy="20" r="2.5" fill="#FFF" />
        <circle cx="32" cy="13" r="3" fill="#FFF" />
        <circle cx="48" cy="20" r="2.5" fill="#FFF" />
        <circle cx="32" cy="37" r="3" fill="#EF4444" />
      </svg>
    ),
  },
  royal_plough: {
    bg: 'from-emerald-600 via-green-600 to-amber-500',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <circle cx="46" cy="18" r="8" fill="#FEF08A" />
        <path d="M32 50V18" stroke="#FDE047" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M32 28c-6-2-9-6-9-10 6 0 9 4 9 10Z" fill="#FACC15" />
        <path d="M32 28c6-2 9-6 9-10-6 0-9 4-9 10Z" fill="#FACC15" />
        <path d="M32 38c-7-2-10-6-10-10 6 0 10 4 10 10Z" fill="#FDE047" />
        <path d="M32 38c7-2 10-6 10-10-6 0-10 4-10 10Z" fill="#FDE047" />
        <path d="M8 52c14-6 34-6 48 0" fill="#15803D" />
      </svg>
    ),
  },
  independence: {
    bg: 'from-blue-700 via-red-600 to-blue-800',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <rect x="8" y="16" width="48" height="32" rx="4" fill="#032EA1" />
        <rect x="8" y="24" width="48" height="16" fill="#E00025" />
        <path d="M22 39v-5h3v-4l2-4 2 4v4h1v-6l2-6 2 6v6h1v-4l2-4 2 4v4h3v5z" fill="#FFFFFF" />
      </svg>
    ),
  },
  constitution: {
    bg: 'from-blue-800 via-slate-800 to-amber-600',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <rect x="16" y="12" width="32" height="40" rx="4" fill="#FEF3C7" />
        <rect x="22" y="20" width="20" height="3" rx="1.5" fill="#92400E" />
        <rect x="22" y="27" width="18" height="3" rx="1.5" fill="#B45309" />
        <rect x="22" y="34" width="14" height="3" rx="1.5" fill="#B45309" />
        <circle cx="40" cy="43" r="6" fill="#E11D48" />
        <path d="M38 43l1.5 1.5 3-3" stroke="#FFF" strokeWidth="2" strokeLinecap="round" fill="none" />
      </svg>
    ),
  },
  women_rose: {
    bg: 'from-pink-500 via-rose-500 to-purple-600',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <circle cx="32" cy="24" r="11" fill="#FFE4E6" />
        <circle cx="32" cy="24" r="7" fill="#FB7185" />
        <circle cx="32" cy="24" r="3.5" fill="#BE123C" />
        <rect x="30.5" y="35" width="3" height="17" rx="1.5" fill="#4ADE80" />
        <path d="M32 42c-7-2-10 0-12 4 6 2 10 0 12-4Z" fill="#86EFAC" />
        <path d="M32 44c7-2 10 0 12 4-6 2-10 0-12-4Z" fill="#86EFAC" />
      </svg>
    ),
  },
  labour_tools: {
    bg: 'from-orange-500 via-amber-500 to-slate-800',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <circle cx="32" cy="32" r="20" fill="#FEF08A" opacity="0.22" />
        <rect x="29" y="24" width="6" height="28" rx="2" transform="rotate(-35 32 38)" fill="#FDE68A" />
        <rect x="16" y="18" width="20" height="10" rx="2.5" transform="rotate(-35 26 23)" fill="#F8FAFC" />
        <circle cx="44" cy="44" r="6" fill="#FACC15" />
        <circle cx="44" cy="44" r="2.5" fill="#0F172A" />
      </svg>
    ),
  },
  valentine: {
    bg: 'from-rose-500 via-pink-500 to-red-600',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <path
          d="M32 50S12 37.6 12 24.5C12 18.2 16.9 13 23 13c3.9 0 7.4 2.1 9 5.3C33.6 15.1 37.1 13 41 13c6.1 0 11 5.2 11 11.5C52 37.6 32 50 32 50Z"
          fill="#FFFFFF"
        />
        <circle cx="22" cy="21" r="2.2" fill="#FDA4AF" opacity="0.85" />
      </svg>
    ),
  },
  children: {
    bg: 'from-sky-400 via-emerald-400 to-amber-400',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <circle cx="22" cy="24" r="10" fill="#FB7185" />
        <circle cx="42" cy="22" r="9" fill="#FACC15" />
        <circle cx="32" cy="30" r="10" fill="#60A5FA" />
        <path d="M22 34c0 8 8 10 10 18M42 31c0 9-8 12-10 21M32 40v12" stroke="#FFFFFF" strokeWidth="1.8" fill="none" opacity="0.9" />
      </svg>
    ),
  },
  teachers: {
    bg: 'from-indigo-600 via-blue-600 to-teal-500',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <polygon points="32,14 10,25 32,36 54,25" fill="#FDE047" />
        <path d="M20 31v12c0 4 5.5 7 12 7s12-3 12-7V31l-12 6-12-6Z" fill="#FEF3C7" />
        <line x1="50" y1="27" x2="50" y2="42" stroke="#FACC15" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="50" cy="43" r="2.5" fill="#F59E0B" />
      </svg>
    ),
  },
  halloween: {
    bg: 'from-purple-900 via-slate-900 to-orange-600',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <rect x="29" y="13" width="6" height="8" rx="2" fill="#22C55E" />
        <ellipse cx="32" cy="36" rx="20" ry="15" fill="#F97316" />
        <polygon points="22,31 27,26 29,33" fill="#1E1B4B" />
        <polygon points="42,31 37,26 35,33" fill="#1E1B4B" />
        <path d="M22 41c4 5 16 5 20 0l-4 1-3-2-3 2-3-2-3 2z" fill="#FEF08A" />
      </svg>
    ),
  },
};

export const HolidayArtwork: React.FC<HolidayArtworkProps> = ({ art, className = 'w-10 h-10 rounded-xl' }) => {
  const theme = ART_THEMES[art] || ART_THEMES.new_year;
  return (
    <div
      aria-hidden="true"
      className={`bg-gradient-to-br ${theme.bg} p-1 shadow-sm shrink-0 overflow-hidden ${className}`}
    >
      {theme.render()}
    </div>
  );
};
