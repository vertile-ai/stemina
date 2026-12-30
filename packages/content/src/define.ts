// Authoring helpers for the content under packages/content/courses/ and packs/. Each source is a folder holding:
//
//   course.ts/pack.ts    defineCourse/definePack: the concepts it authors (code and name)
//   lessons/<slug>.ts    defineLesson: one text lesson for one concept            (workstream B)
//   questions/<code>.ts  defineQuestions: the question bank for one concept       (workstream C)
//
// `pnpm content:load` (apps/server) discovers these files, validates them and upserts them into the database.
// The helpers only add types; they return their argument unchanged.
import type { LessonSection, MarkingStep, QuestionBody, QuestionKind } from '@app/shared';

export interface ConceptDef {
  code: string; // 'C2.2b', unique across all content
  name: string;
}
export interface DimensionDef {
  slug: string; // 'equilibrium', unique in the course
  name: string;
  concepts: ConceptDef[];
}
export interface TopicDef {
  number: number;
  name: string;
  dimensions: DimensionDef[];
}
/** An authored source folder (packages/content/courses/<id>/course.ts): concepts grouped as they were first written. Play
 *  does not show these groupings: it files every concept under the public catalogue (topics.ts). */
export interface CourseDef {
  id: string; // folder name: 'sace-chemistry'
  topics: TopicDef[];
}

export interface LessonDef {
  slug: string; // unique in its subject area; lesson id = `<area>/<slug>`
  concept: string; // concept code
  title: string;
  summary: string;
  minutes: number;
  xp?: number;
  order?: number;
  sections: LessonSection[];
}

export interface QuestionDef {
  slug: string; // unique in the concept; question id = `<area>/<concept code>/<slug>`
  kind: QuestionKind;
  difficulty: 1 | 2 | 3 | 4 | 5;
  marks: number;
  stem: string;
  body: QuestionBody;
  steps?: MarkingStep[];
  hints?: string[];
  solution: string;
  /** Short, single-answer MCQ that fits a 20-second Arena round. */
  arena?: boolean;
  source?: string;
  /**
   * Independent recomputation of the answer, used only by the question-bank check (src/verify.ts), never loaded:
   * numeric questions return body.answer; MCQs return the value of the correct option; worked (multi-part)
   * questions may return one value per calculated part, and each must appear in the model answer and as a number
   * look phrase of a marking step.
   */
  compute?: () => number | number[];
}

export interface QuestionSet {
  concept: string;
  questions: QuestionDef[];
}

/**
 * A supplementary concept pack (packages/content/packs/<id>/pack.ts, with lessons/ and questions/ as in a course
 * folder): more concepts, filed in topics.ts like any other.
 */
export interface PackDef {
  id: string; // folder name: 'chem-acids-bases'
  topics: TopicDef[];
  /**
   * An exam pack (review R10): no topics of its own. Its questions join the banks of the concepts they name, and `tips`
   * adds that exam's advice to those concepts' lessons.
   */
  attach?: {
    /** Heading of the added tips inside a lesson's "Exam tips" section: 'In VCE exams'. */
    label: string;
    /** Markdown bullet lines per concept code, from that exam board's reports. */
    tips?: Record<string, string[]>;
  };
}

/**
 * The public catalogue (topics.ts): every lesson filed by what it teaches, not by the course it was written for.
 * A subject area holds topics; a topic lists concept codes in teaching order, from any authored course or pack.
 */
export interface PublicTopic {
  slug: string; // unique in the area; public URL part: 'complex-numbers'
  name: string;
  /** Heading the area's index puts over a run of consecutive topics: 'Calculus'. Not part of the URL. */
  group?: string;
  concepts: string[]; // concept codes, unique across the whole catalogue: 'M1.2', 'MX9.1'
}
export interface PublicArea {
  slug: string; // 'mathematics'
  name: string;
  /** The field the area belongs to when it is not one itself: 'Science' for physics, chemistry and biology. */
  field?: string;
  topics: PublicTopic[];
}

/**
 * One curriculum's teaching order of the catalogue (orders.ts): the landing site's Topics pages list each area's topics
 * in the visitor's curriculum order. Display only: not loaded into the database, not used by Play.
 */
export interface CurriculumOrder {
  id: string; // 'nsw' | 'vic' | 'qld' | 'sa' | 'wa' | 'tas' | 'act' | 'ib'
  name: string; // shown in the picker: 'NSW · HSC'
  /** The official documents this order was read from; update when a syllabus is replaced. */
  sources: { subject: string; document: string; version: string; url: string }[];
  /** Per area slug: ordered stages, together listing every topic slug of the area exactly once. */
  areas: Record<string, { label: string; topics: string[] }[]>;
}

export const defineTopics = (a: PublicArea[]) => a;
export const defineOrders = (o: CurriculumOrder[]) => o;
export const defineCourse = (c: CourseDef) => c;
export const definePack = (p: PackDef) => p;
export const defineLesson = (l: LessonDef) => l;
export const defineQuestions = (concept: string, questions: QuestionDef[]): QuestionSet => ({ concept, questions });
