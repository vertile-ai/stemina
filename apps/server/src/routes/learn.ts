// Workstream B: the Learn tab (mastery map, concept panel) and text lessons.
import {
  AREA_COURSE_IDS,
  type LessonCheckInput,
  type LessonCheckResult,
  type LessonCompleteResult,
  type LessonProgressInput,
  type LessonView,
  type MasteryMap,
  type ConceptDetail,
} from '@app/shared';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { type AppEnv, badRequest, notFound, userId } from '../context';
import { db } from '../db';
import { applyMastery } from '../lib/mastery';
import { awardXp, getProfile, recordStudy } from '../lib/progress';
import { recommendConcepts } from '../lib/recommend/concepts';
import { learnerFrom } from '../lib/recommend/model';
import { byYear, nearest, yearDistance } from '../lib/recommend/year-order';
import { courses, dimensions, lessonProgress, lessons, masteryEvents, conceptMastery, concepts, profiles, topics } from '../schema';

// Ids contain '/', so clients send them encodeURIComponent-ed (%2F); Hono decodes params.
export const learn = new Hono<AppEnv>();

const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
};

/** Lessons with an interactive studio in the 3D view, by lesson slug. */
const STUDIOS: Record<string, LessonView['studio']> = { 'le-chatelier': 'haber' };

/** Weight of an in-lesson check in the mastery model (lib/mastery.ts: 1 = a practice question). */
const CHECK_WEIGHT = 0.3;

const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : null);

learn.get('/courses/:courseId/map', async (c) => {
  const uid = userId(c);
  const courseId = c.req.param('courseId');
  const [course] = await db.select().from(courses).where(eq(courses.id, courseId));
  if (!course) throw notFound('Course');
  const courseTopics = await db.select().from(topics).where(eq(topics.courseId, courseId)).orderBy(asc(topics.number));
  const sk = await db.select({ id: concepts.id, code: concepts.code, name: concepts.name, topicId: dimensions.topicId })
    .from(concepts).innerJoin(dimensions, eq(dimensions.id, concepts.dimensionId))
    .where(eq(concepts.courseId, courseId)).orderBy(asc(concepts.sortOrder));
  const scores = await db.select({ conceptId: concepts.id, courseId: concepts.courseId, score: conceptMastery.score })
    .from(conceptMastery).innerJoin(concepts, eq(concepts.id, conceptMastery.conceptId))
    .where(and(eq(conceptMastery.userId, uid), inArray(concepts.courseId, AREA_COURSE_IDS)));
  const [ls, recommended] = await Promise.all([
    db.select({ id: lessons.id, conceptId: lessons.conceptId }).from(lessons).where(eq(lessons.courseId, courseId)).orderBy(asc(lessons.sortOrder)),
    recommendConcepts(uid, [courseId]),
  ]);
  const byConcept = new Map(scores.map((s) => [s.conceptId, s.score]));
  // The learner's school year first (topics and the concepts in each), like the Dashboard's next step; nothing is hidden.
  const [profile] = await db.select().from(profiles).where(eq(profiles.userId, uid));
  const now = new Date();
  const learner = learnerFrom(profile, null, now);
  const distance = new Map(sk.map((s) => [s.id, yearDistance(learner, s.topicId, s.id, now)]));
  const yearOf = (id: string) => distance.get(id) ?? 0;
  const subjects = AREA_COURSE_IDS.map((id) => ({ courseId: id, score: avg(scores.filter((s) => s.courseId === id).map((s) => s.score)) }));
  return c.json<MasteryMap>({
    course: { id: course.id, name: course.name, shortName: course.shortName, area: course.area },
    score: subjects.find((s) => s.courseId === courseId)?.score ?? null,
    overallScore: avg(scores.map((s) => s.score)),
    subjects,
    conceptsStarted: sk.filter((s) => byConcept.has(s.id)).length,
    conceptsTotal: sk.length,
    topics: byYear(courseTopics, (t) => nearest(sk.filter((s) => s.topicId === t.id).map((s) => yearOf(s.id)))).map((t) => {
      const items = byYear(sk.filter((s) => s.topicId === t.id), (s) => yearOf(s.id)).map((s) => ({
        id: s.id, code: s.code, name: s.name, score: byConcept.get(s.id) ?? null, lessonIds: ls.filter((l) => l.conceptId === s.id).map((l) => l.id),
      }));
      return { id: t.id, name: t.name, score: avg(items.map((s) => s.score)), concepts: items };
    }),
    recommended: recommended.slice(0, 3).map((r) => ({ conceptId: r.conceptId, reason: r.text })),
  });
});

// /skills/:id is the pre-rename path (Nov 2026), kept for older clients.
learn.on('GET', ['/concepts/:conceptId', '/skills/:conceptId'], async (c) => {
  const uid = userId(c);
  const id = c.req.param('conceptId');
  const [s] = await db
    .select({ concept: concepts, dimension: dimensions.name, area: courses.area })
    .from(concepts)
    .innerJoin(dimensions, eq(dimensions.id, concepts.dimensionId))
    .innerJoin(courses, eq(courses.id, concepts.courseId))
    .where(eq(concepts.id, id));
  if (!s) throw notFound('Concept');
  const [m] = await db.select().from(conceptMastery).where(and(eq(conceptMastery.userId, uid), eq(conceptMastery.conceptId, id)));
  const ev = await db.select().from(masteryEvents).where(and(eq(masteryEvents.userId, uid), eq(masteryEvents.conceptId, id))).orderBy(desc(masteryEvents.createdAt)).limit(20);
  const [l] = await db.select({ id: lessons.id, summary: lessons.summary, minutes: lessons.minutes }).from(lessons).where(eq(lessons.conceptId, id)).orderBy(asc(lessons.sortOrder)).limit(1);
  const label = { practice: 'Practice set', arena: 'Arena match', lesson: 'Lesson', chat: 'Mina chat', tutor: 'Tutor session' } as const;
  return c.json<ConceptDetail>({
    id,
    code: s.concept.code,
    name: s.concept.name,
    dimension: s.dimension,
    courseId: s.concept.courseId,
    area: s.area,
    score: m?.score ?? null,
    history: ev.map((e) => e.scoreAfter).reverse(),
    summary: ev.find((e) => e.note)?.note ?? (m ? 'Keep practising to build this score.' : 'Not started yet.'),
    evidence: ev.slice(0, 3).map((e) => ({ date: e.createdAt.toISOString(), source: label[e.source], delta: e.delta })),
    lessonId: l?.id ?? null,
    about: l?.summary || null,
    minutes: l?.minutes ?? null,
  });
});

async function findLesson(id: string) {
  const [row] = await db
    .select({ l: lessons, courseName: courses.name, area: courses.area, dimension: dimensions.name, conceptName: concepts.name })
    .from(lessons)
    .innerJoin(courses, eq(courses.id, lessons.courseId))
    .innerJoin(concepts, eq(concepts.id, lessons.conceptId))
    .innerJoin(dimensions, eq(dimensions.id, concepts.dimensionId))
    .where(eq(lessons.id, id));
  if (!row) throw notFound('Lesson');
  return row;
}

learn.get('/lessons/:lessonId', async (c) => {
  const uid = userId(c);
  const id = c.req.param('lessonId');
  const row = await findLesson(id);
  const [pr] = await db.select().from(lessonProgress).where(and(eq(lessonProgress.userId, uid), eq(lessonProgress.lessonId, id)));
  const [m] = await db.select({ score: conceptMastery.score }).from(conceptMastery).where(and(eq(conceptMastery.userId, uid), eq(conceptMastery.conceptId, row.l.conceptId)));
  const order = await db.select({ id: lessons.id }).from(lessons).where(eq(lessons.courseId, row.l.courseId)).orderBy(asc(lessons.sortOrder));
  const i = order.findIndex((o) => o.id === id);
  const last = row.l.sections.length - 1;
  return c.json<LessonView>({
    id,
    courseId: row.l.courseId,
    courseName: row.courseName,
    area: row.area,
    conceptId: row.l.conceptId,
    dimension: row.dimension,
    title: row.l.title,
    summary: row.l.summary,
    minutes: row.l.minutes,
    xp: row.l.xp,
    sections: row.l.sections,
    progress: { sectionIndex: Math.min(Math.max(0, pr?.sectionIndex ?? 0), last), percent: pr?.percent ?? 0, completed: !!pr?.completedAt },
    nextLessonId: order[i + 1]?.id ?? null,
    conceptName: row.conceptName,
    conceptScore: m?.score ?? null,
    studio: STUDIOS[id.slice(id.indexOf('/') + 1)] ?? null,
  });
});

learn.put('/lessons/:lessonId/progress', async (c) => {
  const uid = userId(c);
  const id = c.req.param('lessonId');
  const b = await c.req.json<LessonProgressInput>().catch(() => null);
  const sectionIndex = int(b?.sectionIndex);
  if (sectionIndex == null || typeof b?.percent !== 'number' || !Number.isFinite(b.percent)) throw badRequest('sectionIndex (integer) and percent (number) are required');
  const [l] = await db.select({ sections: lessons.sections }).from(lessons).where(eq(lessons.id, id));
  if (!l) throw notFound('Lesson');
  if (sectionIndex < 0 || sectionIndex >= l.sections.length) throw badRequest('sectionIndex is out of range');
  const [pr] = await db.select().from(lessonProgress).where(and(eq(lessonProgress.userId, uid), eq(lessonProgress.lessonId, id)));
  // Reading back over a finished lesson keeps it at 100%.
  const percent = pr?.completedAt ? 100 : Math.max(0, Math.min(100, Math.round(b.percent)));
  await db
    .insert(lessonProgress)
    .values({ userId: uid, lessonId: id, sectionIndex, percent })
    .onConflictDoUpdate({ target: [lessonProgress.userId, lessonProgress.lessonId], set: { sectionIndex, percent, updatedAt: new Date() } });
  // Reading time counts toward the study day and the minutes quests, but never more than the time since the last save
  // of this lesson (rounded up), so replaying the request cannot farm minutes.
  const sinceLast = pr ? Math.ceil((Date.now() - pr.updatedAt.getTime()) / 60_000) : 30;
  const minutes = typeof b.minutes === 'number' && Number.isFinite(b.minutes) ? Math.min(30, sinceLast, Math.max(0, Math.round(b.minutes))) : 0;
  if (minutes) await recordStudy(uid, { minutes });
  return c.json({ ok: true });
});

learn.post('/lessons/:lessonId/check', async (c) => {
  const uid = userId(c);
  const id = c.req.param('lessonId');
  const b = await c.req.json<LessonCheckInput>().catch(() => null);
  const sectionIndex = int(b?.sectionIndex);
  const choice = int(b?.choice);
  if (sectionIndex == null || choice == null) throw badRequest('sectionIndex and choice (integers) are required');
  const [l] = await db.select().from(lessons).where(eq(lessons.id, id));
  if (!l) throw notFound('Lesson');
  const s = l.sections[sectionIndex];
  if (!s || s.kind !== 'check') throw badRequest('That section is not a check');
  if (choice < 0 || choice >= s.options.length) throw badRequest('choice is out of range');
  const correct = choice === s.answer;
  // Only the first answer to each check is evidence, so re-reading a lesson cannot farm mastery.
  const ref = `${id}#${sectionIndex}`;
  const [seen] = await db.select({ id: masteryEvents.id }).from(masteryEvents).where(and(eq(masteryEvents.userId, uid), eq(masteryEvents.source, 'lesson'), eq(masteryEvents.ref, ref))).limit(1);
  const mastery = seen ? null : await applyMastery(uid, l.conceptId, { source: 'lesson', ref, answers: [{ performance: correct ? 1 : 0, weight: CHECK_WEIGHT }] });
  return c.json<LessonCheckResult>({ correct, answer: s.answer, explain: s.explain, mastery });
});

learn.post('/lessons/:lessonId/complete', async (c) => {
  const uid = userId(c);
  const id = c.req.param('lessonId');
  const [l] = await db.select().from(lessons).where(eq(lessons.id, id));
  if (!l) throw notFound('Lesson');
  const [pr] = await db.select().from(lessonProgress).where(and(eq(lessonProgress.userId, uid), eq(lessonProgress.lessonId, id)));
  let xp = 0;
  if (!pr?.completedAt) {
    const now = new Date();
    // Only the request that flips completedAt from null grants XP, so a double click cannot pay twice. Insert first
    // when there is no row; if a progress save created one meanwhile, the conditional update still flips it.
    const set = { sectionIndex: l.sections.length - 1, percent: 100, completedAt: now };
    let [done] = pr
      ? []
      : await db.insert(lessonProgress).values({ userId: uid, lessonId: id, ...set }).onConflictDoNothing().returning({ at: lessonProgress.completedAt });
    if (!done) {
      [done] = await db
        .update(lessonProgress)
        .set({ ...set, updatedAt: now })
        .where(and(eq(lessonProgress.userId, uid), eq(lessonProgress.lessonId, id), isNull(lessonProgress.completedAt)))
        .returning({ at: lessonProgress.completedAt });
    }
    if (done) {
      xp = await awardXp(uid, l.xp, 'lesson', id); // with the companion boost
    }
  }
  const p = await getProfile(uid);
  return c.json<LessonCompleteResult>({ xp, alreadyDone: xp === 0, totalXp: p?.xp ?? 0, streakDays: p?.streakDays ?? 0 });
});
