// The one place that changes concept mastery. Owner: workstream C; lessons (B) and the Arena (D) call applyMastery.
// The arithmetic lives in mastery-model.ts. Besides the score, this module answers the questions other screens ask
// of mastery: trends (conceptTrends), weak spots (weakSpots) and the latest diagnosis (latestDiagnosis, which feeds the
// Dashboard's "next step" reason and Mina's opening line).
import { COMPANIONS, MASTERY } from '@app/shared';
import { and, asc, desc, eq, gte, inArray, isNotNull, sql } from 'drizzle-orm';
import { db } from '../db';
import { courses, dimensions, masteryEvents, questions, conceptMastery, concepts, topics, userCompanions } from '../schema';
import { newId } from './ids';
import { sessionScore, type EvidenceInput } from './mastery-model';

export interface MasteryEvidence {
  source: (typeof masteryEvents.$inferInsert)['source'];
  ref?: string;
  answers: EvidenceInput[];
  /** Short diagnosis shown with the concept ("Marks slip when you swap K_c and Q"). */
  note?: string;
}

export async function applyMastery(userId: string, conceptId: string, e: MasteryEvidence) {
  const [row] = await db.select().from(conceptMastery).where(and(eq(conceptMastery.userId, userId), eq(conceptMastery.conceptId, conceptId)));
  const before = row?.score ?? null;
  const evidence = (row?.evidence ?? 0) + 1;
  const after = sessionScore(before, evidence, e.answers);
  await db
    .insert(conceptMastery)
    .values({ userId, conceptId, score: after, evidence })
    .onConflictDoUpdate({ target: [conceptMastery.userId, conceptMastery.conceptId], set: { score: after, evidence, updatedAt: new Date() } });
  await db.insert(masteryEvents).values({ id: newId(), userId, conceptId, source: e.source, ref: e.ref, delta: after - (before ?? 0), scoreAfter: after, note: e.note });
  if ((before ?? 0) < MASTERY.MASTERED !== after < MASTERY.MASTERED) await syncTopicCompanions(userId, conceptId);
  return { before, after };
}

/** Score change per concept over the last `days` days (sum of deltas; a first score counts from 0). */
export async function conceptTrends(userId: string, conceptIds: string[], days = 14): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!conceptIds.length) return out;
  const since = new Date(Date.now() - days * 86_400_000);
  const rows = await db
    .select({ conceptId: masteryEvents.conceptId, delta: sql<number>`sum(${masteryEvents.delta})::int` })
    .from(masteryEvents)
    .where(and(eq(masteryEvents.userId, userId), inArray(masteryEvents.conceptId, conceptIds), gte(masteryEvents.createdAt, since)))
    .groupBy(masteryEvents.conceptId);
  for (const r of rows) out.set(r.conceptId, r.delta);
  return out;
}

/** The latest diagnosis note on any of these concepts or courses, from the last three weeks. */
export async function latestDiagnosis(userId: string, scope: { conceptIds?: string[]; courseIds?: string[] } = {}): Promise<{ conceptId: string; note: string; at: Date } | null> {
  const since = new Date(Date.now() - 21 * 86_400_000);
  const conds = [eq(masteryEvents.userId, userId), isNotNull(masteryEvents.note), gte(masteryEvents.createdAt, since)];
  if (scope.conceptIds) {
    if (!scope.conceptIds.length) return null;
    conds.push(inArray(masteryEvents.conceptId, scope.conceptIds));
  }
  const q = db.select({ conceptId: masteryEvents.conceptId, note: masteryEvents.note, at: masteryEvents.createdAt }).from(masteryEvents);
  const [row] = scope.courseIds
    ? scope.courseIds.length
      ? await q
          .innerJoin(concepts, eq(concepts.id, masteryEvents.conceptId))
          .where(and(...conds, inArray(concepts.courseId, scope.courseIds)))
          .orderBy(desc(masteryEvents.createdAt))
          .limit(1)
      : []
    : await q.where(and(...conds)).orderBy(desc(masteryEvents.createdAt)).limit(1);
  return row?.note ? { conceptId: row.conceptId, note: row.note, at: row.at } : null;
}

/** The lowest started concepts in these courses that have practice questions, weakest first. */
export async function weakSpots(userId: string, courseIds: string[], n = 3) {
  if (!courseIds.length) return [];
  const rows = await db
    .select({ conceptId: concepts.id, courseId: concepts.courseId, name: concepts.name, score: conceptMastery.score, area: courses.area })
    .from(conceptMastery)
    .innerJoin(concepts, eq(concepts.id, conceptMastery.conceptId))
    .innerJoin(courses, eq(courses.id, concepts.courseId))
    .where(and(eq(conceptMastery.userId, userId), inArray(concepts.courseId, courseIds), sql`exists (select 1 from ${questions} where ${questions.conceptId} = ${concepts.id})`))
    .orderBy(asc(conceptMastery.score), asc(concepts.sortOrder))
    .limit(n);
  const notes = await Promise.all(rows.map((r) => latestDiagnosis(userId, { conceptIds: [r.conceptId] })));
  return rows.map((r, i) => ({ ...r, note: notes[i]?.note ?? null }));
}

/**
 * Mastery companions unlock by mastering every dot point of a topic (COMPANIONS unlock kind 'master-topic').
 * Called when a concept crosses the mastered line either way; progress is the share of the topic's concepts mastered,
 * scaled to the companion's goal.
 */
async function syncTopicCompanions(userId: string, conceptId: string) {
  const [s] = await db
    .select({ topicId: topics.id, topicNumber: topics.number, area: courses.area })
    .from(concepts)
    .innerJoin(dimensions, eq(dimensions.id, concepts.dimensionId))
    .innerJoin(topics, eq(topics.id, dimensions.topicId))
    .innerJoin(courses, eq(courses.id, concepts.courseId))
    .where(eq(concepts.id, conceptId));
  if (!s) return;
  const defs = COMPANIONS.filter((c) => c.unlock.kind === 'master-topic' && c.unlock.area === s.area && c.unlock.topicNumber === s.topicNumber);
  if (!defs.length) return;
  const inTopic = await db
    .select({ id: concepts.id, score: conceptMastery.score })
    .from(concepts)
    .innerJoin(dimensions, eq(dimensions.id, concepts.dimensionId))
    .leftJoin(conceptMastery, and(eq(conceptMastery.conceptId, concepts.id), eq(conceptMastery.userId, userId)))
    .where(eq(dimensions.topicId, s.topicId));
  const mastered = inTopic.filter((x) => (x.score ?? 0) >= MASTERY.MASTERED).length;
  for (const c of defs) {
    const [cur] = await db.select().from(userCompanions).where(and(eq(userCompanions.userId, userId), eq(userCompanions.companionId, c.id)));
    if (cur?.unlockedAt) continue;
    const done = inTopic.length > 0 && mastered === inTopic.length;
    const progress = done ? c.goal : Math.min(c.goal - 1, Math.floor((mastered / Math.max(1, inTopic.length)) * c.goal));
    await db
      .insert(userCompanions)
      .values({ userId, companionId: c.id, progress, unlockedAt: done ? new Date() : null })
      .onConflictDoUpdate({ target: [userCompanions.userId, userCompanions.companionId], set: { progress, unlockedAt: done ? new Date() : null } });
  }
}
