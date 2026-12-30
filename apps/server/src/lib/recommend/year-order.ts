// Year-first ordering for the lists a learner browses (Learn map, practice launcher, Arena topic scopes): concepts
// taught in their school year first, then earlier years (nearest first), then later years, then concepts with no
// placement. Uses the same placements as the Dashboard's next step (calendar-fit.ts). It only reorders: every concept
// and topic stays listed, so a learner can still browse other years. With no school year nothing moves.
// Relative, as in calendar-fit.ts, so esbuild bundles it.
import { type Placement, PLACEMENTS } from '../../../../../packages/content/curriculum';
import { type Learner, classPosition, conceptCode, placementsFor } from './calendar-fit';

/** No placement applies to the concept for this learner: after every placed concept. */
export const UNPLACED = 50;
/** The concept is only in senior subjects or levels the learner does not take: last. */
export const OUTSIDE = 100;

/**
 * How far a concept sits from the learner's school year: 0 in their year, n for n years earlier, n + 0.5 for n years
 * later (revision of an earlier year comes before a later year at the same distance). 0 for everything without a
 * school year, so ordering is unchanged.
 */
export function yearDistance(l: Learner, topicId: string, conceptId: string, date = new Date(), placements: Record<string, Placement[]> = PLACEMENTS): number {
  const pos = classPosition(l, date);
  if (!pos) return 0;
  const { ps, outsideSubjects } = placementsFor(l, topicId, conceptCode(conceptId), pos.calendarYear, pos.year, placements);
  if (outsideSubjects) return OUTSIDE;
  if (!ps.length) return UNPLACED;
  return Math.min(...ps.map((p) => (p.schoolYear <= pos.year ? pos.year - p.schoolYear : p.schoolYear - pos.year + 0.5)));
}

/** A stable sort by key (equal keys keep their teaching order); returns a new array. */
export const byYear = <T>(items: readonly T[], key: (t: T) => number): T[] =>
  items.map((t, i) => ({ t, i, k: key(t) })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.t);

/** The nearest concept of a group (a topic, or the topics of an Arena scope); UNPLACED for an empty group. */
export const nearest = (ds: number[]) => (ds.length ? Math.min(...ds) : UNPLACED);
