// Bare TeX from model output gets $ delimiters before Rich renders it (packages/content-ui/src/tex.ts).
// Run: pnpm --filter server test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wrapBareTex } from '../../../packages/content-ui/src/tex';

test('wraps a bare formula with its symbols, leaving words and the full stop outside', () => {
  assert.equal(wrapBareTex('The energy is E = \\frac{1}{2}mv^2 joules.'), 'The energy is $E = \\frac{1}{2}mv^2$ joules.');
  assert.equal(wrapBareTex('Ammonia forms: \\ce{N2 + 3H2 -> 2NH3}.'), 'Ammonia forms: $\\ce{N2 + 3H2 -> 2NH3}$.');
  assert.equal(wrapBareTex('Use \\alpha + \\beta, then stop.'), 'Use $\\alpha + \\beta$, then stop.');
});

test('turns \\( \\) and \\[ \\] into dollars', () => {
  assert.equal(wrapBareTex('So \\( x^2 + 1 \\) is positive.'), 'So $x^2 + 1$ is positive.');
  assert.equal(wrapBareTex('Then\n\\[ \\int_0^1 x\\,dx = \\tfrac12 \\]\nholds.'), 'Then\n$$\\int_0^1 x\\,dx = \\tfrac12$$\nholds.');
});

test('leaves existing maths, code and plain prose alone', () => {
  for (const s of [
    'The energy is $E = \\frac{1}{2}mv^2$ joules.',
    'Display: $$\\sum_{n=1}^{\\infty} \\frac{1}{n^2}$$ done.',
    'Type `\\frac{a}{b}` to get a fraction.',
    '```\n\\begin{align} x \\end{align}\n```',
    'Plain prose with E = mc^2 and no commands.',
    'Markdown escapes like \\* and \\_ stay.',
  ]) assert.equal(wrapBareTex(s), s);
  assert.equal(wrapBareTex('- \\alpha is the angle'), '- $\\alpha$ is the angle');
  assert.equal(wrapBareTex('Already $x$ and bare \\pi here.'), 'Already $x$ and bare $\\pi$ here.');
});
