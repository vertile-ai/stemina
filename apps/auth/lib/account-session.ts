import { and, eq, gt, sql } from 'drizzle-orm';
import { auth } from './auth';
import { db } from './db';
import { session } from './schema';

/** The direct Vertile session of a hosted account request. With `fresh`, 'stale' when it is older than ten minutes:
 *  account changes need a recent sign-in. */
export async function accountSession(headers: Headers, fresh = false) {
  const current = await auth.api.getSession({ headers });
  if (!current) return null;
  if (fresh) {
    const [live] = await db.select({ id: session.id }).from(session)
      .where(and(eq(session.id, current.session.id), gt(session.createdAt, sql`(now() at time zone 'UTC') - interval '10 minutes'`))).limit(1);
    if (!live) return 'stale' as const;
  }
  return current;
}
