// Local development accounts only.
import { LEARNER_ORG } from '@app/shared';
import { eq } from 'drizzle-orm';
import { createLogin } from './auth';
import { seedBase } from './setup';
import { db, sql } from './db';
import { ensureProfile } from './lib/progress';
import { members, user } from './schema';

const password = process.env.TEST_ACCOUNT_PASSWORD;
if (process.env.NODE_ENV === 'production') throw new Error('seed.ts creates test sign-ins with a shared password; production uses src/release.ts');
if (!password) throw new Error('Set TEST_ACCOUNT_PASSWORD in apps/server/.env');

await seedBase();

/** A sign-in with a role; returns its user id. Existing sign-ins are kept (their role is updated). */
async function login(email: string, name: string, roleKey: string) {
  const [existing] = await db.select().from(user).where(eq(user.email, email));
  const id = existing?.id ?? (await createLogin(email, name, password!));
  await db.insert(members).values({ userId: id, orgId: LEARNER_ORG.id, roleKey }).onConflictDoUpdate({ target: members.userId, set: { orgId: LEARNER_ORG.id, roleKey } });
  await ensureProfile(id, email);
  console.log(`${existing ? 'kept' : 'created'} ${email} (${roleKey})`);
  return id;
}

await login('owner@test.com', 'Test Owner', 'owner');
await login('tutor@test.com', 'Test Tutor', 'tutor');

await login('learner@test.com', 'Test Learner', 'learner');
await sql.end();
