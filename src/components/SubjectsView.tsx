import React, {useMemo, useState} from 'react';
import {
  Atom,
  ChevronRight,
  FlaskConical,
  Play,
  Search,
  Sigma,
  Sparkles,
  X,
} from 'lucide-react';
import {computeUidStats} from '../lib/progressStore';
import type {
  AttemptRecord,
  ChapterIndex,
  LastSessionPointer,
  PYQIndex,
  SubjectKey,
} from '../types';
import {ProgressRing} from './MathContent';

interface SubjectsViewProps {
  index: PYQIndex;
  activeSub: SubjectKey;
  attempts: Record<string, AttemptRecord>;
  lastSession?: LastSessionPointer;
  onSelectSub: (sub: SubjectKey) => void;
  onOpenChapter: (ch: ChapterIndex) => void;
  onResumeLast: (ptr: LastSessionPointer) => void;
}

type ChapterFilter = 'all' | 'not_started' | 'in_progress' | 'weak';

const HERO_STUDY_IMG = '/src/assets/images/hero_modern_study_interior_1796976919604.jpg';

const STUDIO_META: Record<
  SubjectKey,
  {
    icon: React.FC<{className?: string}>;
    image: string;
    subtitle: string;
    fallbackBg: string;
  }
> = {
  ph: {
    icon: Atom,
    image: '/src/assets/images/interior_physics_studio_1796976923162.jpg',
    subtitle: 'Mechanics, Optics & Electrodynamics',
    fallbackBg: 'from-blue-50 to-slate-100 dark:from-blue-950/50 dark:to-slate-900',
  },
  ch: {
    icon: FlaskConical,
    image: '/src/assets/images/interior_chemistry_studio_1796976922977.jpg',
    subtitle: 'Physical, Organic & Inorganic',
    fallbackBg: 'from-emerald-50 to-slate-100 dark:from-emerald-950/50 dark:to-slate-900',
  },
  ma: {
    icon: Sigma,
    image: '/src/assets/images/interior_maths_studio_1796976924465.jpg',
    subtitle: 'Calculus, Algebra & Vectors',
    fallbackBg: 'from-indigo-50 to-slate-100 dark:from-indigo-950/50 dark:to-slate-900',
  },
};

export const SubjectsView: React.FC<SubjectsViewProps> = ({
  index,
  activeSub,
  attempts,
  lastSession,
  onSelectSub,
  onOpenChapter,
  onResumeLast,
}) => {
  const [filter, setFilter] = useState<ChapterFilter>('all');
  const [query, setQuery] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [failedCards, setFailedCards] = useState<Record<string, boolean>>({});

  const subject = useMemo(
    () => index.subjects.find((s) => s.k === activeSub) || index.subjects[0],
    [index, activeSub],
  );

  const allStats = useMemo(() => {
    const allUids = index.subjects.flatMap((s) => s.chs.flatMap((c) => c.uids));
    return computeUidStats(allUids, attempts);
  }, [index, attempts]);

  const subjectStatsMap = useMemo(() => {
    const map: Record<SubjectKey, ReturnType<typeof computeUidStats>> = {
      ph: {total: 0, attempted: 0, correct: 0, wrong: 0, accuracy: 0},
      ch: {total: 0, attempted: 0, correct: 0, wrong: 0, accuracy: 0},
      ma: {total: 0, attempted: 0, correct: 0, wrong: 0, accuracy: 0},
    };
    for (const s of index.subjects) {
      map[s.k] = computeUidStats(
        s.chs.flatMap((c) => c.uids),
        attempts,
      );
    }
    return map;
  }, [index, attempts]);

  const chapterRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return subject.chs
      .map((ch) => ({
        ch,
        stats: computeUidStats(ch.uids, attempts),
      }))
      .filter(({ch, stats}) => {
        if (q && !ch.name.toLowerCase().includes(q)) return false;
        if (filter === 'not_started') return stats.attempted === 0;
        if (filter === 'in_progress') return stats.attempted > 0 && stats.attempted < stats.total;
        if (filter === 'weak') return stats.attempted >= 3 && stats.accuracy < 60;
        return true;
      });
  }, [subject, attempts, filter, query]);

  const firstChapter = subject.chs[0];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
      {/* Sunlit Modern Study Interior Hero */}
      <section className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#12192B] overflow-hidden mb-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Editorial Column */}
          <div className="lg:col-span-6 p-6 sm:p-8 lg:p-9 flex flex-col justify-between gap-6">
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-blue-600 dark:text-blue-400 mb-3">
                <span>Modern Study Studio</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-slate-900 dark:text-white">Jaswant P</span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight leading-[1.15] text-slate-900 dark:text-white">
                Master JEE Main with Your AI Study Studio
              </h1>

              <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-slate-600 dark:text-slate-300 max-w-xl">
                Practice 4,294 curated Physics, Chemistry, and Mathematics PYQs in a calm,
                sunlit study space—with a live Google AI Assistant ready inside every question.
              </p>

              {/* Primary CTA */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                {lastSession ? (
                  <button
                    type="button"
                    onClick={() => onResumeLast(lastSession)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      Continue {lastSession.chName} (Q{lastSession.indexInChapter + 1})
                    </span>
                  </button>
                ) : (
                  firstChapter && (
                    <button
                      type="button"
                      onClick={() => onOpenChapter(firstChapter)}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Start {subject.short} Practice</span>
                    </button>
                  )
                )}

                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Google AI Tutor in every question</span>
                </span>
              </div>
            </div>

            {/* Clean Architectural Metrics Row (No Cards Within Cards) */}
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800/90 grid grid-cols-3 gap-4">
              <div>
                <div className="text-lg sm:text-xl font-bold font-display text-slate-900 dark:text-white tabular-nums">
                  {allStats.attempted}
                  <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                    /{allStats.total.toLocaleString()}
                  </span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Questions solved
                </div>
              </div>
              <div>
                <div className="text-lg sm:text-xl font-bold font-display text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {allStats.correct}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Correct answers
                </div>
              </div>
              <div>
                <div className="text-lg sm:text-xl font-bold font-display text-slate-900 dark:text-white tabular-nums">
                  {allStats.accuracy}%
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  First-try accuracy
                </div>
              </div>
            </div>
          </div>

          {/* Right Sunlit Interior with AI Kids Visual */}
          <div className="lg:col-span-6 relative min-h-[240px] sm:min-h-[290px] lg:min-h-full bg-slate-100 dark:bg-slate-900">
            {!heroImgFailed ? (
              <img
                src={HERO_STUDY_IMG}
                alt="Students studying in a sunlit modern architectural study interior alongside a ceramic-white AI desk companion"
                onError={() => setHeroImgFailed(true)}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center lg:absolute lg:inset-0"
              />
            ) : (
              <div className="w-full h-full min-h-[240px] flex flex-col items-center justify-center bg-gradient-to-br from-blue-50 to-slate-100 dark:from-blue-950/40 dark:to-slate-900 p-6 text-center">
                <Sparkles className="w-8 h-8 text-blue-600 dark:text-blue-400 mb-2" />
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Modern AI Study Studio
                </span>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent pointer-events-none" />
            <div className="absolute bottom-3.5 left-4 right-4 flex items-center justify-between gap-2 text-xs text-white/95">
              <span className="font-medium truncate">
                AI Kids Study Room · Physics, Chemistry &amp; Maths
              </span>
              <span className="font-mono text-[11px] text-white/80 shrink-0 tabular-nums">
                2019–2026 PYQs
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* AI Kids Subject Studio Cards (3-column interactive selector) */}
      <section aria-label="Choose subject studio" className="mb-7">
        <div className="flex items-baseline justify-between gap-4 mb-3.5">
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Subject Study Rooms
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Select a room to explore chapters
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Choose subject"
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          {index.subjects.map((s) => {
            const meta = STUDIO_META[s.k];
            const Icon = meta.icon;
            const stats = subjectStatsMap[s.k];
            const pct = stats.total > 0 ? Math.round((100 * stats.attempted) / stats.total) : 0;
            const active = s.k === activeSub;
            const imgBroken = Boolean(failedCards[s.k]);

            return (
              <button
                key={s.k}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onSelectSub(s.k);
                  setFilter('all');
                  setQuery('');
                }}
                className={`group text-left rounded-2xl border overflow-hidden bg-white dark:bg-[#12192B] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  active
                    ? 'border-blue-600 dark:border-blue-500 ring-1 ring-blue-600 dark:ring-blue-500'
                    : 'border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500/70'
                }`}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-900">
                  {!imgBroken ? (
                    <img
                      src={meta.image}
                      alt={`${s.n} modern study room with student and AI companion`}
                      onError={() => setFailedCards((prev) => ({...prev, [s.k]: true}))}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div
                      className={`w-full h-full bg-gradient-to-br ${meta.fallbackBg} flex items-center justify-center`}
                    >
                      <Icon className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent" />
                  <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between text-white">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold font-display">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{s.n}</span>
                    </span>
                    <span className="font-mono text-[11px] text-white/85 tabular-nums">
                      {s.chs.length} ch
                    </span>
                  </div>
                </div>

                <div className="p-4">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">{meta.subtitle}</span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums shrink-0">
                      {pct}%
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        active ? 'bg-blue-600 dark:bg-blue-400' : 'bg-slate-400 dark:bg-slate-600'
                      }`}
                      style={{width: `${pct}%`}}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      {stats.attempted}/{stats.total.toLocaleString()} solved
                    </span>
                    <span
                      className={
                        active
                          ? 'font-semibold text-blue-600 dark:text-blue-400'
                          : 'text-slate-400 dark:text-slate-500'
                      }
                    >
                      {active ? 'Active studio' : 'Open studio'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Subject Chapters Header & Filters */}
      <section aria-label={`${subject.n} chapters`}>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {subject.n} Chapters
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {subject.chs.length} chapters · {subject.total.toLocaleString()} curated questions
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${subject.short} chapters...`}
              aria-label={`Search ${subject.short} chapters`}
              className="w-full min-h-[42px] pl-10 pr-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/75 dark:bg-[#12192B] border border-slate-200 dark:border-slate-800 overflow-x-auto">
            {(
              [
                ['all', 'All'],
                ['not_started', 'Not started'],
                ['in_progress', 'In progress'],
                ['weak', 'Weak (<60%)'],
              ] as Array<[ChapterFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filter === key
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Chapter Grid */}
        {chapterRows.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] p-10 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No chapters match this filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {chapterRows.map(({ch, stats}) => {
              const donePct = stats.total > 0 ? Math.round((100 * stats.attempted) / stats.total) : 0;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onOpenChapter(ch)}
                  className="group text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] hover:border-blue-400 dark:hover:border-blue-500/70 p-4 flex items-center gap-3.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <ProgressRing
                    total={stats.total}
                    attempted={stats.attempted}
                    correct={stats.correct}
                    size={42}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate transition-colors">
                      {ch.name}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>
                        {stats.attempted}/{stats.total} Qs
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{donePct}% done</span>
                      {stats.attempted > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              stats.accuracy >= 70
                                ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                : stats.accuracy < 50
                                  ? 'text-rose-600 dark:text-rose-400 font-medium'
                                  : 'text-amber-600 dark:text-amber-400 font-medium'
                            }
                          >
                            {stats.accuracy}% acc
                          </span>
                        </>
                      )}
                    </div>
                    <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600 dark:bg-blue-400 transition-all duration-300"
                        style={{width: `${donePct}%`}}
                      />
                    </div>
                  </div>

                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Studio Attribution Footer */}
      <footer className="mt-10 pt-5 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>Built by Jaswant P · JEE Main Must-Do 1500 PYQs (4,294 curated questions)</span>
        <span>Original question bank curated by Bubbly-Membership171</span>
      </footer>
    </div>
  );
};
