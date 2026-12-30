// Owner: workstream D (game systems). Companion definitions are code (COMPANIONS in packages/shared); this is
// what each learner has. Companions are earned by learning, never sold: no price column, on purpose.
import { integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from './auth';

export const userCompanions = pgTable(
  'user_companions',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    companionId: text('companion_id').notNull(), // 'platypus'
    /** Progress toward the unlock goal in COMPANIONS (dot points mastered, streak days, friends beaten …). */
    progress: integer('progress').notNull().default(0),
    unlockedAt: timestamp('unlocked_at'),
    /** The learner's own name for this companion; null means DEFAULT_COMPANION_NAME. */
    name: text('name'),
  },
  (t) => [primaryKey({ columns: [t.userId, t.companionId] })],
);
