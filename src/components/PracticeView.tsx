import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Grid2x2,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {DIFF_LABELS, formatShift, formatTimer, judgeAnswer} from '../lib/richMath';
import type {AttemptRecord, EnrichedQuestion, FontScale} from '../types';
import {MathContent} from './MathContent';
import {QuestionAIAssistant, useIsDesktopLayout} from './QuestionAIAssistant';
import {ScratchpadDrawer} from './ScratchpadDrawer';

interface PracticeViewProps {
  questions: EnrichedQuestion[];
  initialIndex: number;
  contextTitle: string;
  attempts: Record<string, AttemptRecord>;
  bookmarks: Record<string, 1>;
  fontScale: FontScale;
  onBack: () => void;
  onRecordAttempt: (q: EnrichedQuestion, response: string, ok: boolean, elapsedSec: number) => void;
  onToggleBookmark: (uid: string) => void;
  onQuestionChange?: (q: EnrichedQuestion, index: number) => void;
  onToast: (message: string, tone?: 'ok' | 'bad' | 'neutral') => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export const PracticeView: React.FC<PracticeViewProps> = ({
  questions,
  initialIndex,
  contextTitle,
  attempts,
  bookmarks,
  fontScale,
  onBack,
  onRecordAttempt,
  onToggleBookmark,
  onQuestionChange,
  onToast,
}) => {
  const [idx, setIdx] = useState(Math.max(0, Math.min(initialIndex, questions.length - 1)));
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [numVal, setNumVal] = useState('');
  const [checked, setChecked] = useState(false);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerPaused, setTimerPaused] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [showScratchpad, setShowScratchpad] = useState(false);
  const [showAI, setShowAI] = useState(false);
  const [shakeWrong, setShakeWrong] = useState(false);
  const isDesktop = useIsDesktopLayout();

  const q = questions[idx];
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Reset per-question interactive state on index change
  useEffect(() => {
    setSelectedOpt(null);
    setNumVal('');
    setChecked(false);
    setIsCorrect(null);
    setShowKey(false);
    setShowSolution(false);
    setElapsedSec(0);
    setTimerPaused(false);
    setShakeWrong(false);
    window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
    if (q && onQuestionChange) {
      onQuestionChange(q, idx);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, q?.i]);

  // Live stopwatch
  useEffect(() => {
    if (checked || timerPaused) return;
    const handle = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(handle);
  }, [checked, timerPaused, idx]);

  const handleCheck = () => {
    if (!q || checked) return;
    const response = q.t === 0 ? selectedOpt : numVal.trim();
    if (response === null || response === '') return;

    const verdict = judgeAnswer(q, response);
    if (!verdict) {
      onToast('No answer key available for this question', 'bad');
      return;
    }

    const hadPrior = Boolean(attempts[q.i]);
    setChecked(true);
    setIsCorrect(verdict.ok);
    onRecordAttempt(q, String(response), verdict.ok, elapsedSec);

    if (verdict.ok) {
      onToast('Correct answer', 'ok');
    } else {
      setShakeWrong(true);
      setTimeout(() => setShakeWrong(false), 320);
      onToast(hadPrior ? 'Incorrect' : 'Incorrect · Saved to Mistakes & Bookmarks', 'bad');
    }
  };

  const handleTryAgain = () => {
    setSelectedOpt(null);
    setNumVal('');
    setChecked(false);
    setIsCorrect(null);
    setShowKey(false);
    setShowSolution(false);
    setElapsedSec(0);
    setTimerPaused(false);
  };

  const goPrev = () => {
    if (idx > 0) setIdx(idx - 1);
  };

  const goNext = () => {
    if (idx < questions.length - 1) setIdx(idx + 1);
  };

  // Keyboard shortcuts for fast desktop CBT workflow
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showScratchpad || showPalette) {
        if (e.key === 'Escape') {
          setShowScratchpad(false);
          setShowPalette(false);
        }
        return;
      }
      const targetEl = e.target as HTMLElement | null;
      const targetTag = targetEl?.tagName;
      const inInput =
        targetTag === 'INPUT' || targetTag === 'TEXTAREA' || Boolean(targetEl?.isContentEditable);

      if (inInput) {
        // Allow Enter to submit numerical input, but never hijack AI Assistant textarea
        if (targetTag === 'INPUT' && e.key === 'Enter') {
          if (checked) {
            e.preventDefault();
            goNext();
          } else if (numVal.trim() !== '') {
            e.preventDefault();
            handleCheck();
          }
        }
        return;
      }

      if (e.key === 'Escape' && showAI) {
        setShowAI(false);
        return;
      }

      if (e.key === 'Enter') {
        if (checked) {
          e.preventDefault();
          goNext();
        } else {
          const canCheck = q?.t === 0 ? selectedOpt !== null : numVal.trim() !== '';
          if (canCheck) {
            e.preventDefault();
            handleCheck();
          }
        }
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key.toLowerCase() === 'b' && q) {
        e.preventDefault();
        onToggleBookmark(q.i);
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        setShowSolution((v) => !v);
      } else if (e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setShowAI((v) => !v);
      } else if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setShowPalette((v) => !v);
      } else if (!checked && q?.t === 0) {
        const lower = e.key.toLowerCase();
        const optIdx =
          'abcd'.indexOf(lower) >= 0 ? 'abcd'.indexOf(lower) : '1234'.indexOf(e.key);
        if (optIdx >= 0 && optIdx < q.o.length) {
          setSelectedOpt(optIdx);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!q) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center">
        <p className="text-sm text-slate-500 dark:text-slate-400">No question selected.</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium"
        >
          Back
        </button>
      </div>
    );
  }

  const isBookmarked = Boolean(bookmarks[q.i]);
  const priorAttempt = attempts[q.i];
  const canCheck = q.t === 0 ? selectedOpt !== null : numVal.trim() !== '';
  const correctKeyNum = Number(q.k);

  const stemTextClass =
    fontScale === 'compact'
      ? 'text-[15px] leading-[1.7]'
      : fontScale === 'large'
        ? 'text-[19px] leading-[1.85]'
        : 'text-[17px] leading-[1.78]';

  const appendKeypad = (val: string) => {
    if (checked) return;
    if (val === 'BS') {
      setNumVal((v) => v.slice(0, -1));
    } else if (val === 'CLR') {
      setNumVal('');
    } else if (val === '-' && numVal.includes('-')) {
      return;
    } else if (val === '.' && numVal.includes('.')) {
      return;
    } else {
      setNumVal((v) => v + val);
    }
  };

  return (
    <div ref={containerRef} className="min-h-screen flex flex-col">
      {/* Compact Sticky Top Practice Bar */}
      <div className="sticky top-0 z-30 h-14 px-3 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-[#F4F6FA]/92 dark:bg-[#0A0F1C]/92 backdrop-blur-md flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to list"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowPalette(true)}
            className="min-h-[40px] px-2.5 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors flex items-center gap-2 min-w-0"
          >
            <Grid2x2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <div className="text-left min-w-0">
              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums leading-tight whitespace-nowrap">
                Q {idx + 1} / {questions.length}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[110px] sm:max-w-[240px]">
                {contextTitle}
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowAI((v) => !v)}
            title="Toggle Google AI Assistant (G)"
            aria-pressed={showAI}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              showAI
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-blue-200 dark:border-blue-800/80 bg-blue-50/80 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:border-blue-500'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Google AI</span>
          </button>

          <button
            type="button"
            onClick={() => setTimerPaused((p) => !p)}
            title={timerPaused ? 'Resume timer' : 'Pause timer'}
            className="hidden sm:inline-flex min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] font-mono text-xs font-semibold text-blue-600 dark:text-blue-300 items-center gap-1.5 tabular-nums"
          >
            {timerPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            <span>{formatTimer(elapsedSec)}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowScratchpad(true)}
            title="Open rough sheet"
            aria-label="Open rough sheet"
            className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] text-slate-700 dark:text-slate-200 hover:border-blue-500 inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors"
          >
            <PenTool className="w-4 h-4" />
            <span className="hidden md:inline">Rough Sheet</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleBookmark(q.i)}
            aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark question'}
            title="Bookmark (B)"
            className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center transition-colors ${
              isBookmarked
                ? 'border-amber-400/70 bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] text-slate-600 dark:text-slate-300 hover:border-blue-500'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Question Body (+ Two-Zone Split on Desktop when Google AI is open) */}
      <div
        className={`flex-1 w-full mx-auto px-4 sm:px-6 pt-5 pb-28 sm:pb-12 transition-[max-width] duration-200 ${
          showAI && isDesktop ? 'max-w-7xl' : 'max-w-3xl'
        }`}
      >
        <div
          className={
            showAI && isDesktop
              ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
              : ''
          }
        >
          <div className={showAI && isDesktop ? 'lg:col-span-7 min-w-0' : 'min-w-0'}>
        {/* Clean Unboxed Metadata Strip (Zero-Pill Discipline) */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mb-4">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {formatShift(q.p, q.y)}
          </span>
          <span aria-hidden="true">·</span>
          <span>{q.chName}</span>
          <span aria-hidden="true">·</span>
          <span>{DIFF_LABELS[q.d]}</span>
          <span aria-hidden="true">·</span>
          <span>{q.t === 0 ? 'Single Correct' : 'Numerical'}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            +{q.m[0]} / −{q.m[1]}
          </span>
          {priorAttempt && (
            <>
              <span aria-hidden="true">·</span>
              <span
                className={
                  priorAttempt.f === 'c'
                    ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                    : 'text-rose-600 dark:text-rose-400 font-medium'
                }
              >
                Previously {priorAttempt.f === 'c' ? 'Correct' : 'Incorrect'} ({priorAttempt.n}x)
              </span>
            </>
          )}
        </div>

        {/* Question Card */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] p-5 sm:p-7">
          <div className={`${stemTextClass} text-slate-900 dark:text-slate-100`}>
            <MathContent html={q.q} />
          </div>
        </div>

        {/* Options (MCQ) or Numerical Input */}
        <div className="mt-5">
          {q.t === 0 ? (
            <div className="space-y-2.5">
              {q.o.map((optHtml, oi) => {
                const isSelected = selectedOpt === oi;
                const isKey = oi === correctKeyNum;
                const revealKey = checked || showKey;

                let stateClasses =
                  'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] hover:border-indigo-400 dark:hover:border-indigo-500/80';
                let badgeClasses =
                  'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';

                if (revealKey && isKey) {
                  stateClasses =
                    'border-emerald-500 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30';
                  badgeClasses = 'bg-emerald-600 text-white';
                } else if (checked && isSelected && !isKey) {
                  stateClasses =
                    'border-rose-500 dark:border-rose-500 bg-rose-50/70 dark:bg-rose-950/30';
                  badgeClasses = 'bg-rose-600 text-white';
                } else if (isSelected) {
                  stateClasses =
                    'border-indigo-600 dark:border-indigo-400 bg-indigo-50/60 dark:bg-indigo-950/35';
                  badgeClasses = 'bg-indigo-600 text-white';
                }

                return (
                  <button
                    key={oi}
                    type="button"
                    disabled={checked}
                    onClick={() => setSelectedOpt(oi)}
                    className={`w-full text-left rounded-2xl border p-4 sm:p-4.5 flex items-start gap-3.5 transition-all min-h-[56px] ${stateClasses} ${
                      shakeWrong && isSelected && !isKey ? 'animate-pyq-shake' : ''
                    } disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500`}
                  >
                    <span
                      className={`w-8 h-8 rounded-xl font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${badgeClasses}`}
                    >
                      {revealKey && isKey ? (
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      ) : checked && isSelected && !isKey ? (
                        <X className="w-4 h-4 stroke-[2.5]" />
                      ) : (
                        OPTION_LETTERS[oi] ?? String(oi + 1)
                      )}
                    </span>
                    <div className="flex-1 min-w-0 text-[15px] sm:text-base leading-relaxed text-slate-900 dark:text-slate-100 pt-0.5">
                      <MathContent html={optHtml} />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] p-5">
              <label
                htmlFor="numerical-answer"
                className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2"
              >
                Enter your numerical answer (±0.01 tolerance accepted)
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="numerical-answer"
                  type="text"
                  inputMode="decimal"
                  disabled={checked}
                  value={numVal}
                  onChange={(e) => setNumVal(e.target.value)}
                  placeholder="e.g. 42 or 3.14"
                  className={`flex-1 min-h-[48px] px-4 rounded-xl border font-mono text-base font-semibold bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none transition-colors ${
                    checked
                      ? isCorrect
                        ? 'border-emerald-500'
                        : 'border-rose-500'
                      : 'border-slate-200 dark:border-slate-700 focus:border-indigo-500'
                  }`}
                />
                {(checked || showKey) && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                    Key: {String(q.k)}
                  </div>
                )}
              </div>

              {/* Compact On-Screen Numeric Keypad for Mobile/Tablet */}
              {!checked && (
                <div className="mt-4 grid grid-cols-4 gap-2 sm:max-w-xs">
                  {['7', '8', '9', 'BS', '4', '5', '6', '-', '1', '2', '3', '.', '0', 'CLR'].map(
                    (key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => appendKeypad(key)}
                        className={`min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 font-mono text-sm font-semibold transition-colors ${
                          key === 'CLR'
                            ? 'col-span-3 text-rose-600 dark:text-rose-400 bg-rose-50/50 dark:bg-rose-950/20 hover:bg-rose-100/70'
                            : key === 'BS'
                              ? 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                              : 'text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-[#162038] hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {key === 'BS' ? '⌫' : key === 'CLR' ? 'Clear' : key}
                      </button>
                    ),
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Verdict & Secondary Controls Row */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {checked && (
              <div
                className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                  isCorrect
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {isCorrect ? (
                  <>
                    <Check className="w-4 h-4 stroke-[2.5]" />
                    <span>Correct (+{q.m[0]})</span>
                  </>
                ) : (
                  <>
                    <X className="w-4 h-4 stroke-[2.5]" />
                    <span>
                      Incorrect (−{q.m[1]}) · Correct answer is{' '}
                      {q.t === 0 ? OPTION_LETTERS[correctKeyNum] ?? String(q.k) : String(q.k)}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {!showAI && (
              <button
                type="button"
                onClick={() => setShowAI(true)}
                className="min-h-[38px] px-3.5 rounded-xl border border-blue-200 dark:border-blue-800/80 bg-blue-50/80 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:border-blue-500 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ask Google AI</span>
              </button>
            )}
            {!checked && !showKey && (
              <button
                type="button"
                onClick={() => setShowKey(true)}
                className="min-h-[38px] px-3 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Show Key</span>
              </button>
            )}
            {q.s && (
              <button
                type="button"
                onClick={() => setShowSolution((s) => !s)}
                className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  showSolution
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] text-slate-700 dark:text-slate-200 hover:border-blue-500'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{showSolution ? 'Hide Solution' : 'Solution'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Solution Box */}
        {showSolution && q.s && (
          <div className="mt-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] p-5 sm:p-6">
            <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mb-3">
              Step-by-Step Solution
            </div>
            <div className="text-[15px] leading-[1.8] text-slate-800 dark:text-slate-200 overflow-x-auto">
              <MathContent html={q.s} />
            </div>
          </div>
        )}

        {/* Desktop Inline Action Bar */}
        <div className="hidden sm:flex items-center justify-between gap-3 mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={goPrev}
            disabled={idx === 0}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-500 disabled:opacity-40 inline-flex items-center gap-1.5 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          <div className="flex items-center gap-2.5">
            {checked ? (
              <button
                type="button"
                onClick={handleTryAgain}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-500 inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Try Again</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCheck}
                disabled={!canCheck}
                className="min-h-[44px] px-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-sm font-semibold transition-colors"
              >
                Check Answer
              </button>
            )}

            <button
              type="button"
              onClick={goNext}
              disabled={idx >= questions.length - 1}
              className={`min-h-[44px] px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
                checked
                  ? 'bg-blue-600 hover:bg-blue-500 text-white'
                  : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] text-slate-700 dark:text-slate-200 hover:border-blue-500'
              }`}
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
          </div>

          {/* Desktop Right-Zone Google AI Assistant Panel */}
          {showAI && isDesktop && (
            <div className="lg:col-span-5 min-w-0">
              <QuestionAIAssistant
                question={q}
                userAnswer={
                  q.t === 0
                    ? selectedOpt !== null
                      ? `Option ${OPTION_LETTERS[selectedOpt] ?? selectedOpt + 1}`
                      : undefined
                    : numVal.trim() || undefined
                }
                userChecked={checked}
                userWasCorrect={isCorrect}
                onClose={() => setShowAI(false)}
                variant="panel"
              />
            </div>
          )}
        </div>
      </div>

      {/* Mobile Thumb-Zone Bottom Action Bar */}
      <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0D1322]/95 backdrop-blur-md px-3 pt-2.5 pb-safe">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goPrev}
            disabled={idx === 0}
            aria-label="Previous question"
            className="min-h-[46px] min-w-[46px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151E35] flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-35"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          {checked ? (
            <>
              <button
                type="button"
                onClick={handleTryAgain}
                className="min-h-[46px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151E35] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={goNext}
                disabled={idx >= questions.length - 1}
                className="flex-1 min-h-[46px] rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <span>Next Question</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleCheck}
                disabled={!canCheck}
                className="flex-1 min-h-[46px] rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-sm font-semibold"
              >
                Check Answer
              </button>
              <button
                type="button"
                onClick={goNext}
                disabled={idx >= questions.length - 1}
                aria-label="Next question"
                className="min-h-[46px] min-w-[46px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151E35] flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-35"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Question Palette Bottom Sheet / Drawer */}
      {showPalette && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setShowPalette(false)}
        >
          <div
            className="w-full sm:max-w-lg max-h-[78vh] rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Question Palette
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {questions.length} questions · Tap any number to jump
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPalette(false)}
                aria-label="Close palette"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800/80">
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> Correct
              </span>
              <span className="inline-flex items-center gap-1.5">
                <X className="w-3 h-3 text-rose-600 dark:text-rose-400" /> Incorrect
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Bookmark className="w-3 h-3 text-amber-500 fill-amber-500" /> Bookmarked
              </span>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-6 sm:grid-cols-8 gap-2">
              {questions.map((item, i) => {
                const att = attempts[item.i];
                const bm = Boolean(bookmarks[item.i]);
                const isCurrent = i === idx;
                let cls =
                  'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#162038] text-slate-700 dark:text-slate-300';
                if (att?.f === 'c') {
                  cls =
                    'border-emerald-400/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300';
                } else if (att?.f === 'w') {
                  cls =
                    'border-rose-400/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300';
                }
                if (isCurrent) {
                  cls += ' ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-[#11182B]';
                }
                return (
                  <button
                    key={item.i}
                    type="button"
                    onClick={() => {
                      setIdx(i);
                      setShowPalette(false);
                    }}
                    className={`relative min-h-[42px] rounded-xl border font-mono text-xs font-semibold tabular-nums flex items-center justify-center transition-colors ${cls}`}
                  >
                    {i + 1}
                    {bm && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-500"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Google AI Assistant Bottom Sheet */}
      {showAI && !isDesktop && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs"
          onClick={() => setShowAI(false)}
        >
          <div className="w-full" onClick={(e) => e.stopPropagation()}>
            <QuestionAIAssistant
              question={q}
              userAnswer={
                q.t === 0
                  ? selectedOpt !== null
                    ? `Option ${OPTION_LETTERS[selectedOpt] ?? selectedOpt + 1}`
                    : undefined
                  : numVal.trim() || undefined
              }
              userChecked={checked}
              userWasCorrect={isCorrect}
              onClose={() => setShowAI(false)}
              variant="sheet"
            />
          </div>
        </div>
      )}

      {/* Rough Sheet Canvas Drawer */}
      <ScratchpadDrawer
        open={showScratchpad}
        onClose={() => setShowScratchpad(false)}
        questionLabel={`Q ${idx + 1} · ${q.chName}`}
      />
    </div>
  );
};
