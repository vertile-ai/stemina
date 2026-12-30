// The recommender for practice sets (routes/practice.ts POST /practice/sessions). Loads the learner's state, scores
// concepts (adaptive targets) and questions (score.ts), and logs what it served (recommendation_log).
import { RECOMMEND_ICON, type StartPracticeInput } from '@app/shared';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from '../../db';
import { attempts, conceptMastery, concepts, dimensions, questions, recommendationLog } from '../../schema';
import { newId } from '../ids';
import { loadLearner, loadModel, predictWith } from './model';
import { type Candidate, DAY, type Pick, bestRepair, pickByScore, rankConcepts, targetFor, wrongDueAt } from './score';

export interface Served {
  itemId: string;
  pCorrect: number;
  score: number;
  reason: string;
}

/** One row per served item, in one insert. `sessionId`: the practice set they were served in (null for Mina). */
export async function logServed(uid: string, surface: string, items: Served[], sessionId: string | null = null) {
  if (!items.length) return;
  await db.insert(recommendationLog).values(items.map((x, rank) => ({ id: newId(), userId: uid, surface, sessionId, itemId: x.itemId, rank, pCorrect: x.pCorrect, score: x.score, reason: x.reason })));
}

/** The learner-facing line for a served practice question's reason code (logged in recommendation_log), or null when
 *  it was picked at the learner's level with no special reason. */
export function servedReason(code: string): { text: string; icon?: string } | null {
  switch (code) {
    case 'concept:recent-errors':
      return { text: 'You missed this kind recently', icon: RECOMMEND_ICON['recent-errors'] };
    case 'due-wrong-answer':
      return { text: 'Back for another try', icon: RECOMMEND_ICON['due-wrong-answer'] };
    case 'concept:due':
      return { text: 'Due for review', icon: RECOMMEND_ICON.due };
    case 'concept:tutor-marks':
      return { text: "From your tutor's marking", icon: RECOMMEND_ICON['tutor-marks'] };
    case 'concept:calendar:current':
      return { text: 'Your class is likely on this now', icon: RECOMMEND_ICON.calendar };
    case 'concept:gap':
      return { text: "You're still building this one", icon: RECOMMEND_ICON.gap };
    case 'concept:gap:new':
      return { text: 'Next on your map', icon: RECOMMEND_ICON.gap };
    case 'concept:exam':
      return { text: 'Coming up in your exams', icon: RECOMMEND_ICON.exam };
    case 'concept:interest':
      return { text: 'From a topic you like', icon: RECOMMEND_ICON.interest };
    default:
      return null;
  }
}

/**
 * The questions of a new practice set: explicit `questionIds` as given; otherwise picked by the recommender
 * (docs/recommender-plan.md section 5). Logs every served question against `sessionId`, the set's id.
 */
export async function pickPractice(uid: string, input: StartPracticeInput & { courseId: string }, size: number, sessionId: string) {
  const now = new Date();
  const [all, cs, l] = await Promise.all([
    db
      .select({ id: questions.id, conceptId: questions.conceptId, topicId: questions.topicId, kind: questions.kind, eloB: questions.eloB })
      .from(questions)
      .where(and(eq(questions.courseId, input.courseId), eq(questions.arena, false))), // the practice pool (routes/practice.ts practicePool)
    db
      .select({ id: concepts.id, topicId: dimensions.topicId }) // in teaching order: topic order, then the topic's concepts
      .from(concepts)
      .innerJoin(dimensions, eq(dimensions.id, concepts.dimensionId))
      .where(eq(concepts.courseId, input.courseId))
      .orderBy(asc(concepts.sortOrder)),
    loadLearner(uid, now, true), // with the Classes tutor's signals, as on the Dashboard
  ]);
  if (!all.length) return { ids: [], conceptId: null };
  const mastery = new Map(
    (await db.select({ conceptId: conceptMastery.conceptId, score: conceptMastery.score }).from(conceptMastery).where(and(eq(conceptMastery.userId, uid), inArray(conceptMastery.conceptId, cs.map((c) => c.id))))).map((r) => [r.conceptId, r.score]),
  );
  // The learner's answers to this course's practice pool.
  const history = await db
    .select({ questionId: attempts.questionId, correct: attempts.correct, at: attempts.createdAt })
    .from(attempts)
    .innerJoin(questions, eq(questions.id, attempts.questionId))
    .where(and(eq(attempts.userId, uid), eq(questions.courseId, input.courseId), eq(questions.arena, false)))
    .orderBy(asc(attempts.createdAt));
  const model = await loadModel(uid, [input.courseId], cs.map((c) => c.id));
  const p = predictWith(model.courseTheta.get(input.courseId) ?? 0, model.concepts, l, new Map(cs.map((c) => [c.id, { topicId: c.topicId, mastery: mastery.get(c.id) ?? null }])), now);
  const byQuestion = new Map<string, { correct: boolean; at: Date }[]>();
  for (const a of history) {
    const h = byQuestion.get(a.questionId);
    if (h) h.push(a);
    else byQuestion.set(a.questionId, [a]);
  }
  const dueAt = new Map([...byQuestion].map(([id, h]) => [id, wrongDueAt(h)]));
  const pool: Candidate[] = all.map((q) => ({
    id: q.id,
    conceptId: q.conceptId,
    kind: q.kind,
    p: p(q),
    dueWrong: (dueAt.get(q.id)?.getTime() ?? Infinity) <= now.getTime(),
    seenInLast3Days: (byQuestion.get(q.id) ?? []).some((a) => now.getTime() - a.at.getTime() < 3 * DAY),
  }));
  const byId = new Map(pool.map((q) => [q.id, q]));
  const last2 = history.slice(-2);
  const target = targetFor({ challenge: input.mode === 'challenge', lastTwoWrong: last2.length === 2 && last2.every((a) => !a.correct) });
  const taken = new Set<string>();
  const kinds = new Set<string>();
  const easiestFirst = (xs: Pick[]) => [...xs].sort((a, b) => b.p - a.p);
  let picked: Pick[] = [];
  let conceptId: string | null = input.conceptId ?? null;

  const exact = input.questionIds?.length ? [...new Set(input.questionIds)].filter((id) => byId.has(id)).slice(0, 10) : [];
  if (exact.length) {
    picked = exact.map((id) => ({ ...byId.get(id)!, score: 0, reason: 'requested' }));
  } else if (input.mode === 'concept') {
    picked = easiestFirst(pickByScore(pool.filter((q) => q.conceptId === input.conceptId), size, { target, taken, kinds }));
  } else if (input.mode === 'challenge') {
    const scope = input.conceptId ? pool.filter((q) => q.conceptId === input.conceptId) : pool;
    picked = easiestFirst(pickByScore(scope, size, { target, taken, kinds, perConcept: input.conceptId ? undefined : 2, counts: new Map() }));
  } else {
    conceptId = null;
    if (input.mode === 'review') {
      // Wrong answers due again first (longest overdue first), then those not due yet.
      const open = pool.filter((q) => dueAt.get(q.id)).sort((a, b) => dueAt.get(a.id)!.getTime() - dueAt.get(b.id)!.getTime());
      picked = open.slice(0, size).map((q) => ({ ...q, score: 0, reason: q.dueWrong ? 'due-wrong-answer' : 'open-wrong-answer' }));
      for (const q of picked) [taken.add(q.id), kinds.add(q.kind)];
    }
    // Adaptive: 2 + 2 questions from the two best forward concepts, 1 from the most urgent repair candidate (else the
    // third forward concept), then 2 from each next concept in rank order (open, then gated) until the set is full (a
    // concept short of questions passes its share on). Still short: the same order again with no cap per concept.
    const conceptOf = new Map(all.map((q) => [q.id, q.conceptId]));
    const counts = new Map<string, number>();
    for (const q of picked) counts.set(q.conceptId, (counts.get(q.conceptId) ?? 0) + 1);
    const reviews = new Map([...model.concepts].map(([id, r]) => [id, { due: r.fsrs ? new Date(r.fsrs.due) : null, mastered: r.mastered }]));
    const forward = rankConcepts(l, cs, mastery, pool, history, conceptOf, now, undefined, reviews);
    const repair = bestRepair(forward);
    const rest = forward.filter((c) => c !== repair);
    const targets = repair ? [...rest.slice(0, 2), { ...repair, reason: repair.repair!.reason }, ...rest.slice(2)] : forward;
    // Refined so the set can say why (servedReason): a calendar pick by the syllabus's current unit
    // ('concept:calendar:current') and a gap on a concept not started yet ('concept:gap:new').
    const conceptReason = (c: (typeof targets)[number]) =>
      c.reason === 'calendar' && c.relation === 'current' && !c.tutor ? 'calendar:current' : c.reason === 'gap' && !c.started ? 'gap:new' : c.reason;
    const adaptive: Pick[] = [];
    for (const [i, c] of targets.entries()) {
      const n = Math.min([2, 2, 1][i] ?? 2, size - picked.length - adaptive.length);
      if (n <= 0) break;
      const qs = pickByScore(pool.filter((q) => q.conceptId === c.id), n, { target, taken, kinds, perConcept: 2, counts });
      // A question picked for its concept explains itself by the concept's reason, unless it is a due wrong answer.
      adaptive.push(...qs.map((q) => ({ ...q, reason: q.reason === 'due-wrong-answer' ? q.reason : `concept:${conceptReason(c)}` })));
    }
    for (const c of targets) {
      const n = size - picked.length - adaptive.length;
      if (n <= 0) break;
      const qs = pickByScore(pool.filter((q) => q.conceptId === c.id), n, { target, taken, kinds });
      adaptive.push(...qs.map((q) => ({ ...q, reason: q.reason === 'due-wrong-answer' ? q.reason : `concept:${conceptReason(c)}` })));
    }
    picked = input.mode === 'review' ? [...picked, ...adaptive] : easiestFirst(adaptive);
  }
  await logServed(uid, `practice:${input.mode}`, picked.map((q) => ({ itemId: q.id, pCorrect: q.p, score: q.score, reason: q.reason })), sessionId);
  return { ids: picked.map((q) => q.id), conceptId };
}
