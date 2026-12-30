// Linking a Play learner to their Classes student account (docs/recommender-plan.md section 9). Classes' "Practise on
// Play" creates a one-time code for the signed-in student (apps/classes-server/server.mjs /api/play-link) and opens
// Play's /link/classes#code=…; the web app posts the code here once the learner is signed in. Classes keeps only the
// code's SHA-256 and expiry in the student's profile (`playLink`), so the code itself is never stored.
import type { ClassesLinkInput, ClassesLinkResult } from '@app/shared';
import { createHash } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { type AppEnv, badRequest, jsonBody, userId } from '../context';
import { db } from '../db';
import { profiles } from '../schema';

export const classes = new Hono<AppEnv>();

const conflict = (message: string) => new HTTPException(409, { message });

/**
 * Link the signed-in Play user to the Classes student whose unexpired `playLink` matches the code, in one transaction:
 * set the student's `playUserId` and remove the code. A student linked to another Play user, or a Play user linked to
 * another student, is refused (409). A Play profile with no school year takes the Classes year (and SA from a SACE
 * folder when it has no state), so onboarding starts filled in.
 */
classes.post('/classes/link', async (c) => {
  const uid = userId(c);
  const { code } = await jsonBody<ClassesLinkInput>(c);
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{20,100}$/.test(code)) throw badRequest('This link is not valid. Open Practise on Play in Classes again.');
  const hash = createHash('sha256').update(code).digest('hex');
  await db.transaction(async (tx) => {
    // One link per Play user at a time: two codes for different students cannot both pass the check below.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`classes-link:${uid}`}, 0))`);
    const [student] = await tx.execute<{ id: string; playUserId: string | null; year: number | null; saceFolder: string | null }>(sql`
      select id, profile->>'playUserId' as "playUserId", (profile->>'year')::int as year, profile->>'saceFolder' as "saceFolder"
      from classes_accounts
      where profile->'playLink'->>'hash' = ${hash} and (profile->'playLink'->>'expires')::bigint > ${Date.now()}
        and profile->>'role' = 'student' and coalesce(profile->>'disabled', 'false') <> 'true'
      for update`);
    if (!student) throw new HTTPException(410, { message: 'This link has expired or was already used. Open Practise on Play in Classes again.' });
    if (student.playUserId && student.playUserId !== uid) throw conflict('This Classes account is already linked to another Stemina account.');
    const [other] = await tx.execute<{ id: string }>(sql`select id from classes_accounts where profile->>'playUserId' = ${uid} and id <> ${student.id}`);
    if (other) throw conflict('Your Stemina account is already linked to another Classes account.');
    await tx.execute(sql`update classes_accounts set profile = (profile - 'playLink') || jsonb_build_object('playUserId', ${uid}::text) where id = ${student.id}`);
    const [p] = await tx.select({ schoolYear: profiles.schoolYear, state: profiles.state }).from(profiles).where(eq(profiles.userId, uid));
    if (p && p.schoolYear == null && student.year != null && student.year >= 7 && student.year <= 12)
      await tx
        .update(profiles)
        .set({ schoolYear: student.year, ...(p.state == null && student.saceFolder ? { state: 'SA' } : {}) })
        .where(eq(profiles.userId, uid));
  });
  return c.json({ linked: true } satisfies ClassesLinkResult);
});
