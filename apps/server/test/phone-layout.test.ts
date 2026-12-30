// The phone's reading layout of content Markdown (apps/mobile/src/content/layout.ts): stems, solutions and long
// lesson paragraphs are only rearranged, never reworded. Run: pnpm --filter server test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as M from '../../mobile/src/content/layout';

// apps/mobile is not an ES module package: tsx loads the file as CommonJS.
const { paragraphLayout, solutionLayout, stemLayout } = ((M as { default?: typeof M }).default ?? M) as typeof M;

test('a long stem splits into its setting and the ask; a short one stays whole', () => {
  assert.deepEqual(stemLayout('Find $x$ when $2x = 6$.', true), { kind: 'plain', text: 'Find $x$ when $2x = 6$.' });
  assert.deepEqual(stemLayout('A workshop has nine blue bins, each containing twelve markers. Find the total number of markers. (2 marks)', true), {
    kind: 'ask',
    setting: 'A workshop has nine blue bins, each containing twelve markers.',
    ask: 'Find the total number of markers.',
  });
  // Where the marks are not shown elsewhere, they stay; a unit before a full stop ends the sentence.
  const kept = stemLayout('A surveyor uses six identical lengths of tape, each measuring 1.3 m. Find the total length in m. (2 marks)', false);
  assert.equal(kept.kind === 'ask' && kept.ask, 'Find the total length in m. (2 marks)');
});

test('parts hang their letter and marks; shared context stays a block', () => {
  assert.deepEqual(stemLayout('Let $f(x) = x^2$.\n\n(a) Find $f(2)$. (1 mark)\n(b) Sketch $f$. (2 marks)', true), {
    kind: 'parts',
    blocks: [{ shared: 'Let $f(x) = x^2$.' }, { letter: 'a', text: 'Find $f(2)$.', marks: '1 mark' }, { letter: 'b', text: 'Sketch $f$.', marks: '2 marks' }],
  });
});

test('solutions: one part per paragraph, a chain of calculations one per line', () => {
  assert.equal(solutionLayout('**(a)** $x = 2$. **(b)** 0 m (from $(a)$).'), '**(a)** $x = 2$.\n\n**(b)** 0 m (from $(a)$).');
  assert.equal(solutionLayout('a = 12/3 = 4 m; b = 7 m; area = a b = 28 m²'), 'a = 12/3 = 4 m  \nb = 7 m  \narea = a b = 28 m²');
  assert.equal(solutionLayout('Use $a; b$ here; then stop; done.'), 'Use $a; b$ here; then stop; done.');
});

test('a long paragraph splits at a new idea, never before a sentence pointing back', () => {
  const p =
    'The class draws a **map** of the garden, marking the rows of lettuces with green dots and the rows of beans with blue dots. Each dot marks a single garden bed. In the **second drawing** the class doubles the spacing between all the dots while keeping the numbers and colours unchanged.';
  const out = paragraphLayout(p);
  assert.equal(out.replace(/\n\n/g, ' '), p);
  assert.equal(out.split('\n\n')[1].slice(0, 9), 'In the **');
  const back = 'The team writes a short report about the number of visitors recorded at the town library throughout the month of April. It compares the morning and afternoon counts using the same vertical scale on each page. This makes the differences between the busiest days easy to see.';
  assert.equal(paragraphLayout(back), back);
});
