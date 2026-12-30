// Owner: audit. One append-only log of who did what, shared by Play and Classes (both write to this Postgres).
// Writers: src/lib/audit.ts (Play) and apps/classes-server/audit.mjs (Classes), both on apps/classes-server/audit-core.mjs.
// The migration adds a trigger that refuses UPDATE and refuses DELETE outside the retention job (docs/user-activity-audit-plan.md).
import { index, integer, jsonb, pgTable, text, timestamp, bigint } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const auditEvents = pgTable(
  'audit_events',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    /** Server time. Always set by the database, never by a client. */
    ts: timestamp('ts', { withTimezone: true }).notNull().defaultNow(),
    app: text('app').$type<'play' | 'classes'>().notNull(),
    /** A dotted name from the registry in audit-core.mjs, e.g. `auth.login`, `homework.submit`. */
    action: text('action').notNull(),
    /** The person doing it: Play user.id or classes_accounts.id. Null for a failed or anonymous attempt. */
    actorId: text('actor_id'),
    /** Their role when they did it (learner, student, teacher, parent, ...). */
    actorRole: text('actor_role'),
    /** Whose data it touched, when that is someone else (the student of a record a teacher opened). */
    subjectId: text('subject_id'),
    targetType: text('target_type'),
    targetId: text('target_id'),
    /** ok | denied (401/403) | error (everything else that failed). */
    outcome: text('outcome').$type<'ok' | 'denied' | 'error'>().notNull().default('ok'),
    status: integer('status'),
    /** Play session.id, classes session hash prefix, or `b:` + hash prefix of a bearer token. Never a token. */
    sessionRef: text('session_ref'),
    ip: text('ip'),
    userAgent: text('user_agent'),
    requestId: text('request_id'),
    /** Route template, e.g. `/api/classes/:id/submit`. Never a URL with a query string. */
    route: text('route'),
    /** Allow-listed facts about the action (counts, flags, ids). Never answers, tokens, passwords or full emails. */
    meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
  },
  (t) => [
    index('audit_events_actor_idx').on(t.actorId, t.ts),
    index('audit_events_subject_idx').on(t.subjectId, t.ts),
    index('audit_events_action_idx').on(t.app, t.action, t.ts),
    index('audit_events_target_idx').on(t.targetType, t.targetId, t.ts),
  ],
);
