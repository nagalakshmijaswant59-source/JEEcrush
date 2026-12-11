import React, {useEffect, useRef, useState} from 'react';
import {
  Check,
  CloudDownload,
  Download,
  Moon,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {downloadAllChaptersForOffline, getOfflineCachedCount} from '../lib/dataLoader';
import {exportProgressJson, parseBackupFile} from '../lib/progressStore';
import type {FontScale, PYQIndex, ProgressState, ThemeMode} from '../types';
import {PWAInstallButton} from './PWAControls';

interface SettingsViewProps {
  index: PYQIndex;
  progress: ProgressState;
  theme: ThemeMode;
  fontScale: FontScale;
  onChangeTheme: (t: ThemeMode) => void;
  onChangeFontScale: (s: FontScale) => void;
  onRestoreProgress: (next: ProgressState) => void;
  onResetProgress: () => void;
  onToast: (msg: string, tone?: 'ok' | 'bad' | 'neutral') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  index,
  progress,
  theme,
  fontScale,
  onChangeTheme,
  onChangeFontScale,
  onRestoreProgress,
  onResetProgress,
  onToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const totalChapters = index.subjects.reduce((sum, s) => sum + s.chs.length, 0);

  const [cachedChapters, setCachedChapters] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [dlProgress, setDlProgress] = useState({done: 0, total: totalChapters});
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    state: ProgressState;
    attemptCount: number;
    bookmarkCount: number;
  } | null>(null);

  useEffect(() => {
    void getOfflineCachedCount(index).then(setCachedChapters);
  }, [index]);

  const handleDownloadOffline = async () => {
    if (downloading) return;
    setDownloading(true);
    setDlProgress({done: 0, total: totalChapters});
    try {
      await downloadAllChaptersForOffline(index, (done, total) => {
        setDlProgress({done, total});
      });
      const count = await getOfflineCachedCount(index);
      setCachedChapters(count || totalChapters);
      onToast('All 78 chapters cached for offline study', 'ok');
    } catch {
      onToast('Could not finish offline download', 'bad');
    } finally {
      setDownloading(false);
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => onToast('Could not read the selected file', 'bad');
    reader.onload = () => {
      const res = parseBackupFile(String(reader.result || ''), index);
      if (!res.ok) {
        onToast(res.error, 'bad');
        return;
      }
      setPendingImport({
        state: res.state,
        attemptCount: res.attemptCount,
        bookmarkCount: res.bookmarkCount,
      });
    };
    reader.readAsText(file);
  };

  const attemptCount = Object.keys(progress.att).length;
  const bookmarkCount = Object.keys(progress.bm).length;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Configure reading comfort, offline chapter storage, and progress backups.
        </p>
      </div>

      {/* App & Offline Pack */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] divide-y divide-slate-100 dark:divide-slate-800">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Offline Question Bank
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {cachedChapters} / {totalChapters} chapters saved on this device (~22 MB total).
              Chapters you open are also cached automatically.
            </p>
            {downloading && (
              <div className="mt-3 max-w-xs">
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all"
                    style={{
                      width: `${Math.round((100 * dlProgress.done) / Math.max(1, dlProgress.total))}%`,
                    }}
                  />
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  Downloading {dlProgress.done} / {dlProgress.total} chapters...
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadOffline()}
            className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#162038] hover:border-indigo-500 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {cachedChapters >= totalChapters ? (
              <>
                <Check className="w-4 h-4 text-emerald-500" />
                <span>All Cached</span>
              </>
            ) : (
              <>
                <CloudDownload className="w-4 h-4 text-indigo-500" />
                <span>{downloading ? 'Caching...' : 'Download All'}</span>
              </>
            )}
          </button>
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Install as App</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Add PYQ 1500 to your home screen or desktop for full-screen native launch.
            </p>
          </div>
          <PWAInstallButton />
        </div>
      </section>

      {/* Appearance & Typography */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] divide-y divide-slate-100 dark:divide-slate-800">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Appearance</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Switch between Midnight Ink dark mode and Crisp Paper light mode.
            </p>
          </div>
          <div className="inline-grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onChangeTheme('light')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTheme('dark')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                theme === 'dark'
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Dark</span>
            </button>
          </div>
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Question Text Size</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Adjust equation and stem reading size inside practice screens.
            </p>
          </div>
          <div className="inline-grid grid-cols-3 p-1 rounded-xl bg-slate-100 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800">
            {(
              [
                ['compact', 'Compact'],
                ['standard', 'Standard'],
                ['large', 'Large'],
              ] as Array<[FontScale, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onChangeFontScale(key)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold ${
                  fontScale === key
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Backup & Restore */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] divide-y divide-slate-100 dark:divide-slate-800">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Download Backup</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              Export {attemptCount} attempts and {bookmarkCount} bookmarks as a .json file
              (compatible with top1500pyqs.pages.dev).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              exportProgressJson(progress);
              onToast('Backup .json downloaded', 'ok');
            }}
            className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#162038] hover:border-indigo-500 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Download .json</span>
          </button>
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Restore from Backup
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Import a backup file from this app or from top1500pyqs.pages.dev.
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFilePick}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#162038] hover:border-indigo-500 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            <span>Choose file</span>
          </button>
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-rose-600 dark:text-rose-400">
              Reset All Progress
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Clears every attempt, bookmark, mistake, and mock history stored in this browser.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="min-h-[42px] px-4 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-4 h-4" />
            <span>Reset</span>
          </button>
        </div>
      </section>

      {/* Restore Confirmation Modal */}
      {pendingImport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={() => setPendingImport(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Replace current progress?
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 tabular-nums">
              This backup contains <strong className="text-slate-900 dark:text-white">{pendingImport.attemptCount}</strong>{' '}
              attempted questions and{' '}
              <strong className="text-slate-900 dark:text-white">{pendingImport.bookmarkCount}</strong>{' '}
              bookmarks.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onRestoreProgress(pendingImport.state);
                  setPendingImport(null);
                  onToast('Backup restored successfully', 'ok');
                }}
                className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
              >
                Restore Backup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {confirmReset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={() => setConfirmReset(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Clear all progress?
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
              This removes all attempts, bookmarks, mistakes, and mock history from this browser and
              cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetProgress();
                  setConfirmReset(false);
                  onToast('All progress cleared', 'ok');
                }}
                className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold"
              >
                Clear Everything
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
