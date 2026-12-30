// calendarFit: how well a concept fits where the learner's class is in the school year (docs/recommender-plan.md
// section 3). Pure, unit-tested in apps/server/test/recommend-calendar.test.ts. A soft weight, never a gate: school
// calendars and topic order vary between schools.
import { MASTERY, PLACED_SYSTEMS, SENIOR_SUBJECTS, SYSTEM_OF, type StateCode, schoolPosition } from '@app/shared';
// Relative, so esbuild bundles it into the server build (@app/content is external there and is TypeScript source).
import { type Placement, PLACEMENTS } from '../../../../../packages/content/curriculum';

export type { Placement };

export interface Learner {
  /** Lower-case state code ('sa'), or null when unknown. */
  state: StateCode | null;
  /** The school year today (effectiveSchoolYear), or null when unknown. */
  schoolYear: number | null;
  seniorSubjectIds: string[];
}

/** Where a concept sits relative to the learner's class today. 'unknown': no placement applies, or no school year. */
export type Relation = 'current' | 'earlier-this-year' | 'next' | 'earlier-year' | 'later' | 'unknown';

interface Position {
  year: number;
  semester: 1 | 2;
  term: number;
  /** The calendar year of the course they are on: next year's for the HSC term 4 shift (its placements' fromYear/untilYear). */
  calendarYear: number;
  /** On the HSC Year 12 course in term 4 of Year 11: the Year 11 course was earlier this year, not an earlier year. */
  shifted: boolean;
}

/**
 * The learner's course year and semester today, or null without a school year. An unknown state uses the generic
 * calendar. HSC learners are on the Year 12 course from term 4 of Year 11; that course belongs to next calendar year.
 */
export function classPosition(l: Learner, date: Date): Position | null {
  if (!l.schoolYear) return null;
  const pos = schoolPosition(l.state, date);
  const shifted = l.state != null && SYSTEM_OF[l.state] === 'hsc' && l.schoolYear === 11 && pos.term === 4;
  return shifted
    ? { year: 12, semester: 1, term: pos.term, calendarYear: pos.calendarYear + 1, shifted }
    : { year: l.schoolYear, semester: pos.semester, term: pos.term, calendarYear: pos.calendarYear, shifted };
}

/**
 * A placement applies to a concept when it names the concept (or the whole topic) and its syllabus is the one the learner
 * takes that school year in: `calendarYear` is the year of the course the learner is on (`year`), so a placement of
 * another school year is checked against the calendar year the learner is (or was, or will be) in it.
 */
const applies = (p: Placement, conceptCode: string, calendarYear: number, year: number) => {
  const takenIn = calendarYear + p.schoolYear - year;
  return (!p.concepts || p.concepts.includes(conceptCode)) && (p.fromYear == null || takenIn >= p.fromYear) && (p.untilYear == null || takenIn <= p.untilYear);
};

const LEVEL_OF = new Map(SENIOR_SUBJECTS.map((x) => [x.id, x.level]));

/**
 * The placements that apply to this learner's concept: Years 7–10 use AC v9 first, then their state's system (later
 * years). Years 11–12 use their subjects in the topic's area when they have one there, else their system; then AC v9
 * (earlier years). With no state, or a system with no placements yet (PLACED_SYSTEMS), the senior placements of every
 * system stand in, kept to the levels of the learner's subjects in the area (SeniorSubject.level). With no subject in
 * a maths topic's area, any system, the Methods level stands in (the most common senior maths course). The first group
 * with any placement wins. `outsideSubjects`: the concept is only in other subjects or levels than the learner's,
 * so it is not in their course.
 */
export function placementsFor(l: Learner, topicId: string, conceptCode: string, calendarYear: number, year: number, placements: Record<string, Placement[]> = PLACEMENTS) {
  if (!l.schoolYear) return { ps: [], outsideSubjects: false };
  const all = (placements[topicId] ?? []).filter((p) => applies(p, conceptCode, calendarYear, year));
  // A system with no placements yet (VCE, QCE, WACE, TCE, ACT) is stood in for by every system, as with no state.
  const system = l.state && PLACED_SYSTEMS.includes(SYSTEM_OF[l.state]) ? SYSTEM_OF[l.state] : null;
  const ac9 = all.filter((p) => p.system === 'ac9');
  const senior = all.filter((p) => p.system !== 'ac9' && (!system || p.system === system));
  if (l.schoolYear <= 10) return { ps: ac9.length ? ac9 : senior, outsideSubjects: false };
  const area = topicId.split('/')[0];
  const mine = SENIOR_SUBJECTS.filter((x) => x.area === area && l.seniorSubjectIds.includes(x.id));
  // Own system: their subjects' placements. Stand-in: placements of a subject at one of their levels; a placement with
  // no subject applies by area. No subject in maths: the Methods level, whatever the system.
  const levels: string[] | null = mine.length ? mine.map((x) => x.level) : area === 'mathematics' ? ['maths-methods'] : null;
  const keep = (p: Placement) =>
    system && mine.length ? !!p.subjectId && l.seniorSubjectIds.includes(p.subjectId) : !levels || !p.subjectId || levels.includes(LEVEL_OF.get(p.subjectId)!);
  const own = senior.filter(keep);
  const ps = own.length ? own : ac9;
  return { ps, outsideSubjects: !ps.length && levels != null && senior.length > 0 };
}

function relationOf(p: Placement, pos: Position): Relation {
  if (pos.shifted && p.schoolYear === 11) return 'earlier-this-year';
  if (p.schoolYear < pos.year) return 'earlier-year';
  if (p.schoolYear === pos.year) {
    if (!p.semester || p.semester === pos.semester) return 'current';
    if (p.semester < pos.semester) return 'earlier-this-year';
    return pos.term === 2 ? 'next' : 'later'; // semester 2 starts within a term only from term 2
  }
  // Next year's first semester starts within a term only from term 4.
  return p.schoolYear === pos.year + 1 && p.semester !== 2 && pos.term === 4 ? 'next' : 'later';
}

const FIT: Record<Exclude<Relation, 'earlier-year'>, number> = { current: 1, 'earlier-this-year': 0.6, next: 0.4, later: 0, unknown: 0 };

/** Fit of one relation: earlier years are prerequisite repair (0.5) while the concept is weak, else 0.1. */
export const fitOf = (r: Relation, mastery: number | null) => (r === 'earlier-year' ? (mastery != null && mastery < MASTERY.WEAK ? 0.5 : 0.1) : FIT[r]);

/** Elo prior for θ_k from the placement: +0.8 for an earlier year, −0.8 for a later year, else 0. */
export const priorOf = (r: Relation) => (r === 'earlier-year' ? 0.8 : r === 'later' ? -0.8 : 0);

/**
 * The best-fitting placement of a concept for this learner: its relation and fit (0–1), and whether it is in the
 * learner's exam scope (a placement of one of their subjects in the Year 12 course they are on). No school year: fit
 * null, so calendar fit takes no part in the score. A concept with no placement for them is outside
 * their curriculum (beyond it, or not in their system): fit 0.
 */
export function calendarFit(l: Learner, topicId: string, conceptCode: string, date: Date, mastery: number | null, placements: Record<string, Placement[]> = PLACEMENTS) {
  const pos = classPosition(l, date);
  if (!pos) return { relation: 'unknown' as Relation, fit: null, examSubjects: [] as string[] };
  const { ps, outsideSubjects } = placementsFor(l, topicId, conceptCode, pos.calendarYear, pos.year, placements);
  if (outsideSubjects) return { relation: 'later' as Relation, fit: FIT.later, examSubjects: [] as string[] };
  if (!ps.length) return { relation: 'unknown' as Relation, fit: FIT.unknown, examSubjects: [] as string[] };
  let best: { relation: Relation; fit: number } = { relation: 'later', fit: -1 };
  for (const p of ps) {
    const relation = relationOf(p, pos);
    const fit = fitOf(relation, mastery);
    if (fit > best.fit) best = { relation, fit };
  }
  const examSubjects = l.schoolYear === 12 ? ps.filter((p) => p.subjectId && p.schoolYear === 12 && l.seniorSubjectIds.includes(p.subjectId)).map((p) => p.subjectId!) : [];
  return { ...best, examSubjects };
}

/** A concept's code from its id ('mathematics/MX34.1' → 'MX34.1'): content:load writes ids as '<course>/<code>'. */
export const conceptCode = (conceptId: string) => conceptId.slice(conceptId.indexOf('/') + 1);
