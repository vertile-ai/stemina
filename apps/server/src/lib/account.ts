// Deleted accounts (user.deleted_at, set by DELETE /api/account) and the person's current contact email.
import { ACCOUNT_DELETED, ACCOUNT_DELETED_MESSAGE } from '@app/shared';
import { type AnyColumn, and, eq, sql } from 'drizzle-orm';
import { db } from '../db';
import { account, user } from '../schema';

export { ACCOUNT_DELETED, ACCOUNT_DELETED_MESSAGE };

/** True for a row whose user id is not a deleted account. Add it to any query that shows people to other learners. */
export const notDeleted = (userId: AnyColumn) =>
  sql`not exists (select 1 from "user" du where du.id = ${userId} and du.deleted_at is not null)`;

export async function isDeleted(userId: string) {
  const [u] = await db.select({ deletedAt: user.deletedAt }).from(user).where(eq(user.id, userId));
  return !!u?.deletedAt;
}

/**
 * The person's current contact address: the Vertile identity's verified email when they have one (null after they
 * released their last address), else user.email. The internal no-email placeholder is never a contact.
 */
export async function contactEmail(userId: string, userEmail: string): Promise<string | null> {
  const [identity] = await db.select({ email: account.identityEmail }).from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'vertile')))
    .limit(1);
  const email = identity ? identity.email : userEmail;
  return email && !email.endsWith('@no-email.invalid') ? email : null;
}
