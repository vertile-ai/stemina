// Email preferences and suppressions for every Stemina email (Play and Classes), keyed by sha256(lower(trim(email))) so
// no plain address is stored. Readers and writers: apps/classes-server/email-core.mjs (canSend before each send, the
// unsubscribe and preference pages, the Resend webhook in src/routes/email.ts).
import { sql } from 'drizzle-orm';
import { bigserial, boolean, check, index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const emailPreferences = pgTable('email_preferences', {
  emailHash: text('email_hash').primaryKey(),
  // { [category]: false } turns a category off (security, invitations, family_requests, reminders); missing = on.
  categories: jsonb('categories').notNull().default({}),
  unsubscribedAll: boolean('unsubscribed_all').notNull().default(false),
  updatedVia: text('updated_via').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Addresses Resend reported as a hard bounce or spam complaint. Nothing is sent to them.
export const emailSuppressions = pgTable('email_suppressions', {
  emailHash: text('email_hash').primaryKey(),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// One row per email send attempt by Classes and Play, whatever the outcome (apps/classes-server/email-log.mjs writes it,
// best effort; `pnpm email:failures` reads it; docs/email.md "Send log"). Same privacy rule as above: the recipient is
// kept as its emailHash plus a masked form (a*****@gmail.com) and, when known, the Classes account / Play user id.
export const emailSendLog = pgTable('email_send_log', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  app: text('app').notNull(), // classes | play
  category: text('category'), // email-core.mjs CATEGORIES
  template: text('template'), // family_invitation, due_reminder, class_reminder, play_invite, ...
  recipientHash: text('recipient_hash').notNull(),
  recipientMasked: text('recipient_masked').notNull(),
  isTest: boolean('is_test').notNull().default(false), // the E2E test inbox or QA addresses
  accountId: text('account_id'),
  provider: text('provider').notNull(),
  status: text('status').notNull(),
  providerMessageId: text('provider_message_id'),
  errorCode: text('error_code'),
  errorMessage: text('error_message'),
  requestId: text('request_id'),
}, (t) => [
  index('email_send_log_created_at_idx').on(t.createdAt),
  index('email_send_log_problems_idx').on(t.createdAt).where(sql`${t.status} in ('failed', 'rejected_quota')`),
  check('email_send_log_status_check', sql`${t.status} in ('sent', 'failed', 'rejected_quota', 'skipped_unsubscribed', 'blocked_test_guard')`),
  check('email_send_log_provider_check', sql`${t.provider} in ('resend', 'gmail_smtp', 'none')`),
]);
