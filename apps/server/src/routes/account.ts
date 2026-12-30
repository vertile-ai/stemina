// The signed-in person's own account: closing it (erased 30 days later) and their reminder emails.
//   DELETE /api/account          learners only: sets user.deleted_at, ends every session, leaves the Arena queue
//   GET    /api/email-reminders  { on, email } for the current contact address
//   PUT    /api/email-reminders  { on }
import { type EmailReminders, LEARNER_ROLE } from '@app/shared';
import { eq, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { emailHash, readPreferences, savePreferences } from '../../../classes-server/email-core.mjs';
import { auth } from '../auth';
import { type AppEnv, badRequest, jsonBody } from '../context';
import { db, sql } from '../db';
import { contactEmail } from '../lib/account';
import { audited } from '../lib/audit';
import { arenaQueue, session, user } from '../schema';

export const accountRoute = new Hono<AppEnv>();

// Every other row (learning records, matches, friendships) stays for ACCOUNT_ERASE_DAYS, so support can bring the account
// back by clearing deleted_at; then `pnpm accounts:erase` erases it all. Until then Vertile's identity is not deleted: signing in again finds this account and is refused (auth.ts).
accountRoute.delete('/account', audited({ action: 'account.delete', record: {} }), async (c) => {
  const m = c.get('member');
  if (m.role.key !== LEARNER_ROLE) return c.json({ error: 'Contact hello@stemina.com.au to close a staff account.' }, 403);
  await db.transaction(async (tx) => {
    await tx.update(user).set({ deletedAt: new Date() }).where(eq(user.id, m.user.id));
    await tx.delete(session).where(eq(session.userId, m.user.id));
    // Their own place in the queue, and challenges friends sent them.
    await tx.delete(arenaQueue).where(or(eq(arenaQueue.userId, m.user.id), eq(arenaQueue.friendId, m.user.id)));
  });
  // The browser's session cookie now names a deleted session: drop it too.
  const cookie = (await auth.$context).authCookies.sessionToken;
  c.header('Set-Cookie', `${cookie.name}=; Path=/; HttpOnly; SameSite=${cookie.attributes.sameSite ?? 'Lax'}; Max-Age=0${cookie.attributes.secure ? '; Secure' : ''}`);
  return c.json({ ok: true });
});

// Only the reminders category: turning off account and sign-in emails here would stop sign-in codes.
accountRoute.get('/email-reminders', async (c) => {
  const m = c.get('member');
  const email = await contactEmail(m.user.id, m.user.email);
  if (!email) return c.json<EmailReminders>({ on: false, email: null });
  const prefs = await readPreferences(sql, emailHash(email));
  return c.json<EmailReminders>({ on: prefs.categories.reminders, email });
});

accountRoute.put('/email-reminders', async (c) => {
  const m = c.get('member');
  const { on } = await jsonBody<{ on: boolean }>(c);
  if (typeof on !== 'boolean') throw badRequest('on must be true or false');
  const email = await contactEmail(m.user.id, m.user.email);
  if (!email) throw badRequest('Add a sign-in email first');
  const hash = emailHash(email);
  // An old "unsubscribe from everything" covers sign-in emails too. Switching reminders on clears it, so account emails
  // are kept off explicitly: only what was asked for comes back.
  const { all } = await readPreferences(sql, hash);
  if (on && all) await savePreferences(sql, hash, { categories: { reminders: true, security: false }, clearAll: true }, 'play-settings');
  else await savePreferences(sql, hash, { categories: { reminders: on } }, 'play-settings');
  return c.json<EmailReminders>({ on, email });
});
