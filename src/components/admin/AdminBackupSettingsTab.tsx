import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  HardDriveDownload,
  RotateCcw,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  deleteIndexedDbSnapshot,
  downloadSnapshotAsJson,
  listIndexedDbSnapshots,
  markAutoBackupCompleted,
  saveSnapshotToIndexedDb,
} from '../../lib/backupEngine';
import {
  exportFullFirestoreBackup,
  importFullFirestoreBackup,
  saveChannelSettings,
} from '../../lib/firestoreService';
import { ACTIVE_FIREBASE_PROJECT_ID, ACTIVE_FIRESTORE_DATABASE_ID, FIREBASE_CONFIG_SOURCE } from '../../lib/firebase';
import { ImageSourceInput } from '../ImageSourceInput';
import type { BackupFrequency, BackupSnapshot, ChannelSettings } from '../../types/models';

interface AdminBackupSettingsTabProps {
  settings: ChannelSettings;
}

export const AdminBackupSettingsTab: React.FC<AdminBackupSettingsTabProps> = ({ settings }) => {
  const [form, setForm] = useState<ChannelSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const [snapshots, setSnapshots] = useState<BackupSnapshot[]>([]);
  const [backupBusy, setBackupBusy] = useState<string | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const reloadSnapshots = async () => {
    const list = await listIndexedDbSnapshots();
    setSnapshots(list);
  };

  useEffect(() => {
    void reloadSnapshots();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    try {
      await saveChannelSettings(form);
      setSaveMsg('Channel branding, support info, and auto-backup schedule saved.');
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleManualExport = async () => {
    setBackupBusy('export');
    setBackupMsg(null);
    try {
      const snapshot = await exportFullFirestoreBackup('manual');
      await saveSnapshotToIndexedDb(snapshot);
      markAutoBackupCompleted();
      downloadSnapshotAsJson(snapshot);
      await reloadSnapshots();
      setBackupMsg(
        `Full JSON backup exported & archived in IndexedDB (${Object.values(snapshot.counts).reduce((a, b) => a + b, 0)} documents). Save it to PC, Google Drive, or TeraBox.`
      );
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBackupBusy(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupBusy('import');
    setBackupMsg(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupSnapshot;
      const count = await importFullFirestoreBackup(parsed);
      setBackupMsg(`Successfully restored ${count} documents into Firestore with zero data loss.`);
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : 'Import failed: invalid JSON backup.');
    } finally {
      setBackupBusy(null);
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const handleRestoreLocalSnapshot = async (snap: BackupSnapshot) => {
    setBackupBusy(snap.id);
    setBackupMsg(null);
    try {
      const count = await importFullFirestoreBackup(snap);
      setBackupMsg(`Restored ${count} documents from local snapshot (${snap.exportedAt.slice(0, 19)}).`);
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBackupBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Channel Branding & Support Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Settings2 className="w-5 h-5 text-[#0088CC] dark:text-[#2AABEE]" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Channel Identity, Support &amp; Auto-Backup Schedule
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="space-y-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Channel Name</span>
            <input
              type="text"
              required
              value={form.channelName}
              onChange={(e) => setForm({ ...form, channelName: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Channel Handle</span>
            <input
              type="text"
              required
              value={form.channelHandle}
              onChange={(e) => setForm({ ...form, channelHandle: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Channel Subtitle (optional)</span>
            <input
              type="text"
              value={form.subscriberCountLabel || ''}
              onChange={(e) => setForm({ ...form, subscriberCountLabel: e.target.value })}
              placeholder="Leave empty to show live post count"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
            />
          </label>
        </div>

        <textarea
          rows={2}
          value={form.channelDescription || ''}
          onChange={(e) => setForm({ ...form, channelDescription: e.target.value })}
          placeholder="Channel bio / description shown in Telegram sidebar"
          className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ImageSourceInput
            label="Channel Logo (URL or Free Compressed Upload)"
            value={form.channelLogo || ''}
            onChange={(val) => setForm({ ...form, channelLogo: val })}
            maxWidth={400}
            maxHeight={400}
          />
          <ImageSourceInput
            label="Support Contact QR Code (optional)"
            value={form.supportQrUrl || ''}
            onChange={(val) => setForm({ ...form, supportQrUrl: val })}
            maxWidth={480}
            maxHeight={480}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Support Link (Telegram / Messenger)</span>
            <input
              type="url"
              value={form.supportLink || ''}
              onChange={(e) => setForm({ ...form, supportLink: e.target.value })}
              placeholder="https://t.me/your_support"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Scheduled Browser Auto-Backup (IndexedDB)
            </span>
            <select
              value={form.backupFrequency}
              onChange={(e) =>
                setForm({ ...form, backupFrequency: e.target.value as BackupFrequency })
              }
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
            >
              <option value="daily">Daily (Recommended)</option>
              <option value="every_3_days">Every 3 Days</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="text-slate-600 dark:text-slate-300 font-semibold">
            Official Public Channel URL (តំណ Website ផ្លូវការសម្រាប់ Invite Friends &amp; Share Link · Optional)
          </span>
          <input
            type="url"
            value={form.publicChannelUrl || ''}
            onChange={(e) => setForm({ ...form, publicChannelUrl: e.target.value })}
            placeholder="https://your-channel-domain.com (ទុកទទេដើម្បីប្រើតំណ Website បច្ចុប្បន្នដោយស្វ័យប្រវត្តិ)"
            className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1621]"
          />
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
            កំណត់តំណផ្លូវការតែមួយគត់ (បើមាន Domain ផ្ទាល់ខ្លួន) ដើម្បីឱ្យតំណ Invite Friends និង Share Link ទាំងចាស់ ទាំងថ្មី និង Share បន្តបន្ទាប់គ្នា ភ្ជាប់មកទទួលរឿងថ្មីៗ និងការ Update ពី Admin ជានិច្ច។
          </span>
        </label>

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-xs text-emerald-600 dark:text-emerald-400">{saveMsg || ''}</span>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0077B3] text-white text-sm font-semibold disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Channel Settings'}
          </button>
        </div>
      </form>

      {/* 2. 100% Free JSON Backup & IndexedDB Snapshots */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <HardDriveDownload className="w-5 h-5 text-emerald-500" />
              <span>100% Free Automated &amp; 1-Click Database Backup</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Zero Cloud Functions. Export/Import full JSON snapshots to PC, Google Drive, or TeraBox, plus automatic IndexedDB &amp; GitHub Actions daily backups.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={() => void handleManualExport()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {backupBusy === 'export' ? 'Exporting...' : '1-Click Export JSON'}
            </button>

            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0E1621] hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              {backupBusy === 'import' ? 'Restoring...' : 'Import / Restore JSON'}
            </button>
          </div>
        </div>

        {backupMsg && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{backupMsg}</span>
          </div>
        )}

        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Browser IndexedDB Auto-Backup Snapshots ({snapshots.length})
          </div>
          <div className="divide-y divide-slate-200 dark:divide-white/10 border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden">
            {snapshots.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-500">
                No local browser snapshots stored yet. Click &quot;1-Click Export JSON&quot; or wait for the automatic scheduled check.
              </div>
            ) : (
              snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white">
                      {new Date(snap.exportedAt).toLocaleString()} ({snap.source})
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 font-mono">
                      Movies: {snap.counts.movies || 0} · Ads: {snap.counts.ads || 0} · VIPs:{' '}
                      {snap.counts.vip_passes || 0}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => downloadSnapshotAsJson(snap)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                    <button
                      type="button"
                      disabled={backupBusy !== null}
                      onClick={() => void handleRestoreLocalSnapshot(snap)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-[#0088CC] dark:text-[#2AABEE]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteIndexedDbSnapshot(snap.id);
                        await reloadSnapshots();
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* 3. Deployment & GitHub Actions Free Backup Reference */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#17212B] p-5 space-y-3 text-xs">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Firebase Spark + Vercel + GitHub Actions Status
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0E1621]">
            <div className="text-slate-400">Active Config Source</div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
              {FIREBASE_CONFIG_SOURCE === 'env' ? 'Vercel VITE_FIREBASE_*' : 'AI Studio Provisioned'}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0E1621]">
            <div className="text-slate-400">Firebase Project ID</div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
              {ACTIVE_FIREBASE_PROJECT_ID}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0E1621]">
            <div className="text-slate-400">Firestore Database</div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
              {ACTIVE_FIRESTORE_DATABASE_ID}
            </div>
          </div>
        </div>
        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
          Your repository includes <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#0E1621]">.github/workflows/auto-backup.yml</code> and <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#0E1621]">SETUP.md</code> for 100% free daily GitHub Actions backups and zero-data-loss Vercel deployments.
        </p>
      </section>
    </div>
  );
};
