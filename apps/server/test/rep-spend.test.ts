// Reputation (REP): the price of an AI answer from Mina (aiRepCost in packages/shared progress.ts, chargeAiRep in
// src/lib/rep-spend.ts). Part 2 runs against a temporary database on the local Play Postgres (skipped when it is not
// running). Run: pnpm --filter server test
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { parseEnv } from 'node:util';
import { MODEL_PRICING, REP_MULTIPLIER, REP_PER_USD, aiRepCost, pricedModel } from '@app/shared';
import postgres from 'postgres';

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);

test('an AI call costs its USD price in REP: 1000 REP = $1, times the model multiplier', () => {
  assert.equal(REP_PER_USD, 1000);
  for (const id of Object.keys(MODEL_PRICING)) assert.equal(REP_MULTIPLIER[id], 1, `${id} starts at multiplier 1`);
  // A typical Haiku 5.5 Ask Mina turn: $0.0000474 + $0.0005815 + $0.00001206 = $0.00064096 = 0.64 REP.
  close(aiRepCost({ model: 'claude-haiku-5-5', input: 474, output: 1163, cacheRead: 1206, cacheWrite: 0 }), 0.64096);
  // 1M output tokens on Haiku = $0.50 = 500 REP; cache writes are priced too.
  close(aiRepCost({ model: 'claude-haiku-5-5', input: 0, output: 1_000_000, cacheRead: 0, cacheWrite: 0 }), 500);
  close(aiRepCost({ model: 'gpt-6-luna', input: 0, output: 0, cacheRead: 0, cacheWrite: 1_000_000 }), 125);
  // A dearer model costs more for the same tokens.
  close(aiRepCost({ model: 'gpt-6.2-astra', input: 1000, output: 1000, cacheRead: 0, cacheWrite: 0 }), 48);
  // No usage, no cost; negative counts are ignored.
  assert.equal(aiRepCost({ model: 'gpt-6-luna', input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }), 0);
  assert.equal(aiRepCost({ model: 'gpt-6-luna', input: -5, output: 0, cacheRead: 0, cacheWrite: 0 }), 0);
});

test('model ids match with a provider prefix, a date suffix or a dotted version; unknown ones price as Haiku with a warning', (t) => {
  assert.equal(pricedModel('claude-haiku-5.5'), 'claude-haiku-5-5');
  assert.equal(pricedModel('anthropic/claude-haiku-5-5-20260101'), 'claude-haiku-5-5');
  assert.equal(pricedModel('GPT-6.1-Terra'), 'gpt-6.1-terra');
  assert.equal(pricedModel('mystery-model'), null);
  const warn = t.mock.method(console, 'warn', () => {});
  const usage = { input: 1000, output: 1000, cacheRead: 0, cacheWrite: 0 };
  assert.equal(aiRepCost({ model: 'mystery-model', ...usage }), aiRepCost({ model: 'claude-haiku-5-5', ...usage }));
  aiRepCost({ model: 'mystery-model', ...usage });
  assert.equal(warn.mock.callCount(), 1, 'one warning per unknown model');
});

test('aiUsage splits the uncached input from the cache reads and writes', async () => {
  // Imported after `before` points DATABASE_URL at the temporary database (src/db connects on import).
  const { aiUsage } = await import('../src/lib/rep-spend');
  assert.deepEqual(aiUsage({ modelId: 'claude-haiku-5-5', inputTokens: 5340, outputTokens: 60, cacheReadTokens: 5000, cacheWriteTokens: 300 }), {
    model: 'claude-haiku-5-5', input: 40, output: 60, cacheRead: 5000, cacheWrite: 300,
  });
});

// ---- Part 2: the carry, against a temporary database

const root = resolve(import.meta.dirname, '../../..');
const envPath = join(root, 'apps/server/.env');
const env = existsSync(envPath) ? parseEnv(readFileSync(envPath, 'utf8')) : {};
const local = env.DATABASE_URL && ['127.0.0.1', 'localhost'].includes(new URL(env.DATABASE_URL).hostname);
let admin: postgres.Sql | undefined, db: postgres.Sql | undefined, dbName = '';

before(async () => {
  if (!local) return;
  admin = postgres(env.DATABASE_URL!, { max: 1 });
  try { await admin`select 1`; } catch { await admin.end(); admin = undefined; return; }
  dbName = 'play_rep_spend_' + randomBytes(6).toString('hex');
  await admin.unsafe(`create database ${dbName}`);
  const url = new URL(env.DATABASE_URL!);
  url.pathname = '/' + dbName;
  db = postgres(url.href, { max: 2 });
  const dir = join(root, 'apps/server/drizzle');
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) await db.unsafe(readFileSync(join(dir, name), 'utf8'));
  process.env.DATABASE_URL = url.href;
  await db`insert into "user" (id, name, email) values ('rep-u', 'REP User', 'rep@example.com')`;
  const { ensureProfile } = await import('../src/lib/progress');
  await ensureProfile('rep-u', 'rep@example.com');
});
after(async () => {
  if (db) await (await import('../src/db')).sql.end();
  await db?.end();
  if (dbName) await admin!.unsafe(`drop database if exists ${dbName} with (force)`);
  await admin?.end();
});

test('integration: study grants XP and REP, AI spends only REP and carries fractional costs', async (t) => {
  if (!db) return t.skip('the local Postgres is not running');
  const { chargeAiRep } = await import('../src/lib/rep-spend');
  // 0.4 REP per call on Haiku: 800 output tokens = $0.0004.
  const call = { model: 'claude-haiku-5-5', input: 0, output: 800, cacheRead: 0, cacheWrite: 0 };
  const { awardXp, claimQuest, getProfile, profileView, recordStudy } = await import('../src/lib/progress');
  const state = async () => {
    const p = await getProfile('rep-u');
    return { xp: p.xp, repBalance: p.repBalance, carry: p.repSpendCarryMicro };
  };
  assert.deepEqual(await state(), { xp: 0, repBalance: 200, carry: 0 }, 'the welcome gift is REP only');
  assert.deepEqual(await chargeAiRep('rep-u', call), { repCost: 0, repBalance: 200 });
  assert.deepEqual(await chargeAiRep('rep-u', call), { repCost: 0, repBalance: 200 });
  assert.deepEqual(await state(), { xp: 0, repBalance: 200, carry: 800_000 });
  assert.deepEqual(await chargeAiRep('rep-u', call), { repCost: 1, repBalance: 199 }, '1.2 REP owed: 1 deducted, 0.2 carried');
  assert.deepEqual(await state(), { xp: 0, repBalance: 199, carry: 200_000 });

  await awardXp('rep-u', 200, 'practice');
  const earned = profileView(await getProfile('rep-u'));
  assert.equal(earned.level.level, 2);
  assert.equal(earned.repBalance, 399);
  // A 500 REP answer can exhaust the balance, without debt or any loss of level progress.
  assert.deepEqual(await chargeAiRep('rep-u', { ...call, output: 1_000_000 }), { repCost: 399, repBalance: 0 });
  assert.deepEqual(await state(), { xp: 200, repBalance: 0, carry: 200_000 });
  assert.deepEqual(profileView(await getProfile('rep-u')).level, earned.level);

  await recordStudy('rep-u', { questions: 10 });
  await claimQuest('rep-u', 'day-questions');
  assert.deepEqual(await state(), { xp: 250, repBalance: 50, carry: 200_000 }, 'a quest refills REP and adds level progress');
  // An unknown user is not charged and does not throw.
  assert.deepEqual(await chargeAiRep('nobody', call), { repCost: 0, repBalance: 0 });
});
