// Classes signals (docs/recommender-plan.md section 9): what the learner's tutor taught, assigned and marked in Classes
// (apps/classes-*, the same Postgres). A Play user is linked to a Classes student only by an explicit one-time link
// code (routes/classes.ts POST /api/classes/link), which stores the Play user id as the Classes profile's
// `playUserId`. Topic names go through packages/content/classes-topics.ts. tutorSignals and dropRepaired are pure,
// unit-tested in apps/server/test/recommend-classes.test.ts.
import { MASTERY } from '@app/shared';
import { sql } from 'drizzle-orm';
// Relative, so esbuild bundles it into the server build (@app/content is external there and is TypeScript source).
import { CLASSES_AREA, classesConcepts } from '../../../../../packages/content/classes-topics';
import { db } from '../../db';
import { dayIn } from '../ids';
import { DAY } from './score';

/** Where a concept sits in the tutor's teaching: taught in the last 4 weeks, earlier this calendar year, or coming up. */
export type TutorRelation = 'current' | 'earlier-this-year' | 'next';

export interface TutorMark {
  mark: number;
  total: number;
  /** When it was marked (ms): reviewedAt, else the start of its due or class day. */
  at: number;
}

export interface TutorSignals {
  relation: Map<string, TutorRelation>;
  /** Concepts whose latest tutor mark in the last 6 weeks is under 60%. */
  marks: Map<string, TutorMark>;
}

/** The fields of a Classes record (classes_records.record) the recommender reads (selectStudent picks only these). */
export interface ClassesRecord {
  subject?: string;
  status?: string;
  /** The class date (YYYY-MM-DD), '' for a prepared record. */
  date?: string;
  due?: string | null;
  topic?: string;
  publication?: string;
  reviewedAt?: string | null;
  questions?: { marks?: string | number; parts?: { marks?: string | number }[]; criteria?: { marks?: string | number }[] }[] | null;
  review?: { mark?: number | null }[] | null;
}

export interface ClassesStudent {
  id: string;
  profile: { year?: number | null; subjects?: string[]; saceFolder?: string; topicOrder?: Record<string, string[]>; playUserId?: string | null };
  records: ClassesRecord[];
}

/** Classes and Play's default time zone, for a learner with no Play profile. */
export const DEFAULT_TIME_ZONE = 'Australia/Adelaide';

const num = (v: string | number | undefined) => Number(v) || 0;
const totalOf = (q: NonNullable<ClassesRecord['questions']>[number]) =>
  q.parts?.length ? q.parts.reduce((a, p) => a + num(p.marks), 0) : q.criteria?.length ? q.criteria.reduce((a, c) => a + num(c.marks), 0) : num(q.marks);

const RANK: Record<TutorRelation, number> = { current: 3, 'earlier-this-year': 2, next: 1 };

/**
 * From a student's Classes records and topic order, with "today" and the calendar year taken in `timeZone`. Only the
 * student's current `subjects` count (undefined: all).
 * - covered: a class note's `date` once today or past (published or not); published set work's class `date` once
 *   past (a class note that became homework keeps it), else its `due` once passed. Draft set work never counts.
 *   Covered in the last 4 weeks → 'current'; earlier this calendar year → 'earlier-this-year'.
 * - next, only from dates still to come: published Assigned work due in the next 3 weeks, and the 2 topics after the
 *   latest covered one in the tutor's `topicOrder` for that subject.
 * A concept with several relations keeps the closest (current, then earlier this year, then next).
 * - marks: the latest Reviewed, published record per concept in the last 6 weeks (reviewedAt, else due or date); kept
 *   when its marks are under 60% of the total.
 */
export function tutorSignals(
  records: ClassesRecord[],
  topicOrder: Record<string, string[]>,
  now: Date,
  { timeZone = DEFAULT_TIME_ZONE, subjects }: { timeZone?: string; subjects?: string[] } = {},
): TutorSignals {
  const relation = new Map<string, TutorRelation>();
  const set = (ids: string[], r: TutorRelation) => {
    for (const id of ids) if (!relation.has(id) || RANK[r] > RANK[relation.get(id)!]) relation.set(id, r);
  };
  const today = dayIn(timeZone, now);
  const dayNo = (d: string) => Date.parse(`${d}T00:00:00Z`) / DAY;
  const t = dayNo(today);
  // A YYYY-MM-DD as is; a timestamp as its day in the learner's time zone; anything else null.
  const dayOf = (v: string | null | undefined) => {
    if (!v) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return Number.isNaN(dayNo(v)) ? null : v;
    const at = new Date(v);
    return Number.isNaN(at.getTime()) ? null : dayIn(timeZone, at);
  };
  const latestCovered = new Map<string, { topic: string; day: number }>(); // per subject
  const latestReview = new Map<string, TutorMark>();
  for (const r of records) {
    const subject = r.subject ?? '';
    if (subjects && !subjects.includes(subject)) continue;
    const ids = classesConcepts(subject, r.topic ?? '');
    if (!ids.length) continue;
    const published = r.publication !== 'draft';
    const date = dayOf(r.date);
    const due = dayOf(r.due);
    // A class note counts on its class date whether or not its notes are published (the class took place). Set work
    // counts only once published (a draft is invisible to the student; tutors prepare draft practice sets ahead), on
    // its class date when it has one, else its due date.
    const isNote = r.status === 'Class notes';
    const covered = isNote ? (date && date <= today ? date : null) : !published ? null : date && date <= today ? date : due && due <= today ? due : null;
    if (covered) {
      const c = dayNo(covered);
      if (t - c <= 28) set(ids, 'current');
      else if (covered.slice(0, 4) === today.slice(0, 4)) set(ids, 'earlier-this-year');
      if (c >= (latestCovered.get(subject)?.day ?? -Infinity)) latestCovered.set(subject, { topic: r.topic!, day: c });
    }
    if (published && r.status === 'Assigned' && due && due > today && dayNo(due) - t <= 21) set(ids, 'next');
    const reviewed = dayOf(r.reviewedAt) ?? due ?? date;
    if (r.status === 'Reviewed' && published && reviewed && t - dayNo(reviewed) <= 42 && r.questions?.length && r.review) {
      const total = r.questions.reduce((a, q) => a + totalOf(q), 0);
      const mark = r.review.reduce((a, x) => a + (x?.mark ?? 0), 0);
      const stamp = r.reviewedAt && !Number.isNaN(Date.parse(r.reviewedAt)) && !/^\d{4}-\d{2}-\d{2}$/.test(r.reviewedAt) ? Date.parse(r.reviewedAt) : dayNo(reviewed) * DAY;
      if (total > 0) for (const id of ids) if (stamp >= (latestReview.get(id)?.at ?? -Infinity)) latestReview.set(id, { mark, total, at: stamp });
    }
  }
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
  for (const [subject, last] of latestCovered) {
    const order = topicOrder[subject] ?? [];
    const i = order.findIndex((x) => norm(x) === norm(last.topic));
    if (i >= 0) for (const next of order.slice(i + 1, i + 3)) set(classesConcepts(subject, next), 'next');
  }
  const marks = new Map<string, TutorMark>();
  for (const [id, m] of latestReview) if (m.mark / m.total < 0.6) marks.set(id, m);
  return { relation, marks };
}

/**
 * The tutor marks still worth repairing: a mark is dropped once the learner answered a question on that concept
 * correctly after it was marked (`correctAt`: the latest correct answer per concept), or the concept's mastery reached
 * MASTERY.MASTERED.
 */
export function dropRepaired(marks: Map<string, TutorMark>, correctAt: Map<string, Date>, mastery: Map<string, number>): Map<string, TutorMark> {
  const open = new Map<string, TutorMark>();
  for (const [id, m] of marks) {
    const correct = correctAt.get(id);
    if ((correct && correct.getTime() > m.at) || (mastery.get(id) ?? 0) >= MASTERY.MASTERED) continue;
    open.set(id, m);
  }
  return open;
}

/** dropRepaired with the learner's answers and mastery on the marked concepts: two queries in parallel. */
export async function openMarks(uid: string, marks: Map<string, TutorMark>): Promise<Map<string, TutorMark>> {
  if (!marks.size) return marks;
  const ids = sql.join([...marks.keys()].map((id) => sql`${id}`), sql`, `);
  const [correct, mastery] = await Promise.all([
    db.execute<{ conceptId: string; at: string }>(sql`
      select q.concept_id as "conceptId", max(a.created_at) as at from attempts a join questions q on q.id = a.question_id
      where a.user_id = ${uid} and a.correct and q.concept_id in (${ids}) group by q.concept_id`),
    db.execute<{ conceptId: string; score: number }>(sql`
      select concept_id as "conceptId", score from concept_mastery where user_id = ${uid} and concept_id in (${ids})`),
  ]);
  return dropRepaired(marks, new Map(correct.map((r) => [r.conceptId, new Date(r.at)])), new Map(mastery.map((r) => [r.conceptId, Number(r.score)])));
}

/** Play areas (course ids) of a Classes student's subjects, in Play's area order. */
export const classesAreas = (subjects: string[] = []) => Object.values(CLASSES_AREA).filter((area) => subjects.some((s) => CLASSES_AREA[s] === area));

// Only the fields tutorSignals reads: question and review marks only on Reviewed records, never prompts or answers.
// classes_records_student_idx and classes_accounts_play_user_idx (schema/classes.ts) serve the two lookups.
// `x` names the array element in `fields` (each nested level has its own alias: q, p, c, v).
const marksOf = (list: ReturnType<typeof sql>, x: string, fields: ReturnType<typeof sql>) =>
  sql`(select jsonb_agg(${fields}) from jsonb_array_elements(case when jsonb_typeof(${list}) = 'array' then ${list} else '[]'::jsonb end) ${sql.raw(x)})`;
const selectStudent = (where: ReturnType<typeof sql>) => sql`
  select ca.id,
    jsonb_build_object('year', ca.profile->'year', 'subjects', ca.profile->'subjects', 'saceFolder', ca.profile->'saceFolder',
      'topicOrder', ca.profile->'topicOrder', 'playUserId', ca.profile->'playUserId') as profile,
    coalesce((select json_agg(jsonb_build_object(
        'subject', r.record->'subject', 'status', r.record->'status', 'date', r.record->'date', 'due', r.record->'due',
        'topic', r.record->'topic', 'publication', r.record->'publication', 'reviewedAt', r.record->'reviewedAt',
        'questions', case when r.record->>'status' = 'Reviewed' then ${marksOf(sql`r.record->'questions'`, 'q', sql`jsonb_build_object(
          'marks', q->'marks',
          'parts', ${marksOf(sql`q->'parts'`, 'p', sql`jsonb_build_object('marks', p->'marks')`)},
          'criteria', ${marksOf(sql`q->'criteria'`, 'c', sql`jsonb_build_object('marks', c->'marks')`)})`)} end,
        'review', case when r.record->>'status' = 'Reviewed' then ${marksOf(sql`r.record->'review'`, 'v', sql`jsonb_build_object('mark', v->'mark')`)} end))
      from classes_records r where r.record->>'student' = ca.id), '[]'::json) as records
  from classes_accounts ca
  where ca.profile->>'role' = 'student' and coalesce(ca.profile->>'disabled', 'false') <> 'true' and ${where}
  order by ca.id limit 1`;

/** The Classes student linked to a Play user (their profile's `playUserId`) with their records, or null. One query. */
export async function classesStudentOf(uid: string): Promise<ClassesStudent | null> {
  const [row] = await db.execute<{ id: string; profile: ClassesStudent['profile']; records: ClassesRecord[] }>(selectStudent(sql`ca.profile->>'playUserId' = ${uid}`));
  return row ?? null;
}

/** A Classes student by Classes account id, with their records, or null (scripts/recommend-preview.mts). */
export async function classesStudentById(id: string): Promise<ClassesStudent | null> {
  const [row] = await db.execute<{ id: string; profile: ClassesStudent['profile']; records: ClassesRecord[] }>(selectStudent(sql`ca.id = ${id}`));
  return row ?? null;
}
