// Owner: workstream C (practice, marking, mastery). Every other workstream changes mastery through
// apps/server/src/lib/mastery.ts (applyMastery), never by writing these tables directly.
import { boolean, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp } from 'drizzle-orm/pg-core';
import type { CardInput } from 'ts-fsrs';
import { user } from './auth';
import { courses, concepts } from './catalog';

/** Mastery 0–100 per learner per concept. No row = not started ("New" in the map). */
export const conceptMastery = pgTable(
  'concept_mastery',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    conceptId: text('concept_id')
      .notNull()
      .references(() => concepts.id, { onDelete: 'cascade' }),
    score: integer('score').notNull(),
    /** Evidence count, so early results move the score more than late ones. */
    evidence: integer('evidence').notNull().default(0),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.conceptId] })],
);

/** Why a mastery score moved ("3 Nov, Arena match, +3"): the evidence list in the mastery side panel. */
export const masteryEvents = pgTable(
  'mastery_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    conceptId: text('concept_id')
      .notNull()
      .references(() => concepts.id, { onDelete: 'cascade' }),
    source: text('source').$type<'practice' | 'arena' | 'lesson' | 'chat' | 'tutor'>().notNull(),
    ref: text('ref'),
    delta: integer('delta').notNull(),
    scoreAfter: integer('score_after').notNull(),
    /** Short diagnosis shown with the concept ("Marks slip when you swap Kc and Q"). */
    note: text('note'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('mastery_events_user_concept_idx').on(t.userId, t.conceptId, t.createdAt)],
);

// The recommender's Elo learner model (lib/recommend/elo.ts, docs/recommender-plan.md section 4), updated on every
// practice answer. Internal only: the learner-facing number stays concept_mastery.score.

/** Ability per learner per course (θ_c). No row = 0 with no evidence. */
export const learnerAbility = pgTable(
  'learner_ability',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    theta: real('theta').notNull().default(0),
    /** Answers counted so far: the update step shrinks as it grows. */
    n: integer('n').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.courseId] })],
);

/**
 * Offset per learner per concept (θ_k). Kept apart from concept_mastery: a mastery row means "started" with a score, and
 * mastery is only settled when a set is finished, while θ_k moves on every answer. No row = the calendar prior.
 */
export const conceptAbility = pgTable(
  'concept_ability',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    conceptId: text('concept_id')
      .notNull()
      .references(() => concepts.id, { onDelete: 'cascade' }),
    theta: real('theta').notNull(),
    n: integer('n').notNull().default(0),
    /**
     * FSRS review card (ts-fsrs `Card`, dates as ISO strings in JSON): one review per concept touched in a finished
     * practice set (lib/recommend/review.ts). Null = never reviewed. Here rather than on concept_mastery because it is
     * internal recommender state like θ_k, and the ranking reads both in the one query it already makes.
     */
    fsrs: jsonb('fsrs').$type<CardInput>(),
    /** The concept's mastery reached MASTERY.MASTERED after a reviewed set at least once ("mastered once" in w_due). */
    mastered: boolean('mastered').notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.userId, t.conceptId] })],
);
