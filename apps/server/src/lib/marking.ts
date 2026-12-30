// Deterministic marking of practice answers. Owner: workstream C. No database, no I/O, so it is unit-tested directly
// (apps/server/test/marking.test.ts).
//
//   mcq      by option index; with a multi-mark scheme a wrong choice can still earn method marks from the working
//   numeric  |given − answer| within tolerance (default 1 % relative), then unit and significant-figure checks
//   worked   each MarkingStep is awarded when one of its `look` phrases or values appears in the working
//   label    one mark per numbered marker labelled with the right term (or the steps' marks, one step per marker)
//
// An optional LLM pass (refineWorked) can raise worked-answer step marks when an AI key is set (lib/ai.ts); it never lowers them.
import { type AttemptResponse, type MarkingStep, type QuestionBody, type QuestionKind, type StepResult, asciiMath, parseQuantity } from '@app/shared';
import { aiConfigured, chatJson } from './ai';

export interface MarkableQuestion {
  kind: QuestionKind;
  marks: number;
  body: QuestionBody;
  steps: MarkingStep[];
}

export interface Marking {
  correct: boolean;
  marksAwarded: number;
  marksTotal: number;
  steps: StepResult[];
  /** Why it went wrong, when marking can tell (the wrong option's whyWrong, a power-of-ten slip …). */
  whyWrong: string | null;
  /** Deductions that did not make the answer wrong: unit, significant figures. */
  notes: string[];
  correctAnswer: string;
  correctIndex: number | null;
  /** The option the learner picked, for repeated-mistake diagnosis. */
  choice: number | null;
  /** Label questions: the right term index for each marker. */
  correctLabels?: number[];
}

/* ---------- working text ---------- */

/**
 * Lower-case ASCII with maths symbols normalised and all whitespace removed, for phrase matching. Subscript digits,
 * superscript marks and arrows are flattened too, so "H₂O", "NH₃⁺" and "→" in a phone keyboard's working match the
 * scheme's "H2O", "NH3+" and "->".
 */
export const squash = (s: string) =>
  asciiMath(s)
    .replace(/[\u2080-\u2089]/g, (c) => String(c.charCodeAt(0) - 0x2080))
    .replace(/[→⟶]/g, '->')
    .replace(/[⇌⇋]/g, '<=>')
    .replace(/\^/g, '')
    .toLowerCase()
    .replace(/\\ce\{([^}]*)\}/g, '$1')
    .replace(/\\(?:times|cdot)/g, '*')
    .replace(/\\(?:left|right|,|;|!|quad)/g, '')
    .replace(/[{}$]/g, '')
    .replace(/\s+/g, '');

const NUMBER = /[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:\s*(?:e|E)\s*[-+]?\d+|\s*[*xX]\s*10\s*\^\s*\(?\s*[-+]?\d+\s*\)?)?/g;

/** Every number written in the working, scientific notation included ("2.1 × 10^-3", "6.02e23"). */
export function numbersIn(text: string): number[] {
  const out: number[] = [];
  for (const m of asciiMath(text).matchAll(NUMBER)) {
    const q = parseQuantity(m[0]);
    if (q) out.push(q.value);
  }
  return out;
}

const isNumberLook = (look: string) => /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(look.trim());

/** A number look matches a number in the working within 0.5 % (or exactly for zero), so 0.20 matches 0.2. */
const numberMatches = (look: number, nums: number[]) => nums.some((n) => (look === 0 ? Math.abs(n) < 1e-12 : Math.abs(n - look) <= Math.abs(look) * 0.005));

/** Is the step shown in the working? Phrases match as normalised substrings, values as numbers. */
export function stepShown(step: MarkingStep, working: string): boolean {
  if (!working.trim() || !step.look?.length) return false;
  const w = squash(working);
  const nums = numbersIn(working);
  return step.look.some((l) => (isNumberLook(l) ? numberMatches(Number(l), nums) : w.includes(squash(l))));
}

/* ---------- units ---------- */

type Dim = Record<string, number>;
const ALIAS: Record<string, Dim> = {
  m: { m: 1 }, cm: { cm: 1 }, mm: { mm: 1 }, km: { km: 1 }, nm: { nm: 1 }, um: { um: 1 },
  s: { s: 1 }, ms: { ms: 1 }, min: { min: 1 }, h: { h: 1 },
  g: { g: 1 }, kg: { kg: 1 }, mg: { mg: 1 }, ug: { ug: 1 }, t: { t: 1 },
  mol: { mol: 1 }, mmol: { mmol: 1 }, l: { L: 1 }, ml: { mL: 1 }, dm: { dm: 1 },
  M: { mol: 1, L: -1 }, mM: { mmol: 1, L: -1 },
  n: { N: 1 }, j: { J: 1 }, kj: { kJ: 1 }, mj: { MJ: 1 }, w: { W: 1 }, kw: { kW: 1 }, v: { V: 1 }, kv: { kV: 1 }, a: { A: 1 }, ma: { mA: 1 },
  c: { C: 1 }, uc: { uC: 1 }, nc: { nC: 1 }, ev: { eV: 1 }, kev: { keV: 1 }, mev: { MeV: 1 }, hz: { Hz: 1 }, khz: { kHz: 1 }, mhz: { MHz: 1 },
  pa: { Pa: 1 }, kpa: { kPa: 1 }, atm: { atm: 1 }, k: { K: 1 }, '°c': { degC: 1 }, degc: { degC: 1 }, 'ºc': { degC: 1 },
  ohm: { ohm: 1 }, 'ω': { ohm: 1 }, wb: { Wb: 1 }, '%': { pct: 1 }, rad: { rad: 1 }, ppm: { ppm: 1 }, ppb: { ppb: 1 }, u: { u: 1 }, da: { Da: 1 },
};
// Case matters for M (molar) vs m (metre) and for SI prefixes (mA vs MA); other units are matched case-insensitively.
const lookupUnit = (sym: string): Dim | null => ALIAS[sym] ?? (sym === 'T' ? { T: 1 } : sym === 'MJ' ? { MJ: 1 } : sym === 'MeV' ? { MeV: 1 } : sym === 'MHz' ? { MHz: 1 } : ALIAS[sym.toLowerCase()] ?? null);

/** Parse a unit like "mol L^-1", "M^-2", "m s^-2", "kJ/mol", "J mol⁻¹ K⁻¹" into base-symbol exponents. */
export function parseUnit(unit: string): Dim | null {
  const s = asciiMath(unit).replace(/\s*\^\s*/g, '^').replace(/\s*\/\s*/g, ' / ').replace(/[*]/g, ' ').trim();
  if (!s) return {};
  const out: Dim = {};
  let sign = 1;
  for (const tok of s.split(/\s+/)) {
    if (tok === '/') {
      sign = -1;
      continue;
    }
    const m = tok.match(/^([A-Za-z°ºΩω%]+)(?:\^\(?([-+]?\d+)\)?|([-+]?\d+))?$/);
    if (!m) return null;
    const exp = Number(m[2] ?? m[3] ?? 1) * sign;
    let d = lookupUnit(m[1]);
    // dm^3 is a litre; cm^3 is a millilitre.
    if (!d && m[1].length > 1) return null;
    if (!d) return null;
    if (m[1] === 'dm' && Math.abs(exp) === 3) d = { L: 1 };
    if (m[1] === 'cm' && Math.abs(exp) === 3) d = { mL: 1 };
    const scale = (m[1] === 'dm' || m[1] === 'cm') && Math.abs(exp) === 3 ? Math.sign(exp) : exp;
    for (const [k, v] of Object.entries(d)) out[k] = (out[k] ?? 0) + v * scale;
  }
  for (const k of Object.keys(out)) if (out[k] === 0) delete out[k];
  return out;
}

/** Same unit? Unknown units fall back to a normalised string comparison. */
export function sameUnit(a: string, b: string): boolean {
  const pa = parseUnit(a);
  const pb = parseUnit(b);
  if (pa && pb) {
    const keys = new Set([...Object.keys(pa), ...Object.keys(pb)]);
    return [...keys].every((k) => (pa[k] ?? 0) === (pb[k] ?? 0));
  }
  return squash(a) === squash(b);
}

/* ---------- marking ---------- */

const optionValue = (text: string) => parseQuantity(text.replace(/\$/g, ''))?.value ?? null;

function withinTolerance(given: number, body: Extract<QuestionBody, { kind: 'numeric' }>) {
  const diff = Math.abs(given - body.answer);
  if (body.tolerance != null && diff <= body.tolerance + 1e-12) return true;
  const rel = body.relTolerance ?? (body.tolerance == null ? 0.01 : 0);
  return diff <= Math.abs(body.answer) * rel + 1e-12;
}

/**
 * The numeric answer as the correct-answer line shows it. Keys are often stored at full float precision (5/12, 20π),
 * so round to the precision the question asks for: its significant figures, else the decimals its absolute tolerance
 * implies, else 4 significant figures.
 */
export function displayNumber(body: Extract<QuestionBody, { kind: 'numeric' }>): string {
  const x = body.answer;
  if (!Number.isFinite(x) || x === 0) return String(x);
  const ax = Math.abs(x);
  if (ax >= 1e6 || ax < 1e-3) {
    // Scientific notation as written in the solutions: 9.0 × 10¹³, 4.16 × 10⁻⁹.
    const e = Math.floor(Math.log10(ax));
    let m = Number((x / 10 ** e).toPrecision(body.sigFigs ?? 3));
    let k = e;
    if (Math.abs(m) >= 10) { m /= 10; k += 1; }
    const sup = String(k).replace(/[-0-9]/g, (c) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]);
    return `${Number(m.toPrecision(12))} × 10${sup}`;
  }
  let v: number;
  if (body.sigFigs) v = Number(x.toPrecision(body.sigFigs));
  else if (body.tolerance != null && body.tolerance > 0) v = Number(x.toFixed(Math.min(10, Math.max(0, Math.ceil(-Math.log10(body.tolerance) - 1e-9)))));
  else v = Number(x.toPrecision(Math.max(4, Math.floor(Math.log10(Math.abs(x))) + 1)));
  return String(Number(v.toPrecision(12)));
}

/** What kind of slip turns the right answer into this one? */
export function numericSlip(given: number, answer: number): string | null {
  if (answer === 0 || given === 0) return null;
  const r = given / answer;
  if (Math.abs(r + 1) < 0.02) return 'Right size, wrong sign. Check the direction or which quantity is subtracted from which.';
  const k = Math.round(Math.log10(Math.abs(r)));
  if (k !== 0 && Math.abs(Math.abs(r) / 10 ** k - 1) < 0.02) return `Your answer is ${Math.abs(k) === 1 ? 'ten' : `10^${Math.abs(k)}`} times too ${k > 0 ? 'big' : 'small'}. Check unit conversions and powers of ten.`;
  if (Math.abs(given * answer - 1) < 0.02 * Math.max(1, Math.abs(answer * answer))) return 'That is the reciprocal of the answer. Your expression is upside down.';
  if (Math.abs(Math.abs(r) - 2) < 0.03 || Math.abs(Math.abs(r) - 0.5) < 0.015) return `Off by a factor of 2. Check a coefficient, a mole ratio or a "½".`;
  if (Math.abs(answer) !== 1 && Math.abs(Math.sqrt(Math.abs(given)) / Math.abs(answer) - 1) < 0.02) return 'That is the answer squared. Check for a square (or a missing square root).';
  if (Math.abs(answer) !== 1 && Math.abs((given * given) / Math.abs(answer) - 1) < 0.02) return 'That is the square root of the answer. Check for a missing square.';
  return null;
}

const plainStep = (marks: number): MarkingStep[] => [{ text: 'Correct answer', marks }];

/** The answer as marking reveals it: its text, and the option index for MCQ-style tiles (null when there are none). */
export function answerKey(body: QuestionBody): { correctAnswer: string; correctIndex: number | null } {
  const correctAnswer =
    body.kind === 'mcq'
      ? body.options[body.answer]
      : body.kind === 'numeric'
        ? `${displayNumber(body)}${body.unit ? ` ${body.unit}` : ''}`
        : body.kind === 'label'
          ? body.answer.map((t, i) => `${i + 1} ${body.terms[t]}`).join(' · ')
          : body.modelAnswer;
  const correctIndex =
    body.kind === 'mcq' ? body.answer : body.kind === 'numeric' && body.options ? body.options.findIndex((o) => { const v = optionValue(o); return v != null && withinTolerance(v, body); }) : null;
  return { correctAnswer, correctIndex: correctIndex != null && correctIndex >= 0 ? correctIndex : null };
}

/** Worked answers: names the steps that earned nothing, or null when every step did. */
function notShown(steps: StepResult[]): string | null {
  const missed = steps.filter((s) => !s.awarded).map((s) => s.text);
  return missed.length ? `Not shown in your working: ${missed.join('; ')}.` : null;
}

export function mark(q: MarkableQuestion, response: AttemptResponse): Marking {
  const total = q.marks;
  const scheme = q.steps.length ? q.steps : plainStep(total);
  const working = response.working ?? '';
  const body = q.body;
  const notes: string[] = [];

  const { correctAnswer, correctIndex } = answerKey(body);

  // Method marks for a wrong final answer: steps shown in the working, never the last (answer) step, never full marks.
  const methodMarks = (): StepResult[] => {
    const res = scheme.map((s) => ({ text: s.text, marks: s.marks, awarded: 0 }));
    if (scheme.length > 1)
      scheme.forEach((s, i) => {
        if (i < scheme.length - 1 && stepShown(s, working)) res[i].awarded = s.marks;
      });
    let sum = res.reduce((a, s) => a + s.awarded, 0);
    for (let i = res.length - 1; sum >= total && i >= 0; i--)
      if (res[i].awarded) {
        sum -= res[i].awarded;
        res[i].awarded = 0;
      }
    return res;
  };
  const full = (): StepResult[] => scheme.map((s) => ({ text: s.text, marks: s.marks, awarded: s.marks }));
  const result = (steps: StepResult[], correct: boolean, whyWrong: string | null, choice: number | null): Marking => {
    const marksAwarded = Math.max(0, Math.min(total, steps.reduce((a, s) => a + s.awarded, 0)));
    return { correct, marksAwarded, marksTotal: total, steps, whyWrong, notes, correctAnswer, correctIndex: correctIndex != null && correctIndex >= 0 ? correctIndex : null, choice };
  };

  if (body.kind === 'mcq') {
    if (response.kind !== 'mcq') return result(methodMarks(), false, 'Pick one of the options.', null);
    if (response.choice === body.answer) return result(full(), true, null, response.choice);
    return result(methodMarks(), false, body.whyWrong?.[String(response.choice)] ?? null, response.choice);
  }

  if (body.kind === 'numeric') {
    let given: number | null = null;
    let unit = '';
    let sig: number | null = null;
    let choice: number | null = null;
    if (response.kind === 'mcq' && body.options) {
      choice = response.choice;
      given = optionValue(body.options[response.choice] ?? '');
      const typed = parseQuantity((body.options[response.choice] ?? '').replace(/\$/g, ''));
      unit = typed?.unit ?? '';
    } else if (response.kind === 'numeric') {
      const typed = response.raw != null ? parseQuantity(response.raw) : null;
      given = typed?.value ?? (Number.isFinite(response.value) ? response.value : null);
      unit = (typed?.unit || response.unit || '').trim();
      sig = typed?.sigFigs ?? null;
    }
    if (given == null) return result(methodMarks(), false, 'Enter a number.', choice);
    if (!withinTolerance(given, body)) return result(methodMarks(), false, numericSlip(given, body.answer), choice);
    const steps = full();
    const deduct = (why: string) => {
      notes.push(why);
      if (total < 2) return;
      for (let i = steps.length - 1; i >= 0; i--)
        if (steps[i].awarded) {
          steps[i].awarded -= 1;
          return;
        }
    };
    if (choice == null && unit && body.unit && !sameUnit(unit, body.unit)) deduct(`Unit: the answer is in ${body.unit}, not ${unit}.`);
    if (choice == null && body.sigFigs && sig != null && Math.abs(sig - body.sigFigs) > 1) deduct(`Significant figures: give ${body.sigFigs}, to match the data (you gave ${sig}).`);
    return result(steps, true, null, choice);
  }

  if (body.kind === 'label') {
    // One step per marker: the author's steps when there is one per marker, else 1 mark each, named by the answer.
    const perMarker = q.steps.length === body.answer.length ? q.steps : body.answer.map((t, i) => ({ text: `${i + 1}: ${body.terms[t]}`, marks: 1 }));
    const choices = response.kind === 'label' ? response.choices : [];
    const steps = perMarker.map((s, i) => ({ text: s.text, marks: s.marks, awarded: choices[i] === body.answer[i] ? s.marks : 0 }));
    const wrong = steps.flatMap((s, i) => (s.awarded ? [] : [i + 1]));
    const m = result(steps, wrong.length === 0, response.kind !== 'label' ? 'Label each numbered part.' : wrong.length ? `Check ${wrong.length === 1 ? 'label' : 'labels'} ${wrong.join(', ')}.` : null, null);
    return { ...m, correctLabels: body.answer };
  }

  // worked
  const steps = scheme.map((s) => ({ text: s.text, marks: s.marks, awarded: stepShown(s, working) ? s.marks : 0 }));
  const awarded = steps.reduce((a, s) => a + s.awarded, 0);
  return result(steps, awarded === total, notShown(steps), null);
}

/* ---------- optional LLM refinement for worked answers ---------- */

/** With AI configured (lib/ai.ts), ask the model which unawarded steps the working does show. Raises marks only. */
export async function refineWorked(q: MarkableQuestion & { stem: string }, working: string, m: Marking): Promise<Marking> {
  if (!aiConfigured() || q.kind !== 'worked' || m.correct || !working.trim()) return m;
  const data = await chatJson<{ shown?: number[] }>({
    prompt: 'refine-worked',
    temperature: 0,
    timeoutMs: 8000,
    user: `Question:\n${q.stem}\n\nScheme:\n${m.steps.map((s, i) => `${i + 1}. ${s.text}`).join('\n')}\n\nWorking:\n${working.slice(0, 4000)}`,
  });
  if (!data) return m;
  const shown = new Set<number>(data.shown ?? []);
  const steps = m.steps.map((s, i) => (shown.has(i + 1) ? { ...s, awarded: s.marks } : s));
  const marksAwarded = steps.reduce((a, s) => a + s.awarded, 0);
  return { ...m, steps, marksAwarded, correct: marksAwarded === m.marksTotal, whyWrong: marksAwarded === m.marksTotal ? null : notShown(steps) };
}
