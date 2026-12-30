// The public library's content, filed by topic (packages/content/topics.ts): every lesson of every authored course and
// pack, read straight from source. A concept's lesson and questions live in the folder (course or pack) that defines it.
// Each lesson file and each question file is its own lazy chunk; question files come through vite.config.ts
// practiceQuestions(), which drops Arena questions. Lesson heads (title, slug, minutes, summary) are bundled eagerly
// through lessonHeads(), so lesson lists need no lesson body.
import type { CourseDef, LessonDef, PackDef, PublicArea, PublicTopic, QuestionDef, QuestionSet } from '@app/content';
import CATALOGUE from '../../../../packages/content/topics';

// Exam packs (`*-exam-*`, `attach`) define no concepts and are left out, with their questions and exam tips.
const DEFS = import.meta.glob<CourseDef | PackDef>(
  ['../../../../packages/content/courses/*/course.ts', '../../../../packages/content/packs/*/pack.ts', '!../../../../packages/content/packs/*-exam-*/pack.ts'],
  { eager: true, import: 'default' },
);
const LESSON_FILES = import.meta.glob<LessonDef>(['../../../../packages/content/courses/*/lessons/*.ts', '../../../../packages/content/packs/*/lessons/*.ts'], { import: 'default' });
/** What a lesson list shows, without the lesson body (vite.config.ts lessonHeads()). */
export type LessonHead = Pick<LessonDef, 'slug' | 'concept' | 'title' | 'minutes' | 'summary'>;
const LESSON_HEADS = import.meta.glob<LessonHead>(['../../../../packages/content/courses/*/lessons/*.ts', '../../../../packages/content/packs/*/lessons/*.ts'], {
  eager: true,
  import: 'default',
  query: '?head',
});
const QUESTION_FILES = import.meta.glob<QuestionSet>(
  ['../../../../packages/content/courses/*/questions/*.ts', '../../../../packages/content/packs/*/questions/*.ts', '!../../../../packages/content/packs/*-exam-*/questions/*.ts'],
  { import: 'default', query: '?practice' },
);

/** Concept code → its owner folder ("…/packs/maths-complex/"). */
const CONCEPTS = new Map<string, { owner: string }>();
for (const [key, def] of Object.entries(DEFS)) {
  const owner = key.slice(0, key.lastIndexOf('/') + 1);
  for (const t of def.topics) for (const d of t.dimensions) for (const s of d.concepts) CONCEPTS.set(s.code, { owner });
}

export const AREAS: PublicArea[] = CATALOGUE;
export const findArea = (slug: string) => AREAS.find((a) => a.slug === slug);
export const findTopic = (area: PublicArea, slug: string) => area.topics.find((t) => t.slug === slug);
const HEADS = new Map(Object.values(LESSON_HEADS).map((h) => [h.concept, h]));
/** The lesson of a concept (every catalogue concept has one): slug, title, minutes and summary. */
export const lessonHead = (code: string) => HEADS.get(code)!;

export const topicPath = (area: PublicArea, topic: PublicTopic) => `/tools/topics/${area.slug}/${topic.slug}`;
export const lessonPath = (area: PublicArea, topic: PublicTopic, slug: string) => `${topicPath(area, topic)}/${slug}`;

/** The topic's lessons in catalogue order, loaded from the folders that own its concepts. */
export async function loadTopicLessons(topic: PublicTopic): Promise<LessonDef[]> {
  const owners = new Set(topic.concepts.map((code) => CONCEPTS.get(code)!.owner));
  const keys = Object.keys(LESSON_FILES).filter((k) => owners.has(k.slice(0, k.lastIndexOf('/lessons/') + 1)));
  const lessons = (await Promise.all(keys.map((k) => LESSON_FILES[k]()))).filter((l) => topic.concepts.includes(l.concept));
  return lessons.sort((a, b) => topic.concepts.indexOf(a.concept) - topic.concepts.indexOf(b.concept));
}

/** Practice questions for a concept (never Arena ones), easiest first. */
export async function loadPractice(concept: string): Promise<QuestionDef[]> {
  const dir = `${CONCEPTS.get(concept)!.owner}questions/`;
  const keys = Object.keys(QUESTION_FILES).filter((k) => {
    if (!k.startsWith(dir)) return false;
    const file = k.slice(dir.length).replace(/\.ts$/, '');
    return file === concept || file.startsWith(`${concept}-`);
  });
  const sets = await Promise.all(keys.sort().map((k) => QUESTION_FILES[k]()));
  return sets
    .filter((s) => s.concept === concept)
    .flatMap((s) => s.questions)
    .filter((q) => !q.arena)
    .sort((a, b) => a.difficulty - b.difficulty);
}
