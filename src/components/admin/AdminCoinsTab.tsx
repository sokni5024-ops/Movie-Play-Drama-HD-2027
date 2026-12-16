import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Coins,
  Copy,
  Film,
  Gift,
  History,
  Minus,
  Plus,
  Search,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  adjustUserWalletCoinsAdmin,
  formatRelativeDate,
  saveChannelSettings,
} from '../../lib/firestoreService';
import type { ChannelSettings, ReferralRecord, UserWallet } from '../../types/models';

interface AdminCoinsTabProps {
  settings: ChannelSettings;
  wallets: UserWallet[];
  referrals: ReferralRecord[];
  onJumpToMovies?: () => void;
}

const REWARD_PRESETS = [5, 10, 20, 50, 100];

export const AdminCoinsTab: React.FC<AdminCoinsTabProps> = ({
  settings,
  wallets,
  referrals,
  onJumpToMovies,
}) => {
  const [referralEnabled, setReferralEnabled] = useState(settings.referralEnabled !== false);
  const [rewardCoins, setRewardCoins] = useState(settings.referralRewardCoins ?? 10);
  const [welcomeCoins, setWelcomeCoins] = useState(settings.referralWelcomeCoins ?? 0);
  const [coinLabel, setCoinLabel] = useState(settings.coinLabel || 'កាក់មាស');
  const [savingConfig, setSavingConfig] = useState(false);
  const [configMsg, setConfigMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [expandedWalletCode, setExpandedWalletCode] = useState<string | null>(null);
  const [adjustAmount, setAdjustAmount] = useState<number>(10);
  const [adjustNote, setAdjustNote] = useState<string>('');
  const [adjustBusyCode, setAdjustBusyCode] = useState<string | null>(null);
  const [adjustFeedback, setAdjustFeedback] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Sync local form if Firestore settings update from another tab/admin
  useEffect(() => {
    setReferralEnabled(settings.referralEnabled !== false);
    setRewardCoins(settings.referralRewardCoins ?? 10);
    setWelcomeCoins(settings.referralWelcomeCoins ?? 0);
    setCoinLabel(settings.coinLabel || 'កាក់មាស');
  }, [
    settings.referralEnabled,
    settings.referralRewardCoins,
    settings.referralWelcomeCoins,
    settings.coinLabel,
  ]);

  const activeCoinLabel = (coinLabel || settings.coinLabel || 'កាក់មាស').trim() || 'កាក់មាស';

  const stats = useMemo(() => {
    let totalBalance = 0;
    let totalEarned = 0;
    let totalSpent = 0;
    let totalUnlocked = 0;
    for (const w of wallets) {
      totalBalance += w.balance || 0;
      totalEarned += w.totalEarned || 0;
      totalSpent += w.totalSpent || 0;
      totalUnlocked += w.unlockedItems?.length || 0;
    }
    return {
      walletCount: wallets.length,
      referralCount: referrals.length,
      totalBalance,
      totalEarned,
      totalSpent,
      totalUnlocked,
    };
  }, [wallets, referrals]);

  const filteredWallets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return wallets;
    return wallets.filter(
      (w) =>
        w.walletCode.toLowerCase().includes(q) ||
        (w.deviceId || '').toLowerCase().includes(q) ||
        (w.referredByCode || '').toLowerCase().includes(q)
    );
  }, [wallets, searchQuery]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setConfigMsg(null);
    try {
      await saveChannelSettings({
        ...settings,
        referralEnabled,
        referralRewardCoins: Math.max(0, Math.min(100000, Math.floor(Number(rewardCoins) || 0))),
        referralWelcomeCoins: Math.max(0, Math.min(100000, Math.floor(Number(welcomeCoins) || 0))),
        coinLabel: activeCoinLabel,
      });
      setConfigMsg({
        type: 'ok',
        text: 'បានរក្សាទុកការកំណត់កាក់មាស និងរង្វាន់ណែនាំមិត្តភក្តិជោគជ័យ (Saved to Firestore)។',
      });
    } catch (err) {
      setConfigMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save Gold Coin settings.',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAdjustCoins = async (wallet: UserWallet, direction: 'add' | 'deduct') => {
    const absAmount = Math.max(1, Math.floor(Number(adjustAmount) || 0));
    if (absAmount <= 0) return;
    setAdjustBusyCode(wallet.walletCode);
    setAdjustFeedback(null);
    try {
      const delta = direction === 'add' ? absAmount : -absAmount;
      await adjustUserWalletCoinsAdmin({
        wallet,
        delta,
        note:
          adjustNote.trim() ||
          (direction === 'add' ? 'Admin បន្ថែមកាក់មាស' : 'Admin កាត់កាក់មាស'),
      });
      setAdjustNote('');
      setAdjustFeedback(
        `${direction === 'add' ? '+' : '-'}${absAmount} ${activeCoinLabel} updated for ${wallet.walletCode}`
      );
    } catch (err) {
      setAdjustFeedback(err instanceof Error ? err.message : 'Failed to update wallet.');
    } finally {
      setAdjustBusyCode(null);
    }
  };

  const handleCopyCode = (code: string) => {
    void navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1600);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Coins className="w-5 h-5 text-amber-500" />
            <span>Gold Coins &amp; Invite Friends Manager</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            កំណត់ចំនួនកាក់មាសពេលអ្នកប្រើប្រាស់ណែនាំមិត្តភក្តិ គ្រប់គ្រងកាបូបលុយកាក់មាស និងតាមដានរបាយការណ៍ប្រើប្រាស់។
          </p>
        </div>
        {onJumpToMovies && (
          <button
            type="button"
            onClick={onJumpToMovies}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold shadow-sm transition-colors self-start sm:self-auto"
          >
            <Film className="w-4 h-4" />
            <span>កំណត់តម្លៃកាក់លើវីដេអូ (Set Video Coin Price)</span>
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>User Wallets</span>
            <Wallet className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-slate-900 dark:text-white">
            {stats.walletCount.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            កាបូបអ្នកប្រើប្រាស់សរុប
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Friends Invited</span>
            <Users className="w-4 h-4 text-[#0088CC] dark:text-[#2AABEE]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-slate-900 dark:text-white">
            {stats.referralCount.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            ការណែនាំមិត្តភក្តិជោគជ័យ
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Coins Issued</span>
            <Gift className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
            {stats.totalEarned.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {activeCoinLabel} សរុបបានផ្តល់ (នៅសល់ {stats.totalBalance.toLocaleString()})
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Coins Spent</span>
            <Sparkles className="w-4 h-4 text-purple-500" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-amber-600 dark:text-amber-400">
            {stats.totalSpent.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            ដោះសោវីដេអូសរុប {stats.totalUnlocked.toLocaleString()} ដង
          </div>
        </div>
      </div>

      {/* Referral Reward & Gold Coin Settings */}
      <form
        onSubmit={(e) => void handleSaveConfig(e)}
        className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-5 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-amber-500" />
              <span>ការកំណត់រង្វាន់ណែនាំមិត្តភក្តិ (Referral Reward Settings)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              អ្នកប្រើប្រាស់ម្នាក់ណែនាំមិត្តភក្តិថ្មីបាន ១ នាក់ តាមតំណលីងផ្ទាល់ខ្លួន នឹងទទួលបានកាក់មាសដោយស្វ័យប្រវត្តិ។
            </p>
          </div>
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0E1621]">
            <input
              type="checkbox"
              checked={referralEnabled}
              onChange={(e) => setReferralEnabled(e.target.checked)}
              className="w-4 h-4 accent-amber-500 rounded"
            />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {referralEnabled ? 'ប្រព័ន្ធណែនាំកំពុងបើក (Enabled)' : 'បានបិទបណ្តោះអាសន្ន (Paused)'}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Reward per invited friend */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              រង្វាន់កាក់មាស / មិត្តភក្តិ ១ នាក់ (Reward per 1 Friend)
            </label>
            <input
              type="number"
              min={0}
              max={100000}
              value={rewardCoins}
              onChange={(e) => setRewardCoins(Math.max(0, Number(e.target.value) || 0))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <div className="flex flex-wrap gap-1.5">
              {REWARD_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRewardCoins(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border transition-colors ${
                    rewardCoins === preset
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                  }`}
                >
                  +{preset}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Welcome Bonus for the invited friend */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              កាក់ស្វាគមន៍សម្រាប់មិត្តថ្មី (Welcome Bonus for Friend)
            </label>
            <input
              type="number"
              min={0}
              max={100000}
              value={welcomeCoins}
              onChange={(e) => setWelcomeCoins(Math.max(0, Number(e.target.value) || 0))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              ដាក់ 0 បើផ្តល់កាក់មាសឱ្យតែអ្នកណែនាំ ឬដាក់ចំនួន (ឧ. 5) ដើម្បីលើកទឹកចិត្តមិត្តភក្តិថ្មីផង។
            </p>
          </div>

          {/* Coin Display Name */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              ឈ្មោះកាក់បង្ហាញលើវេបសាយ (Coin Display Label)
            </label>
            <input
              type="text"
              maxLength={40}
              value={coinLabel}
              onChange={(e) => setCoinLabel(e.target.value)}
              placeholder="កាក់មាស"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              បង្ហាញលើប៊ូតុង Invite Friends, កាបូបលុយ និងតម្លៃដោះសោវីដេអូ។
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div className="text-xs">
            {configMsg ? (
              <span
                className={
                  configMsg.type === 'ok'
                    ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                    : 'text-rose-500 font-medium'
                }
              >
                {configMsg.text}
              </span>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">
                បច្ចុប្បន្ន: ណែនាំ ១ នាក់ ={' '}
                <strong className="text-amber-600 dark:text-amber-400">
                  +{rewardCoins} {activeCoinLabel}
                </strong>
                {welcomeCoins > 0 ? ` (មិត្តថ្មីទទួលបាន +${welcomeCoins} ${activeCoinLabel})` : ''}
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={savingConfig}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0077B3] text-white text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            {savingConfig ? 'Saving...' : 'Save Gold Coin Settings'}
          </button>
        </div>
      </form>

      {/* User Wallets & Manual Coin Adjustments */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Wallet className="w-4 h-4 text-amber-500" />
              <span>កាបូបលុយកាក់មាសអ្នកប្រើប្រាស់ ({wallets.length})</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              ពិនិត្យសមតុល្យ ប្រវត្តិប្រើប្រាស់ ឬបន្ថែម/កាត់កាក់មាសជូនអ្នកប្រើប្រាស់ដោយផ្ទាល់។
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ស្វែងរកកូដកាបូប GLD-..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0088CC]"
            />
          </div>
        </div>

        {adjustFeedback && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
            {adjustFeedback}
          </div>
        )}

        {filteredWallets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/10 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            មិនទាន់មានកាបូបអ្នកប្រើប្រាស់នៅឡើយទេ (Wallets appear automatically when viewers visit the channel)។
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredWallets.map((wallet) => {
              const isExpanded = expandedWalletCode === wallet.walletCode;
              const isBusy = adjustBusyCode === wallet.walletCode;
              return (
                <div
                  key={wallet.walletCode}
                  className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0E1621]/70 overflow-hidden"
                >
                  <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="text-xs sm:text-sm font-mono font-bold text-slate-900 dark:text-white">
                          {wallet.walletCode}
                        </code>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(wallet.walletCode)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-white/10 text-[10px] font-medium text-slate-700 dark:text-slate-200"
                        >
                          {copiedCode === wallet.walletCode ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          {copiedCode === wallet.walletCode ? 'Copied' : 'Copy'}
                        </button>
                        {wallet.referredByCode && (
                          <span className="text-[11px] px-2 py-0.5 rounded-md bg-[#0088CC]/10 text-[#0088CC] dark:text-[#2AABEE] font-medium">
                            Invited by {wallet.referredByCode}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>
                          ណែនាំបាន: <strong className="text-slate-800 dark:text-slate-200">{wallet.referralCount || 0}</strong> នាក់
                        </span>
                        <span>
                          រកបានសរុប: <strong className="text-emerald-600 dark:text-emerald-400">+{wallet.totalEarned || 0}</strong>
                        </span>
                        <span>
                          បានចំណាយ: <strong className="text-rose-500">-{wallet.totalSpent || 0}</strong>
                        </span>
                        <span>
                          វីដេអូដោះសោ: <strong className="text-slate-800 dark:text-slate-200">{wallet.unlockedItems?.length || 0}</strong>
                        </span>
                        <span>{formatRelativeDate(wallet.updatedAt || wallet.createdAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between md:justify-end gap-3 shrink-0">
                      <div className="text-right">
                        <div className="text-base font-mono font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                          <Coins className="w-4 h-4" />
                          <span>{(wallet.balance || 0).toLocaleString()}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {activeCoinLabel}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedWalletCode(isExpanded ? null : wallet.walletCode)
                        }
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#17212B] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-500/60"
                      >
                        {isExpanded ? 'Close' : 'Manage / Report'}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-slate-200 dark:border-white/10 p-4 bg-white dark:bg-[#17212B] space-y-4">
                      {/* Manual Add / Deduct Coins */}
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          បន្ថែម ឬកាត់កាក់មាសដោយផ្ទាល់ (Manual Adjust — Logged to User&apos;s Report)
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="number"
                            min={1}
                            max={100000}
                            value={adjustAmount}
                            onChange={(e) =>
                              setAdjustAmount(Math.max(1, Number(e.target.value) || 1))
                            }
                            className="w-full sm:w-28 px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-xs font-mono font-bold"
                            placeholder="Amount"
                          />
                          <input
                            type="text"
                            maxLength={120}
                            value={adjustNote}
                            onChange={(e) => setAdjustNote(e.target.value)}
                            className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] text-xs"
                            placeholder="មូលហេតុ (ឧ. រង្វាន់ពិសេស / Bonus event)..."
                          />
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAdjustCoins(wallet, 'add')}
                              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAdjustCoins(wallet, 'deduct')}
                              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
                            >
                              <Minus className="w-3.5 h-3.5" />
                              Deduct
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* User Recent Transactions */}
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <History className="w-3.5 h-3.5 text-slate-400" />
                          <span>ប្រវត្តិកាក់មាសថ្មីៗ ({wallet.recentTransactions?.length || 0})</span>
                        </div>
                        {!wallet.recentTransactions || wallet.recentTransactions.length === 0 ? (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            មិនទាន់មានប្រតិបត្តិការនៅឡើយទេ។
                          </p>
                        ) : (
                          <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 dark:divide-white/10 rounded-xl border border-slate-200 dark:border-white/10">
                            {wallet.recentTransactions.slice(0, 15).map((tx) => {
                              const isPositive = tx.amount >= 0;
                              return (
                                <div
                                  key={tx.id}
                                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    {isPositive ? (
                                      <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                    ) : (
                                      <ArrowUpRight className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                    )}
                                    <span className="truncate text-slate-800 dark:text-slate-200">
                                      {tx.title}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-3 shrink-0">
                                    <span
                                      className={`font-mono font-bold ${
                                        isPositive
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-rose-500'
                                      }`}
                                    >
                                      {isPositive ? `+${tx.amount}` : tx.amount}
                                    </span>
                                    <span className="text-[10px] text-slate-400">
                                      {formatRelativeDate(tx.createdAtMs)}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Referral Claims Log */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-5 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0088CC] dark:text-[#2AABEE]" />
            <span>របាយការណ៍ការណែនាំមិត្តភក្តិថ្មីៗ ({referrals.length})</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            ការណែនាំម្នាក់ៗត្រូវបានការពារមិនឱ្យបន្លំ (1 Device = 1 Claim, ហាមណែនាំខ្លួនឯង)។
          </p>
        </div>

        {referrals.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/10 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            មិនទាន់មានកំណត់ត្រាណែនាំមិត្តភក្តិនៅឡើយទេ។
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-semibold">អ្នកណែនាំ (Inviter)</th>
                  <th className="py-2 px-3 font-semibold">មិត្តភក្តិថ្មី (Invited)</th>
                  <th className="py-2 px-3 font-semibold">រង្វាន់អ្នកណែនាំ</th>
                  <th className="py-2 px-3 font-semibold">កាក់ស្វាគមន៍</th>
                  <th className="py-2 pl-3 font-semibold text-right">ពេលវេលា</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                {referrals.map((ref) => (
                  <tr key={ref.id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 dark:text-white">
                      {ref.referrerWalletCode}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                      {ref.referredWalletCode}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      +{ref.rewardCoins} {activeCoinLabel}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                      {ref.welcomeCoins > 0 ? `+${ref.welcomeCoins}` : '—'}
                    </td>
                    <td className="py-2.5 pl-3 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatRelativeDate(ref.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
