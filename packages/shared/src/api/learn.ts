// Workstream B: mastery map (Learn tab) and lessons.
import type { SubjectArea } from '../areas';
import type { LessonSection } from '../content';

/** GET /api/courses/:courseId/map */
export interface MasteryMap {
  course: {
    id: string;
    name: string;
    shortName: string;
    area: SubjectArea;
  };
  score: number | null;
  conceptsStarted: number;
  conceptsTotal: number;
  overallScore: number | null;
  subjects: { courseId: string; score: number | null }[];
  topics: {
    id: string;
    name: string;
    score: number | null;
    concepts: { id: string; code: string; name: string; score: number | null; lessonIds: string[] }[];
  }[];
  /** The top 3 recommended concepts of this course, best first, each with its one-line reason ("Due for review"). */
  recommended: { conceptId: string; reason: string }[];
}

/** GET /api/concepts/:conceptId */
export interface ConceptDetail {
  id: string;
  code: string;
  name: string;
  dimension: string;
  courseId: string;
  area: SubjectArea;
  score: number | null;
  history: number[];
  summary: string;
  evidence: { date: string; source: string; delta: number }[];
  lessonId: string | null;
  /** What the concept covers: the summary and reading time of its first lesson; null while it has no lesson. */
  about: string | null;
  minutes: number | null;
}

/** GET /api/lessons/:lessonId */
export interface LessonView {
  id: string;
  courseId: string;
  courseName: string;
  area: SubjectArea;
  conceptId: string;
  dimension: string;
  title: string;
  summary: string;
  minutes: number;
  xp: number;
  sections: LessonSection[];
  progress: { sectionIndex: number; percent: number; completed: boolean };
  /** Neighbours in the course order, for "next lesson". */
  nextLessonId: string | null;
  conceptName: string;
  /** The learner's mastery of the lesson's concept, or null before any evidence. */
  conceptScore: number | null;
  /** Interactive studio shown in the lesson's 3D view: the Haber equilibrium simulation, or none. */
  studio: 'haber' | null;
}

/** POST /api/lessons/:lessonId/check: answer an in-lesson check. The first answer per check counts toward mastery. */
export interface LessonCheckInput {
  sectionIndex: number;
  choice: number;
}
export interface LessonCheckResult {
  correct: boolean;
  answer: number;
  explain: string;
  /** Mastery change from this answer; null when the check was already answered before. */
  mastery: { before: number | null; after: number } | null;
}

/** POST /api/lessons/:lessonId/complete */
export interface LessonCompleteResult {
  xp: number;
  alreadyDone: boolean;
  totalXp: number;
  streakDays: number;
}

/** PUT /api/lessons/:lessonId/progress */
export interface LessonProgressInput {
  sectionIndex: number;
  percent: number;
  minutes?: number;
}
