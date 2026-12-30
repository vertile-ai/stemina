// Quests, XP periods and the area courses (packages/shared, used by lib/progress.ts). Run: pnpm --filter server test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AREA_COURSE_IDS, AREA_COURSES, QUESTS, TUTORING_TIMES, nextQuestProgress, questPeriodStart, questsFor } from '@app/shared';

test('quest periods: a day quest starts that day, a week quest on that week’s Monday', () => {
  assert.equal(questPeriodStart('2026-11-18', 'day'), '2026-11-18');
  assert.equal(questPeriodStart('2026-11-16', 'week'), '2026-11-16'); // Monday
  assert.equal(questPeriodStart('2026-11-18', 'week'), '2026-11-16'); // Wednesday
  assert.equal(questPeriodStart('2026-11-22', 'week'), '2026-11-16'); // Sunday stays in the same week
  assert.equal(questPeriodStart('2026-11-23', 'week'), '2026-11-23'); // next Monday starts a new week
  assert.equal(questPeriodStart('2027-01-01', 'week'), '2026-12-28'); // across a year end
  assert.equal(questPeriodStart('2028-03-01', 'week'), '2028-02-28'); // across a leap day
});

test('quest progress adds up and stops at the goal', () => {
  assert.equal(nextQuestProgress(0, 1, 10), 1);
  assert.equal(nextQuestProgress(7, 5, 10), 10);
  assert.equal(nextQuestProgress(10, 3, 10), 10);
  assert.equal(nextQuestProgress(3, -4, 10), 3); // never goes backwards
  assert.equal(nextQuestProgress(100, 25, 120), 120);
  assert.equal(nextQuestProgress(4, 2.6, 120), 7); // minutes are rounded
});

test('every event kind moves the quests that count it, and only those', () => {
  assert.deepEqual(questsFor('lesson').map((q) => q.key), ['day-lesson']);
  assert.deepEqual(questsFor('questions').map((q) => q.key), ['day-questions']);
  assert.deepEqual(questsFor('arena-match').map((q) => q.key), ['day-arena']);
  assert.deepEqual(questsFor('arena-win').map((q) => q.key), ['week-wins']);
  assert.deepEqual(questsFor('minutes').map((q) => q.key), ['week-minutes']);
  assert.deepEqual(questsFor('practice-set'), []);
  assert.equal(new Set(QUESTS.map((q) => q.key)).size, QUESTS.length);
  for (const q of QUESTS) assert.ok(q.goal > 0 && q.xp > 0, q.key);
});

test('every learner studies the four area courses, one per subject area', () => {
  assert.deepEqual(AREA_COURSE_IDS, ['mathematics', 'physics', 'chemistry', 'biology']);
  assert.deepEqual(AREA_COURSES.map((c) => c.area), ['maths', 'physics', 'chemistry', 'biology']);
});

test('tutoring times are the four the form offers', () => {
  assert.deepEqual([...TUTORING_TIMES], ['Weekday afternoons', 'Weekday evenings', 'Saturday', 'Sunday']);
});
