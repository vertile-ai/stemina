import type { Assessment } from '@app/shared';
// Owner: workstream A (tutoring request form). Staff with `tutoring.manage` read and update requests.
import { boolean, index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from './auth';

export const tutoringRequests = pgTable(
  'tutoring_requests',
  {
    id: text('id').primaryKey(),
    tutorId: text('tutor_id').references(() => user.id, { onDelete: 'set null' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseIds: jsonb('course_ids').$type<string[]>().notNull(),
    times: jsonb('times').$type<string[]>().notNull(),
    email: text('email').notNull(),
    parentEmail: text('parent_email'),
    notes: text('notes'),
    shareMastery: boolean('share_mastery').notNull().default(true),
    status: text('status').$type<'new' | 'contacted' | 'matched' | 'closed'>().notNull().default('new'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('tutoring_requests_status_idx').on(t.status, t.createdAt)],
);

/** A teacher-authored Play assessment for one matched learner. Classes records are separate. */
export const playAssessments = pgTable('play_assessments', {
  id: text('id').primaryKey(),
  teacher: text('teacher').notNull().references(() => user.id, { onDelete: 'cascade' }),
  student: text('student').notNull().references(() => user.id, { onDelete: 'cascade' }),
  record: jsonb('record').$type<Assessment>().notNull(),
});

// A finished export binds one printed copy token to one exact PDF.
export const worksheetCopies = pgTable('worksheet_copies', {
  tokenHash: text('token_hash').primaryKey(),
  digest: text('digest').notNull(),
});
