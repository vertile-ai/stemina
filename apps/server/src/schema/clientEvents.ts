// Owner: audit. What the browser reports about use of the apps (page views, clicks, key actions, errors), shared by Play
// and Classes. These client-reported events are purged after 30 days. They are separate from the append-only
// audit_events log and must never be mistaken for evidence of what a person did.
// The server stamps who, when and from where; the browser only supplies a registered event name and registered props
// (apps/classes-server/events-core.mjs). Writers: src/routes/events.ts (Play) and server.mjs (Classes).
import { bigint, index, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const clientEvents = pgTable(
  'client_events',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    /** Server time on arrival: the only time queries should trust. */
    ts: timestamp('ts', { withTimezone: true }).notNull().defaultNow(),
    /** The browser's clock when it happened, if within a day of ours. For ordering inside a visit. */
    clientTs: timestamp('client_ts', { withTimezone: true }),
    app: text('app').$type<'play' | 'classes'>().notNull(),
    /** A name from CLIENT_EVENTS in events-core.mjs: page_view, click, js_error, mina_send, ... */
    name: text('name').notNull(),
    /** From the session, never from the request body. Null before sign-in. */
    actorId: text('actor_id'),
    actorRole: text('actor_role'),
    /** One tab's visit (random, per browser tab, renewed after 30 idle minutes). */
    visitId: text('visit_id').notNull(),
    sessionRef: text('session_ref'),
    /** The route, without query or hash (Classes: the screen name only). */
    path: text('path'),
    /** Order of the event within its visit, from the browser. */
    seq: integer('seq'),
    ip: text('ip'),
    userAgent: text('user_agent'),
    /** Registered props only: labels (60 chars), counts, durations, ids. Never typed text, answers or page content. */
    props: jsonb('props').$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
  },
  (t) => [
    index('client_events_actor_idx').on(t.actorId, t.ts),
    index('client_events_visit_idx').on(t.visitId, t.ts),
    index('client_events_name_idx').on(t.app, t.name, t.ts),
    index('client_events_ts_idx').on(t.ts),
  ],
);
