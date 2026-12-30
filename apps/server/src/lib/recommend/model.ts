// The Elo learner model's state in Postgres (learner_ability, concept_ability, questions.elo_b/elo_n) and the
// learner's background (profile) the recommender reads. Arithmetic: elo.ts; calendar: calendar-fit.ts.
import { SYSTEM_OF, type StateCode, effectiveSchoolYear } from '@app/shared';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../db';
import { conceptAbility, learnerAbility, profiles, questions } from '../../schema';
import { type Learner, calendarFit, conceptCode, priorOf } from './calendar-fit';
import { type ClassesStudent, DEFAULT_TIME_ZONE, type TutorSignals, classesStudentOf, openMarks, tutorSignals } from './classes';
import { eloUpdate, pCorrect } from './elo';

export interface LearnerBackground extends Learner {
  interestTopicIds: string[];
  /** What the linked Classes tutor taught, assigned and marked (classes.ts); absent without a linked Classes student. */
  tutor?: TutorSignals;
}

const isState = (s: string): s is StateCode => s in SYSTEM_OF;

type ProfileRow = { state: string | null; schoolYear: number | null; onboardedAt: Date | null; timeZone: string; seniorSubjectIds: string[]; interestTopicIds: string[] };

/**
 * The learner's background; schoolYear is this year's (effectiveSchoolYear), null when unknown or past Year 12.
 * `withClasses` also loads the linked Classes student (one more query, in parallel): their tutor signals, and their
 * school year and state where the Play profile has none (learnerFrom); with tutor marks, two more queries drop the
 * marks the learner has since repaired (classes.ts openMarks).
 */
export async function loadLearner(uid: string, now = new Date(), withClasses = false): Promise<LearnerBackground> {
  const [[p], student] = await Promise.all([
    db
      .select({
        state: profiles.state,
        schoolYear: profiles.schoolYear,
        onboardedAt: profiles.onboardedAt,
        timeZone: profiles.timeZone,
        seniorSubjectIds: profiles.seniorSubjectIds,
        interestTopicIds: profiles.interestTopicIds,
      })
      .from(profiles)
      .where(eq(profiles.userId, uid)),
    withClasses ? classesStudentOf(uid) : null,
  ]);
  const l = learnerFrom(p, student, now);
  if (l.tutor?.marks.size) l.tutor.marks = await openMarks(uid, l.tutor.marks);
  return l;
}

/**
 * The background from the Play profile and the linked Classes student (either may be missing). The profile wins; with
 * no school year stored there at all, the Classes profile's `year` (kept current by the tutor, so not rolled over; a
 * Play learner past Year 12 keeps null); with no state, 'sa' when the Classes student has a `saceFolder` (only SA SACE
 * students have one). Tutor signals use the Play profile's time zone, else Australia/Adelaide, and only the Classes
 * student's current subjects.
 */
export function learnerFrom(p: ProfileRow | undefined, student: ClassesStudent | null, now: Date): LearnerBackground {
  const state = p?.state?.toLowerCase() ?? '';
  const classesYear = student?.profile.year;
  const fromClasses = classesYear && classesYear >= 7 && classesYear <= 12 ? classesYear : null;
  const timeZone = p?.timeZone ?? DEFAULT_TIME_ZONE;
  return {
    state: isState(state) ? state : student?.profile.saceFolder ? 'sa' : null,
    schoolYear: p?.schoolYear != null ? effectiveSchoolYear(p.schoolYear, p.onboardedAt, now, p.timeZone) : fromClasses,
    seniorSubjectIds: p?.seniorSubjectIds ?? [],
    interestTopicIds: p?.interestTopicIds ?? [],
    ...(student ? { tutor: tutorSignals(student.records, student.profile.topicOrder ?? {}, now, { timeZone, subjects: student.profile.subjects ?? [] }) } : {}),
  };
}

/** θ_k before any answer: from where the concept sits in the learner's school year. */
export const conceptPrior = (l: Learner, topicId: string, conceptId: string, mastery: number | null, now = new Date()) =>
  priorOf(calendarFit(l, topicId, conceptCode(conceptId), now, mastery).relation);

/** The learner's stored Elo state: θ_c per course, and θ_k with the FSRS card per concept (`conceptIds`, or all of the
 * learner's rows when omitted). Two queries. */
export async function loadModel(uid: string, courseIds: string[], conceptIds?: string[]) {
  const [courseRows, conceptRows] = await Promise.all([
    courseIds.length ? db.select({ courseId: learnerAbility.courseId, theta: learnerAbility.theta }).from(learnerAbility).where(and(eq(learnerAbility.userId, uid), inArray(learnerAbility.courseId, courseIds))) : [],
    !conceptIds || conceptIds.length
      ? db
          .select({ conceptId: conceptAbility.conceptId, theta: conceptAbility.theta, fsrs: conceptAbility.fsrs, mastered: conceptAbility.mastered })
          .from(conceptAbility)
          .where(and(eq(conceptAbility.userId, uid), conceptIds ? inArray(conceptAbility.conceptId, conceptIds) : undefined))
      : [],
  ]);
  return { courseTheta: new Map(courseRows.map((r) => [r.courseId, r.theta])), concepts: new Map(conceptRows.map((r) => [r.conceptId, r])) };
}

/**
 * P(correct) from loaded state, for one course (θ_c). `concepts` gives each concept's topic and mastery, for the prior
 * of concepts with no Elo row yet.
 */
export function predictWith(thetaC: number, rows: Map<string, { theta: number }>, l: Learner, concepts: Map<string, { topicId: string; mastery: number | null }>, now = new Date()) {
  const priors = new Map<string, number>();
  const conceptTheta = (conceptId: string) => {
    const known = rows.get(conceptId)?.theta ?? priors.get(conceptId);
    if (known != null) return known;
    const c = concepts.get(conceptId);
    const prior = c ? conceptPrior(l, c.topicId, conceptId, c.mastery, now) : 0;
    priors.set(conceptId, prior);
    return prior;
  };
  return (q: { conceptId: string; eloB: number }) => pCorrect(thetaC, conceptTheta(q.conceptId), q.eloB);
}

/** Predicts P(correct) for one learner in one course (loadModel + predictWith). */
export async function predictor(uid: string, courseId: string, l: Learner, concepts: Map<string, { topicId: string; mastery: number | null }>, now = new Date()) {
  const m = await loadModel(uid, [courseId], [...concepts.keys()]);
  return predictWith(m.courseTheta.get(courseId) ?? 0, m.concepts, l, concepts, now);
}

/**
 * Apply one answer with outcome r (elo.ts `outcome`) to θ_c, θ_k and b_q, in one transaction. Each stored value moves
 * by its delta relative to the row (θ + Δ, n + 1), so concurrent answers do not overwrite each other's update.
 */
export async function applyElo(uid: string, l: Learner, q: { id: string; courseId: string; conceptId: string; topicId: string }, r: number, mastery: number | null) {
  await db.transaction(async (tx) => {
    const [[course], [concept], [question]] = await Promise.all([
      tx.select().from(learnerAbility).where(and(eq(learnerAbility.userId, uid), eq(learnerAbility.courseId, q.courseId))),
      tx.select().from(conceptAbility).where(and(eq(conceptAbility.userId, uid), eq(conceptAbility.conceptId, q.conceptId))),
      tx.select({ b: questions.eloB, n: questions.eloN }).from(questions).where(eq(questions.id, q.id)),
    ]);
    if (!question) return;
    const before = {
      thetaCourse: course?.theta ?? 0,
      nCourse: course?.n ?? 0,
      thetaConcept: concept?.theta ?? conceptPrior(l, q.topicId, q.conceptId, mastery),
      nConcept: concept?.n ?? 0,
      b: question.b,
      nQuestion: question.n,
    };
    const next = eloUpdate(before, r);
    await tx
      .insert(learnerAbility)
      .values({ userId: uid, courseId: q.courseId, theta: next.thetaCourse, n: 1 })
      .onConflictDoUpdate({
        target: [learnerAbility.userId, learnerAbility.courseId],
        set: { theta: sql`${learnerAbility.theta} + ${next.thetaCourse - before.thetaCourse}`, n: sql`${learnerAbility.n} + 1` },
      });
    await tx
      .insert(conceptAbility)
      .values({ userId: uid, conceptId: q.conceptId, theta: next.thetaConcept, n: 1 })
      .onConflictDoUpdate({
        target: [conceptAbility.userId, conceptAbility.conceptId],
        set: { theta: sql`${conceptAbility.theta} + ${next.thetaConcept - before.thetaConcept}`, n: sql`${conceptAbility.n} + 1` },
      });
    await tx
      .update(questions)
      .set({ eloB: sql`${questions.eloB} + ${next.b - question.b}`, eloN: sql`${questions.eloN} + 1` })
      .where(eq(questions.id, q.id));
  });
}
