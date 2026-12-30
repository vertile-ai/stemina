// Concept and question scoring (src/lib/recommend/score.ts). Run: pnpm --filter server test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Placement } from '../src/lib/recommend/calendar-fit';
import { type Candidate, askText, bestRepair, conceptScore, examPressure, harderTarget, passesGate, pickByScore, questionScore, rankConcepts, reasonText, repairFirst, repairOf, targetFor, wrongDueAt } from '../src/lib/recommend/score';

const base = { fit: 0.5 as number | null, pBar: 0.7, started: true, examScope: false, daysToExam: null, interest: 0, practisedInLastDay: false };

test('conceptScore sums the weighted terms and names the largest as its reason', () => {
  const s = conceptScore({ ...base, fit: 1, pBar: 0.6 });
  assert.ok(Math.abs(s.score - (0.3 * 1 + 0.25 * 0.4)) < 1e-9);
  assert.equal(s.reason, 'calendar');
  assert.equal(conceptScore({ ...base, fit: 0, pBar: 0.1 }).reason, 'gap');
  // Practised in the last day: pushed down.
  assert.ok(conceptScore({ ...base, practisedInLastDay: true }).score < conceptScore(base).score - 0.19);
});

test('gap: 1 − P̄ only on started concepts; unstarted ones a flat 0.5, however hard', () => {
  assert.equal(conceptScore({ ...base, fit: 1, pBar: 0.1, started: false }).score, conceptScore({ ...base, fit: 1, pBar: 0.9, started: false }).score);
  assert.ok(Math.abs(conceptScore({ ...base, fit: 0, pBar: 0.1, started: false }).score - 0.25 * 0.5) < 1e-9);
  assert.ok(Math.abs(conceptScore({ ...base, fit: 0, pBar: 0.1 }).score - 0.25 * 0.9) < 1e-9);
});

test('no school year: the calendar term is left out, so it is never the reason', () => {
  const s = conceptScore({ ...base, fit: null, pBar: 0.9 });
  assert.ok(Math.abs(s.score - 0.25 * 0.1) < 1e-9);
  assert.equal(s.reason, 'gap');
});

test('repair: 2+ recent misses with the latest still wrong, or an FSRS-due concept mastered once', () => {
  const now = new Date('2026-12-06T00:00:00Z');
  const past = new Date(now.getTime() - 3 * 86_400_000);
  const none = { wrong14: 0, latestWrong: false, masteredOnce: false, due: null };
  assert.equal(repairOf(none, now), null);
  assert.deepEqual(repairOf({ ...none, wrong14: 2, latestWrong: true }, now), { reason: 'recent-errors', wrong: 2 });
  assert.equal(repairOf({ ...none, wrong14: 1, latestWrong: true }, now), null);
  assert.equal(repairOf({ ...none, wrong14: 3, latestWrong: false }, now), null, 'fixed since: the latest answer is right');
  assert.deepEqual(repairOf({ ...none, masteredOnce: true, due: past }, now), { reason: 'due', overdueDays: 3 });
  assert.equal(repairOf({ ...none, due: past }, now), null, 'never mastered: nothing to forget');
  assert.equal(repairOf({ ...none, masteredOnce: true, due: new Date(now.getTime() + 1) }, now), null);
  // Urgency: recent errors (most misses first) before due concepts (most overdue first).
  const r = (id: string, repair: ReturnType<typeof repairOf>) => ({ id, repair, reason: 'calendar' as const });
  const list = [r('a', null), r('b', { reason: 'due', overdueDays: 9 }), r('c', { reason: 'recent-errors', wrong: 2 }), r('d', { reason: 'recent-errors', wrong: 4 })];
  assert.equal(bestRepair(list)?.id, 'd');
  assert.deepEqual(repairFirst(list).map((x) => [x.id, x.reason]), [['d', 'recent-errors'], ['a', 'calendar'], ['b', 'calendar'], ['c', 'calendar']]);
  assert.equal(repairFirst([r('a', null)])[0].reason, 'calendar');
});

test('reason lines are short and plain', () => {
  const c = { relation: 'current', started: true, wrong: 3, daysToExam: 28 };
  assert.equal(reasonText({ ...c, reason: 'due' }), 'Due for review');
  assert.equal(reasonText({ ...c, reason: 'recent-errors' }), 'You missed 3 of these recently');
  assert.equal(reasonText({ ...c, reason: 'exam' }), 'Exam in 4 weeks');
  assert.equal(reasonText({ ...c, reason: 'exam', daysToExam: 1 }), 'Exam tomorrow');
  assert.equal(reasonText({ ...c, reason: 'calendar' }), 'Your class is likely on this now');
  assert.equal(askText({ ...c, reason: 'exam' }), 'My exam is in 4 weeks');
  assert.equal(askText({ ...c, reason: 'due' }), "It's due for review");
});

test('near the exam, exam-scope concepts rise and the calendar weight falls', () => {
  assert.equal(examPressure(null), 0);
  assert.equal(examPressure(60), 0);
  assert.equal(examPressure(0), 1);
  assert.ok(Math.abs(examPressure(21) - 0.5) < 1e-9);
  const far = conceptScore({ ...base, fit: 1, examScope: true, daysToExam: 100 });
  const near = conceptScore({ ...base, fit: 1, examScope: true, daysToExam: 0 });
  assert.ok(Math.abs(near.score - (0.15 + 0.25 * 0.3 + 0.1)) < 1e-9);
  assert.ok(near.score < far.score, 'the calendar term halves while the exam term adds 0.1');
  assert.ok(conceptScore({ ...base, examScope: true, daysToExam: 0 }).score > conceptScore({ ...base, daysToExam: 0 }).score);
});

test('prerequisite gate: earlier concepts at mastery ≥ 40, unless in the current unit', () => {
  assert.equal(passesGate([], false), true);
  assert.equal(passesGate([40, 75], false), true);
  assert.equal(passesGate([39], false), false);
  assert.equal(passesGate([null], false), false);
  assert.equal(passesGate([null, 10], true), true);
});

test('targets: 0.70, 0.80 after two misses in a row, 0.50 in challenge', () => {
  assert.equal(targetFor({}), 0.7);
  assert.equal(targetFor({ lastTwoWrong: true }), 0.8);
  assert.equal(targetFor({ challenge: true, lastTwoWrong: true }), 0.5);
});

test('"harder one" steps 0.15 below the previous question (capped at 0.70), never under 0.20', () => {
  assert.equal(harderTarget(undefined), 0.5);
  assert.ok(Math.abs(harderTarget(0.9) - 0.55) < 1e-9);
  assert.ok(Math.abs(harderTarget(0.55) - 0.4) < 1e-9);
  assert.ok(Math.abs(harderTarget(0.4) - 0.25) < 1e-9);
  assert.equal(harderTarget(0.25), 0.2);
});

test('questionScore: closeness to target, due wrong answers up, recently seen down, a new kind up', () => {
  const q = { p: 0.6, target: 0.7, dueWrong: false, seenInLast3Days: false, newKind: false };
  assert.ok(Math.abs(questionScore(q).score - -0.1) < 1e-9);
  assert.equal(questionScore(q).reason, 'difficulty-fit');
  assert.equal(questionScore({ ...q, dueWrong: true, newKind: true }).reason, 'due-wrong-answer');
  assert.ok(Math.abs(questionScore({ ...q, dueWrong: true, newKind: true }).score - 0.3) < 1e-9);
  assert.equal(questionScore({ ...q, newKind: true }).reason, 'new-kind');
  assert.ok(Math.abs(questionScore({ ...q, seenInLast3Days: true }).score - -0.6) < 1e-9);
  // A due wrong answer was seen recently by definition: no penalty.
  assert.ok(Math.abs(questionScore({ ...q, dueWrong: true, seenInLast3Days: true }).score - 0.2) < 1e-9);
});

const day = (n: number) => new Date(Date.UTC(2026, 11, 1) + n * 86_400_000);

test('wrong answers: due +1 day, then +3 and +7 after right answers on or after due, then closed', () => {
  const w = (n: number) => ({ correct: false, at: day(n) });
  const r = (n: number) => ({ correct: true, at: day(n) });
  assert.equal(wrongDueAt([]), null);
  assert.equal(wrongDueAt([r(0)]), null);
  assert.deepEqual(wrongDueAt([w(0)]), day(1));
  assert.deepEqual(wrongDueAt([w(0), r(1)]), day(4));
  assert.deepEqual(wrongDueAt([w(0), r(1), r(4)]), day(11));
  assert.equal(wrongDueAt([w(0), r(1), r(4), r(11)]), null);
  // Right answers before due do not move it on.
  assert.deepEqual(wrongDueAt([w(0), r(0.5)]), day(1));
  assert.deepEqual(wrongDueAt([w(0), r(1), r(2), r(3)]), day(4));
  // Any wrong answer starts again at 1 day, also after closing.
  assert.deepEqual(wrongDueAt([w(0), r(1), r(4), w(5)]), day(6));
  assert.deepEqual(wrongDueAt([w(0), r(1), r(4), r(11), w(20)]), day(21));
});

test('pickByScore picks one at a time: target first, mixing kinds, capped per concept', () => {
  const c = (id: string, p: number, kind = 'mcq', conceptId = 'a'): Candidate => ({ id, conceptId, kind, p, dueWrong: false, seenInLast3Days: false });
  const pool = [c('easy', 0.95), c('fit', 0.7), c('fit2', 0.68), c('numeric', 0.62, 'numeric'), c('other', 0.7, 'mcq', 'b')];
  const picks = pickByScore(pool, 3, { target: 0.7, taken: new Set(), kinds: new Set(), perConcept: 2, counts: new Map() }, () => 0);
  // The numeric question beats an mcq on target once an mcq is in; concept a is then full (2), so 'fit2' waits.
  assert.deepEqual(picks.map((p) => p.id), ['fit', 'numeric', 'other']);
  assert.equal(picks[1].reason, 'new-kind');
  const challenge = pickByScore(pool, 1, { target: 0.5, taken: new Set(), kinds: new Set(['mcq', 'numeric']) }, () => 0);
  assert.equal(challenge[0].id, 'numeric');
});

// rankConcepts with fixture placements: topic t1 teaches S1 (senior), Y1, Y2 (Year 8), S2 (senior) in that order; t2 is
// a Year 8 topic; t3 has no Australian placement (Extension). Senior concepts are the hardest, so the old gap term
// (1 − P̄ on every concept) would have pulled them up.
const fixture: Record<string, Placement[]> = {
  'mathematics/t1': [
    { system: 'ac9', schoolYear: 8, concepts: ['Y1', 'Y2'] },
    { system: 'sace', subjectId: 'sace-methods', schoolYear: 12, semester: 1, concepts: ['S1', 'S2'] },
    { system: 'hsc', subjectId: 'hsc-advanced', schoolYear: 12, semester: 1, concepts: ['S1', 'S2'] },
  ],
  'mathematics/t2': [{ system: 'ac9', schoolYear: 8 }],
  'mathematics/t3': [],
};
const cs = [
  { id: 'mathematics/S1', topicId: 'mathematics/t1' },
  { id: 'mathematics/Y1', topicId: 'mathematics/t1' },
  { id: 'mathematics/Y2', topicId: 'mathematics/t1' },
  { id: 'mathematics/S2', topicId: 'mathematics/t1' },
  { id: 'mathematics/Z1', topicId: 'mathematics/t2' },
  { id: 'mathematics/Z2', topicId: 'mathematics/t2' },
  { id: 'mathematics/X1', topicId: 'mathematics/t3' },
];
const pTable: Record<string, number> = { S1: 0.2, Y1: 0.85, Y2: 0.8, S2: 0.1, Z1: 0.75, Z2: 0.3, X1: 0.15 };
const pool: Candidate[] = cs.flatMap((c) => [1, 2].map((i) => ({ id: `${c.id}-q${i}`, conceptId: c.id, kind: 'mcq', p: pTable[c.id.split('/')[1]], dueWrong: false, seenInLast3Days: false })));
const conceptOf = new Map(pool.map((q) => [q.id, q.conceptId]));
const at = new Date('2026-05-10T02:00:00Z');
const top3 = (l: { state: 'sa' | null; schoolYear: number | null }, mastery = new Map<string, number>()) =>
  rankConcepts({ ...l, seniorSubjectIds: [], interestTopicIds: [] }, cs, mastery, pool, [], conceptOf, at, fixture).slice(0, 3);

test('a Year 8 learner\'s first adaptive session targets Year 8 concepts, not senior ones in the same topic', () => {
  const ranked = top3({ state: 'sa', schoolYear: 8 });
  assert.deepEqual(ranked.map((c) => c.id), ['mathematics/Y1', 'mathematics/Y2', 'mathematics/Z1']);
  // Within a Year 8 topic the concepts tie (unstarted gap 0.5): teaching order, so Z1 before the harder Z2.
  assert.ok(ranked.every((c) => c.reason === 'calendar'));
});

test('a Year 8 learner with no state gets no Year 12 or Extension concepts', () => {
  const ids = top3({ state: null, schoolYear: 8 }).map((c) => c.id);
  assert.deepEqual(ids, ['mathematics/Y1', 'mathematics/Y2', 'mathematics/Z1']);
});

test('no school year: weakest started concept first, then teaching order; never the calendar as reason', () => {
  const fresh = top3({ state: 'sa', schoolYear: null });
  // The gate keeps each topic's first concept open: S1, Z1, X1 in course order.
  assert.deepEqual(fresh.map((c) => c.id), ['mathematics/S1', 'mathematics/Z1', 'mathematics/X1']);
  assert.ok(fresh.every((c) => c.reason !== 'calendar'));
  // X1 started and weak (P̄ 0.15: gap 0.85) comes before the unstarted ones (0.5).
  const started = top3({ state: null, schoolYear: null }, new Map([['mathematics/X1', 20]]));
  assert.deepEqual(started.map((c) => c.id), ['mathematics/X1', 'mathematics/S1', 'mathematics/Z1']);
});

test('gate: earlier concepts with no questions in the pool do not gate; gated concepts follow the open ones', () => {
  const l = { state: 'sa' as const, schoolYear: null, seniorSubjectIds: [], interestTopicIds: [] };
  const noS1 = pool.filter((q) => q.conceptId !== 'mathematics/S1');
  const ranked = rankConcepts(l, cs, new Map(), noS1, [], conceptOf, at, fixture);
  assert.equal(ranked.find((c) => c.id === 'mathematics/Y1')?.gate, true);
  assert.equal(ranked.find((c) => c.id === 'mathematics/Y2')?.gate, false);
  assert.equal(ranked.length, cs.length - 1, 'gated concepts stay in the ranking');
  const firstGated = ranked.findIndex((c) => !c.gate);
  assert.ok(ranked.slice(firstGated).every((c) => !c.gate));
});

test('a learner with a school year: a repair candidate leads the ranking over a current-unit concept', () => {
  // SA Year 12 Methods in May: S1 and S2 are in the current unit (calendar 1.0), Y1 is an earlier-year concept.
  const l = { state: 'sa' as const, schoolYear: 12, seniorSubjectIds: ['sace-methods'], interestTopicIds: [] };
  const surface = (history: { questionId: string; correct: boolean; at: Date }[], reviews?: Map<string, { due: Date | null; mastered: boolean }>) =>
    repairFirst(rankConcepts(l, cs, new Map([['mathematics/Y1', 90]]), pool, history, conceptOf, at, fixture, reviews));
  const daysAgo = (n: number) => new Date(at.getTime() - n * 86_400_000);
  // (c) Neither: the current-unit concept, for the calendar.
  const forward = surface([]);
  assert.equal(forward[0].id, 'mathematics/S1');
  assert.equal(forward[0].reason, 'calendar');
  // (a) Y1 mastered once and due 5 days ago: next step is Y1, due for review; the forward ranking follows.
  const due = surface([], new Map([['mathematics/Y1', { due: daysAgo(5), mastered: true }]]));
  assert.deepEqual([due[0].id, due[0].reason], ['mathematics/Y1', 'due']);
  assert.equal(reasonText(due[0]), 'Due for review');
  assert.equal(due[1].id, 'mathematics/S1');
  assert.equal(due.filter((c) => c.reason === 'due').length, 1);
  // (b) Two recent misses on Z1, the latest still wrong: Z1, reason recent-errors (it also beats the due Y1).
  const misses = [
    { questionId: 'mathematics/Z1-q1', correct: false, at: daysAgo(3) },
    { questionId: 'mathematics/Z1-q2', correct: false, at: daysAgo(2) },
  ];
  const errs = surface(misses, new Map([['mathematics/Y1', { due: daysAgo(5), mastered: true }]]));
  assert.deepEqual([errs[0].id, errs[0].reason], ['mathematics/Z1', 'recent-errors']);
  assert.equal(reasonText(errs[0]), 'You missed 2 of these recently');
  // Misses older than 14 days, or fixed since, do not count.
  assert.equal(surface(misses.map((m) => ({ ...m, at: daysAgo(20) })))[0].id, 'mathematics/S1');
  assert.equal(surface([...misses, { questionId: 'mathematics/Z1-q1', correct: true, at: daysAgo(1) }])[0].id, 'mathematics/S1');
});
