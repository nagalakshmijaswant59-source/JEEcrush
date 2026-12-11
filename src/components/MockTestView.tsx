import React, {useEffect, useMemo, useState} from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Grid2x2,
  PenTool,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import {loadQuestionsByUids} from '../lib/dataLoader';
import {DIFF_LABELS, formatShift, formatTimer, judgeAnswer} from '../lib/richMath';
import type {
  AttemptRecord,
  DifficultyCode,
  EnrichedQuestion,
  MockHistoryEntry,
  MockTestConfig,
  PYQIndex,
  SubjectKey,
} from '../types';
import {MathContent} from './MathContent';
import {QuestionAIAssistant, useIsDesktopLayout} from './QuestionAIAssistant';
import {ScratchpadDrawer} from './ScratchpadDrawer';

interface MockTestViewProps {
  index: PYQIndex;
  attempts: Record<string, AttemptRecord>;
  history: MockHistoryEntry[];
  onCompleteMock: (
    entry: MockHistoryEntry,
    attemptBatch: Array<{q: EnrichedQuestion; response: string; ok: boolean; sec: number}>,
  ) => void;
  onActiveChange: (active: boolean) => void;
}

const LETTERS = ['A', 'B', 'C', 'D'];

export const MockTestView: React.FC<MockTestViewProps> = ({
  index,
  attempts,
  history,
  onCompleteMock,
  onActiveChange,
}) => {
  const [phase, setPhase] = useState<'builder' | 'exam' | 'result' | 'review'>('builder');
  const [config, setConfig] = useState<MockTestConfig>({
    subjects: ['ph', 'ch', 'ma'],
    count: 25,
    durationMin: 60,
    difficulty: 'all',
    unattemptedOnly: false,
  });
  const [loadingExam, setLoadingExam] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Active exam state
  const [examQuestions, setExamQuestions] = useState<EnrichedQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [marked, setMarked] = useState<Record<string, boolean>>({});
  const [remainingSec, setRemainingSec] = useState(3600);
  const [totalSec, setTotalSec] = useState(3600);
  const [showPalette, setShowPalette] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showScratchpad, setShowScratchpad] = useState(false);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [showReviewAI, setShowReviewAI] = useState(false);
  const isDesktop = useIsDesktopLayout();

  useEffect(() => {
    onActiveChange(phase === 'exam');
    return () => onActiveChange(false);
  }, [phase, onActiveChange]);

  const availablePool = useMemo(() => {
    const subSet = new Set(config.subjects);
    const uids: string[] = [];
    for (const [uid, meta] of Object.entries(index.qMeta)) {
      const sub = index.subjects[meta[0]];
      if (!sub || !subSet.has(sub.k)) continue;
      if (config.difficulty !== 'all' && meta[3] !== config.difficulty) continue;
      if (config.unattemptedOnly && attempts[uid]) continue;
      uids.push(uid);
    }
    return uids;
  }, [index, config, attempts]);

  // Countdown timer during exam
  useEffect(() => {
    if (phase !== 'exam') return;
    const handle = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(handle);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(handle);
  }, [phase]);

  // Auto-submit when timer hits zero
  useEffect(() => {
    if (phase === 'exam' && remainingSec === 0 && examQuestions.length > 0) {
      finalizeExam();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingSec, phase]);

  const toggleSubject = (k: SubjectKey) => {
    setConfig((prev) => {
      const has = prev.subjects.includes(k);
      if (has && prev.subjects.length === 1) return prev; // Keep at least 1
      return {
        ...prev,
        subjects: has ? prev.subjects.filter((x) => x !== k) : [...prev.subjects, k],
      };
    });
  };

  const startMock = async () => {
    if (availablePool.length === 0) {
      setErrorMsg('No questions available for these settings.');
      return;
    }
    setErrorMsg(null);
    setLoadingExam(true);
    try {
      // Balanced Fisher-Yates shuffle across selected subjects
      const bySub = new Map<SubjectKey, string[]>();
      for (const s of config.subjects) bySub.set(s, []);
      for (const uid of availablePool) {
        const sub = index.subjects[index.qMeta[uid][0]].k;
        bySub.get(sub)?.push(uid);
      }

      const shuffle = (arr: string[]) => {
        const copy = arr.slice();
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
      };

      const target = Math.min(config.count, availablePool.length);
      const perSub = Math.floor(target / config.subjects.length);
      const chosen: string[] = [];
      const leftovers: string[] = [];

      for (const s of config.subjects) {
        const sh = shuffle(bySub.get(s) || []);
        chosen.push(...sh.slice(0, perSub));
        leftovers.push(...sh.slice(perSub));
      }
      if (chosen.length < target) {
        chosen.push(...shuffle(leftovers).slice(0, target - chosen.length));
      }

      const loaded = await loadQuestionsByUids(index, chosen);
      // Group by subject order Physics -> Chemistry -> Maths like real JEE Main CBT
      const order: Record<SubjectKey, number> = {ph: 0, ch: 1, ma: 2};
      loaded.sort((a, b) => order[a.subKey] - order[b.subKey]);

      const secs = config.durationMin * 60;
      setExamQuestions(loaded);
      setAnswers({});
      setMarked({});
      setCurrentIdx(0);
      setTotalSec(secs);
      setRemainingSec(secs);
      setShowSubmitModal(false);
      setShowPalette(false);
      setPhase('exam');
      window.scrollTo({top: 0});
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to load mock test questions.');
    } finally {
      setLoadingExam(false);
    }
  };

  const evaluateExam = () => {
    let score = 0;
    let maxScore = 0;
    let correct = 0;
    let wrong = 0;
    let unattempted = 0;
    const bySub: Record<
      SubjectKey,
      {name: string; score: number; maxScore: number; correct: number; wrong: number; total: number}
    > = {
      ph: {name: 'Physics', score: 0, maxScore: 0, correct: 0, wrong: 0, total: 0},
      ch: {name: 'Chemistry', score: 0, maxScore: 0, correct: 0, wrong: 0, total: 0},
      ma: {name: 'Mathematics', score: 0, maxScore: 0, correct: 0, wrong: 0, total: 0},
    };
    const batch: Array<{q: EnrichedQuestion; response: string; ok: boolean; sec: number}> = [];
    const avgSec = Math.max(
      1,
      Math.round((totalSec - remainingSec) / Math.max(1, Object.keys(answers).length)),
    );

    for (const q of examQuestions) {
      const plus = q.m[0] || 4;
      const minus = q.m[1] ?? 1;
      maxScore += plus;
      bySub[q.subKey].maxScore += plus;
      bySub[q.subKey].total++;

      const ans = answers[q.i];
      if (ans === undefined || ans.trim() === '') {
        unattempted++;
        continue;
      }
      const verdict = judgeAnswer(q, ans);
      if (verdict?.ok) {
        score += plus;
        correct++;
        bySub[q.subKey].score += plus;
        bySub[q.subKey].correct++;
        batch.push({q, response: ans, ok: true, sec: avgSec});
      } else {
        score -= minus;
        wrong++;
        bySub[q.subKey].score -= minus;
        bySub[q.subKey].wrong++;
        batch.push({q, response: ans, ok: false, sec: avgSec});
      }
    }

    return {score, maxScore, correct, wrong, unattempted, bySub, batch};
  };

  const finalizeExam = () => {
    const res = evaluateExam();
    const title =
      config.subjects.length === 3
        ? `Full PCM Mock (${examQuestions.length} Qs)`
        : `${config.subjects
            .map((k) => index.subjects.find((s) => s.k === k)?.short)
            .join(' + ')} Mock (${examQuestions.length} Qs)`;

    const entry: MockHistoryEntry = {
      id: `mock-${Date.now()}`,
      date: Date.now(),
      title,
      score: res.score,
      maxScore: res.maxScore,
      correct: res.correct,
      wrong: res.wrong,
      unattempted: res.unattempted,
      total: examQuestions.length,
      durationSec: totalSec,
      spentSec: Math.max(1, totalSec - remainingSec),
    };
    onCompleteMock(entry, res.batch);
    setShowSubmitModal(false);
    setPhase('result');
    window.scrollTo({top: 0});
  };

  // ==================== BUILDER PHASE ====================
  if (phase === 'builder') {
    const presets = [
      {label: 'Quick Sprint', count: 15, min: 30},
      {label: 'Chapter Drill', count: 25, min: 60},
      {label: 'Mini Paper', count: 30, min: 75},
      {label: 'Full JEE Main', count: 75, min: 180},
    ];

    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Timed CBT Mock Test
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Generate an authentic JEE Main computer-based test with +4 / −1 scoring, countdown
            timer, and full solution review.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Config Panel */}
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] p-5 sm:p-6 space-y-6">
            {/* Presets */}
            <div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
                Quick Presets
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {presets.map((p) => {
                  const active = config.count === p.count && config.durationMin === p.min;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({...prev, count: p.count, durationMin: p.min}))
                      }
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        active
                          ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-800 hover:border-indigo-400 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <div className="text-xs font-bold">{p.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {p.count} Qs · {p.min} min
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subjects */}
            <div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
                Subjects Included
              </div>
              <div className="grid grid-cols-3 gap-2">
                {index.subjects.map((s) => {
                  const selected = config.subjects.includes(s.k);
                  return (
                    <button
                      key={s.k}
                      type="button"
                      onClick={() => toggleSubject(s.k)}
                      className={`min-h-[44px] px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                        selected
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#162038] text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                      <span>{s.short}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Difficulty & Unattempted */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Difficulty Level
                </div>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800">
                  {(
                    [
                      ['all', 'Mix'],
                      [0, 'Easy'],
                      [1, 'Med'],
                      [2, 'Hard'],
                    ] as Array<['all' | DifficultyCode, string]>
                  ).map(([val, label]) => (
                    <button
                      key={String(val)}
                      type="button"
                      onClick={() => setConfig((prev) => ({...prev, difficulty: val}))}
                      className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                        config.difficulty === val
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Question Pool
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({...prev, unattemptedOnly: !prev.unattemptedOnly}))
                  }
                  className={`w-full min-h-[44px] px-4 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors ${
                    config.unattemptedOnly
                      ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/35 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#162038] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span>Only unattempted questions</span>
                  <span>{config.unattemptedOnly ? 'On' : 'Off'}</span>
                </button>
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {availablePool.length.toLocaleString()} matching PYQs in pool · Will draw{' '}
                <strong className="text-slate-900 dark:text-white">
                  {Math.min(config.count, availablePool.length)}
                </strong>{' '}
                questions
              </div>
              <button
                type="button"
                disabled={loadingExam || availablePool.length === 0}
                onClick={() => void startMock()}
                className="min-h-[46px] px-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{loadingExam ? 'Preparing Test...' : 'Start Mock Test'}</span>
              </button>
            </div>
          </div>

          {/* Past Mock History */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] p-5 flex flex-col">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
              Recent Mock Tests
            </h2>
            {history.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-xs text-slate-500 dark:text-slate-400">
                <Timer className="w-6 h-6 text-slate-400 mb-2" />
                <p>No mock tests completed yet.</p>
                <p className="mt-1">Your timed test scores will appear here.</p>
              </div>
            ) : (
              <div className="space-y-3 overflow-y-auto max-h-[360px]">
                {history.slice(0, 10).map((h) => {
                  const acc =
                    h.correct + h.wrong > 0
                      ? Math.round((100 * h.correct) / (h.correct + h.wrong))
                      : 0;
                  return (
                    <div
                      key={h.id}
                      className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800/90 bg-slate-50/70 dark:bg-[#0C1222]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {h.title}
                        </span>
                        <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums shrink-0">
                          {h.score}/{h.maxScore}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {new Date(h.date).toLocaleDateString()} · {h.correct}✓ · {h.wrong}✕ · {acc}%
                        acc
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== EXAM PHASE ====================
  if (phase === 'exam') {
    const q = examQuestions[currentIdx];
    const currentAns = answers[q.i] ?? '';
    const isMarked = Boolean(marked[q.i]);
    const answeredCount = Object.values(answers).filter((v) => v.trim() !== '').length;
    const markedCount = Object.values(marked).filter(Boolean).length;
    const lowTime = remainingSec < 300;

    return (
      <div className="min-h-screen flex flex-col">
        {/* Sticky CBT Exam Header */}
        <div className="sticky top-0 z-30 h-14 px-3 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0D1322]/95 backdrop-blur-md flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowPalette(true)}
            className="min-h-[40px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
          >
            <Grid2x2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <div className="text-left">
              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                Q {currentIdx + 1} / {examQuestions.length}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{q.subName}</div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <div
              className={`min-h-[38px] px-3 rounded-xl border font-mono text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 tabular-nums ${
                lowTime
                  ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151E35] text-slate-900 dark:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{formatTimer(remainingSec)}</span>
            </div>

            <button
              type="button"
              onClick={() => setShowScratchpad(true)}
              aria-label="Rough sheet"
              className="min-h-[38px] min-w-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] text-slate-700 dark:text-slate-200 flex items-center justify-center"
            >
              <PenTool className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap transition-colors"
            >
              Submit
            </button>
          </div>
        </div>

        {/* Question Workspace */}
        <div className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-28">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-200">{q.subName}</span>
              <span>·</span>
              <span>{q.t === 0 ? 'Single Correct' : 'Numerical'}</span>
              <span>·</span>
              <span className="font-mono tabular-nums">
                +{q.m[0]} / −{q.m[1]}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setMarked((m) => ({...m, [q.i]: !m[q.i]}))}
              className={`min-h-[34px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                isMarked
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-amber-400'
              }`}
            >
              <Flag className={`w-3.5 h-3.5 ${isMarked ? 'fill-current' : ''}`} />
              <span>{isMarked ? 'Marked' : 'Mark for Review'}</span>
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] p-5 sm:p-7 text-[16px] sm:text-[17px] leading-[1.78] text-slate-900 dark:text-slate-100">
            <MathContent html={q.q} />
          </div>

          <div className="mt-5">
            {q.t === 0 ? (
              <div className="space-y-2.5">
                {q.o.map((optHtml, oi) => {
                  const selected = currentAns === String(oi);
                  return (
                    <button
                      key={oi}
                      type="button"
                      onClick={() => setAnswers((prev) => ({...prev, [q.i]: String(oi)}))}
                      className={`w-full text-left rounded-2xl border p-4 flex items-start gap-3.5 min-h-[56px] transition-colors ${
                        selected
                          ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] hover:border-indigo-400'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-xl font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                          selected
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {LETTERS[oi]}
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
                  htmlFor="mock-num-input"
                  className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2"
                >
                  Numerical Answer
                </label>
                <input
                  id="mock-num-input"
                  type="text"
                  inputMode="decimal"
                  value={currentAns}
                  onChange={(e) => setAnswers((prev) => ({...prev, [q.i]: e.target.value}))}
                  placeholder="Type numeric value"
                  className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] font-mono text-base font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom CBT Nav Bar */}
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0D1322]/95 backdrop-blur-md px-3 sm:px-6 pt-2.5 pb-safe">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                disabled={currentIdx === 0}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151E35] text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 disabled:opacity-35 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Prev</span>
              </button>
              <button
                type="button"
                disabled={!currentAns}
                onClick={() =>
                  setAnswers((prev) => {
                    const copy = {...prev};
                    delete copy[q.i];
                    return copy;
                  })
                }
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 disabled:opacity-35"
              >
                Clear
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (currentIdx < examQuestions.length - 1) {
                  setCurrentIdx(currentIdx + 1);
                } else {
                  setShowSubmitModal(true);
                }
              }}
              className="min-h-[44px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <span>{currentIdx < examQuestions.length - 1 ? 'Save & Next' : 'Finish & Submit'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* CBT Question Palette */}
        {showPalette && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
            onClick={() => setShowPalette(false)}
          >
            <div
              className="w-full sm:max-w-lg max-h-[80vh] rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Test Palette
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {answeredCount} answered · {markedCount} marked ·{' '}
                    {examQuestions.length - answeredCount} left
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPalette(false)}
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-6 sm:grid-cols-8 gap-2">
                {examQuestions.map((item, i) => {
                  const ans = Boolean(answers[item.i]?.trim());
                  const mrk = Boolean(marked[item.i]);
                  let cls =
                    'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#162038] text-slate-700 dark:text-slate-300';
                  if (mrk) {
                    cls =
                      'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300';
                  } else if (ans) {
                    cls =
                      'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300';
                  }
                  if (i === currentIdx) {
                    cls += ' ring-2 ring-indigo-500';
                  }
                  return (
                    <button
                      key={item.i}
                      type="button"
                      onClick={() => {
                        setCurrentIdx(i);
                        setShowPalette(false);
                      }}
                      className={`min-h-[42px] rounded-xl border font-mono text-xs font-semibold tabular-nums ${cls}`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Submit Confirmation Modal */}
        {showSubmitModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
            onClick={() => setShowSubmitModal(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Submit Mock Test?</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
                You answered <strong className="text-slate-900 dark:text-white">{answeredCount}</strong>{' '}
                of {examQuestions.length} questions ({markedCount} marked for review).
              </p>
              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={finalizeExam}
                  className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
                >
                  Submit Test
                </button>
              </div>
            </div>
          </div>
        )}

        <ScratchpadDrawer
          open={showScratchpad}
          onClose={() => setShowScratchpad(false)}
          questionLabel={`Mock Q ${currentIdx + 1} · ${q.subName}`}
        />
      </div>
    );
  }

  // ==================== RESULT SCORECARD ====================
  if (phase === 'result') {
    const res = evaluateExam();
    const attempted = res.correct + res.wrong;
    const accuracy = attempted > 0 ? Math.round((100 * res.correct) / attempted) : 0;
    const spent = Math.max(1, totalSec - remainingSec);

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                Mock Test Scorecard
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {res.score}{' '}
                <span className="text-lg font-medium text-slate-400">/ {res.maxScore}</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                Completed in {formatTimer(spent)} · {accuracy}% accuracy
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setReviewIdx(0);
                  setPhase('review');
                }}
                className="min-h-[44px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors"
              >
                Review Solutions
              </button>
              <button
                type="button"
                onClick={() => setPhase('builder')}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>New Test</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 py-6 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {res.correct}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Correct</div>
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                {res.wrong}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Incorrect</div>
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                {res.unattempted}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Unattempted</div>
            </div>
          </div>

          <div className="pt-6 space-y-3">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Subject Breakdown
            </h2>
            {Object.values(res.bySub)
              .filter((s) => s.total > 0)
              .map((s) => (
                <div
                  key={s.name}
                  className="flex items-center justify-between py-2.5 border-b border-slate-100 dark:border-slate-800/80 last:border-0 text-sm"
                >
                  <span className="font-semibold text-slate-900 dark:text-white">{s.name}</span>
                  <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      {s.correct}✓
                    </span>
                    <span className="text-rose-600 dark:text-rose-400 font-medium">{s.wrong}✕</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {s.score}/{s.maxScore}
                    </span>
                  </div>
                </div>
              ))}
          </div>
        </div>
      </div>
    );
  }

  // ==================== SOLUTION REVIEW PHASE ====================
  const rq = examQuestions[reviewIdx];
  const userResp = answers[rq.i] ?? '';
  const verdict = userResp.trim() !== '' ? judgeAnswer(rq, userResp) : null;
  const correctKeyNum = Number(rq.k);

  return (
    <div
      className={`mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-20 transition-[max-width] duration-200 ${
        showReviewAI && isDesktop ? 'max-w-7xl' : 'max-w-3xl'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <button
          type="button"
          onClick={() => {
            setShowReviewAI(false);
            setPhase('result');
          }}
          className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Scorecard</span>
        </button>

        <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
          Review Q {reviewIdx + 1} / {examQuestions.length}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowReviewAI((v) => !v)}
            aria-pressed={showReviewAI}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              showReviewAI
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-blue-200 dark:border-blue-800/80 bg-blue-50/80 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:border-blue-500'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Google AI</span>
          </button>
          <button
            type="button"
            disabled={reviewIdx === 0}
            aria-label="Previous review question"
            onClick={() => setReviewIdx((i) => i - 1)}
            className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] flex items-center justify-center disabled:opacity-35"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={reviewIdx >= examQuestions.length - 1}
            aria-label="Next review question"
            onClick={() => setReviewIdx((i) => i + 1)}
            className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] flex items-center justify-center disabled:opacity-35"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        className={
          showReviewAI && isDesktop
            ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
            : ''
        }
      >
        <div className={showReviewAI && isDesktop ? 'lg:col-span-7 min-w-0' : 'min-w-0'}>
          {/* Review Metadata */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mb-3">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {formatShift(rq.p, rq.y)}
            </span>
            <span>·</span>
            <span>{rq.chName}</span>
            <span>·</span>
            <span>{DIFF_LABELS[rq.d]}</span>
            <span>·</span>
            <span
              className={
                verdict === null
                  ? 'text-slate-500 font-medium'
                  : verdict.ok
                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                    : 'text-rose-600 dark:text-rose-400 font-semibold'
              }
            >
              {verdict === null ? 'Unattempted' : verdict.ok ? 'Correct' : 'Incorrect'}
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] p-5 sm:p-6 text-[16px] leading-[1.78]">
            <MathContent html={rq.q} />
          </div>

          {rq.t === 0 ? (
            <div className="mt-4 space-y-2">
              {rq.o.map((optHtml, oi) => {
                const isKey = oi === correctKeyNum;
                const isUser = userResp === String(oi);
                let cls = 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B]';
                if (isKey) cls = 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30';
                else if (isUser && !isKey) cls = 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/30';
                return (
                  <div key={oi} className={`rounded-2xl border p-4 flex items-start gap-3 ${cls}`}>
                    <span className="w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center bg-slate-100 dark:bg-slate-800 shrink-0">
                      {LETTERS[oi]}
                    </span>
                    <div className="flex-1 text-sm sm:text-base">
                      <MathContent html={optHtml} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] p-4 flex items-center justify-between text-sm font-mono">
              <span>Your answer: {userResp || '—'}</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                Key: {String(rq.k)}
              </span>
            </div>
          )}

          {rq.s && (
            <div className="mt-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12192B] p-5 sm:p-6">
              <div className="text-xs font-bold text-blue-600 dark:text-blue-400 mb-3">
                Step-by-Step Solution
              </div>
              <div className="text-[15px] leading-[1.8]">
                <MathContent html={rq.s} />
              </div>
            </div>
          )}
        </div>

        {/* Desktop Right-Zone Google AI Assistant in Review */}
        {showReviewAI && isDesktop && (
          <div className="lg:col-span-5 min-w-0">
            <QuestionAIAssistant
              question={rq}
              userAnswer={
                rq.t === 0 && userResp !== ''
                  ? `Option ${LETTERS[Number(userResp)] ?? userResp}`
                  : userResp || undefined
              }
              userChecked={true}
              userWasCorrect={verdict?.ok ?? null}
              onClose={() => setShowReviewAI(false)}
              variant="panel"
            />
          </div>
        )}
      </div>

      {/* Mobile Google AI Assistant Bottom Sheet in Review */}
      {showReviewAI && !isDesktop && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs"
          onClick={() => setShowReviewAI(false)}
        >
          <div className="w-full" onClick={(e) => e.stopPropagation()}>
            <QuestionAIAssistant
              question={rq}
              userAnswer={
                rq.t === 0 && userResp !== ''
                  ? `Option ${LETTERS[Number(userResp)] ?? userResp}`
                  : userResp || undefined
              }
              userChecked={true}
              userWasCorrect={verdict?.ok ?? null}
              onClose={() => setShowReviewAI(false)}
              variant="sheet"
            />
          </div>
        </div>
      )}
    </div>
  );
};
