// Play's courses: one per subject area of the public catalogue (packages/content/topics.ts), with the area's slug as
// the course id. Every learner studies all four; there are no curricula or per-subject choices.

export type SubjectArea = 'maths' | 'physics' | 'chemistry' | 'biology';

export interface AreaCourse {
  id: string; // 'mathematics': the area slug in topics.ts
  area: SubjectArea;
  shortName: string; // 'Maths', used in tabs
}

/** The four courses, in catalogue order. content:check fails unless topics.ts has exactly these areas. */
export const AREA_COURSES: AreaCourse[] = [
  { id: 'mathematics', area: 'maths', shortName: 'Maths' },
  { id: 'physics', area: 'physics', shortName: 'Physics' },
  { id: 'chemistry', area: 'chemistry', shortName: 'Chemistry' },
  { id: 'biology', area: 'biology', shortName: 'Biology' },
];

/** Every learner's course ids (profiles.course_ids). */
export const AREA_COURSE_IDS = AREA_COURSES.map((c) => c.id);

/** Material Symbols icon per subject area, as the boards use them. */
export const AREA_ICON: Record<SubjectArea, string> = { maths: 'function', physics: 'orbit', chemistry: 'science', biology: 'genetics' };
