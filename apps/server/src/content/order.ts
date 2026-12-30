// Options are shuffled at load (arrange.ts), so MCQ and lesson-check text must not depend on option order: no
// "option B", "options A and C", "(c) ", "all of the above", "the first option". `pnpm content:check` warns on any match.
import type { LessonDef, QuestionSet } from '@app/content';

/** Patterns that only make sense in a fixed option order. Each is tested on one piece of text. */
const RULES: [RegExp, string][] = [
  [/\b(?:[Oo]ptions?|[Cc]hoices?|[Aa]nswers?|[Aa]lternatives?|[Rr]esponses?)\s+\(?[A-D]\)?(?:\s*(?:,|and|or)\s*\(?[A-D]\)?)*(?![\w'’(])/, 'names an option by letter'],
  [/(?:^|\s)\([A-Da-d]\)\s/, 'labels text with an option letter'],
  [/^\s*\(?[A-D][.)]\s/, 'starts with an option letter'],
  [/\b(?:all|none|both|neither|any)\s+of\s+(?:the\s+)?(?:above|below|the\s+(?:other|previous|preceding|following)\s+(?:options?|choices?|answers?))\b/i, 'refers to the other options by position'],
  [/\b(?:first|second|third|fourth|last|previous|preceding|following|next|other|former|latter|above|below)\s+(?:option|choice|alternative)s?\b/i, 'refers to an option by position'],
];

const hit = (text: string) => RULES.find(([re]) => re.test(text))?.[1];

/** One warning per order-dependent piece of MCQ or lesson-check text, with where it is. */
export function orderWarnings(where: string, lessons: LessonDef[], questionSets: QuestionSet[]): string[] {
  const out: string[] = [];
  const scan = (at: string, texts: (string | undefined)[]) => {
    for (const t of texts) {
      const why = t && hit(t);
      if (why) out.push(`${at}: ${why}: “${t!.length > 90 ? `${t!.slice(0, 90)}…` : t}”`);
    }
  };
  for (const set of questionSets)
    for (const q of set.questions) {
      const b = q.body;
      if (b.kind !== 'mcq' && !(b.kind === 'numeric' && b.options)) continue;
      const opts = b.kind === 'mcq' ? b.options : (b.options ?? []);
      const why = b.kind === 'mcq' ? Object.values(b.whyWrong ?? {}) : [];
      scan(`${where} ${set.concept}/${q.slug}`, [q.stem, ...opts, ...why, ...(q.hints ?? []), q.solution, ...(q.steps ?? []).map((s) => s.text)]);
    }
  for (const l of lessons)
    for (const [i, s] of l.sections.entries()) if (s.kind === 'check') scan(`${where} lesson ${l.slug} §${i + 1}`, [s.question, ...s.options, s.explain]);
  return out;
}
