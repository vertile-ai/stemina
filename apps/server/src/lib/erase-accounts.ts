// Erases for good the learner accounts that were closed (user.deleted_at, DELETE /api/account) ACCOUNT_ERASE_DAYS ago:
// everything Play holds about the person, and their identity in the sign-in service's own database. Run by hand:
// src/erase-accounts.ts.
//
// Kept on purpose: the email hash in email_preferences and email_suppressions (what they told us not to send, shared with
// Classes), daily sign-up totals, and one account.erase audit event with the old user id.
import { ACCOUNT_ERASE_DAYS, LEARNER_ROLE } from '@app/shared';
import { sql } from 'drizzle-orm';
import type { Sql } from 'postgres';
import { db } from '../db';
import { contactEmail } from './account';
import { recordAudit } from './audit';

// Learners only: a staff member's rows include other people's assessments.
const due = sql`u.deleted_at < (now() at time zone 'UTC') - make_interval(days => ${ACCOUNT_ERASE_DAYS})
  and exists (select 1 from members m where m.user_id = u.id and m.role_key = ${LEARNER_ROLE})`;

export async function dueAccounts() {
  return db.execute<{ id: string; email: string; closed: string }>(
    sql`select u.id, u.email, to_char(u.deleted_at, 'YYYY-MM-DD') as closed from "user" u where ${due} order by u.deleted_at`,
  );
}

/** Erases one due account. False when it is no longer due (support brought it back). `identities` is Play's sign-in database. */
export async function eraseAccount(id: string, identities: Sql): Promise<boolean> {
  const erased = await db.transaction(async (tx) => {
    // Locked, so support cannot bring the account back halfway through.
    const [u] = await tx.execute<{ email: string }>(sql`select u.email from "user" u where u.id = ${id} and ${due} for update`);
    if (!u) return false;
    const email = await contactEmail(id, u.email);
    const subs = await tx.execute<{ sub: string }>(sql`select account_id as sub from account where user_id = ${id} and provider_id = 'vertile'`);

    // Rows that hold the person without a foreign key to "user".
    await tx.execute(sql`delete from question_feedback where app = 'play' and user_id = ${id}`);
    await tx.execute(sql`delete from client_events where app = 'play' and actor_id = ${id}`);
    await tx.execute(sql`delete from email_send_log where app = 'play' and account_id = ${id}`);
    await tx.execute(sql`set local audit.purge = 'on'`); // audit_events_guard refuses deletes without it
    await tx.execute(sql`delete from audit_events where app = 'play' and actor_id = ${id}`);
    await tx.execute(sql`update invites set invitee_email = null where invitee_id = ${id} or lower(invitee_email) in (${u.email.toLowerCase()}, ${(email ?? u.email).toLowerCase()})`);
    await tx.execute(sql`update league_teams set roster_user_ids = roster_user_ids - ${id}::text where roster_user_ids @> to_jsonb(${id}::text)`);
    await tx.execute(sql`update classes_accounts set profile = profile - 'playUserId' where profile->>'playUserId' = ${id}`);
    // Everything else (profile, answers, Mina chats and files, matches, friendships, tutoring requests) cascades.
    await tx.execute(sql`delete from "user" where id = ${id}`);

    // The identity last: if this fails, the Play rows above roll back and the account can be erased on the next run.
    for (const { sub } of subs) {
      await identities.begin(async (auth) => {
        await auth`delete from verification where value = ${sub}`; // password-reset tokens
        await auth`delete from email_send_log where account_id = ${sub}`;
        await auth`delete from "user" where id = ${sub}`; // sessions, linked accounts, aliases and OAuth tokens cascade
      });
    }
    return true;
  });
  if (erased) await recordAudit({ action: 'account.erase', actorId: null, actorRole: 'system', targetType: 'account', targetId: id, outcome: 'ok' });
  return erased;
}
