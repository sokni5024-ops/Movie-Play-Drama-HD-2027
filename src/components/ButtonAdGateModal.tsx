import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Crown, Sparkles, Timer, X } from 'lucide-react';
import {
  getButtonAdGateEntry,
  markButtonAdGateCompleted,
  pickButtonGateCreatives,
} from '../lib/buttonAdGates';
import { AdBannerCard, PromoVideoCard, SponsorBannerCard } from './AdCreativeSlot';
import type {
  AdItem,
  ButtonAdGateKey,
  ButtonAdGateRule,
  PromoVideoItem,
  SponsorItem,
} from '../types/models';

interface ButtonAdGateModalProps {
  open: boolean;
  gateKey: ButtonAdGateKey | null;
  rule: ButtonAdGateRule | null;
  ads: AdItem[];
  sponsors: SponsorItem[];
  promoVideos: PromoVideoItem[];
  rotationEpoch: number;
  previewMode?: boolean;
  onClickAd: (ad: AdItem) => void;
  onClickSponsor: (sponsor: SponsorItem) => void;
  onClickPromo: (promo: PromoVideoItem) => void;
  onOpenVip: () => void;
  onProceed: () => void;
  onClose: () => void;
}

export const ButtonAdGateModal: React.FC<ButtonAdGateModalProps> = ({
  open,
  gateKey,
  rule,
  ads,
  sponsors,
  promoVideos,
  rotationEpoch,
  previewMode = false,
  onClickAd,
  onClickSponsor,
  onClickPromo,
  onOpenVip,
  onProceed,
  onClose,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(0);

  const entry = useMemo(
    () => (gateKey ? getButtonAdGateEntry(gateKey) : null),
    [gateKey]
  );

  const creatives = useMemo(() => {
    if (!rule) return { ad: null, sponsor: null, promo: null };
    return pickButtonGateCreatives(rule, ads, sponsors, promoVideos, rotationEpoch);
  }, [rule, ads, sponsors, promoVideos, rotationEpoch]);

  useEffect(() => {
    if (!open || !rule) return;
    setSecondsLeft(Math.max(0, Math.floor(Number(rule.countdownSeconds) || 0)));
  }, [open, gateKey, rule?.countdownSeconds]);

  useEffect(() => {
    if (!open || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, secondsLeft]);

  if (!open || !gateKey || !rule || !entry) return null;

  const hasAnyCreative = Boolean(creatives.ad || creatives.sponsor || creatives.promo);
  const canProceed = secondsLeft <= 0;

  const handleContinue = () => {
    if (!canProceed) return;
    if (!previewMode) {
      markButtonAdGateCompleted(gateKey);
    }
    onProceed();
  };

  return (
    <div
      className="fixed inset-0 z-[58] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Sponsor gate for ${entry.labelEn}`}
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141821] shadow-2xl flex flex-col">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-white/95 dark:bg-[#141821]/95 backdrop-blur-md border-b border-slate-100 dark:border-white/[0.08]">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FF2E4D]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{previewMode ? 'Preview · Ads & Promo Gate' : 'ផ្ទាំងផ្សព្វផ្សាយ · Sponsored'}</span>
            </div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate mt-0.5">
              {entry.labelKm}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ad gate"
            className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-slate-100 dark:bg-[#0B0D12] border border-slate-200/80 dark:border-white/[0.08]">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Timer className={`w-4 h-4 ${canProceed ? 'text-emerald-500' : 'text-[#FF2E4D]'}`} />
              {canProceed ? (
                <span className="text-emerald-600 dark:text-emerald-400">
                  រួចរាល់! អ្នកអាចបន្តទៅ {entry.labelEn} បានឥឡូវនេះ
                </span>
              ) : (
                <span>
                  សូមរង់ចាំ <strong className="font-mono text-[#FF2E4D]">{secondsLeft}s</strong> ដើម្បីបើក {entry.labelEn}
                </span>
              )}
            </div>

            {!previewMode && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenVip();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-[11px] font-bold whitespace-nowrap"
              >
                <Crown className="w-3 h-3" />
                <span>រំលង Ads (VIP)</span>
              </button>
            )}
          </div>

          {hasAnyCreative ? (
            (() => {
              const count =
                (creatives.promo ? 1 : 0) +
                (creatives.ad ? 1 : 0) +
                (creatives.sponsor ? 1 : 0);
              const gridClass =
                count === 1
                  ? 'max-w-[260px] mx-auto w-full'
                  : count === 2
                  ? 'grid grid-cols-2 gap-3 items-stretch'
                  : 'grid grid-cols-2 sm:grid-cols-3 gap-3 items-stretch';
              return (
                <div className={gridClass}>
                  {creatives.promo && (
                    <PromoVideoCard
                      promo={creatives.promo}
                      variant="card"
                      onClickPromo={onClickPromo}
                    />
                  )}
                  {creatives.ad && (
                    <AdBannerCard
                      ad={creatives.ad}
                      variant="card"
                      onClickAd={onClickAd}
                      onOpenVip={() => {
                        onClose();
                        onOpenVip();
                      }}
                    />
                  )}
                  {creatives.sponsor && (
                    <SponsorBannerCard
                      sponsor={creatives.sponsor}
                      variant="card"
                      onClickSponsor={onClickSponsor}
                    />
                  )}
                </div>
              );
            })()
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0B0D12] p-6 text-center space-y-1.5">
              <Sparkles className="w-6 h-6 text-[#FF2E4D] mx-auto" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                មិនទាន់មាន Ads / Sponsor / Promotion Video សកម្មទេ
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                សូមបន្ថែម ឬបើកដំណើរការ Ads / Promo Videos ក្នុង Admin Manager ជាមុនសិន។
              </p>
            </div>
          )}

          {/* Action Footer */}
          <div className="pt-1 flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-3 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0B0D12] hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              បិទ
            </button>
            <button
              type="button"
              disabled={!canProceed}
              onClick={handleContinue}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#FF2E4D] hover:bg-[#E6203E] disabled:bg-slate-300 dark:disabled:bg-white/10 disabled:text-slate-500 text-white text-xs sm:text-sm font-bold transition-colors"
            >
              {canProceed ? (
                <>
                  <span>បន្តទៅ {entry.labelEn}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </>
              ) : (
                <span>រង់ចាំ {secondsLeft}s...</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
