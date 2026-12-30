// Owner: invite feature. Tracks user invitations and their status.
import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from './auth';

/** 
 * User invitations: shareable links or email invites.
 * Each row represents one invitation from an inviter to an invitee.
 */
export const invites = pgTable(
  'invites',
  {
    id: text('id').primaryKey(),
    /** The user who created the invite */
    inviterId: text('inviter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** The email address invited (optional, for email invites) */
    inviteeEmail: text('invitee_email'),
    /** The user who accepted the invite (set when they sign up) */
    inviteeId: text('invitee_id').references(() => user.id, { onDelete: 'set null' }),
    /** Short code for shareable invite links (e.g., 'ABC123') */
    inviteCode: text('invite_code').notNull().unique(),
    /** Status: 'pending', 'accepted', 'expired' */
    status: text('status').$type<'pending' | 'accepted' | 'expired'>().notNull().default('pending'),
    /** When the invite was created */
    createdAt: timestamp('created_at').notNull().defaultNow(),
    /** When the invite was accepted (if applicable) */
    acceptedAt: timestamp('accepted_at'),
  },
  (t) => [
    index('invites_inviter_idx').on(t.inviterId, t.createdAt),
    index('invites_invitee_idx').on(t.inviteeId),
    index('invites_code_idx').on(t.inviteCode),
  ],
);
