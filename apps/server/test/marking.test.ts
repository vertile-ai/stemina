// Marking engine (apps/server/src/lib/marking.ts) and answer parsing (packages/shared/src/quantity.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countSigFigs, parseQuantity } from '@app/shared';
import { type MarkableQuestion, mark, numbersIn, numericSlip, parseUnit, sameUnit, stepShown } from '../src/lib/marking';

const kc: MarkableQuestion = {
  kind: 'numeric',
  marks: 3,
  body: { kind: 'numeric', answer: 2.1, relTolerance: 0.03, unit: 'M⁻²', sigFigs: 2, options: ['2.1 M⁻²', '0.52 M⁻²', '0.75 M⁻²', '0.48 M²'] },
  steps: [
    { text: 'Moles → concentration', marks: 1, look: ['0.20', '0.30', '÷ 2'] },
    { text: 'K_c expression with powers', marks: 1, look: ['^2', '²', '^3', '³'] },
    { text: 'Answer with units: 2.1 M⁻²', marks: 1, look: ['2.1'] },
  ],
};

test('parseQuantity reads decimals, scientific notation, units and fractions', () => {
  assert.deepEqual(parseQuantity('2.10 M^-2'), { value: 2.1, unit: 'M^-2', sigFigs: 3 });
  assert.equal(parseQuantity('6.02 × 10^23')!.value, 6.02e23);
  assert.equal(parseQuantity('6.02×10²³')!.value, 6.02e23);
  assert.equal(parseQuantity('-3.5e-4 mol L⁻¹')!.unit, 'mol L^-1');
  assert.equal(parseQuantity('1/4')!.value, 0.25);
  assert.equal(parseQuantity('= 0.0250')!.sigFigs, 3);
  assert.equal(parseQuantity('abc'), null);
  assert.equal(countSigFigs('1200'), null); // ambiguous trailing zeros are not judged
  assert.equal(countSigFigs('1205'), 4);
  assert.equal(countSigFigs('0.00340'), 3);
});

test('units: M is mol L^-1, dm^3 is a litre, kJ is not J', () => {
  assert.ok(sameUnit('M', 'mol L⁻¹'));
  assert.ok(sameUnit('mol/L', 'mol dm^-3'));
  assert.ok(sameUnit('M^-2', 'M⁻²'));
  assert.ok(sameUnit('m s^-2', 'm/s^2'));
  assert.ok(!sameUnit('kJ', 'J'));
  assert.ok(!sameUnit('M^2', 'M^-2'));
  assert.deepEqual(parseUnit('kJ mol^-1'), { kJ: 1, mol: -1 });
});

test('numeric: within tolerance is correct with full marks', () => {
  const m = mark(kc, { kind: 'numeric', value: 2.08, raw: '2.08' });
  assert.equal(m.correct, true);
  assert.equal(m.marksAwarded, 3);
  assert.equal(m.correctIndex, 0);
});

test('numeric: a wrong unit or far-off significant figures costs one mark each, not the answer', () => {
  const unit = mark(kc, { kind: 'numeric', value: 2.1, raw: '2.1 M^2' });
  assert.equal(unit.correct, true);
  assert.equal(unit.marksAwarded, 2);
  assert.match(unit.notes[0], /Unit/);
  const sig = mark(kc, { kind: 'numeric', value: 2.0833, raw: '2.08333' });
  assert.equal(sig.marksAwarded, 2);
  assert.match(sig.notes[0], /Significant figures/);
  assert.equal(mark(kc, { kind: 'numeric', value: 2.08, raw: '2.08' }).notes.length, 0); // one off is fine
});

test('numeric: a wrong answer earns method marks from the working but never the answer mark', () => {
  const m = mark(kc, { kind: 'numeric', value: 0.52, raw: '0.52', working: '[N2]=0.20, [NH3]=0.30\nKc = 0.30² / (0.20 × 0.60)' });
  assert.equal(m.correct, false);
  assert.deepEqual(m.steps.map((s) => s.awarded), [1, 1, 0]);
  assert.equal(m.marksAwarded, 2);
});

test('numeric answered by tile (phone options) is marked by the option value', () => {
  assert.equal(mark(kc, { kind: 'mcq', choice: 0 }).correct, true);
  const wrong = mark(kc, { kind: 'mcq', choice: 3 });
  assert.equal(wrong.correct, false);
  assert.equal(wrong.choice, 3);
});

test('numeric slips: powers of ten, reciprocals, sign, factor of two', () => {
  assert.match(numericSlip(21, 2.1)!, /ten times too big/);
  assert.match(numericSlip(0.0021, 2.1)!, /10\^3 times too small/);
  assert.match(numericSlip(1 / 2.1, 2.1)!, /reciprocal/);
  assert.match(numericSlip(-2.1, 2.1)!, /sign/);
  assert.match(numericSlip(4.2, 2.1)!, /factor of 2/);
  assert.equal(numericSlip(3.3, 2.1), null);
});

test('mcq: by index, with whyWrong for the chosen option', () => {
  const q: MarkableQuestion = { kind: 'mcq', marks: 1, body: { kind: 'mcq', options: ['a', 'b', 'c', 'd'], answer: 2, whyWrong: { '0': 'No.' } }, steps: [] };
  assert.equal(mark(q, { kind: 'mcq', choice: 2 }).marksAwarded, 1);
  const w = mark(q, { kind: 'mcq', choice: 0 });
  assert.equal(w.correct, false);
  assert.equal(w.whyWrong, 'No.');
  assert.equal(w.correctAnswer, 'c');
});

test('worked: each step is marked by its look phrases or values in the working', () => {
  const q: MarkableQuestion = {
    kind: 'worked',
    marks: 3,
    body: { kind: 'worked', modelAnswer: 'x = 3' },
    steps: [
      { text: 'Differentiate', marks: 1, look: ["f'(x) = 2x - 6", '2x-6'] },
      { text: 'Set to zero', marks: 1, look: ['= 0'] },
      { text: 'x = 3', marks: 1, look: ['x=3', '3'] },
    ],
  };
  const full = mark(q, { kind: 'worked', working: "f'(x) = 2x − 6\n2x − 6 = 0\nx = 3" });
  assert.equal(full.correct, true);
  assert.equal(full.marksAwarded, 3);
  const part = mark(q, { kind: 'worked', working: 'f dash is 2x-6' });
  assert.deepEqual(part.steps.map((s) => s.awarded), [1, 0, 0]);
  assert.match(part.whyWrong!, /Set to zero/);
});

test('working text: numbers in scientific notation and unicode maths are recognised', () => {
  assert.deepEqual(numbersIn('n = 2.5 × 10⁻³ mol, c = 0.1'), [2.5e-3, 0.1]);
  assert.ok(stepShown({ text: 'n', marks: 1, look: ['0.0025'] }, 'n = 2.5×10^-3'));
  assert.ok(stepShown({ text: 'ce', marks: 1, look: ['\\ce{NH3}'] }, 'nh3 is formed'));
  assert.ok(!stepShown({ text: 'n', marks: 1, look: ['0.0025'] }, ''));
});

test('working text: subscript digits and reaction arrows match plain typing both ways (R9)', () => {
  assert.ok(stepShown({ text: 'eq', marks: 1, look: ['N₂(g) + O₂(g) → 2NO(g)'] }, 'N2(g) + O2(g) -> 2NO(g)'));
  assert.ok(stepShown({ text: 'eq', marks: 1, look: ['CO2 + H2O <=> H2CO3'] }, 'CO₂ + H₂O ⇌ H₂CO₃'));
  assert.ok(!stepShown({ text: 'eq', marks: 1, look: ['N₂O₄'] }, 'NO2 -> N2O'));
});

test('label questions: one mark per marker, the right labels returned, blanks wrong (R10)', () => {
  const fig = { alt: 'cell', x: [0, 1] as [number, number], y: [0, 1] as [number, number], items: [] };
  const q: MarkableQuestion = { kind: 'label', marks: 3, steps: [], body: { kind: 'label', figure: fig, terms: ['anode', 'salt bridge', 'cathode', 'electrolyte', 'voltmeter'], answer: [2, 1, 0] } };
  const all = mark(q, { kind: 'label', choices: [2, 1, 0] });
  assert.equal(all.correct, true);
  assert.equal(all.marksAwarded, 3);
  assert.deepEqual(all.correctLabels, [2, 1, 0]);
  assert.equal(all.correctAnswer, '1 cathode · 2 salt bridge · 3 anode');
  const some = mark(q, { kind: 'label', choices: [2, 3, -1] });
  assert.equal(some.correct, false);
  assert.equal(some.marksAwarded, 1);
  assert.equal(some.whyWrong, 'Check labels 2, 3.');
  assert.deepEqual(some.steps.map((s) => s.awarded), [1, 0, 0]);
  assert.equal(mark(q, { kind: 'mcq', choice: 0 }).marksAwarded, 0);
  // Author steps (one per marker) set the texts and marks.
  const weighted = mark({ ...q, marks: 4, steps: [{ text: 'Cathode', marks: 2 }, { text: 'Salt bridge', marks: 1 }, { text: 'Anode', marks: 1 }] }, { kind: 'label', choices: [2, 0, 0] });
  assert.equal(weighted.marksAwarded, 3);
});
