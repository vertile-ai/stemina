// Long maths breaks between statements first, then before a relation, then after an operator
// (packages/content-ui/src/mathRows.ts). Run: pnpm --filter server test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import katex from 'katex';
import { groupMathRows, statementBreaks } from '../../../packages/content-ui/src/mathRows';
import { keepTogether, UNIT_AFTER } from '../../../packages/content-ui/src/together';

/** The grouping as text: {…} a group, […] a KaTeX box, | a statement break. */
function shape(tex: string): string {
  const html = groupMathRows(katex.renderToString(statementBreaks(tex), { output: 'html' }));
  let out = '';
  const stack: string[] = [];
  for (const m of html.matchAll(/<span class="([^"]*)"[^>]*>|<\/span>|([^<]+)/g)) {
    if (m[2]) {
      if (stack.includes('katex-base') && !stack.some((c) => /msupsub|mfrac/.test(c))) out += m[2].replace(/\u200b/g, '');
    } else if (m[1] !== undefined) {
      stack.push(m[1]);
      out += m[1] === 'katex-group' ? '{' : m[1] === 'katex-base' ? '[' : m[1] === 'mspace allowbreak' ? '|' : '';
    } else {
      const c = stack.pop();
      out += c === 'katex-group' ? '}' : c === 'katex-base' ? ']' : '';
    }
  }
  return out;
}

test('a \\quad between statements may break; a \\quad inside braces may not', () => {
  assert.equal(statementBreaks(String.raw`a = 1, \quad b = 2 \qquad \text{x\quad y}`), String.raw`a = 1, \quad\allowbreak b = 2 \qquad\allowbreak \text{x\quad y}`);
  // Between a vector's components, but not in a number or outside brackets.
  assert.equal(statementBreaks(String.raw`x = 1, 2, (3, 10,000)`), String.raw`x = 1, 2, (3, \allowbreak 10,000)`);
  assert.equal(statementBreaks(String.raw`\left( a \quad b \right)`), String.raw`\left( a \quad b \right)`);
});

test('boxes nest as statement > relation part > bracketed term, with each relation starting its box', () => {
  assert.equal(shape(String.raw`a \times b = c, \quad d = (x - y) + z`), '{{[a×][b]}[=c,|]}{[d]{{[=(x−][y)+]}[z]}}');
  // "So" starts a line before the equals signs around it do.
  assert.equal(shape(String.raw`a = b \Rightarrow c = d`), '{[a][=b]}{[⇒c][=d]}');
  // Commas in brackets break before the operators beside them.
  assert.equal(shape('(a - b, c - d)'), '{[(a−][b,|]}{[c−][d)]}');
  // One box: unchanged.
  assert.doesNotMatch(groupMathRows(katex.renderToString('x^2', { output: 'html' })), /katex-flow|katex-group/);
});

const rows = (tex: string) => groupMathRows(katex.renderToString(statementBreaks(tex), { displayMode: true })).includes('katex-rows');

test('display maths of two or more equations goes in rows; notes, words, arrow chains and inline maths do not', () => {
  assert.ok(rows(String.raw`u^m \times u^n = u^{m+n}, \quad \frac{u^m}{u^n} = u^{m-n}.`));
  assert.ok(!rows(String.raw`A = Lw \quad (A = Lw)`));
  assert.ok(!rows(String.raw`x = 1 \quad \text{and} \quad y = 2`));
  assert.ok(!rows(String.raw`a = b \quad\Rightarrow\quad c = d`));
  assert.doesNotMatch(groupMathRows(katex.renderToString(statementBreaks(String.raw`a = 1, \quad b = 2`))), /katex-rows/);
  // The separators are marked to hide; a number keeps its digits.
  const html = groupMathRows(katex.renderToString(statementBreaks(String.raw`a = 1, \quad b = 1.`), { displayMode: true }));
  assert.equal(html.match(/katex-sep/g)?.length, 2);
  assert.match(html, />1<span class="katex-sep">\.<\/span>/);
});

test('a unit stays with its number or maths; a word does not', () => {
  assert.equal(keepTogether('127 °C and 0.01997 mol in 96 500 C mol⁻¹'), '127\u00a0°C and 0.01997\u00a0mol in 96\u00a0500\u00a0C\u00a0mol⁻¹');
  assert.equal(UNIT_AFTER.exec(' kJ\u00a0mol⁻¹.')?.[0], ' kJ\u00a0mol⁻¹');
  assert.equal(UNIT_AFTER.exec(' J, so')?.[0], ' J');
  for (const s of [' a ball', ' so', ' is', ' A force acts', ' C=C bonds', ' min']) assert.equal(UNIT_AFTER.exec(s), null, s);
  assert.equal(keepTogether('3 A force and 3 s.f.'), '3 A force and 3 s.f.');
  // A relation after a short symbol keeps both sides; after a word, only the right.
  assert.equal(keepTogether('so T = 2πm/(qB) and speed = d/t'), 'so T\u00a0=\u00a02πm/(qB) and speed =\u00a0d/t');
});
