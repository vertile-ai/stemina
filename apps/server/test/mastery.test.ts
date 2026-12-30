// Mastery model (apps/server/src/lib/mastery-model.ts) and Mina's rules (apps/server/src/lib/mina.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sessionScore, type EvidenceInput, practicePerformance } from '../src/lib/mastery-model';
import { suggestionsFor, type MinaQuestion } from '../src/lib/mina';

const nextScore = (before: number | null, evidence: number, answer: EvidenceInput) => sessionScore(before, evidence, [answer]);

test('the first update respects the evidence source and averages a set before rounding', () => {
  assert.equal(nextScore(null, 1, { performance: 1, weight: 0.3 }), 56);
  assert.equal(nextScore(null, 1, { performance: 0, weight: 0.5 }), 40);
  const answers = [{ performance: 0, difficulty: 5 }, { performance: 1, difficulty: 1 }];
  assert.equal(sessionScore(null, 1, answers), 50);
  assert.equal(sessionScore(null, 1, answers.reverse()), 50);
});

test('a first standard practice answer ranges from 30 to 70', () => {
  assert.equal(nextScore(null, 1, { performance: 0 }), 30);
  assert.equal(nextScore(null, 1, { performance: 1 }), 70);
});

test('the board: full marks on a 42 concept with 6 earlier pieces of evidence moves it to 48', () => {
  assert.equal(nextScore(42, 7, { performance: 1 }), 48);
});

test('steps shrink with evidence but never below 10 % (× 0.85), and weight scales them', () => {
  const early = nextScore(50, 2, { performance: 1 }) - 50;
  const late = nextScore(50, 50, { performance: 1 }) - 50;
  assert.ok(early > late);
  assert.equal(late, 4); // 50 × 0.085 = 4.25
  assert.ok(nextScore(50, 50, { performance: 1, weight: 0.3 }) - 50 < late);
  assert.equal(nextScore(80, 10, { performance: 0 }), 73);
});

test('scores stay within 0–100', () => {
  assert.equal(nextScore(99, 1, { performance: 1, weight: 5 }), 100);
  assert.equal(nextScore(1, 1, { performance: 0, weight: 5 }), 0);
});

test('hints reduce practice performance; harder questions reward success and soften misses', () => {
  assert.equal(practicePerformance(3, 3, 0), 1);
  assert.equal(practicePerformance(3, 3, 1), 0.85);
  assert.equal(practicePerformance(2, 4, 0), 0.5);
  assert.equal(practicePerformance(1, 0, 0), 0);
  assert.equal(nextScore(70, 10, { performance: 0, difficulty: 5 }), 66);
  assert.equal(nextScore(70, 10, { performance: 0, difficulty: 1 }), 62);
  assert.ok(nextScore(50, 5, { performance: 1, difficulty: 5 }) > nextScore(50, 5, { performance: 1, difficulty: 1 }));
});

const q: MinaQuestion = {
  kind: 'mcq',
  stem: 'Q',
  body: { kind: 'mcq', options: ['w', 'x', 'y', 'z'], answer: 0, whyWrong: { '1': 'You used moles directly.' } },
  hints: ['Square brackets mean concentration.', 'Coefficients become powers.'],
  solution: 'Divide by the volume first. Then substitute.',
  conceptName: 'K_c',
};

test('Mina offers chips that fit the state', () => {
  assert.deepEqual(suggestionsFor({ question: q, answered: null }), ['How do I start?', 'Harder one']);
  assert.deepEqual(suggestionsFor({ question: q, answered: { correct: false, choice: 2 } }), ['Why is C wrong?', 'Harder one']);
  assert.deepEqual(suggestionsFor({ question: q, answered: { correct: true, choice: 0 } }), ['Why is B wrong?', 'Harder one']);
});

