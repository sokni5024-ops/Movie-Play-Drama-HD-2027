import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Coins,
  Copy,
  Film,
  Gift,
  History,
  KeyRound,
  Share2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { lookupWalletByCode } from '../lib/firestoreService';
import { saveWalletCode } from '../lib/deviceVip';
import { SocialInviteShareBar } from './SocialInviteShareBar';
import type { ChannelSettings, Movie, UserWallet } from '../types/models';

export type WalletModalTab = 'invite' | 'report' | 'restore';

interface CoinWalletModalProps {
  isOpen: boolean;
  initialTab?: WalletModalTab;
  onClose: () => void;
  settings: ChannelSettings;
  walletCode: string;
  wallet: UserWallet | null;
  movies: Movie[];
  onWalletCodeChange: (nextCode: string, restoredWallet: UserWallet) => void;
  onSelectMovieId: (movieId: string) => void;
}

export const CoinWalletModal: React.FC<CoinWalletModalProps> = ({
  isOpen,
  initialTab = 'invite',
  onClose,
  settings,
  walletCode,
  wallet,
  movies,
  onWalletCodeChange,
  onSelectMovieId,
}) => {
  const [tab, setTab] = useState<WalletModalTab>(initialTab);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [restoreInput, setRestoreInput] = useState('');
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreSuccess, setRestoreSuccess] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setRestoreError(null);
      setRestoreSuccess(null);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const coinLabel = settings.coinLabel || 'កាក់មាស';
  const referralEnabled = settings.referralEnabled !== false;
  const rewardCoins = Math.max(0, Number(settings.referralRewardCoins ?? 10) || 0);
  const welcomeCoins = Math.max(0, Number(settings.referralWelcomeCoins ?? 0) || 0);

  const balance = wallet?.balance || 0;
  const totalEarned = wallet?.totalEarned || 0;
  const totalSpent = wallet?.totalSpent || 0;
  const referralCount = wallet?.referralCount || 0;
  const unlockedItems = wallet?.unlockedItems || [];
  const transactions = wallet?.recentTransactions || [];

  const shareOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const inviteLink = `${shareOrigin}/?ref=${walletCode}`;

  const handleCopyInviteLink = () => {
    void navigator.clipboard.writeText(inviteLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: settings.channelName,
          text: `Watch free HD movies & series on ${settings.channelName}!`,
          url: inviteLink,
        });
        return;
      } catch {
        // User cancelled share; fall through to copy
      }
    }
    handleCopyInviteLink();
  };

  const handleCopyWalletCode = () => {
    void navigator.clipboard.writeText(walletCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleRestoreWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = restoreInput.trim().toUpperCase();
    if (!cleaned) return;
    setRestoreBusy(true);
    setRestoreError(null);
    setRestoreSuccess(null);
    try {
      const found = await lookupWalletByCode(cleaned);
      if (!found) {
        setRestoreError('Wallet code not found. Double-check your code (e.g. GLD-XXXX-XXXX).');
        return;
      }
      saveWalletCode(found.walletCode);
      onWalletCodeChange(found.walletCode, found);
      setRestoreInput('');
      setRestoreSuccess(
        `Restored wallet ${found.walletCode} (${found.balance.toLocaleString()} ${coinLabel})!`
      );
    } catch {
      setRestoreError('Could not restore wallet right now. Please try again.');
    } finally {
      setRestoreBusy(false);
    }
  };

  const resolveUnlockedLabel = (key: string): { movieId: string; label: string } => {
    if (key.startsWith('movie:')) {
      const movieId = key.slice('movie:'.length);
      const found = movies.find((m) => m.id === movieId);
      return {
        movieId,
        label: found ? found.khmerTitle || found.title : `Movie (${movieId})`,
      };
    }
    if (key.startsWith('ep:')) {
      const rest = key.slice('ep:'.length);
      const sep = rest.indexOf(':');
      const movieId = sep >= 0 ? rest.slice(0, sep) : rest;
      const epId = sep >= 0 ? rest.slice(sep + 1) : '';
      const found = movies.find((m) => m.id === movieId);
      const ep = found?.episodes?.find((e) => e.id === epId);
      return {
        movieId,
        label: found
          ? `${found.khmerTitle || found.title}${ep ? ` · ${ep.title}` : ''}`
          : `Episode (${epId})`,
      };
    }
    return { movieId: '', label: key };
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Gold Coin Wallet and Invite Friends"
    >
      <div className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-slate-50 dark:bg-[#17212B] border border-slate-200 dark:border-white/10 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 bg-white/95 dark:bg-[#17212B]/95 backdrop-blur border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                កាបូបកាក់មាស &amp; ណែនាំមិត្តភក្តិ
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Viewer Wallet · Gold Coins &amp; Usage Report
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Gold Balance Hero Card */}
          <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-amber-800 dark:text-amber-300">
                  សមតុល្យកាក់មាសបច្ចុប្បន្ន · Current Balance
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {balance.toLocaleString()}
                  </span>
                  <span className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                    {coinLabel}
                  </span>
                </div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-md shrink-0">
                <Coins className="w-6 h-6" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-amber-500/20 text-center">
              <div className="rounded-xl bg-white/75 dark:bg-[#0E1621]/70 p-2.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">មិត្តភក្តិបានណែនាំ</div>
                <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {referralCount.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl bg-white/75 dark:bg-[#0E1621]/70 p-2.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">ទទួលបានសរុប</div>
                <div className="text-sm font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                  +{totalEarned.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl bg-white/75 dark:bg-[#0E1621]/70 p-2.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">បានប្រើសរុប</div>
                <div className="text-sm font-bold font-mono tabular-nums text-rose-500 mt-0.5">
                  -{totalSpent.toLocaleString()}
                </div>
              </div>
            </div>
          </div>

          {/* 3 Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white dark:bg-[#0E1621] border border-slate-200 dark:border-white/10">
            {(
              [
                { id: 'invite', label: 'ណែនាំមិត្តភក្តិ', icon: <UserPlus className="w-3.5 h-3.5" /> },
                { id: 'report', label: 'របាយការណ៍', icon: <History className="w-3.5 h-3.5" /> },
                { id: 'restore', label: 'កូដកាបូប', icon: <KeyRound className="w-3.5 h-3.5" /> },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-colors ${
                  tab === item.id
                    ? 'bg-[#0088CC] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </div>

          {/* TAB 1: INVITE FRIENDS */}
          {tab === 'invite' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0E1621] p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Gift className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {referralEnabled
                        ? `ណែនាំមិត្តភក្តិ ១ នាក់ ទទួលបាន +${rewardCoins} ${coinLabel}`
                        : 'កម្មវិធីណែនាំមិត្តភក្តិត្រូវបានផ្អាកបណ្តោះអាសន្ន'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {referralEnabled
                        ? `ចែករំលែកតំណភ្ជាប់ផ្ទាល់ខ្លួនរបស់អ្នកទៅមិត្តភក្តិ។ ពេលមិត្តភក្តិថ្មីចូលមើលតាមតំណនេះ អ្នកនឹងទទួលបាន +${rewardCoins} ${coinLabel} ដោយស្វ័យប្រវត្តិ ដើម្បីដោះសោរឿងជាប់កាក់មាស!${
                            welcomeCoins > 0
                              ? ` (មិត្តភក្តិថ្មីក៏ទទួលបាន +${welcomeCoins} ${coinLabel} ផងដែរ!)`
                              : ''
                          }`
                        : 'Admin has paused referral rewards temporarily. You can still use existing Gold Coins in your wallet.'}
                    </p>
                  </div>
                </div>

                {/* Personal Referral Link */}
                <div className="space-y-2 pt-2">
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    តំណភ្ជាប់ណែនាំមិត្តភក្តិរបស់អ្នក (Your Invite Link)
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={inviteLink}
                      className="flex-1 min-w-0 px-3 py-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#17212B] text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={handleCopyInviteLink}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0077B3] text-white text-xs font-semibold shrink-0 min-h-[42px]"
                    >
                      {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copiedLink ? 'Copied' : 'Copy'}
                    </button>
                  </div>

                  {/* Social Quick Share Grid: Facebook / Telegram / WhatsApp / X */}
                  <div className="pt-2 space-y-2">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      ចែករំលែករហ័សតាមបណ្តាញសង្គម (Share Directly)
                    </div>
                    <SocialInviteShareBar
                      inviteLink={inviteLink}
                      channelName={settings.channelName}
                      rewardCoins={rewardCoins}
                      coinLabel={coinLabel}
                      welcomeCoins={welcomeCoins}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-bold transition-colors"
                  >
                    <Share2 className="w-4 h-4" />
                    ចែករំលែកតាមកម្មវិធីផ្សេងទៀត (More Share Options)
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white/60 dark:bg-[#0E1621]/50 p-3.5 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                <div className="font-semibold text-slate-700 dark:text-slate-200">
                  របៀបទទួលបានកាក់មាស (How it works):
                </div>
                <p>1. ចុចប៊ូតុង Facebook, Telegram, WhatsApp, X ឬ Copy តំណភ្ជាប់ផ្ញើទៅមិត្តភក្តិ។</p>
                <p>2. ពេលមិត្តភក្តិថ្មីបើកវេបសាយតាមតំណរបស់អ្នក កាក់មាសនឹងចូលកាបូបអ្នកភ្លាមៗដោយស្វ័យប្រវត្តិ។</p>
                <p>3. ប្រើកាក់មាសដើម្បីដោះសោរឿង ឬភាគរឿងដែលជាប់កាក់មាស ហើយទស្សនាបានរហូត!</p>
              </div>
            </div>
          )}

          {/* TAB 2: USAGE REPORT & TRANSACTION HISTORY */}
          {tab === 'report' && (
            <div className="space-y-4">
              {/* Unlocked Videos Summary */}
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0E1621] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <Film className="w-4 h-4 text-[#0088CC] dark:text-[#2AABEE]" />
                    <span>វីដេអូដែលអ្នកបានដោះសោ ({unlockedItems.length})</span>
                  </h3>
                  <span className="text-[11px] text-slate-500">Unlocked Videos</span>
                </div>
                {unlockedItems.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    មិនទាន់មានវីដេអូដែលបានដោះសោដោយកាក់មាសនៅឡើយទេ។
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {unlockedItems.map((key) => {
                      const info = resolveUnlockedLabel(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            if (info.movieId) {
                              onClose();
                              onSelectMovieId(info.movieId);
                            }
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#17212B] hover:border-[#2AABEE]/50 border border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                            {info.label}
                          </span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold shrink-0">
                            Watch →
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Transaction History Ledger */}
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0E1621] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <History className="w-4 h-4 text-amber-500" />
                    <span>របាយការណ៍ប្រើប្រាស់កាក់មាស (Usage Report)</span>
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500">
                    {transactions.length} records
                  </span>
                </div>

                {transactions.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    មិនទាន់មានប្រវត្តិចំណូល ឬចំណាយកាក់មាសនៅឡើយទេ។ ចាប់ផ្តើមណែនាំមិត្តភក្តិដើម្បីទទួលបានកាក់មាស!
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-white/10 max-h-64 overflow-y-auto">
                    {transactions.map((tx) => {
                      const isPositive = tx.amount >= 0;
                      return (
                        <div
                          key={tx.id}
                          className="py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isPositive
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-rose-500/15 text-rose-500'
                              }`}
                            >
                              {isPositive ? (
                                <ArrowDownLeft className="w-4 h-4" />
                              ) : (
                                <ArrowUpRight className="w-4 h-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {tx.title}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {tx.type === 'referral_reward'
                                  ? 'ណែនាំមិត្តភក្តិ'
                                  : tx.type === 'welcome_bonus'
                                  ? 'កាដូស្វាគមន៍'
                                  : tx.type === 'video_unlock'
                                  ? 'ដោះសោវីដេអូ'
                                  : tx.type === 'admin_grant'
                                  ? 'Admin បន្ថែមកាក់'
                                  : 'កែតម្រូវដោយ Admin'}
                                {' · '}
                                {new Date(tx.createdAtMs).toLocaleString(undefined, {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </div>
                            </div>
                          </div>
                          <div
                            className={`text-xs font-mono font-bold whitespace-nowrap shrink-0 ${
                              isPositive
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-500'
                            }`}
                          >
                            {isPositive ? `+${tx.amount}` : tx.amount} {coinLabel}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: WALLET RECOVERY CODE */}
          {tab === 'restore' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0E1621] p-4 space-y-2.5">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  កូដកាបូបផ្ទាល់ខ្លួនរបស់អ្នក (Your Wallet Recovery Code)
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  រក្សាទុកកូដនេះដើម្បីស្តារកាក់មាស និងវីដេអូដែលបានដោះសោឡើងវិញ ប្រសិនបើអ្នកប្តូរទូរស័ព្ទ ឬលុប Cache (មិនចាំបាច់បង្កើតគណនីទេ)។
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-[#17212B] border border-slate-200 dark:border-white/10 font-mono text-sm font-bold text-slate-900 dark:text-white tracking-wider">
                    {walletCode}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyWalletCode}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-900 dark:bg-white/10 text-white text-xs font-semibold shrink-0"
                  >
                    {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copiedCode ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              <form
                onSubmit={handleRestoreWallet}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0E1621] p-4 space-y-3"
              >
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  ស្តារកាបូបពីឧបករណ៍ផ្សេង (Restore Existing Wallet)
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={restoreInput}
                    onChange={(e) => setRestoreInput(e.target.value.toUpperCase())}
                    placeholder="GLD-XXXX-XXXX"
                    className="flex-1 min-w-0 px-3.5 py-2.5 text-sm font-mono uppercase rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#17212B]"
                  />
                  <button
                    type="submit"
                    disabled={restoreBusy || !restoreInput.trim()}
                    className="px-4 py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0077B3] text-white text-xs font-semibold disabled:opacity-50 shrink-0"
                  >
                    {restoreBusy ? 'Checking...' : 'Restore'}
                  </button>
                </div>
                {restoreError && <p className="text-xs text-rose-500">{restoreError}</p>}
                {restoreSuccess && (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    {restoreSuccess}
                  </p>
                )}
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
