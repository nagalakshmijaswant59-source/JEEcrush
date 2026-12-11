import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Bookmark,
  ChevronLeft,
  Moon,
  Settings,
  Sun,
  Timer,
} from 'lucide-react';
import {MockTestView} from './components/MockTestView';
import {OfflineIndicator, PWAInstallButton} from './components/PWAControls';
import {PracticeView} from './components/PracticeView';
import {QuestionListView} from './components/QuestionListView';
import {SettingsView} from './components/SettingsView';
import {StatsView} from './components/StatsView';
import {SubjectsView} from './components/SubjectsView';
import {VaultView} from './components/VaultView';
import {loadChapterQuestions, loadPYQIndex, loadQuestionsByUids} from './lib/dataLoader';
import {
  applyTheme,
  createEmptyProgress,
  loadFontScale,
  loadProgress,
  loadTheme,
  saveFontScale,
  saveProgress,
} from './lib/progressStore';
import type {
  ChapterIndex,
  EnrichedQuestion,
  FontScale,
  LastSessionPointer,
  MainTab,
  MockHistoryEntry,
  PYQIndex,
  ProgressState,
  SubjectKey,
  ThemeMode,
} from './types';

interface ListOverlayState {
  title: string;
  subtitle: string;
  questions: EnrichedQuestion[];
  loading: boolean;
  error: string | null;
  showSubjectMeta: boolean;
  returnTab: MainTab;
}

interface PracticeOverlayState {
  contextTitle: string;
  questions: EnrichedQuestion[];
  initialIndex: number;
  returnToList: boolean;
}

export default function App() {
  const [index, setIndex] = useState<PYQIndex | null>(null);
  const [indexError, setIndexError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<MainTab>('subjects');
  const [activeSub, setActiveSub] = useState<SubjectKey>('ph');
  const [sidebarMini, setSidebarMini] = useState(false);

  const [progress, setProgress] = useState<ProgressState>(() => loadProgress());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [fontScale, setFontScale] = useState<FontScale>(() => loadFontScale());

  const [listState, setListState] = useState<ListOverlayState | null>(null);
  const [practiceState, setPracticeState] = useState<PracticeOverlayState | null>(null);
  const [mockExamActive, setMockExamActive] = useState(false);

  const [toastState, setToastState] = useState<{
    message: string;
    tone: 'ok' | 'bad' | 'neutral';
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: 'ok' | 'bad' | 'neutral' = 'neutral') => {
    setToastState({message, tone});
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastState(null), 2300);
  }, []);

  // Load dataset index once
  const fetchIndex = useCallback(() => {
    setIndexError(null);
    loadPYQIndex()
      .then((data) => setIndex(data))
      .catch((err) => {
        setIndexError(err instanceof Error ? err.message : 'Unable to load PYQ database.');
      });
  }, []);

  useEffect(() => {
    fetchIndex();
  }, [fetchIndex]);

  // Sync theme to document root
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Persist progress changes
  const updateProgress = useCallback((updater: (prev: ProgressState) => ProgressState) => {
    setProgress((prev) => {
      const next = updater(prev);
      saveProgress(next);
      return next;
    });
  }, []);

  const handleRecordAttempt = useCallback(
    (q: EnrichedQuestion, response: string, ok: boolean, elapsedSec: number) => {
      updateProgress((prev) => {
        const existing = prev.att[q.i];
        const nextAtt = {...prev.att};
        const nextBm = {...prev.bm};

        if (!existing) {
          nextAtt[q.i] = {
            f: ok ? 'c' : 'w',
            r: response,
            n: 1,
            s: elapsedSec,
            d: Date.now(),
          };
          if (!ok) {
            nextBm[q.i] = 1;
          }
        } else {
          nextAtt[q.i] = {
            ...existing,
            n: existing.n + 1,
            l: ok ? 'c' : 'w',
            d: Date.now(),
          };
        }

        return {...prev, att: nextAtt, bm: nextBm};
      });
    },
    [updateProgress],
  );

  const handleToggleBookmark = useCallback(
    (uid: string) => {
      updateProgress((prev) => {
        const nextBm = {...prev.bm};
        if (nextBm[uid]) {
          delete nextBm[uid];
        } else {
          nextBm[uid] = 1;
        }
        return {...prev, bm: nextBm};
      });
    },
    [updateProgress],
  );

  const handleQuestionChange = useCallback(
    (q: EnrichedQuestion, _idxInList: number) => {
      if (!index) return;
      const meta = index.qMeta[q.i];
      if (!meta) return;
      const ch = index.subjects[meta[0]]?.chs[meta[1]];
      if (!ch) return;
      const idxInChapter = Math.max(0, ch.uids.indexOf(q.i));

      updateProgress((prev) => ({
        ...prev,
        lastSession: {
          chId: ch.id,
          chName: ch.name,
          subKey: q.subKey,
          uid: q.i,
          indexInChapter: idxInChapter,
          updatedAt: Date.now(),
        },
      }));
    },
    [index, updateProgress],
  );

  const handleCompleteMock = useCallback(
    (
      entry: MockHistoryEntry,
      batch: Array<{q: EnrichedQuestion; response: string; ok: boolean; sec: number}>,
    ) => {
      updateProgress((prev) => {
        const nextAtt = {...prev.att};
        const nextBm = {...prev.bm};
        for (const item of batch) {
          const existing = nextAtt[item.q.i];
          if (!existing) {
            nextAtt[item.q.i] = {
              f: item.ok ? 'c' : 'w',
              r: item.response,
              n: 1,
              s: item.sec,
              d: Date.now(),
            };
            if (!item.ok) nextBm[item.q.i] = 1;
          } else {
            nextAtt[item.q.i] = {
              ...existing,
              n: existing.n + 1,
              l: item.ok ? 'c' : 'w',
              d: Date.now(),
            };
          }
        }
        return {
          ...prev,
          att: nextAtt,
          bm: nextBm,
          mockHistory: [entry, ...(prev.mockHistory || [])].slice(0, 30),
        };
      });
      showToast(`Mock submitted · Score ${entry.score}/${entry.maxScore}`, 'ok');
    },
    [updateProgress, showToast],
  );

  const openChapter = useCallback(
    async (ch: ChapterIndex) => {
      if (!index) return;
      setPracticeState(null);
      setListState({
        title: ch.name,
        subtitle: `${
          index.subjects.find((s) => s.k === ch.subKey)?.n || ''
        } · ${ch.count} JEE Main PYQs`,
        questions: [],
        loading: true,
        error: null,
        showSubjectMeta: false,
        returnTab: activeTab,
      });
      window.scrollTo({top: 0});
      try {
        const qs = await loadChapterQuestions(index, ch.id);
        setListState((prev) => (prev ? {...prev, questions: qs, loading: false} : null));
      } catch (err) {
        setListState((prev) =>
          prev
            ? {
                ...prev,
                loading: false,
                error: err instanceof Error ? err.message : 'Failed to load chapter.',
              }
            : null,
        );
      }
    },
    [index, activeTab],
  );

  const openUidSet = useCallback(
    async (title: string, subtitle: string, uids: string[]) => {
      if (!index) return;
      setPracticeState(null);
      setListState({
        title,
        subtitle,
        questions: [],
        loading: true,
        error: null,
        showSubjectMeta: true,
        returnTab: activeTab,
      });
      window.scrollTo({top: 0});
      try {
        const qs = await loadQuestionsByUids(index, uids);
        setListState((prev) => (prev ? {...prev, questions: qs, loading: false} : null));
      } catch (err) {
        setListState((prev) =>
          prev
            ? {
                ...prev,
                loading: false,
                error: err instanceof Error ? err.message : 'Failed to load questions.',
              }
            : null,
        );
      }
    },
    [index, activeTab],
  );

  const handleResumeLast = useCallback(
    async (ptr: LastSessionPointer) => {
      if (!index) return;
      try {
        const qs = await loadChapterQuestions(index, ptr.chId);
        const startIdx = Math.max(
          0,
          qs.findIndex((q) => q.i === ptr.uid),
        );
        setListState({
          title: ptr.chName,
          subtitle: `${qs.length} JEE Main PYQs`,
          questions: qs,
          loading: false,
          error: null,
          showSubjectMeta: false,
          returnTab: 'subjects',
        });
        setPracticeState({
          contextTitle: ptr.chName,
          questions: qs,
          initialIndex: startIdx,
          returnToList: true,
        });
      } catch {
        showToast('Could not resume last chapter', 'bad');
      }
    },
    [index, showToast],
  );

  const handleNavSelect = (tab: MainTab) => {
    setPracticeState(null);
    setListState(null);
    setActiveTab(tab);
    window.scrollTo({top: 0});
  };

  const savedCount = useMemo(() => Object.keys(progress.bm).length, [progress.bm]);
  const mistakeCount = useMemo(
    () => Object.values(progress.att).filter((a) => a.f === 'w').length,
    [progress.att],
  );

  const isFullFocus = Boolean(practiceState) || mockExamActive;

  const navItems: Array<{
    id: MainTab;
    label: string;
    mobileLabel: string;
    icon: React.FC<{className?: string}>;
    count?: number;
  }> = [
    {id: 'subjects', label: 'Chapters', mobileLabel: 'Practice', icon: BookOpen},
    {id: 'mock', label: 'Mock Test', mobileLabel: 'Mock', icon: Timer},
    {id: 'saved', label: 'Saved', mobileLabel: 'Saved', icon: Bookmark, count: savedCount},
    {
      id: 'mistakes',
      label: 'Mistakes',
      mobileLabel: 'Mistakes',
      icon: AlertTriangle,
      count: mistakeCount,
    },
    {id: 'stats', label: 'Analytics', mobileLabel: 'Stats', icon: BarChart3},
  ];

  // Initial loading / error screen for index.json
  if (!index) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#F4F6FA] dark:bg-[#0A0F1C]">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] p-6 text-center">
          <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white font-display font-extrabold text-sm flex items-center justify-center mx-auto">
            PYQ
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
            PYQ Studio · Jaswant P
          </h1>
          {indexError ? (
            <>
              <p className="mt-2 text-sm text-rose-600 dark:text-rose-400">{indexError}</p>
              <button
                type="button"
                onClick={fetchIndex}
                className="mt-4 min-h-[42px] px-5 rounded-xl bg-blue-600 text-white text-sm font-semibold"
              >
                Retry
              </button>
            </>
          ) : (
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Loading 4,294 curated questions...
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#0A0F1C] text-[#0E1528] dark:text-[#EEF2FF] flex">
      <OfflineIndicator />

      {/* Desktop Collapsible Left App Rail (hidden during full-focus mock exam) */}
      {!mockExamActive && (
        <aside
          className={`hidden lg:flex flex-col sticky top-0 h-screen shrink-0 border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] transition-[width] duration-200 ${
            sidebarMini ? 'w-[76px]' : 'w-64'
          }`}
        >
          {/* Brand Row */}
          <div
            className={`h-16 px-4 flex items-center border-b border-slate-100 dark:border-slate-800/80 ${
              sidebarMini ? 'justify-center' : 'gap-3'
            }`}
          >
            <img
              src="/icon.svg"
              alt="PYQ Studio icon"
              className="w-8 h-8 rounded-lg shrink-0"
              referrerPolicy="no-referrer"
            />
            {!sidebarMini && (
              <span className="font-display font-extrabold text-base tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate">
                PYQ Studio
              </span>
            )}
          </div>

          {/* Primary Navigation */}
          <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = !practiceState && !listState && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavSelect(item.id)}
                  title={sidebarMini ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full min-h-[44px] rounded-xl px-3 flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                    sidebarMini ? 'justify-center px-0' : ''
                  } ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#151E35] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  {!sidebarMini && <span className="flex-1 text-left">{item.label}</span>}
                  {!sidebarMini && item.count !== undefined && item.count > 0 && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        active ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => handleNavSelect('settings')}
              title={sidebarMini ? 'Settings' : undefined}
              aria-current={!practiceState && !listState && activeTab === 'settings' ? 'page' : undefined}
              className={`w-full min-h-[44px] rounded-xl px-3 flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                sidebarMini ? 'justify-center px-0' : ''
              } ${
                !practiceState && !listState && activeTab === 'settings'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#151E35] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Settings className="w-[18px] h-[18px] shrink-0" />
              {!sidebarMini && <span className="flex-1 text-left">Settings</span>}
            </button>
          </nav>

          {/* Bottom Utility Controls */}
          <div className="p-3 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
            <div className={sidebarMini ? 'flex justify-center' : ''}>
              <PWAInstallButton compact={sidebarMini} fullWidth={!sidebarMini} />
            </div>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title="Switch theme"
              className={`w-full min-h-[40px] rounded-xl px-3 flex items-center gap-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#151E35] transition-colors whitespace-nowrap ${
                sidebarMini ? 'justify-center px-0' : ''
              }`}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 shrink-0 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 shrink-0 text-blue-600" />
              )}
              {!sidebarMini && <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>}
            </button>

            <button
              type="button"
              onClick={() => setSidebarMini((m) => !m)}
              title={sidebarMini ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`w-full min-h-[40px] rounded-xl px-3 flex items-center gap-3 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#151E35] transition-colors whitespace-nowrap ${
                sidebarMini ? 'justify-center px-0' : ''
              }`}
            >
              <ChevronLeft
                className={`w-4 h-4 shrink-0 transition-transform ${sidebarMini ? 'rotate-180' : ''}`}
              />
              {!sidebarMini && <span>Collapse</span>}
            </button>

            {!sidebarMini && (
              <div className="pt-1.5 px-3 text-[11px] text-slate-400 dark:text-slate-500 truncate">
                Studio by Jaswant P
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Mobile Top App Bar (52px — hidden during full-focus practice/exam) */}
        {!isFullFocus && (
          <header className="lg:hidden sticky top-0 z-30 h-[52px] px-4 border-b border-slate-200 dark:border-slate-800 bg-white/92 dark:bg-[#0E1525]/92 backdrop-blur-md flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => handleNavSelect('subjects')}
              className="flex items-center gap-2.5 min-w-0"
            >
              <img
                src="/icon.svg"
                alt="PYQ Studio"
                className="w-7 h-7 rounded-lg shrink-0"
                referrerPolicy="no-referrer"
              />
              <span className="font-display font-extrabold text-[15px] tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                PYQ Studio
              </span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                aria-label="Toggle theme"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {theme === 'dark' ? (
                  <Sun className="w-[18px] h-[18px] text-amber-400" />
                ) : (
                  <Moon className="w-[18px] h-[18px]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => handleNavSelect('settings')}
                aria-label="Settings"
                className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors ${
                  activeTab === 'settings' && !listState
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Settings className="w-[18px] h-[18px]" />
              </button>
            </div>
          </header>
        )}

        {/* Active Screen */}
        <main className={`flex-1 ${!isFullFocus ? 'pb-20 lg:pb-8' : ''}`}>
          {practiceState ? (
            <PracticeView
              questions={practiceState.questions}
              initialIndex={practiceState.initialIndex}
              contextTitle={practiceState.contextTitle}
              attempts={progress.att}
              bookmarks={progress.bm}
              fontScale={fontScale}
              onBack={() => {
                setPracticeState(null);
                if (!practiceState.returnToList) {
                  setListState(null);
                }
              }}
              onRecordAttempt={handleRecordAttempt}
              onToggleBookmark={handleToggleBookmark}
              onQuestionChange={handleQuestionChange}
              onToast={showToast}
            />
          ) : listState ? (
            <QuestionListView
              title={listState.title}
              subtitle={listState.subtitle}
              questions={listState.questions}
              loading={listState.loading}
              error={listState.error}
              years={index.years}
              attempts={progress.att}
              bookmarks={progress.bm}
              showSubjectMeta={listState.showSubjectMeta}
              onBack={() => {
                const target = listState.returnTab;
                setListState(null);
                setActiveTab(target);
              }}
              onOpenQuestion={(filteredList, startIdx) => {
                setPracticeState({
                  contextTitle: listState.title,
                  questions: filteredList,
                  initialIndex: startIdx,
                  returnToList: true,
                });
              }}
            />
          ) : activeTab === 'subjects' ? (
            <SubjectsView
              index={index}
              activeSub={activeSub}
              attempts={progress.att}
              lastSession={progress.lastSession}
              onSelectSub={setActiveSub}
              onOpenChapter={(ch) => void openChapter(ch)}
              onResumeLast={(ptr) => void handleResumeLast(ptr)}
            />
          ) : activeTab === 'mock' ? (
            <MockTestView
              index={index}
              attempts={progress.att}
              history={progress.mockHistory || []}
              onCompleteMock={handleCompleteMock}
              onActiveChange={setMockExamActive}
            />
          ) : activeTab === 'saved' ? (
            <VaultView
              mode="saved"
              index={index}
              attempts={progress.att}
              bookmarks={progress.bm}
              onOpenUids={(t, s, u) => void openUidSet(t, s, u)}
            />
          ) : activeTab === 'mistakes' ? (
            <VaultView
              mode="mistakes"
              index={index}
              attempts={progress.att}
              bookmarks={progress.bm}
              onOpenUids={(t, s, u) => void openUidSet(t, s, u)}
            />
          ) : activeTab === 'stats' ? (
            <StatsView
              index={index}
              attempts={progress.att}
              bookmarks={progress.bm}
              onOpenChapter={(ch) => void openChapter(ch)}
            />
          ) : (
            <SettingsView
              index={index}
              progress={progress}
              theme={theme}
              fontScale={fontScale}
              onChangeTheme={setTheme}
              onChangeFontScale={(s) => {
                setFontScale(s);
                saveFontScale(s);
              }}
              onRestoreProgress={(next) => {
                setProgress(next);
                saveProgress(next);
              }}
              onResetProgress={() => {
                const empty = createEmptyProgress();
                setProgress(empty);
                saveProgress(empty);
              }}
              onToast={showToast}
            />
          )}
        </main>

        {/* Mobile Fixed Bottom Tab Bar (Thumb-Zone Anchor — hidden during full-focus views) */}
        {!isFullFocus && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0E1525]/95 backdrop-blur-md pb-safe"
          >
            <div className="grid grid-cols-5 h-[58px]">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = !listState && activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavSelect(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                      active
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Icon className={`w-[20px] h-[20px] ${active ? 'stroke-[2.3]' : 'stroke-[1.8]'}`} />
                    <span className="text-[10px] font-semibold tracking-tight leading-none whitespace-nowrap">
                      {item.mobileLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>

      {/* Transient Toast Notification */}
      {toastState && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold shadow-xl border transition-all whitespace-nowrap ${
            isFullFocus ? 'bottom-20 sm:bottom-6' : 'bottom-20 lg:bottom-6'
          } ${
            toastState.tone === 'ok'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : toastState.tone === 'bad'
                ? 'bg-rose-600 text-white border-rose-500'
                : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-200'
          }`}
        >
          {toastState.message}
        </div>
      )}
    </div>
  );
}
