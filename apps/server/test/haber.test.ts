// The Haber studio's equilibrium model (apps/web/src/screens/learn/haber.ts) against textbook values and
// Le Chatelier's principle. The lesson text quotes these numbers, so they must stay true.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ammoniaPercent, extent, formatK, kc, kp, shiftOf, yieldOf } from '../../web/src/screens/learn/haber';

const near = (a: number, b: number, rel: number) => Math.abs(a - b) / Math.abs(b) <= rel;

test('Kp matches textbook values at 400, 450 and 500 °C', () => {
  assert.ok(near(kp(400), 1.64e-4, 0.03), `Kp(400) = ${kp(400)}`);
  assert.ok(near(kp(450), 4.51e-5, 0.001), `Kp(450) = ${kp(450)}`);
  assert.ok(near(kp(500), 1.45e-5, 0.03), `Kp(500) = ${kp(500)}`);
});

test('Kc = Kp(RT)² is about 0.16 M⁻² at 450 °C and falls with temperature (exothermic)', () => {
  assert.equal(formatK(kc(450)), '0.16');
  assert.ok(kc(300) > kc(450) && kc(450) > kc(600));
});

test('industrial conditions (200 atm, 450 °C) give the lesson’s ~40% conversion', () => {
  const y = yieldOf({ p: 200, T: 450, n2: 0 });
  assert.ok(y >= 38 && y <= 42, `yield ${y}%`);
  const nh3 = ammoniaPercent({ p: 200, T: 450, n2: 0 });
  assert.ok(nh3 > 20 && nh3 < 30, `NH3 ${nh3}%`);
});

test('Le Chatelier: pressure up, temperature down and extra N2 all shift right', () => {
  const base = { p: 200, T: 450, n2: 0 };
  assert.equal(shiftOf(base, { ...base, p: 300 }), 'right');
  assert.equal(shiftOf(base, { ...base, p: 100 }), 'left');
  assert.equal(shiftOf(base, { ...base, T: 350 }), 'right');
  assert.equal(shiftOf(base, { ...base, T: 600 }), 'left');
  assert.equal(shiftOf(base, { ...base, n2: 1 }), 'right');
  assert.equal(shiftOf(base, base), 'none');
});

test('the extent stays inside (0, 1) across the slider ranges', () => {
  for (const p of [50, 150, 300]) for (const T of [200, 450, 700]) for (const n2 of [0, 2]) {
    const xi = extent({ p, T, n2 });
    assert.ok(xi > 0 && xi < 1, `ξ(${p}, ${T}, ${n2}) = ${xi}`);
  }
});

test('formatK prints like the board', () => {
  assert.equal(formatK(0.0123), '0.012');
  assert.equal(formatK(4.56), '4.6');
  assert.equal(formatK(1234.4), '1234');
});
