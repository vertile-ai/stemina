// Option shuffling (src/content/arrange.ts) and numeric answer display (displayNumber in src/lib/marking.ts). R7a.
// Run: pnpm --filter server test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { QuestionBody } from '@app/shared';
import { arrangeBody, permutation } from '../src/content/arrange';
import { orderWarnings } from '../src/content/order';
import { readSources } from '../src/content/read';
import { displayNumber } from '../src/lib/marking';

test('permutation is a stable permutation of 0..n-1', () => {
  const p = permutation(4, 'M5.1/z-score');
  assert.deepEqual([...p].sort(), [0, 1, 2, 3]);
  assert.deepEqual(permutation(4, 'M5.1/z-score'), p);
});

test('arrangeBody keeps the correct option and its explanations attached', () => {
  const body = { kind: 'mcq', options: ['right', 'w1', 'w2', 'w3'], answer: 0, whyWrong: { 1: 'why1', 2: 'why2', 3: 'why3' } } as unknown as QuestionBody;
  let moved = 0;
  for (let i = 0; i < 40; i++) {
    const out = arrangeBody(body, `k${i}`) as Extract<QuestionBody, { kind: 'mcq' }>;
    assert.equal(out.options[out.answer], 'right');
    for (const [k, v] of Object.entries(out.whyWrong ?? {})) assert.equal(`why${out.options[Number(k)].slice(1)}`, v);
    if (out.answer !== 0) moved++;
  }
  assert.ok(moved > 20, `answer moved off position 0 in only ${moved}/40 keys`);
});

test('displayNumber rounds floats and uses scientific notation for extremes', () => {
  const n = (answer: number, extra: Record<string, number> = {}) => displayNumber({ kind: 'numeric', answer, ...extra } as never);
  assert.equal(n(0.15865526383236372, { sigFigs: 3 }), '0.159');
  assert.equal(n(0.6931471805599453), '0.6931');
  assert.equal(n(4.39e15, { sigFigs: 3 }), '4.39 × 10¹⁵');
  assert.equal(n(5e-4), '5 × 10⁻⁴');
  assert.equal(n(1068), '1068');
});

test('arrangeBody reorders numeric phone options and leaves the answer value alone', () => {
  const body = { kind: 'numeric' as const, answer: 12, options: ['12', '6', '24', '3'] };
  const out = arrangeBody(body, 'x') as Extract<QuestionBody, { kind: 'numeric' }>;
  assert.equal(out.answer, 12);
  assert.deepEqual([...out.options!].sort(), [...body.options!].sort());
});

test('content:check flags text that depends on option order, and today’s content has none', async () => {
  const q = (stem: string, options: string[], solution = 'ok') => ({ slug: 's', kind: 'mcq', difficulty: 1, marks: 1, stem, body: { kind: 'mcq', options, answer: 0 }, solution });
  const sets = [{ concept: 'X1.1', questions: [q('Which is right?', ['1', '2', 'All of the above']), q('Pick one', ['a', 'b'], 'Option B ignores the sign.'), q('P(A) = 0.4 and P(B) = 0.8; P(A ∩ B) =', ['0.32', '0.4'])] }];
  const w = orderWarnings('t', [], sets as never);
  assert.equal(w.length, 2, w.join('\n'));
  const all = (await readSources()).flatMap((s) => orderWarnings(s.dir, s.lessons, s.questionSets));
  assert.deepEqual(all, []);
});

test('arrangeBody moves sketch figures with their options and remaps label answers (R10)', () => {
  const f = (alt: string) => ({ alt, x: [0, 1] as [number, number], y: [0, 1] as [number, number], items: [] });
  const body: QuestionBody = { kind: 'mcq', options: ['a', 'b', 'c', 'd'], answer: 0, whyWrong: { 1: 'wb', 2: 'wc', 3: 'wd' }, optionFigures: [f('a'), f('b'), f('c'), f('d')] };
  for (let i = 0; i < 20; i++) {
    const out = arrangeBody(body, `s${i}`) as Extract<QuestionBody, { kind: 'mcq' }>;
    out.options.forEach((o, j) => assert.equal(out.optionFigures![j].alt, o));
    assert.equal(out.options[out.answer], 'a');
  }
  const label: QuestionBody = { kind: 'label', figure: f('cell'), terms: ['t0', 't1', 't2', 'x', 'y'], answer: [0, 1, 2] };
  for (let i = 0; i < 20; i++) {
    const out = arrangeBody(label, `l${i}`) as Extract<QuestionBody, { kind: 'label' }>;
    assert.deepEqual(out.answer.map((a) => out.terms[a]), ['t0', 't1', 't2']);
    assert.equal(out.terms.length, 5);
  }
});
