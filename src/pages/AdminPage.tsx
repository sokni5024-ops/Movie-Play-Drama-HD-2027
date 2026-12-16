import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ArrowLeft,
  Bell,
  Check,
  Coins,
  Copy,
  Crown,
  Database,
  Download,
  ExternalLink,
  Film,
  Flame,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { ACTIVE_FIREBASE_PROJECT_ID, auth, googleProvider } from '../lib/firebase';
import {
  downloadSnapshotAsJson,
  isScheduledBackupDue,
  markAutoBackupCompleted,
  saveSnapshotToIndexedDb,
} from '../lib/backupEngine';
import {
  exportFullFirestoreBackup,
  getEstimatedStorageFromData,
  subscribeAds,
  subscribeAllCoinTopUpRequestsAdmin,
  subscribeAllReferralsAdmin,
  subscribeAllVipPassesAdmin,
  subscribeAllVipRequestsAdmin,
  subscribeAllWalletsAdmin,
  subscribeAnnouncements,
  subscribeChannelSettings,
  subscribeDistroKidCards,
  subscribeMovies,
  subscribePromoVideos,
  subscribeSponsors,
} from '../lib/firestoreService';
import { getQuotaUsage, type DailyQuotaUsage } from '../lib/quotaGuard';
import { DEFAULT_CHANNEL_SETTINGS } from '../lib/seedData';
import { AdminBackupSettingsTab } from '../components/admin/AdminBackupSettingsTab';
import { AdminCoinEventTab } from '../components/admin/AdminCoinEventTab';
import { AdminCoinsTab } from '../components/admin/AdminCoinsTab';
import { AdminDashboardTab } from '../components/admin/AdminDashboardTab';
import { AdminMonetizationTab } from '../components/admin/AdminMonetizationTab';
import { AdminMoviesTab } from '../components/admin/AdminMoviesTab';
import { AdminNotificationsTab } from '../components/admin/AdminNotificationsTab';
import { AdminVipTab } from '../components/admin/AdminVipTab';
import { evaluateCoinDiscountEvent } from '../lib/coinDiscountEngine';
import type {
  AdItem,
  AnnouncementItem,
  BackupSnapshot,
  ChannelSettings,
  CoinTopUpRequestItem,
  DistroKidPromoCard,
  Movie,
  PromoVideoItem,
  ReferralRecord,
  SponsorItem,
  UserWallet,
  VipPassItem,
  VipRequestItem,
} from '../types/models';

type AdminTab =
  | 'dashboard'
  | 'movies'
  | 'monetization'
  | 'vip'
  | 'coins'
  | 'events'
  | 'notifications'
  | 'backup';

interface AdminPageProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onExitAdmin: () => void;
}

export const AdminPage: React.FC<AdminPageProps> = ({ theme, onToggleTheme, onExitAdmin }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [autoOpenNewMovie, setAutoOpenNewMovie] = useState(false);
  const [settings, setSettings] = useState<ChannelSettings>(DEFAULT_CHANNEL_SETTINGS);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [ads, setAds] = useState<AdItem[]>([]);
  const [sponsors, setSponsors] = useState<SponsorItem[]>([]);
  const [promoVideos, setPromoVideos] = useState<PromoVideoItem[]>([]);
  const [distroKidCards, setDistroKidCards] = useState<DistroKidPromoCard[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [vipRequests, setVipRequests] = useState<VipRequestItem[]>([]);
  const [vipPasses, setVipPasses] = useState<VipPassItem[]>([]);
  const [coinTopUpRequests, setCoinTopUpRequests] = useState<CoinTopUpRequestItem[]>([]);
  const [wallets, setWallets] = useState<UserWallet[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [permissionError, setPermissionError] = useState<string | null>(null);

  const [quotaUsage, setQuotaUsage] = useState<DailyQuotaUsage>(() => getQuotaUsage());
  const [autoBackupReady, setAutoBackupReady] = useState<BackupSnapshot | null>(null);
  const autoBackupRanRef = useRef(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const handler = () => setQuotaUsage(getQuotaUsage());
    window.addEventListener('cinestream-quota-updated', handler);
    return () => window.removeEventListener('cinestream-quota-updated', handler);
  }, []);

  const isFullyUnlocked = authReady && Boolean(user);

  // Subscribe to all admin + catalog collections once Admin is signed in
  useEffect(() => {
    if (!isFullyUnlocked) return;
    setPermissionError(null);

    const handleErr = (err: Error) => {
      if (err.message.includes('Missing or insufficient permissions')) {
        setPermissionError(
          `Your Google account (${user?.email || 'unknown'}) is not authorized as an Admin in firestore.rules. Sign in with the project admin account or add your UID (${user?.uid}) to /admins.`
        );
      }
    };

    const unsubs = [
      subscribeChannelSettings(false, 20, setSettings, handleErr),
      subscribeMovies(false, 20, setMovies, handleErr),
      subscribeAds(false, 20, setAds, handleErr),
      subscribeSponsors(false, 20, setSponsors, handleErr),
      subscribePromoVideos(false, 20, setPromoVideos, handleErr),
      subscribeDistroKidCards(false, 20, setDistroKidCards, handleErr),
      subscribeAnnouncements(false, 20, setAnnouncements, handleErr),
      subscribeAllVipRequestsAdmin(setVipRequests, handleErr),
      subscribeAllVipPassesAdmin(setVipPasses, handleErr),
      subscribeAllCoinTopUpRequestsAdmin(setCoinTopUpRequests, handleErr),
      subscribeAllWalletsAdmin(setWallets, handleErr),
      subscribeAllReferralsAdmin(setReferrals, handleErr),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isFullyUnlocked, user?.email, user?.uid]);

  // Scheduled Browser Auto-Backup in IndexedDB when Admin opens Dashboard
  useEffect(() => {
    if (!isFullyUnlocked || permissionError || autoBackupRanRef.current) return;
    if (!isScheduledBackupDue(settings.backupFrequency)) return;
    autoBackupRanRef.current = true;
    void exportFullFirestoreBackup('scheduled_auto')
      .then(async (snap) => {
        await saveSnapshotToIndexedDb(snap);
        markAutoBackupCompleted();
        setAutoBackupReady(snap);
      })
      .catch(() => {
        // Non-blocking if admin does not have permission yet
      });
  }, [isFullyUnlocked, permissionError, settings.backupFrequency]);

  const estimatedStorageBytes = useMemo(
    () =>
      getEstimatedStorageFromData({
        movies,
        ads,
        sponsors,
        promoVideos,
        distroKidCards,
        announcements,
        vipRequests,
        vipPasses,
        coinTopUpRequests,
        wallets,
        referrals,
        settings,
      }),
    [
      movies,
      ads,
      sponsors,
      promoVideos,
      distroKidCards,
      announcements,
      vipRequests,
      vipPasses,
      coinTopUpRequests,
      wallets,
      referrals,
      settings,
    ]
  );

  const pendingPaymentCount = useMemo(
    () => vipRequests.filter((r) => r.status === 'pending').length,
    [vipRequests]
  );

  const pendingTopUpCount = useMemo(
    () => coinTopUpRequests.filter((r) => r.status === 'pending').length,
    [coinTopUpRequests]
  );

  const liveDiscountEventCount = useMemo(() => {
    const ev = evaluateCoinDiscountEvent(
      settings.coinDiscountEvent,
      movies,
      Date.now(),
      settings.coinLabel || 'កាក់មាស'
    );
    return ev.status === 'active' ? ev.discountedMovies.length : 0;
  }, [settings.coinDiscountEvent, settings.coinLabel, movies]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  // Protected Admin Gate: Firebase Admin Google Auth (passcode prompt skipped automatically)
  if (!authReady || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#EEF2F6] dark:bg-[#0E1621] text-slate-900 dark:text-slate-100">
        <div className="max-w-md w-full rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-6 sm:p-8 space-y-6 shadow-xl">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Channel
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <div className="space-y-2 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#2AABEE]/15 text-[#0088CC] dark:text-[#2AABEE] flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Admin Manager Access
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Protected control console for managing movies, ads, QR VIP approvals, and Spark quota safeguards. Regular visitors never see this screen.
            </p>
          </div>

          {!authReady ? (
            <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
              Checking admin session...
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  Sign in with your verified Admin Google account to authenticate Firestore security rules.
                </span>
              </div>
              {authError && (
                authError.includes('auth/unauthorized-domain') ? (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-2.5 text-xs text-amber-900 dark:text-amber-200">
                    <div className="font-semibold">
                      Domain Not Yet Authorized in Firebase Auth
                    </div>
                    <p className="leading-relaxed">
                      Add this exact domain to <strong>Firebase Console → Authentication → Settings → Authorized domains</strong>, then click Sign In again:
                    </p>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 min-w-0 truncate px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E1621] border border-amber-500/30 font-mono text-[11px] text-slate-900 dark:text-slate-100">
                        {window.location.hostname}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(window.location.hostname);
                          setCopiedDomain(true);
                          setTimeout(() => setCopiedDomain(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold shrink-0"
                      >
                        {copiedDomain ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedDomain ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <a
                      href={`https://console.firebase.google.com/project/${ACTIVE_FIREBASE_PROJECT_ID}/authentication/settings`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-[#0088CC] dark:text-[#2AABEE] hover:underline"
                    >
                      Open Firebase Authorized Domains Settings
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ) : (
                  <p className="text-xs text-rose-500">{authError}</p>
                )
              )}
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleGoogleSignIn()}
                className="w-full min-h-[48px] rounded-xl bg-[#0088CC] hover:bg-[#0077B3] text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {signingIn ? 'Opening Google Sign-In...' : 'Sign In as Admin with Google'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard & Quota', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'movies', label: 'Movies & Episodes', icon: <Film className="w-4 h-4" /> },
    { id: 'monetization', label: 'Ads, Sponsors & Promos', icon: <Megaphone className="w-4 h-4" /> },
    {
      id: 'vip',
      label: 'VIP & QR Payments',
      icon: <Crown className="w-4 h-4" />,
      badge: pendingPaymentCount,
    },
    {
      id: 'coins',
      label: 'Gold Coins, Top-Up & Ads',
      icon: <Coins className="w-4 h-4" />,
      badge: pendingTopUpCount,
    },
    {
      id: 'events',
      label: 'Event បញ្ចុះតម្លៃកាក់',
      icon: <Flame className="w-4 h-4" />,
      badge: liveDiscountEventCount,
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: <Bell className="w-4 h-4" />,
      badge: pendingPaymentCount,
    },
    { id: 'backup', label: 'Backup & Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#EEF2F6] dark:bg-[#0E1621] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Left Admin Sidebar */}
      <aside className="lg:w-64 shrink-0 bg-white dark:bg-[#17212B] border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-white/10 flex flex-col">
        <div className="p-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {settings.channelName}
            </div>
            <div className="text-[11px] text-[#0088CC] dark:text-[#2AABEE] font-medium">
              Admin Console
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onExitAdmin}
              title="View public channel"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0E1621] hover:bg-slate-200 dark:hover:bg-white/10 text-xs font-medium whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Channel
            </button>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              title="Sign out"
              aria-label="Sign out"
              className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-rose-500"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <nav className="p-2.5 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                activeTab === item.id
                  ? 'bg-[#0088CC] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {item.badge && item.badge > 0 ? (
                <span
                  className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-mono font-bold flex items-center justify-center ${
                    activeTab === item.id
                      ? 'bg-white text-[#0088CC]'
                      : 'bg-rose-500 text-white'
                  }`}
                >
                  {item.badge}
                </span>
              ) : null}
            </button>
          ))}
        </nav>

        <div className="hidden lg:block mt-auto p-4 border-t border-slate-200 dark:border-white/10 space-y-2.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Signed in: {user.email}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-rose-500"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Admin Workspace */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-5">
        {/* Scheduled Auto-Backup Prompt Banner */}
        {autoBackupReady && (
          <div className="rounded-2xl border border-[#2AABEE]/40 bg-[#2AABEE]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm">
              <Database className="w-5 h-5 text-[#0088CC] dark:text-[#2AABEE] shrink-0" />
              <span>
                <strong>Scheduled Auto-Backup Saved:</strong> Snapshot archived in browser IndexedDB (
                {Object.values(autoBackupReady.counts).reduce((a, b) => a + b, 0)} docs). Download a copy for Google Drive / TeraBox?
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  downloadSnapshotAsJson(autoBackupReady);
                  setAutoBackupReady(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0088CC] text-white text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Download .json
              </button>
              <button
                type="button"
                onClick={() => setAutoBackupReady(null)}
                className="px-3 py-2 text-xs text-slate-500"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Permission Guard Notice */}
        {permissionError && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs sm:text-sm text-rose-800 dark:text-rose-200">
            {permissionError}
          </div>
        )}

        {/* Active Module */}
        {activeTab === 'dashboard' && (
          <AdminDashboardTab
            settings={settings}
            movies={movies}
            ads={ads}
            sponsors={sponsors}
            promoVideos={promoVideos}
            vipRequests={vipRequests}
            vipPasses={vipPasses}
            quotaUsage={quotaUsage}
            estimatedStorageBytes={estimatedStorageBytes}
            onJumpToVip={() => setActiveTab('vip')}
            onJumpToPostMovie={() => {
              setAutoOpenNewMovie(true);
              setActiveTab('movies');
            }}
          />
        )}

        {activeTab === 'movies' && (
          <AdminMoviesTab
            movies={movies}
            autoOpenNew={autoOpenNewMovie}
            onAutoOpenHandled={() => setAutoOpenNewMovie(false)}
          />
        )}

        {activeTab === 'monetization' && (
          <AdminMonetizationTab
            settings={settings}
            ads={ads}
            sponsors={sponsors}
            promoVideos={promoVideos}
            distroKidCards={distroKidCards}
          />
        )}

        {activeTab === 'vip' && (
          <AdminVipTab
            settings={settings}
            vipRequests={vipRequests}
            vipPasses={vipPasses}
          />
        )}

        {activeTab === 'coins' && (
          <AdminCoinsTab
            settings={settings}
            wallets={wallets}
            referrals={referrals}
            coinTopUpRequests={coinTopUpRequests}
            onJumpToMovies={() => setActiveTab('movies')}
          />
        )}

        {activeTab === 'events' && (
          <AdminCoinEventTab
            settings={settings}
            movies={movies}
            onJumpToMovies={() => setActiveTab('movies')}
          />
        )}

        {activeTab === 'notifications' && (
          <AdminNotificationsTab
            announcements={announcements}
            movies={movies}
            vipRequests={vipRequests}
            onJumpToVip={() => setActiveTab('vip')}
          />
        )}

        {activeTab === 'backup' && <AdminBackupSettingsTab settings={settings} />}
      </main>
    </div>
  );
};
