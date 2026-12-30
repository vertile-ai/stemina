// The recommender's Elo model (src/lib/recommend/elo.ts). Run: pnpm --filter server test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ELO_K, HINT_DISCOUNT, difficultyPrior, eloUpdate, outcome, pCorrect, stepSize } from '../src/lib/recommend/elo';

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('P(correct) is σ(θc + θk − b), with the authored difficulty as the prior for b', () => {
  close(pCorrect(0, 0, 0), 0.5);
  close(pCorrect(1, 0.5, 0.5), 1 / (1 + Math.exp(-1)));
  close(difficultyPrior(3), 0);
  close(difficultyPrior(5), 1.6);
  close(difficultyPrior(1), -1.6);
  assert.ok(pCorrect(0, 0, difficultyPrior(1)) > pCorrect(0, 0, difficultyPrior(5)));
});

test('outcome is the marks fraction, discounted when hints were used', () => {
  assert.equal(outcome(1, 1, 0), 1);
  assert.equal(outcome(0, 1, 0), 0);
  assert.equal(outcome(2, 4, 0), 0.5);
  close(outcome(4, 4, 2), HINT_DISCOUNT);
  assert.equal(outcome(0, 0, 0), 0);
});

test('an update moves θk, θc up and b down by K·(r − P), and K shrinks with evidence', () => {
  const s = { thetaCourse: 0, nCourse: 0, thetaConcept: 0, nConcept: 0, b: 0, nQuestion: 0 };
  const right = eloUpdate(s, 1);
  close(right.p, 0.5);
  close(right.thetaConcept, ELO_K.concept.a * 0.5);
  close(right.thetaCourse, ELO_K.course.a * 0.5);
  close(right.b, -ELO_K.question.a * 0.5);
  assert.deepEqual([right.nConcept, right.nCourse, right.nQuestion], [1, 1, 1]);
  const wrong = eloUpdate(s, 0);
  assert.ok(wrong.thetaConcept < 0 && wrong.thetaCourse < 0 && wrong.b > 0);
  // The same surprise moves a well-evidenced parameter less.
  const late = eloUpdate({ ...s, nConcept: 50, nCourse: 50, nQuestion: 50 }, 1);
  assert.ok(late.thetaConcept < right.thetaConcept && late.thetaCourse < right.thetaCourse && late.b > right.b);
  close(stepSize(ELO_K.concept, 10), ELO_K.concept.a / 2);
});

test('repeated right answers raise P(correct) on the question', () => {
  let s = { thetaCourse: 0, nCourse: 0, thetaConcept: 0, nConcept: 0, b: difficultyPrior(4), nQuestion: 0 };
  const before = pCorrect(s.thetaCourse, s.thetaConcept, s.b);
  for (let i = 0; i < 5; i++) s = eloUpdate(s, 1);
  assert.ok(pCorrect(s.thetaCourse, s.thetaConcept, s.b) > before + 0.3);
});
