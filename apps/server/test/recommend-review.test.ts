// FSRS reviews per learner and concept (src/lib/recommend/review.ts). Run: pnpm --filter server test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rating, State } from 'ts-fsrs';
import { gradeOf, reviewCard } from '../src/lib/recommend/review';

const DAY = 86_400_000;
const t0 = new Date('2026-12-01T09:00:00Z');

test('grade from the concept performance in the set: < 50% Again, < 70% Hard, < 90% Good, else Easy', () => {
  assert.equal(gradeOf(0), Rating.Again);
  assert.equal(gradeOf(0.49), Rating.Again);
  assert.equal(gradeOf(0.5), Rating.Hard);
  assert.equal(gradeOf(0.69), Rating.Hard);
  assert.equal(gradeOf(0.7), Rating.Good);
  assert.equal(gradeOf(0.89), Rating.Good);
  assert.equal(gradeOf(0.9), Rating.Easy);
  assert.equal(gradeOf(1), Rating.Easy);
});

test('a first review starts the card; a good set is remembered longer than a poor one', () => {
  const good = reviewCard(null, 1, t0);
  const poor = reviewCard(null, 0.3, t0);
  assert.equal(good.reps, 1);
  assert.notEqual(good.state, State.New);
  assert.ok(good.stability > poor.stability);
  assert.ok(good.due.getTime() > poor.due.getTime());
});

test('the stored JSON card (ISO dates) reviews like the original; a lapse after review counts', () => {
  const first = JSON.parse(JSON.stringify(reviewCard(reviewCard(null, 0.8, t0), 0.8, new Date(t0.getTime() + 3 * DAY))));
  const later = new Date(t0.getTime() + 20 * DAY);
  assert.equal(first.state, State.Review);
  const again = reviewCard(first, 0.2, later);
  assert.equal(again.lapses, 1);
  assert.equal(again.state, State.Relearning);
  assert.ok(again.stability < first.stability);
  const easy = reviewCard(first, 1, later);
  assert.ok(easy.stability > first.stability);
});
