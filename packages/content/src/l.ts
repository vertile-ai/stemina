// Compact builders for lesson sections (courses/*/lessons and packs/*/lessons). They return plain LessonSections, so
// the loader and the checks see exactly what a literal section would.
import type { Figure, LessonSection } from '@app/shared';

/** A text section; `figure` (src/fig.ts) is drawn under the text. */
export const text = (title: string, body: string, figure?: Figure): LessonSection => ({ kind: 'text', title, body, ...(figure ? { figure } : {}) });

/** A worked example. Steps are [what to do, why]. */
export const example = (title: string, problem: string, steps: [text: string, why: string][], answer: string): LessonSection => ({
  kind: 'example',
  title,
  problem,
  steps: steps.map(([text, why]) => ({ text, why })),
  answer,
});

export const check = (title: string, question: string, options: string[], answer: number, explain: string): LessonSection => ({ kind: 'check', title, question, options, answer, explain });

export const summary = (points: string[], mistakes?: string[]): LessonSection => ({ kind: 'summary', title: 'Key ideas', points, ...(mistakes?.length ? { mistakes } : {}) });
