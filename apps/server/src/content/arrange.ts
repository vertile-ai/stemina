// Option order for multiple-choice content. Authors write the correct option first (about nine in ten MCQs have
// answer 0), and nothing downstream reorders options, so a learner who always picks A would score ~90 %. The loader
// stores every MCQ and in-lesson check with its options in a fixed pseudo-random order seeded by a stable key (the
// concept code and slug, so a question keeps one order in every mapped course), remapping the answer and whyWrong.
import type { LessonSection, QuestionBody } from '@app/shared';

/** FNV-1a 32-bit hash. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/** A permutation of 0..n−1 (perm[newIndex] = oldIndex) from a seeded mulberry32 Fisher–Yates shuffle. */
export function permutation(n: number, key: string): number[] {
  let a = hash(key);
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const p = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

export function arrangeBody(body: QuestionBody, key: string): QuestionBody {
  // Numeric questions with phone options are marked by value (marking.ts), so only the order changes.
  if (body.kind === 'numeric' && body.options) return { ...body, options: permutation(body.options.length, key).map((i) => body.options![i]) };
  // Label questions: the term list is shuffled (authors list the right terms first, in marker order).
  if (body.kind === 'label') {
    const p = permutation(body.terms.length, key);
    return { ...body, terms: p.map((i) => body.terms[i]), answer: body.answer.map((a) => p.indexOf(a)) };
  }
  if (body.kind !== 'mcq') return body;
  const p = permutation(body.options.length, key);
  const at = (old: number) => p.indexOf(old);
  const whyWrong = Object.fromEntries(Object.entries(body.whyWrong ?? {}).map(([k, v]) => [String(at(Number(k))), v]));
  return { ...body, options: p.map((i) => body.options[i]), answer: at(body.answer), whyWrong, ...(body.optionFigures ? { optionFigures: p.map((i) => body.optionFigures![i]) } : {}) };
}

export function arrangeSection(s: LessonSection, key: string): LessonSection {
  if (s.kind !== 'check') return s;
  const p = permutation(s.options.length, key);
  return { ...s, options: p.map((i) => s.options[i]), answer: p.indexOf(s.answer) };
}
