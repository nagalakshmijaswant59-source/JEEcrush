import React, {useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Bookmark,
  Check,
  Filter,
  Play,
  Search,
  X,
} from 'lucide-react';
import {DIFF_LABELS, formatShift} from '../lib/richMath';
import type {
  AttemptRecord,
  EnrichedQuestion,
  ListFilters,
} from '../types';
import {MathContent} from './MathContent';

interface QuestionListViewProps {
  title: string;
  subtitle: string;
  questions: EnrichedQuestion[];
  loading: boolean;
  error: string | null;
  years: number[];
  attempts: Record<string, AttemptRecord>;
  bookmarks: Record<string, 1>;
  showSubjectMeta?: boolean;
  onBack: () => void;
  onOpenQuestion: (filteredList: EnrichedQuestion[], index: number) => void;
}

const DEFAULT_FILTERS: ListFilters = {
  year: '',
  type: '',
  diff: '',
  status: '',
  sort: 'def',
  search: '',
};

const SORT_CYCLE: Array<{key: ListFilters['sort']; label: string}> = [
  {key: 'def', label: 'Chapter order'},
  {key: 'new', label: 'Newest first'},
  {key: 'old', label: 'Oldest first'},
];

export const QuestionListView: React.FC<QuestionListViewProps> = ({
  title,
  subtitle,
  questions,
  loading,
  error,
  years,
  attempts,
  bookmarks,
  showSubjectMeta = false,
  onBack,
  onOpenQuestion,
}) => {
  const [filters, setFilters] = useState<ListFilters>(DEFAULT_FILTERS);
  const [visibleCount, setVisibleCount] = useState(30);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  const availableYears = useMemo(() => {
    const s = new Set(questions.map((q) => q.y).filter(Boolean));
    return years.filter((y) => s.has(y));
  }, [questions, years]);

  const filtered = useMemo(() => {
    const qLower = filters.search.trim().toLowerCase();
    let list = questions.filter((q) => {
      if (filters.year && String(q.y) !== filters.year) return false;
      if (filters.type !== '' && String(q.t) !== filters.type) return false;
      if (filters.diff !== '' && String(q.d) !== filters.diff) return false;
      const att = attempts[q.i];
      if (filters.status === 'u' && att) return false;
      if (filters.status === 'c' && (!att || att.f !== 'c')) return false;
      if (filters.status === 'w' && (!att || att.f !== 'w')) return false;
      if (qLower) {
        const hay = `${q.snip || ''} ${q.p} ${q.chName}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });

    if (filters.sort === 'new') {
      list = [...list].sort((a, b) => b.y - a.y);
    } else if (filters.sort === 'old') {
      list = [...list].sort((a, b) => a.y - b.y);
    }
    return list;
  }, [questions, filters, attempts]);

  const activeFilterCount =
    (filters.year ? 1 : 0) +
    (filters.type ? 1 : 0) +
    (filters.diff ? 1 : 0) +
    (filters.status ? 1 : 0);

  const cycleSort = () => {
    const idx = SORT_CYCLE.findIndex((s) => s.key === filters.sort);
    const next = SORT_CYCLE[(idx + 1) % SORT_CYCLE.length].key;
    setFilters((prev) => ({...prev, sort: next}));
  };

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setVisibleCount(30);
  };

  const currentSortLabel = SORT_CYCLE.find((s) => s.key === filters.sort)?.label ?? 'Chapter order';
  const nextUnsolvedIndex = filtered.findIndex((q) => !attempts[q.i]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
      {/* Header row */}
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="mt-0.5 min-h-[40px] min-w-[40px] rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#12192B] flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-blue-500 transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
              {title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>

        {filtered.length > 0 && (
          <button
            type="button"
            onClick={() =>
              onOpenQuestion(filtered, nextUnsolvedIndex >= 0 ? nextUnsolvedIndex : 0)
            }
            className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{nextUnsolvedIndex >= 0 ? 'Practice Next' : 'Review All'}</span>
          </button>
        )}
      </div>

      {/* Search + Filter Controls */}
      <div className="flex flex-col gap-3 mb-5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => {
                setFilters((f) => ({...f, search: e.target.value}));
                setVisibleCount(30);
              }}
              placeholder="Search keywords, year, or shift..."
              className="w-full min-h-[42px] pl-10 pr-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => setFilters((f) => ({...f, search: ''}))}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={cycleSort}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-500 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden sm:inline">{currentSortLabel}</span>
            <span className="sm:hidden">Sort</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFiltersMobile((s) => !s)}
            className={`sm:hidden min-h-[42px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              activeFilterCount > 0 || showFiltersMobile
                ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] text-slate-700 dark:text-slate-200'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>
        </div>

        {/* Select bar */}
        <div
          className={`${
            showFiltersMobile ? 'grid' : 'hidden sm:grid'
          } grid-cols-2 sm:grid-cols-4 gap-2`}
        >
          <select
            aria-label="Filter by year"
            value={filters.year}
            onChange={(e) => {
              setFilters((f) => ({...f, year: e.target.value}));
              setVisibleCount(30);
            }}
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="">All Years</option>
            {availableYears.map((yr) => (
              <option key={yr} value={String(yr)}>
                JEE Main {yr}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by difficulty"
            value={filters.diff}
            onChange={(e) => {
              setFilters((f) => ({...f, diff: e.target.value as ListFilters['diff']}));
              setVisibleCount(30);
            }}
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="">All Difficulty</option>
            <option value="0">Easy</option>
            <option value="1">Medium</option>
            <option value="2">Hard</option>
          </select>

          <select
            aria-label="Filter by question type"
            value={filters.type}
            onChange={(e) => {
              setFilters((f) => ({...f, type: e.target.value as ListFilters['type']}));
              setVisibleCount(30);
            }}
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="">MCQ & Numerical</option>
            <option value="0">Single Correct (MCQ)</option>
            <option value="1">Numerical Value</option>
          </select>

          <select
            aria-label="Filter by status"
            value={filters.status}
            onChange={(e) => {
              setFilters((f) => ({...f, status: e.target.value as ListFilters['status']}));
              setVisibleCount(30);
            }}
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="">All Status</option>
            <option value="u">Unattempted</option>
            <option value="c">Solved Correct</option>
            <option value="w">Incorrect</option>
          </select>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            Showing {Math.min(visibleCount, filtered.length)} of {filtered.length} questions
          </span>
          {(activeFilterCount > 0 || filters.search) && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Loading / Error / Empty / List */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({length: 6}).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/20 p-6 text-center">
          <p className="text-sm font-medium text-rose-700 dark:text-rose-300">{error}</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] p-10 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No questions match your current filters.
          </p>
          {(activeFilterCount > 0 || filters.search) && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-3 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 transition-colors"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
          {filtered.slice(0, visibleCount).map((q, idx) => {
            const att = attempts[q.i];
            const saved = Boolean(bookmarks[q.i]);
            return (
              <button
                key={q.i}
                type="button"
                onClick={() => onOpenQuestion(filtered, idx)}
                className="w-full text-left px-4 sm:px-5 py-4 hover:bg-slate-50 dark:hover:bg-[#151E35] transition-colors flex items-start gap-3.5 sm:gap-4 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
              >
                <div className="w-10 pt-0.5 flex flex-col items-center gap-1.5 shrink-0">
                  <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {idx + 1}
                  </span>
                  {att && (
                    <span
                      title={att.f === 'c' ? 'Correct' : 'Incorrect'}
                      className={`inline-flex items-center justify-center w-5 h-5 rounded-full ${
                        att.f === 'c'
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                          : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {att.f === 'c' ? (
                        <Check className="w-3 h-3 stroke-[2.5]" />
                      ) : (
                        <X className="w-3 h-3 stroke-[2.5]" />
                      )}
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-sm sm:text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 line-clamp-3 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors">
                    <MathContent html={q.q} compact />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>{formatShift(q.p, q.y)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{DIFF_LABELS[q.d]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{q.t === 1 ? 'Numerical' : 'MCQ'}</span>
                    {showSubjectMeta && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[200px]">
                          {q.subName} / {q.chName}
                        </span>
                      </>
                    )}
                    {att && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            att.f === 'c'
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : 'text-rose-600 dark:text-rose-400 font-medium'
                          }
                        >
                          {att.f === 'c' ? 'Solved' : 'Mistake'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {saved && (
                  <Bookmark className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0 mt-1" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {visibleCount < filtered.length && (
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + 30)}
            className="min-h-[44px] px-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-500 transition-colors"
          >
            Load more ({filtered.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
};
