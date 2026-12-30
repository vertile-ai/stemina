// Question-bank checks beyond the loader's validation (apps/server/src/content/read.ts): coverage per concept and per
// course, a complete marking scheme for every question, and every answer key recomputed where a `compute` is given.
// Run: pnpm --filter @app/content verify (report), and apps/server/test/question-bank.test.ts (in pnpm test).
import { type Figure, parseQuantity } from '@app/shared';
import type { QuestionDef, QuestionSet, TopicDef } from './define';

export const MIN_PRACTICE_PER_CONCEPT = 6;
export const MIN_ARENA_PER_COURSE = 40;

export interface BankReport {
  course: string;
  concepts: number;
  questions: number;
  arena: number;
  computed: number;
  perConcept: Record<string, { practice: number; arena: number; kinds: Record<string, number> }>;
  problems: string[];
}

const optionValue = (s: string) => parseQuantity(s.replace(/\$/g, '').replace(/\\,/g, '').replace(/\\times\s*10\^\{?(-?\d+)\}?/g, '×10^$1'))?.value ?? null;
/** Plain and scientific-notation numbers in a text ("2.1 × 10^{-3}", "6.02e23"), for worked-answer checks. */
const numbersIn = (t: string) =>
  [...t.replace(/−/g, '-').replace(/\$/g, '').replace(/\\,/g, '').replace(/\s*\\times\s*10\^\{?(-?\d+)\}?/g, 'e$1').replace(/\s*×\s*10\^\{?(-?\d+)\}?/g, 'e$1').replace(/\s*×\s*10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (_m, e: string) => 'e' + [...e].map((ch) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(ch) === 0 ? '-' : String('⁻⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(ch) - 1)).join('')).matchAll(/[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?/gi)].map((m) => Number(m[0]));
const p2 = (msgs: string[], p: (m: string) => void) => msgs.forEach(p);
/** Figure sanity: a real window, finite coordinates, a description. */
function figureProblems(f: Figure): string[] {
  const out: string[] = [];
  if (!f.alt?.trim()) out.push('figure needs alt text');
  if (!(f.x[1] > f.x[0]) || !(f.y[1] > f.y[0])) out.push('figure window is empty');
  const nums = f.items.flatMap((it) => (it.t === 'path' ? it.pts.flat() : it.t === 'arrow' ? [...it.from, ...it.to] : it.t === 'marker' ? [...it.at, ...(it.to ?? [])] : [...it.at]));
  if (nums.some((v) => !Number.isFinite(v))) out.push('figure has a non-finite coordinate');
  if (!f.items.length) out.push('figure has no items');
  return out;
}
const close = (a: number, b: number, rel: number, abs = 0) => Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel) + 1e-12;

export function verifyBank(course: { id: string; topics: TopicDef[] }, sets: QuestionSet[]): BankReport {
  const problems: string[] = [];
  const codes = course.topics.flatMap((t) => t.dimensions.flatMap((d) => d.concepts.map((s) => s.code)));
  const perConcept: BankReport['perConcept'] = {};
  let computed = 0;
  let arena = 0;
  let total = 0;
  const stems = new Map<string, string>();
  const ids = new Set<string>();
  for (const code of codes) perConcept[code] = { practice: 0, arena: 0, kinds: {} };
  for (const set of sets) {
    for (const q of set.questions) {
      total++;
      const at = `${course.id}/${set.concept}/${q.slug}`;
      const p = (m: string) => problems.push(`${at}: ${m}`);
      // A concept may have several question files (e.g. C1.3.ts and C1.3-arena.ts); the database id is course/concept/slug.
      if (ids.has(`${set.concept}/${q.slug}`)) p('slug is used twice for this concept (question ids must be unique)');
      ids.add(`${set.concept}/${q.slug}`);
      const slot = perConcept[set.concept];
      if (slot) {
        if (q.arena) slot.arena++;
        else slot.practice++;
        slot.kinds[q.kind] = (slot.kinds[q.kind] ?? 0) + 1;
      }
      if (q.arena) arena++;
      const key = q.stem.replace(/\s+/g, ' ').trim();
      if (stems.has(key)) p(`same stem as ${stems.get(key)}`);
      stems.set(key, at);
      if (!q.hints?.length) p('needs at least one hint');
      if (q.solution.trim().length < 20) p('solution is too short to teach from');
      if ((q.stem.match(/\$/g)?.length ?? 0) % 2) p('unbalanced $ in stem');
      if ((q.solution.match(/\$/g)?.length ?? 0) % 2) p('unbalanced $ in solution');
      // Label questions without steps are marked one mark per marker (apps/server/src/lib/marking.ts).
      if (q.marks > 1 && !q.steps?.length && q.kind !== 'label') p('multi-mark questions need a marking scheme');
      const marks = (q.steps ?? []).reduce((a, s) => a + s.marks, 0);
      if (q.steps?.length && marks !== q.marks) p(`steps add to ${marks}, marks ${q.marks}`);
      if (q.kind !== 'mcq' && q.steps?.some((s) => !s.look?.length)) p('every step of a numeric or worked question needs look phrases');
      const b = q.body;
      if (b.kind === 'mcq') {
        if (new Set(b.options.map((o) => o.trim())).size !== b.options.length) p('duplicate options');
        for (let i = 0; i < b.options.length; i++) if (i !== b.answer && !b.whyWrong?.[String(i)]) p(`option ${i} needs whyWrong`);
        if (q.arena && (b.options.length !== 4 || q.difficulty > 4 || q.marks !== 1)) p('Arena questions are 1-mark, 4-option MCQs of difficulty ≤ 4');
        if (q.arena && q.stem.length > 420) p('too long to read in a 20-second Arena round');
        if (q.compute) {
          computed++;
          const want = q.compute() as number;
          const got = optionValue(b.options[b.answer]);
          if (got == null) p('compute given, but the correct option has no number');
          else if (!close(got, want, 0.02)) p(`answer key: option says ${got}, computed ${want}`);
          const others = b.options.map((o, i) => (i === b.answer ? null : optionValue(o))).filter((v): v is number => v != null);
          if (others.some((v) => close(v, want, 0.001))) p('a wrong option has the computed value');
        }
      }
      if (b.kind === 'numeric') {
        if (b.tolerance == null && b.relTolerance == null) p('numeric needs a tolerance');
        if (q.compute) {
          computed++;
          const want = q.compute() as number;
          if (!close(b.answer, want, Math.max(b.relTolerance ?? 0, 0.005), b.tolerance)) p(`answer key: ${b.answer}, computed ${want}`);
        } else p('numeric questions need a compute() check');
        if (b.options) {
          const vals = b.options.map(optionValue);
          const hits = vals.filter((v) => v != null && close(v, b.answer, b.relTolerance ?? 0.01, b.tolerance)).length;
          if (hits !== 1) p(`exactly one option must match the answer (found ${hits})`);
        }
      }
      if (b.kind === 'worked' && b.modelAnswer.trim().length < 20) p('model answer too short');
      // Figures (review R10): the Arena round shows text only; sketch options need one figure each; labels need one
      // marker per answer, numbered 1…n, and distinct terms.
      const figs = [b.figure, ...(b.kind === 'mcq' ? (b.optionFigures ?? []) : [])].filter((f): f is Figure => !!f);
      if (q.arena && figs.length) p('Arena questions cannot have figures');
      for (const f of figs) p2(figureProblems(f), p);
      if (b.kind === 'mcq' && b.optionFigures && b.optionFigures.length !== b.options.length) p('optionFigures needs one figure per option');
      if (b.kind === 'label') {
        const ns = b.figure.items.flatMap((it) => (it.t === 'marker' ? [it.n] : [])).sort((x, y) => x - y);
        if (ns.join() !== b.answer.map((_, i) => i + 1).join()) p(`label figure has markers ${ns.join(',')} but ${b.answer.length} answers`);
        if (new Set(b.terms.map((t) => t.trim().toLowerCase())).size !== b.terms.length) p('duplicate label terms');
        if (b.answer.some((a) => a < 0 || a >= b.terms.length)) p('label answer out of range');
        if (new Set(b.answer).size !== b.answer.length) p('two markers have the same answer');
        if (b.terms.length < b.answer.length + 2) p('label questions need at least 2 distractor terms');
        if (q.steps?.length && q.steps.length !== b.answer.length) p('label steps must be one per marker');
        if (!q.steps?.length && q.marks !== b.answer.length) p('label questions earn one mark per marker');
      }
      if (b.kind === 'worked' && q.compute) {
        computed++;
        const vals = [q.compute()].flat();
        const inModel = numbersIn(b.modelAnswer);
        const inLooks = (q.steps ?? []).flatMap((s) => (s.look ?? []).filter((l) => /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(l.trim())).map(Number));
        for (const v of vals) {
          if (!inModel.some((n) => close(n, v, 0.005))) p(`model answer lacks the computed value ${v}`);
          if (!inLooks.some((n) => close(n, v, 0.005))) p(`no marking step looks for the computed value ${v}`);
        }
      }
    }
  }
  for (const code of codes) if ((perConcept[code]?.practice ?? 0) < MIN_PRACTICE_PER_CONCEPT) problems.push(`${course.id}/${code}: ${perConcept[code]?.practice ?? 0} practice questions, needs ${MIN_PRACTICE_PER_CONCEPT}`);
  if (arena < MIN_ARENA_PER_COURSE) problems.push(`${course.id}: ${arena} Arena questions, needs ${MIN_ARENA_PER_COURSE}`);
  return { course: course.id, concepts: codes.length, questions: total, arena, computed, perConcept, problems };
}

export type { QuestionDef };
