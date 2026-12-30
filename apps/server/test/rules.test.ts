// Game rules shared by server and web (packages/shared). Run: pnpm --filter server test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyRankedResult, levelOf, newRank, rankLabel, roundPoints, seasonReset, xpToNext, type RankState } from '@app/shared';

test('levels: n to n+1 costs 100+100n XP; the demo learner is level 14 with 1240/1500', () => {
  assert.equal(xpToNext(14), 1500);
  let total = 0;
  for (let n = 1; n < 14; n++) total += xpToNext(n);
  const l = levelOf(total + 1240);
  assert.equal(l.level, 14);
  assert.equal(l.into, 1240);
  assert.equal(l.need, 1500);
});

test('round score: 50 + 50 × time left / 20 s, 0 when wrong', () => {
  assert.equal(roundPoints(true, 0), 100);
  assert.equal(roundPoints(true, 10_000), 75);
  assert.equal(roundPoints(true, 25_000), 50);
  assert.equal(roundPoints(false, 1000), 0);
});

test('placements: 5 games, a winning record places Gold III at 40 LP, otherwise Silver III', () => {
  let r = newRank();
  for (const win of [true, true, false, true]) r = applyRankedResult(r, win).rank;
  assert.equal(r.tier, null);
  const out = applyRankedResult(r, false);
  assert.equal(out.kind, 'placed');
  assert.equal(rankLabel(out.rank), 'Gold III');
  assert.equal(out.rank.lp, 40);
  let s = newRank();
  for (const win of [true, false, false, true, false]) s = applyRankedResult(s, win).rank;
  assert.equal(rankLabel(s), 'Silver III');
});

test('LP: +21 a win (+20% with an own-subject starter companion), −17 a loss; 100 LP moves up a division', () => {
  const gold2: RankState = { tier: 'Gold', division: 'II', lp: 64, wins: 0, losses: 0 };
  assert.equal(applyRankedResult(gold2, true).rank.lp, 85);
  assert.equal(applyRankedResult(gold2, false).rank.lp, 47);
  const boosted = applyRankedResult(gold2, true, { companionBonus: 0.2 });
  assert.equal(boosted.bonus, 4);
  assert.equal(boosted.rank.lp, 89);
  const up = applyRankedResult({ ...gold2, lp: 90 }, true);
  assert.equal(up.kind, 'divUp');
  assert.equal(rankLabel(up.rank), 'Gold I');
  assert.equal(up.rank.lp, 11);
});

test('promo series at division I: best of 3; 2 wins promote with a 3-game shield, 2 losses return to 70 LP', () => {
  const start = applyRankedResult({ tier: 'Silver', division: 'I', lp: 90, wins: 0, losses: 0 }, true);
  assert.equal(start.kind, 'promoStart');
  let r = applyRankedResult(start.rank, true).rank;
  const done = applyRankedResult(r, true);
  assert.equal(done.kind, 'promoted');
  assert.equal(rankLabel(done.rank), 'Gold IV');
  assert.equal(done.rank.shield, 3);
  r = applyRankedResult(applyRankedResult(start.rank, false).rank, false).rank;
  assert.equal(rankLabel(r), 'Silver I');
  assert.equal(r.lp, 70);
});

test('Master and above have LP only; season reset drops one tier and plays 3 placements', () => {
  const m = applyRankedResult({ tier: 'Master', division: null, lp: 180, wins: 0, losses: 0 }, true).rank;
  assert.equal(m.lp, 201);
  assert.equal(rankLabel(m), 'Master');
  const reset = seasonReset({ tier: 'Platinum', division: 'II', lp: 30, wins: 9, losses: 4 });
  assert.equal(reset.tier, null);
  assert.equal(reset.seedTier, 'Gold');
  assert.equal(reset.placement?.of, 3);
});
