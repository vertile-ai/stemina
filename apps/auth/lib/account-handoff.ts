import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import { db } from './db';
import { verification } from './schema';

const PREFIX = 'account-handoff:';
const TTL_MS = 5 * 60 * 1000;
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

/** Create a one-use browser handoff for an already fresh product access token. */
export async function createAccountHandoff(userId: string) {
  const token = randomBytes(32).toString('base64url');
  await db.insert(verification).values({
    id: randomUUID(),
    identifier: PREFIX + digest(token),
    value: userId,
    expiresAt: new Date(Date.now() + TTL_MS),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  return token;
}

/** Exactly one request can exchange a live handoff for its user ID. */
export async function consumeAccountHandoff(token: string) {
  if (!token) return null;
  const [row] = await db.delete(verification)
    .where(and(eq(verification.identifier, PREFIX + digest(token)), gt(verification.expiresAt, new Date())))
    .returning({ userId: verification.value });
  return row?.userId ?? null;
}
