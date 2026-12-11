export type SubjectKey = 'ph' | 'ch' | 'ma';
export type DifficultyCode = 0 | 1 | 2; // 0 = Easy, 1 = Medium, 2 = Hard
export type QuestionTypeCode = 0 | 1; // 0 = MCQ, 1 = Numerical
export type FontScale = 'compact' | 'standard' | 'large';
export type ThemeMode = 'dark' | 'light';

export interface QuestionRecord {
  i: string; // uid
  t: QuestionTypeCode;
  q: string; // html/mathml/latex question stem
  o: string[]; // MCQ options (empty for numerical)
  k: number | string; // answer key (0-3 for MCQ, string/num for numerical)
  s: string; // solution html
  y: number; // year
  p: string; // paper/shift string
  d: DifficultyCode;
  m: [number, number]; // [plusMarks, minusMarks]
  snip?: string;
}

export interface EnrichedQuestion extends QuestionRecord {
  subKey: SubjectKey;
  subName: string;
  chId: string;
  chName: string;
}

export interface ChapterIndex {
  id: string; // e.g. "ph_0"
  origId: string; // e.g. "ph:0"
  subKey: SubjectKey;
  name: string;
  count: number;
  uids: string[];
}

export interface SubjectIndex {
  k: SubjectKey;
  n: string;
  short: string;
  total: number;
  chs: ChapterIndex[];
}

// Tuple: [subIdx, chIdx, year, diffCode, typeCode]
export type QuestionMetaTuple = [number, number, number, DifficultyCode, QuestionTypeCode];

export interface PYQIndex {
  version: number;
  totalQuestions: number;
  years: number[];
  subjects: SubjectIndex[];
  qMeta: Record<string, QuestionMetaTuple>;
}

export interface AttemptRecord {
  f: 'c' | 'w'; // first attempt outcome: correct | wrong
  r: string; // user response
  n: number; // total attempts
  s: number; // seconds spent
  d: number; // timestamp ms
  l?: 'c' | 'w'; // latest attempt outcome
}

export interface MockHistoryEntry {
  id: string;
  date: number;
  title: string;
  score: number;
  maxScore: number;
  correct: number;
  wrong: number;
  unattempted: number;
  total: number;
  durationSec: number;
  spentSec: number;
}

export interface LastSessionPointer {
  chId: string;
  chName: string;
  subKey: SubjectKey;
  uid: string;
  indexInChapter: number;
  updatedAt: number;
}

export interface ProgressState {
  v: 1;
  att: Record<string, AttemptRecord>;
  bm: Record<string, 1>;
  mockHistory?: MockHistoryEntry[];
  lastSession?: LastSessionPointer;
}

export interface ListFilters {
  year: string;
  type: '' | '0' | '1';
  diff: '' | '0' | '1' | '2';
  status: '' | 'u' | 'c' | 'w';
  sort: 'def' | 'new' | 'old';
  search: string;
}

export type MainTab = 'subjects' | 'mock' | 'saved' | 'mistakes' | 'stats' | 'settings';

export interface MockTestConfig {
  subjects: SubjectKey[];
  count: number;
  durationMin: number;
  difficulty: 'all' | DifficultyCode;
  unattemptedOnly: boolean;
}
