// Spending REP on AI answers from Mina (routes/mina.ts, the asides in routes/practice.ts). A call costs its USD price in
// REP (aiRepCost in packages/shared: 1000 REP = US$1 × the model's multiplier), usually a fraction of a REP. The fraction
// accumulates in profiles.xp_spend_carry_micro; xp_balance drops only by whole REP, never below 0 (no debt), with no
// minimum per call.
import { aiRepCost, type AiUsage } from '@app/shared';
import { sql } from 'drizzle-orm';
import { db } from '../db';

const MICRO = 1_000_000;

/** The usage aiRepCost prices, from a chatCompletionWithUsage result: uncached input is all input less the cache reads
 *  and writes, which are priced apart. */
export function aiUsage(ai: { modelId: string; inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number }): AiUsage {
  return {
    model: ai.modelId,
    input: Math.max(0, ai.inputTokens - ai.cacheReadTokens - ai.cacheWriteTokens),
    output: ai.outputTokens,
    cacheRead: ai.cacheReadTokens,
    cacheWrite: ai.cacheWriteTokens,
  };
}

/** Charge one AI call to the learner, atomically. Returns the whole REP deducted now (often 0) and the balance left. */
export async function chargeAiRep(userId: string, usage: AiUsage): Promise<{ repCost: number; repBalance: number }> {
  const micro = Math.max(0, Math.round(aiRepCost(usage) * MICRO));
  const rows = await db.execute<{ balance: number; charged: number }>(sql`
    with due as (
      select user_id, xp_balance, xp_spend_carry_micro::bigint + ${micro} as owed
      from profiles where user_id = ${userId} for update
    )
    update profiles p
    set xp_balance = greatest(0, due.xp_balance - (due.owed / ${MICRO})::int),
        xp_spend_carry_micro = (due.owed % ${MICRO})::int
    from due
    where p.user_id = due.user_id
    returning p.xp_balance as balance, due.xp_balance - p.xp_balance as charged`);
  const r = rows[0];
  return { repCost: Number(r?.charged ?? 0), repBalance: Number(r?.balance ?? 0) };
}
