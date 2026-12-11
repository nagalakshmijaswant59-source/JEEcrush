import type {
  AttemptRecord,
  FontScale,
  LastSessionPointer,
  MockHistoryEntry,
  PYQIndex,
  ProgressState,
  ThemeMode,
} from '../types';

const STORAGE_KEY = 'mdp1500.v1';
const THEME_KEY = 'jeePro.theme';
const FONT_KEY = 'jeePro.fontScale';

export function createEmptyProgress(): ProgressState {
  return {
    v: 1,
    att: {},
    bm: {},
    mockHistory: [],
  };
}

export function loadProgress(): ProgressState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return createEmptyProgress();
    const isPlain = (x: unknown): x is Record<string, unknown> =>
      Boolean(x) && typeof x === 'object' && !Array.isArray(x);
    return {
      v: 1,
      att: isPlain(parsed.att) ? (parsed.att as Record<string, AttemptRecord>) : {},
      bm: isPlain(parsed.bm) ? (parsed.bm as Record<string, 1>) : {},
      mockHistory: Array.isArray(parsed.mockHistory)
        ? (parsed.mockHistory as MockHistoryEntry[])
        : [],
      lastSession: isPlain(parsed.lastSession)
        ? (parsed.lastSession as unknown as LastSessionPointer)
        : undefined,
    };
  } catch {
    return createEmptyProgress();
  }
}

export function saveProgress(state: ProgressState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'dark';
  }
}

export function applyTheme(theme: ThemeMode): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore storage quota errors
  }
}

export function loadFontScale(): FontScale {
  try {
    const saved = localStorage.getItem(FONT_KEY);
    if (saved === 'compact' || saved === 'standard' || saved === 'large') return saved;
  } catch {
    // ignore
  }
  return 'standard';
}

export function saveFontScale(scale: FontScale): void {
  try {
    localStorage.setItem(FONT_KEY, scale);
  } catch {
    // ignore
  }
}

export function exportProgressJson(state: ProgressState): void {
  // Exact compatible format with top1500pyqs.pages.dev backups!
  const payload = {
    app: 'must-do-1500-pyq',
    version: 1,
    exportedAt: new Date().toISOString(),
    progress: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `must-do-1500-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 500);
}

export function parseBackupFile(
  rawText: string,
  index: PYQIndex,
): {ok: true; state: ProgressState; attemptCount: number; bookmarkCount: number} | {ok: false; error: string} {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {ok: false, error: 'File is not valid JSON.'};
  }
  if (!parsed || parsed.app !== 'must-do-1500-pyq' || !parsed.progress || typeof parsed.progress !== 'object') {
    return {ok: false, error: 'Not a valid Must-Do 1500 PYQ backup file.'};
  }

  const prog = parsed.progress as Record<string, unknown>;
  const rawAtt = prog.att && typeof prog.att === 'object' && !Array.isArray(prog.att) ? (prog.att as Record<string, unknown>) : {};
  const rawBm = prog.bm && typeof prog.bm === 'object' && !Array.isArray(prog.bm) ? (prog.bm as Record<string, unknown>) : {};

  const validAtt: Record<string, AttemptRecord> = {};
  for (const [uid, val] of Object.entries(rawAtt)) {
    if (!index.qMeta[uid]) continue;
    if (val && typeof val === 'object') {
      const rec = val as Partial<AttemptRecord>;
      if (rec.f === 'c' || rec.f === 'w') {
        validAtt[uid] = {
          f: rec.f,
          r: String(rec.r ?? ''),
          n: Number(rec.n) || 1,
          s: Number(rec.s) || 0,
          d: Number(rec.d) || Date.now(),
          l: rec.l === 'c' || rec.l === 'w' ? rec.l : undefined,
        };
      }
    }
  }

  const validBm: Record<string, 1> = {};
  for (const [uid, val] of Object.entries(rawBm)) {
    if (index.qMeta[uid] && val) validBm[uid] = 1;
  }

  const mockHistory = Array.isArray(prog.mockHistory) ? (prog.mockHistory as MockHistoryEntry[]) : [];
  const state: ProgressState = {
    v: 1,
    att: validAtt,
    bm: validBm,
    mockHistory,
  };

  return {
    ok: true,
    state,
    attemptCount: Object.keys(validAtt).length,
    bookmarkCount: Object.keys(validBm).length,
  };
}

export function computeUidStats(uids: string[], att: Record<string, AttemptRecord>) {
  let attempted = 0;
  let correct = 0;
  for (const uid of uids) {
    const rec = att[uid];
    if (rec) {
      attempted++;
      if (rec.f === 'c') correct++;
    }
  }
  const wrong = attempted - correct;
  const accuracy = attempted > 0 ? Math.round((100 * correct) / attempted) : 0;
  return {total: uids.length, attempted, correct, wrong, accuracy};
}

export function computeDailyActivity(att: Record<string, AttemptRecord>, days = 14) {
  const byDay = new Map<string, {total: number; correct: number}>();
  const toKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  for (const rec of Object.values(att)) {
    if (!rec.d) continue;
    const key = toKey(new Date(rec.d));
    const cur = byDay.get(key) || {total: 0, correct: 0};
    cur.total++;
    if (rec.f === 'c') cur.correct++;
    byDay.set(key, cur);
  }

  // Compute current consecutive day streak
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  if (!byDay.has(toKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (byDay.has(toKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }

  const series: Array<{dateKey: string; label: string; total: number; correct: number}> = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = toKey(d);
    const val = byDay.get(key) || {total: 0, correct: 0};
    series.push({
      dateKey: key,
      label: d.toLocaleDateString(undefined, {month: 'short', day: 'numeric'}),
      total: val.total,
      correct: val.correct,
    });
  }

  const todayCount = byDay.get(toKey(today))?.total ?? 0;
  return {streak, todayCount, series};
}
