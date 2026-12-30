// The recommended concepts of a learner across courses (docs/recommender-plan.md section 5): the Dashboard's next step
// (routes/profile.ts /home), the map's highlights (routes/learn.ts) and Mina's chips (routes/mina.ts). Nine queries
// in parallel (loadLearner's two, with the linked Classes student, and loadModel's two included), then rankConcepts
// per course in memory.
import { and, asc, eq, gte, inArray } from 'drizzle-orm';
import { db } from '../../db';
import { attempts, conceptMastery, concepts, dimensions, questions } from '../../schema';
import { type LearnerBackground, loadLearner, loadModel, predictWith } from './model';
import { type Candidate, type ConceptReason, DAY, askText, rankConcepts, reasonText, repairFirst } from './score';

export interface Recommended {
  conceptId: string;
  courseId: string;
  name: string;
  reason: ConceptReason;
  /** Learner-facing line (score.ts reasonText). */
  text: string;
  /** The reason in the learner's voice, for Mina chip prompts (score.ts askText). */
  ask: string;
  /** Wrong answers on it in the last 14 days. */
  wrong: number;
  /** The learner has a mastery score or an answer on it. */
  started: boolean;
}

/**
 * The learner's concepts of `courseIds`, best first: the most urgent repair candidate across the courses (score.ts
 * repairFirst), then the forward ranking: open concepts (prerequisite gate passed) by score, then gated ones; ties fall
 * to course order, then teaching order. Concepts with no practice question are left out. `learner` replaces the loaded
 * background (scripts/recommend-preview.ts, for a Classes student with no Play account).
 */
export async function recommendConcepts(uid: string, courseIds: string[], now = new Date(), learner?: LearnerBackground): Promise<Recommended[]> {
  if (!courseIds.length) return [];
  const [pool, cs, l, mastery, history, attempted, model] = await Promise.all([
    db
      .select({ id: questions.id, conceptId: questions.conceptId, courseId: questions.courseId, eloB: questions.eloB })
      .from(questions)
      .where(and(inArray(questions.courseId, courseIds), eq(questions.arena, false))), // the practice pool
    db
      .select({ id: concepts.id, name: concepts.name, courseId: concepts.courseId, topicId: dimensions.topicId }) // teaching order
      .from(concepts)
      .innerJoin(dimensions, eq(dimensions.id, concepts.dimensionId))
      .where(inArray(concepts.courseId, courseIds))
      .orderBy(asc(concepts.sortOrder)),
    learner ?? loadLearner(uid, now, true),
    db.select({ conceptId: conceptMastery.conceptId, score: conceptMastery.score }).from(conceptMastery).where(eq(conceptMastery.userId, uid)),
    // The last 14 days of answers: recent misses, the latest answer per concept, practised in the last day.
    db
      .select({ questionId: attempts.questionId, correct: attempts.correct, at: attempts.createdAt })
      .from(attempts)
      .where(and(eq(attempts.userId, uid), gte(attempts.createdAt, new Date(now.getTime() - 14 * DAY))))
      .orderBy(asc(attempts.createdAt)),
    // Every concept ever answered (started).
    db.selectDistinct({ conceptId: questions.conceptId }).from(attempts).innerJoin(questions, eq(questions.id, attempts.questionId)).where(eq(attempts.userId, uid)),
    loadModel(uid, courseIds),
  ]);
  const scores = new Map(mastery.map((m) => [m.conceptId, m.score]));
  const conceptOf = new Map(pool.map((q) => [q.id, q.conceptId]));
  const courseOf = new Map(pool.map((q) => [q.id, q.courseId]));
  const reviews = new Map([...model.concepts].map(([id, r]) => [id, { due: r.fsrs ? new Date(r.fsrs.due) : null, mastered: r.mastered }]));
  const started = new Set(attempted.map((a) => a.conceptId));
  const byId = new Map(cs.map((c) => [c.id, c]));
  const out = [];
  for (const [ci, courseId] of courseIds.entries()) {
    const courseConcepts = cs.filter((c) => c.courseId === courseId);
    const p = predictWith(model.courseTheta.get(courseId) ?? 0, model.concepts, l, new Map(courseConcepts.map((c) => [c.id, { topicId: c.topicId, mastery: scores.get(c.id) ?? null }])), now);
    const candidates: Candidate[] = pool.filter((q) => q.courseId === courseId).map((q) => ({ id: q.id, conceptId: q.conceptId, kind: '', p: p(q), dueWrong: false, seenInLast3Days: false }));
    // The course's answers only, as in practice (lib/recommend/practice.ts): "recent wrong share" is within the course.
    const answers = history.filter((a) => courseOf.get(a.questionId) === courseId);
    for (const r of rankConcepts(l, courseConcepts, scores, candidates, answers, conceptOf, now, undefined, reviews, started)) out.push({ ...r, ci });
  }
  out.sort((a, b) => Number(b.gate) - Number(a.gate) || b.score - a.score || a.ci - b.ci || a.order - b.order);
  return repairFirst(out).map((r) => ({ conceptId: r.id, courseId: byId.get(r.id)!.courseId, name: byId.get(r.id)!.name, reason: r.reason, text: reasonText(r), ask: askText(r), wrong: r.wrong, started: r.started }));
}
