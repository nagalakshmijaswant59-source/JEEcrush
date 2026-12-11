import test from 'node:test';
import assert from 'node:assert/strict';
import type {EnrichedQuestion} from '../types';
import {
  buildActionPrompt,
  buildQuestionContextPayload,
  buildTutorSystemInstruction,
  formatAssistantMarkdown,
  stripQuestionHtml,
} from './aiPrompt';

const SAMPLE_QUESTION: EnrichedQuestion = {
  i: 'ph_0_q1',
  q: '<p>A block of mass <strong>2 kg</strong> moves with acceleration <em>a</em> = 3 m/s<sup>2</sup>. Find net force.</p>',
  t: 0,
  o: ['<p>4 N</p>', '<p>6 N</p>', '<p>8 N</p>', '<p>12 N</p>'],
  k: 1,
  s: '<p>Using Newton\'s second law, F = m &times; a = 2 &times; 3 = 6 N.</p>',
  d: 0,
  y: 2024,
  p: '27 Jan Shift 1',
  m: [4, 1],
  subKey: 'ph',
  subName: 'Physics',
  chId: 'ph_0',
  chName: 'Laws of Motion',
};

test('stripQuestionHtml converts HTML and entities cleanly into readable text', () => {
  const plain = stripQuestionHtml(SAMPLE_QUESTION.q);
  assert.ok(plain.includes('2 kg'));
  assert.ok(plain.includes('m/s^(2)'));
  assert.ok(!plain.includes('<p>'));
  assert.ok(!plain.includes('<strong>'));
});

test('buildQuestionContextPayload populates structured MCQ context and correct option label', () => {
  const payload = buildQuestionContextPayload(SAMPLE_QUESTION, {
    userAnswer: 'Option A',
    userChecked: false,
  });
  assert.equal(payload.subject, 'Physics');
  assert.equal(payload.chapter, 'Laws of Motion');
  assert.equal(payload.correctAnswer, 'Option B');
  assert.equal(payload.options.length, 4);
  assert.equal(payload.options[1], 'B) 6 N');
});

test('buildTutorSystemInstruction enforces anti-spoiler rule in hint mode before submission', () => {
  const ctx = buildQuestionContextPayload(SAMPLE_QUESTION, {userChecked: false});
  const hintInstruction = buildTutorSystemInstruction(ctx, 'hint');
  assert.ok(hintInstruction.includes('STRICT ANTI-SPOILER RULE'));
  assert.ok(hintInstruction.includes('Do NOT reveal the final answer'));

  const stepInstruction = buildTutorSystemInstruction(ctx, 'step_by_step');
  assert.ok(!stepInstruction.includes('STRICT ANTI-SPOILER RULE'));
  assert.ok(stepInstruction.includes('confirm the exact final answer'));
});

test('buildActionPrompt returns clear tailored prompts for quick actions and custom queries', () => {
  assert.ok(buildActionPrompt('hint').toLowerCase().includes('without revealing'));
  assert.ok(buildActionPrompt('eli12').toLowerCase().includes('analogy'));
  assert.equal(buildActionPrompt('custom', 'Why is tension equal?'), 'Why is tension equal?');
});

test('formatAssistantMarkdown renders KaTeX math and escapes raw HTML against XSS', () => {
  const md = '**Step 1:** Apply $F = ma$ with <script>alert(1)</script>\n\n$$a = \\frac{F}{m}$$';
  const html = formatAssistantMarkdown(md);
  assert.ok(html.includes('<strong>Step 1:</strong>'));
  assert.ok(html.includes('katex'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});
