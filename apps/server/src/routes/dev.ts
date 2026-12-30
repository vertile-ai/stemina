// Development only (never mounted with NODE_ENV=production): every lesson and question of one course in the shapes
// the screens get, so scripts/render-audit.mjs can render all content through the real components on /dev/render.
import type { LessonView, MarkResult, QuestionView } from '@app/shared';
import { asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { type AppEnv, notFound } from '../context';
import { db } from '../db';
import { mark } from '../lib/marking';
import { letter, suggestionsFor } from '../lib/mina';
import { courses, dimensions, lessons, questions, concepts, topics } from '../schema';
import { topicPosition } from '../lib/arena';
import { questionView } from './practice';

export const dev = new Hono<AppEnv>();

export interface DevRenderQuestion {
  arena: boolean;
  view: QuestionView;
  /** The answered state: a wrong pick (or no answer) so the feedback, marking steps and worked solution all show. */
  result: MarkResult;
  pick: number | null;
  /** Label questions: the labels picked in that answered state. */
  labels: number[] | null;
  hints: string[];
  /** Every "why this option is wrong" line, shown by the feedback and by Mina for the picked option. */
  whyWrong: string[];
  tag: string;
}

dev.get('/dev/render/:courseId', async (c) => {
  const courseId = c.req.param('courseId');
  const [course] = await db.select().from(courses).where(eq(courses.id, courseId));
  if (!course) throw notFound('Course');
  const ls = await db
    .select({ l: lessons, dimension: dimensions.name, conceptName: concepts.name })
    .from(lessons)
    .innerJoin(concepts, eq(concepts.id, lessons.conceptId))
    .innerJoin(dimensions, eq(dimensions.id, concepts.dimensionId))
    .where(eq(lessons.courseId, courseId))
    .orderBy(asc(lessons.sortOrder));
  const lessonViews: LessonView[] = ls.map(({ l, dimension, conceptName }) => ({
    id: l.id,
    courseId,
    courseName: course.name,
    area: course.area,
    conceptId: l.conceptId,
    dimension,
    title: l.title,
    summary: l.summary,
    minutes: l.minutes,
    xp: l.xp,
    sections: l.sections,
    progress: { sectionIndex: 0, percent: 0, completed: false },
    nextLessonId: null,
    conceptName,
    conceptScore: null,
    studio: null,
  }));
  const qs = await db
    .select({ q: questions, conceptName: concepts.name, dim: dimensions.name, topic: topicPosition })
    .from(questions)
    .innerJoin(concepts, eq(concepts.id, questions.conceptId))
    .innerJoin(dimensions, eq(dimensions.id, concepts.dimensionId))
    .innerJoin(topics, eq(topics.id, questions.topicId))
    .where(eq(questions.courseId, courseId))
    .orderBy(asc(concepts.sortOrder), asc(questions.id));
  const out: DevRenderQuestion[] = qs.map(({ q, conceptName, dim, topic }) => {
    const view = questionView(q, { conceptName, courseName: course.name, area: course.area });
    const b = q.body;
    const wrong = b.kind === 'mcq' ? b.options.findIndex((_, i) => i !== b.answer) : null;
    // Label questions are shown answered with every label but the first wrong, so both marker states render.
    const labels = b.kind === 'label' ? b.answer.map((a, i) => (i === 0 ? a : (a + 1) % b.terms.length)) : null;
    const m = mark(
      { kind: q.kind, marks: q.marks, body: q.body, steps: q.steps },
      b.kind === 'mcq' ? { kind: 'mcq', choice: wrong ?? 0 } : b.kind === 'numeric' ? { kind: 'numeric', value: Number.NaN } : b.kind === 'label' ? { kind: 'label', choices: labels! } : { kind: 'worked', working: '' },
    );
    const whyWrong = b.kind === 'mcq' ? Object.values(b.whyWrong ?? {}) : [];
    const minaQuestion = { kind: q.kind, stem: q.stem, body: q.body, hints: q.hints, solution: q.solution, conceptName };
    return {
      arena: q.arena,
      view,
      pick: wrong,
      labels,
      hints: q.hints,
      whyWrong,
      tag: `Topic ${topic}, ${dim}`,
      result: {
        correct: false,
        marksAwarded: m.marksAwarded,
        marksTotal: m.marksTotal,
        steps: m.steps,
        feedback: m.whyWrong ?? 'Not quite. Work through the solution below.',
        notes: m.notes,
        correctAnswer: m.correctIndex != null ? `${letter(m.correctIndex)}. ${m.correctAnswer}` : m.correctAnswer,
        correctIndex: m.correctIndex,
        ...(m.correctLabels ? { correctLabels: m.correctLabels } : {}),
        solution: q.solution,
        concept: { id: q.conceptId, name: conceptName },
        xp: 0,
        vote: null,
        mina: { text: m.whyWrong ?? 'Open the worked solution and find the first line that differs from yours.', suggestions: suggestionsFor({ question: minaQuestion, answered: { correct: false, choice: m.choice } }) },
      },
    };
  });
  return c.json({ course: { id: course.id, name: course.name }, lessons: lessonViews, questions: out });
});
