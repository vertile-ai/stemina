import { eq } from 'drizzle-orm';
import { db } from './db';
import { isProduction } from './env';
import { rateLimit } from './schema';

// Database-backed per-key counters in better-auth's rate_limit table (Vercel runs several instances, so memory would
// not be shared). On in production; RATE_LIMIT=1 forces them on locally, RATE_LIMIT=0 off.

export const rateLimitOn = () => process.env.RATE_LIMIT === '1' || (isProduction && process.env.RATE_LIMIT !== '0');

/** Count one hit for `key`. Returns false when the key already used `max` hits in the last `window` seconds. */
export async function takeRateLimit(key: string, window: number, max: number): Promise<boolean> {
  if (!rateLimitOn()) return true;
  const now = Date.now();
  const [row] = await db.select().from(rateLimit).where(eq(rateLimit.key, key));
  if (!row) {
    await db.insert(rateLimit).values({ id: key, key, count: 1, lastRequest: now }).onConflictDoNothing();
    return true;
  }
  if (now - row.lastRequest > window * 1000) {
    await db.update(rateLimit).set({ count: 1, lastRequest: now }).where(eq(rateLimit.key, key));
    return true;
  }
  if (row.count >= max) return false;
  await db.update(rateLimit).set({ count: row.count + 1, lastRequest: now }).where(eq(rateLimit.key, key));
  return true;
}
