// Companion perks: the XP boost, Mina's look and the tutor style (packages/shared companions.ts, lib/mina.ts).
// Run: pnpm --filter server test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isTutorStyle, minaLook, xpBoostPercent, xpWithBoost } from '@app/shared';
import { loadPrompt } from '../src/ai/prompts';
import { minaSystemPrompt } from '../src/lib/mina';

test('every unlocked companion adds 2% XP, rounded up', () => {
  assert.equal(xpBoostPercent(0), 0);
  assert.equal(xpBoostPercent(12), 24);
  assert.equal(xpWithBoost(50, 0), 50);
  assert.equal(xpWithBoost(50, 12), 62); // exactly 62: no float error rounding it up to 63
  assert.equal(xpWithBoost(10, 1), 11); // 10.2 → 11
  assert.equal(xpWithBoost(120, 4), 130); // 129.6 → 130
  assert.equal(xpWithBoost(0, 12), 0);
});

test('Mina wears the carried companion, else the default companion', () => {
  assert.equal(minaLook('platypus'), 'platypus');
  assert.equal(minaLook(null), 'koala');
  assert.equal(minaLook('dragon'), 'koala');
});

test('the tutor style is one of three and is appended to the AI system prompt', () => {
  assert.ok(isTutorStyle('socratic'));
  assert.ok(!isTutorStyle('pirate'));
  const base = loadPrompt('mina-aside');
  for (const s of ['coach', 'socratic', 'direct'] as const) {
    const p = minaSystemPrompt(s);
    assert.ok(p.startsWith(base));
    assert.match(p, new RegExp(`Tutor style: ${s}\\.`));
  }
});
