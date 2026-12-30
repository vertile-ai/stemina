// Compact builders for question banks (courses/*/questions/*.ts). They produce plain QuestionDefs, so the loader and
// the checks see exactly what defineQuestions would. Steps are [text, marks, look phrases or values].
import type { Figure } from '@app/shared';
import type { QuestionDef } from './define';

export type Step = [text: string, marks: number, look?: string[]];
type Difficulty = QuestionDef['difficulty'];

interface Common {
  slug: string;
  d: Difficulty;
  stem: string;
  hints: string[];
  solution: string;
  source?: string;
  /** A figure under the stem (packages/content/src/fig.ts). */
  fig?: Figure;
}

const withFig = (fig?: Figure) => (fig ? { figure: fig } : {});

const steps = (s?: Step[]) => s?.map(([text, marks, look]) => ({ text, marks, ...(look?.length ? { look } : {}) }));

/** Multiple choice. `why` explains each wrong option by index. `arena` marks a 20-second Arena round. */
export function mcq(c: Common & { options: string[]; answer: number; why: Record<number, string>; arena?: boolean; marks?: number; steps?: Step[]; compute?: () => number }): QuestionDef {
  return {
    slug: c.slug,
    kind: 'mcq',
    difficulty: c.d,
    marks: c.marks ?? 1,
    stem: c.stem,
    body: { kind: 'mcq', options: c.options, answer: c.answer, whyWrong: Object.fromEntries(Object.entries(c.why).map(([k, v]) => [String(k), v])), ...withFig(c.fig) },
    steps: steps(c.steps),
    hints: c.hints,
    solution: c.solution,
    arena: c.arena,
    source: c.source ?? 'Stemina original',
    compute: c.compute,
  };
}

/** Numeric answer. Default tolerance is 1 % relative unless `rel` or `tol` is given. `sig` asks for significant figures. */
export function num(c: Common & { answer: number; unit?: string; rel?: number; tol?: number; sig?: number; options?: string[]; marks: number; steps: Step[]; compute?: () => number }): QuestionDef {
  return {
    slug: c.slug,
    kind: 'numeric',
    difficulty: c.d,
    marks: c.marks,
    stem: c.stem,
    body: {
      kind: 'numeric',
      answer: c.answer,
      ...(c.tol != null ? { tolerance: c.tol } : {}),
      ...(c.rel != null || c.tol == null ? { relTolerance: c.rel ?? 0.01 } : {}),
      ...(c.unit ? { unit: c.unit } : {}),
      ...(c.sig ? { sigFigs: c.sig } : {}),
      ...(c.options ? { options: c.options } : {}),
      ...withFig(c.fig),
    },
    steps: steps(c.steps),
    hints: c.hints,
    solution: c.solution,
    source: c.source ?? 'Stemina original',
    compute: c.compute,
  };
}

/**
 * Extended response marked by its steps' look phrases. Multi-part exam-style questions are worked questions whose
 * stem has parts (a), (b) …; `compute` returns the value of each calculated part, checked against the model answer.
 */
export function worked(c: Common & { model: string; marks: number; steps: Step[]; compute?: () => number[] }): QuestionDef {
  return {
    slug: c.slug,
    kind: 'worked',
    difficulty: c.d,
    marks: c.marks,
    stem: c.stem,
    body: { kind: 'worked', modelAnswer: c.model, ...withFig(c.fig) },
    steps: steps(c.steps),
    hints: c.hints,
    solution: c.solution,
    source: c.source ?? 'Stemina original',
    compute: c.compute,
  };
}

/**
 * "Select the correct sketch" (review R10): an MCQ whose options are figures. `options[i]` is figure i's description:
 * screen readers read it, and it shows under the figure after marking, so describe the figure, not why it is right.
 * Write the correct sketch first (answer 0); options are shuffled at load.
 */
export function sketch(c: Common & { options: { fig: Figure; why?: string }[]; marks?: number; steps?: Step[] }): QuestionDef {
  const [right, ...wrong] = c.options;
  if (!right || wrong.some((o) => !o.why)) throw new Error(`${c.slug}: every sketch option after the first needs why`);
  return {
    slug: c.slug,
    kind: 'mcq',
    difficulty: c.d,
    marks: c.marks ?? 1,
    stem: c.stem,
    body: {
      kind: 'mcq',
      options: c.options.map((o) => o.fig.alt),
      answer: 0,
      whyWrong: Object.fromEntries(wrong.map((o, i) => [String(i + 1), o.why!])),
      optionFigures: c.options.map((o) => o.fig),
      ...withFig(c.fig),
    },
    steps: steps(c.steps),
    hints: c.hints,
    solution: c.solution,
    source: c.source ?? 'Stemina original',
  };
}

/**
 * Label the diagram (review R10): `fig` has markers 1…n; `labels[i]` is the right term for marker i + 1 and
 * `distractors` are plausible wrong terms. One mark per marker unless `steps` (one per marker) say otherwise.
 */
export function label(c: Common & { fig: Figure; labels: string[]; distractors: string[]; steps?: Step[] }): QuestionDef {
  const terms = [...c.labels, ...c.distractors];
  const marks = c.steps ? c.steps.reduce((a, s) => a + s[1], 0) : c.labels.length;
  return {
    slug: c.slug,
    kind: 'label',
    difficulty: c.d,
    marks,
    stem: c.stem,
    body: { kind: 'label', figure: c.fig, terms, answer: c.labels.map((_, i) => i) },
    steps: steps(c.steps),
    hints: c.hints,
    solution: c.solution,
    source: c.source ?? 'Stemina original',
  };
}

/** Standard normal CDF for compute() checks (Abramowitz & Stegun 7.1.26, error < 1.5e-7). */
export function phi(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}
