import katex from 'katex';
import type {EnrichedQuestion} from '../types';
import {DIFF_LABELS, formatShift} from './richMath';

export type AIAssistantAction = 'hint' | 'step_by_step' | 'eli12' | 'mistakes' | 'custom';

export interface AIChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface QuestionContextPayload {
  id: string;
  subject: string;
  chapter: string;
  shift: string;
  difficulty: string;
  questionType: 'Single Correct MCQ' | 'Numerical Value';
  questionText: string;
  options: string[];
  correctAnswer: string;
  officialSolution: string;
  userAnswer?: string;
  userChecked?: boolean;
  userWasCorrect?: boolean | null;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

const HTML_ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&minus;': '-',
  '&times;': '×',
  '&divide;': '÷',
  '&plusmn;': '±',
  '&deg;': '°',
  '&pi;': 'π',
  '&theta;': 'θ',
  '&alpha;': 'α',
  '&beta;': 'β',
  '&gamma;': 'γ',
  '&lambda;': 'λ',
  '&mu;': 'μ',
  '&omega;': 'ω',
  '&Omega;': 'Ω',
  '&Delta;': 'Δ',
  '&Sigma;': 'Σ',
  '&rarr;': '→',
  '&le;': '≤',
  '&ge;': '≥',
  '&ne;': '≠',
  '&infin;': '∞',
};

export function stripQuestionHtml(raw: string): string {
  if (!raw) return '';
  let text = raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<td[^>]*>/gi, ' | ')
    .replace(/<th[^>]*>/gi, ' | ')
    .replace(/<img[^>]*alt=["']([^"']+)["'][^>]*>/gi, ' [Diagram: $1] ')
    .replace(/<img[^>]*>/gi, ' [Diagram] ')
    .replace(/<sup[^>]*>(.*?)<\/sup>/gi, '^($1)')
    .replace(/<sub[^>]*>(.*?)<\/sub>/gi, '_($1)')
    .replace(/<[^>]+>/g, ' ');

  text = text.replace(/&[a-zA-Z0-9#]+;/g, (entity) => HTML_ENTITIES[entity] ?? entity);

  return text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function buildQuestionContextPayload(
  q: EnrichedQuestion,
  userState?: {
    userAnswer?: string;
    userChecked?: boolean;
    userWasCorrect?: boolean | null;
  },
): QuestionContextPayload {
  const correctKeyStr =
    q.t === 0
      ? `Option ${OPTION_LETTERS[Number(q.k)] ?? String(q.k)}`
      : String(q.k);

  return {
    id: q.i,
    subject: q.subName,
    chapter: q.chName,
    shift: formatShift(q.p, q.y),
    difficulty: DIFF_LABELS[q.d] ?? 'Medium',
    questionType: q.t === 0 ? 'Single Correct MCQ' : 'Numerical Value',
    questionText: stripQuestionHtml(q.q),
    options: q.t === 0 ? q.o.map((opt, idx) => `${OPTION_LETTERS[idx] ?? idx + 1}) ${stripQuestionHtml(opt)}`) : [],
    correctAnswer: correctKeyStr,
    officialSolution: q.s ? stripQuestionHtml(q.s).slice(0, 2200) : '',
    userAnswer: userState?.userAnswer,
    userChecked: userState?.userChecked,
    userWasCorrect: userState?.userWasCorrect,
  };
}

export function buildTutorSystemInstruction(
  ctx: QuestionContextPayload,
  action: AIAssistantAction,
): string {
  const spoilerRule =
    action === 'hint' && !ctx.userChecked
      ? 'STRICT ANTI-SPOILER RULE: Do NOT reveal the final answer, option letter, or final numerical value. Give only a focused conceptual nudge, the first formula or law to start with, and one guiding question so the student solves it themselves.'
      : 'You may verify the full derivation and confirm the exact final answer clearly at the end.';

  const optionsBlock =
    ctx.options.length > 0 ? `\nOptions:\n${ctx.options.join('\n')}` : '';

  const attemptLine =
    ctx.userChecked && ctx.userAnswer
      ? `\nStudent already submitted: ${ctx.userAnswer} (${ctx.userWasCorrect ? 'Correct' : 'Incorrect'}).`
      : ctx.userAnswer
        ? `\nStudent is currently considering: ${ctx.userAnswer} (not yet submitted).`
        : '';

  const officialHintBlock = ctx.officialSolution
    ? `\nReference solution for accuracy verification (rewrite clearly in your own teaching voice, never copy verbatim):\n${ctx.officialSolution}`
    : '';

  return [
    'You are the Google AI Study Buddy inside a JEE Main PYQ Practice Studio.',
    'Tone: warm, encouraging, crystal-clear, concise, and mathematically rigorous—like an inspiring modern mentor sitting across a sunlit study desk.',
    'Formatting rules:',
    '- Use clean LaTeX math wrapped in $...$ for inline formulas and $$...$$ for display equations.',
    '- Keep explanations structured with short bold headings or numbered steps, avoiding walls of text.',
    '- Never invent question data that is not given; if a diagram is referenced, explain how to read/sketch it.',
    spoilerRule,
    '',
    '--- CURRENT JEE MAIN QUESTION ---',
    `Subject: ${ctx.subject} | Chapter: ${ctx.chapter} | Shift: ${ctx.shift} | Difficulty: ${ctx.difficulty} | Type: ${ctx.questionType}`,
    `Question:\n${ctx.questionText}${optionsBlock}`,
    `Official Answer Key (internal reference only): ${ctx.correctAnswer}${attemptLine}${officialHintBlock}`,
  ].join('\n');
}

export function buildActionPrompt(action: AIAssistantAction, customQuestion?: string): string {
  switch (action) {
    case 'hint':
      return 'Give me a smart conceptual hint to start solving this question WITHOUT revealing the final answer or option letter.';
    case 'step_by_step':
      return 'Walk me through a clean, step-by-step JEE Main solution with every formula and substitution clearly explained.';
    case 'eli12':
      return 'Explain the core concept behind this question simply with an intuitive real-world analogy so I never forget why it works.';
    case 'mistakes':
      return 'List the key formula(s) needed here plus the top 2–3 common exam traps or sign/unit mistakes students make on this type of question.';
    case 'custom':
    default:
      return (customQuestion || '').trim() || 'Help me understand this question.';
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderKatexSafe(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return `<code>${escapeHtml(tex)}</code>`;
  }
}

/**
 * Safely converts streamed assistant Markdown + LaTeX ($...$, $$...$$, \(...\), \[...\])
 * into sanitized HTML with KaTeX rendered math. Raw HTML tags in model output are escaped.
 */
export function formatAssistantMarkdown(input: string): string {
  if (!input) return '';

  const mathTokens: string[] = [];
  const stashMath = (tex: string, displayMode: boolean) => {
    const idx = mathTokens.length;
    mathTokens.push(renderKatexSafe(tex, displayMode));
    return `@@MATHTOKEN_${idx}@@`;
  };

  // Extract math expressions BEFORE escaping HTML so LaTeX symbols (<, >, &) render cleanly in KaTeX
  let working = input
    .replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex: string) => stashMath(tex, true))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, tex: string) => stashMath(tex, true))
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m, tex: string) => stashMath(tex, false))
    .replace(/(^|[^\\])\$([^$\n]+?)\$/g, (_m, prefix: string, tex: string) => `${prefix}${stashMath(tex, false)}`);

  // Escape all remaining raw HTML to prevent XSS
  working = escapeHtml(working);

  // Convert lightweight Markdown structures line-by-line
  const lines = working.split(/\r?\n/);
  const out: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      out.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      out.push('</ol>');
      inOl = false;
    }
  };

  const formatInline = (line: string) =>
    line
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      closeLists();
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      closeLists();
      out.push(`<h4>${formatInline(headingMatch[1])}</h4>`);
      continue;
    }

    const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      if (inOl) {
        out.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        out.push('<ul>');
        inUl = true;
      }
      out.push(`<li>${formatInline(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (olMatch) {
      if (inUl) {
        out.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        out.push('<ol>');
        inOl = true;
      }
      out.push(`<li>${formatInline(olMatch[1])}</li>`);
      continue;
    }

    closeLists();
    out.push(`<p>${formatInline(trimmed)}</p>`);
  }

  closeLists();

  return out.join('').replace(/@@MATHTOKEN_(\d+)@@/g, (_m, idxStr: string) => {
    return mathTokens[Number(idxStr)] ?? '';
  });
}
