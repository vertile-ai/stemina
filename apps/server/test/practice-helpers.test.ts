// Small pure helpers from the practice route and screen.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainChem } from '../../web/src/screens/practice/plainChem';
import { breakableCe, breakableTex } from '../../../packages/content-ui/src/ce';
import { missedWhen } from '../src/routes/practice';

test('missedWhen words how long ago a step was missed', () => {
  const now = new Date('2026-11-16T18:00:00+10:30');
  const ago = (d: number) => new Date(now.getTime() - d * 86_400_000);
  assert.equal(missedWhen(ago(0.2), now), 'earlier today');
  assert.equal(missedWhen(ago(1.5), now), 'yesterday');
  assert.equal(missedWhen(ago(3), now), 'a few days ago');
  assert.equal(missedWhen(ago(7), now), 'last week');
  assert.equal(missedWhen(ago(30), now), 'before');
});

test('plainChem sets simple formulas and K_c in the text font, leaves real maths to KaTeX', () => {
  assert.equal(plainChem(String.raw`$\ce{N2(g) + 3H2(g) <=> 2NH3(g)}$`), '<span class="chem">N<sub>2</sub>(g) + 3H<sub>2</sub>(g) ⇌ 2NH<sub>3</sub>(g)</span>');
  assert.equal(plainChem('Calculate $K_c$ and $K_{sp}$.'), 'Calculate K<sub>c</sub> and K<sub>sp</sub>.');
  assert.equal(plainChem(String.raw`$\ce{Fe^{3+}}$ and $x_1$`), String.raw`$\ce{Fe^{3+}}$ and $x_1$`);
});

test('breakableCe splits a chemical equation into species so KaTeX can wrap it', () => {
  assert.equal(breakableCe(String.raw`\ce{CH3CH2OH + H2O -> CH3COOH + 4H+ + 4e-}`), String.raw`\ce{CH3CH2OH} + \ce{H2O} \mathrel{\ce{->}} \ce{CH3COOH} + \ce{4H+} + \ce{4e-}`);
  assert.equal(breakableCe(String.raw`\ce{N2(g) + 3H2(g) <=>[Fe] 2NH3(g)}`), String.raw`\ce{N2(g)} + \ce{3H2(g)} \mathrel{\ce{<=>[Fe]}} \ce{2NH3(g)}`);
  assert.equal(breakableCe(String.raw`\ce{Cu^2+ + 2e- -> Cu}`), String.raw`\ce{Cu^2+} + \ce{2e-} \mathrel{\ce{->}} \ce{Cu}`);
  // Nothing to break at, or not a lone \ce: unchanged.
  assert.equal(breakableCe(String.raw`\ce{H2O}`), String.raw`\ce{H2O}`);
  assert.equal(breakableCe(String.raw`\ce{A} + \ce{B}`), String.raw`\ce{A} + \ce{B}`);
  assert.equal(breakableTex(String.raw`\ce{A + B -> C} \qquad \Delta H = -92`), String.raw`\ce{A} + \ce{B} \mathrel{\ce{->}} \ce{C} \qquad \Delta H = -92`);
});
