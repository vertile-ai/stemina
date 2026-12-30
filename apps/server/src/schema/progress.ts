// Owner: workstream A (profile, onboarding, dashboard, XP, streaks, quests). Shared reads by every workstream;
// write through apps/server/src/lib/progress.ts (awardXp, recordStudy) so XP, levels and streaks stay consistent.
import type { Skin, SubjectArea } from '@app/shared';
import { boolean, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { lessons } from './catalog';

/** One per sign-in, created on sign-up. Onboarding fills school, school year and interest topics. */
export const profiles = pgTable('profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  /** Public name in the Arena and leaderboards ('alex_k'). Unique, lower case. */
  handle: text('handle').notNull().unique(),
  /** Friends add each other by this code only (no search). */
  friendCode: text('friend_code').notNull().unique(),
  region: text('region').$type<'au' | 'intl'>(),
  /** Course ids: the four area courses (AREA_COURSE_IDS) for everyone. */
  courseIds: jsonb('course_ids').$type<string[]>().notNull().default([]),
  /** Australian state for the state leaderboard ('SA'); from the school directory at onboarding, editable. */
  state: text('state'),
  schoolId: text('school_id'),
  schoolName: text('school_name'),
  schoolDirectoryId: integer('school_directory_id'),
  schoolYear: integer('school_year'),
  /** Subjects picked at onboarding (SubjectArea). */
  interestAreas: jsonb('interest_areas').$type<SubjectArea[]>().notNull().default([]),
  /** Coarse topics picked at onboarding ('mathematics/calculus', 'physics/motion'): lib/interests.ts. */
  interestTopicIds: jsonb('interest_topic_ids').$type<string[]>().notNull().default([]),
  /** Senior subjects (SENIOR_SUBJECTS ids in packages/shared/src/curriculum.ts) of the state's system, Years 11–12. */
  seniorSubjectIds: jsonb('senior_subject_ids').$type<string[]>().notNull().default([]),
  equippedCompanionId: text('equipped_companion_id'),
  /** How Mina's AI answers are phrased (TUTOR_STYLES in packages/shared). The rule-based answers ignore it. */
  tutorStyle: text('tutor_style').$type<'coach' | 'socratic' | 'direct'>().notNull().default('coach'),
  /** Lifetime earned XP: levels, leaderboards and quests. Never decreases. */
  xp: integer('xp').notNull().default(0),
  /** Reputation for Mina. New accounts start with 200 REP and earn one REP per XP awarded.
   * The existing database columns hold only AI credits and fractions, never level progress. */
  repBalance: integer('xp_balance').notNull().default(200),
  /** Millionths of a REP carried into the next charge. */
  repSpendCarryMicro: integer('xp_spend_carry_micro').notNull().default(0),
  streakDays: integer('streak_days').notNull().default(0),
  longestStreak: integer('longest_streak').notNull().default(0),
  lastStudyDay: date('last_study_day'),
  /** IANA zone used to decide which day a study session counts toward (streaks). Set from the browser. */
  timeZone: text('time_zone').notNull().default('Australia/Adelaide'),
  theme: text('theme').$type<'dark' | 'light' | 'system'>().notNull().default('system'),
  skin: text('skin').$type<Skin>().notNull().default('classic'),
  onboardedAt: timestamp('onboarded_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

/** Every XP grant, for audit and the weekly stats. `ref` points at what earned it (lesson id, session id …). */
export const xpEvents = pgTable(
  'xp_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    amount: integer('amount').notNull(),
    reason: text('reason').$type<'lesson' | 'practice' | 'arena' | 'quest' | 'streak' | 'bonus'>().notNull(),
    ref: text('ref'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('xp_events_user_idx').on(t.userId, t.createdAt)],
);

/** One row per learner per local day they studied: drives streaks and the "This week" chart. */
export const studyDays = pgTable(
  'study_days',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    day: date('day').notNull(),
    minutes: integer('minutes').notNull().default(0),
    questions: integer('questions').notNull().default(0),
    xp: integer('xp').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

/** Daily and weekly quests. Definitions are code (QUESTS in packages/shared); this is each learner's progress. */
export const userQuests = pgTable(
  'user_quests',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    questKey: text('quest_key').notNull(),
    periodStart: date('period_start').notNull(),
    progress: integer('progress').notNull().default(0),
    goal: integer('goal').notNull(),
    claimedAt: timestamp('claimed_at'),
  },
  (t) => [primaryKey({ columns: [t.userId, t.questKey, t.periodStart] })],
);

/** Lesson progress: which section the learner reached, and when they finished. */
export const lessonProgress = pgTable(
  'lesson_progress',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    sectionIndex: integer('section_index').notNull().default(0),
    percent: integer('percent').notNull().default(0),
    completedAt: timestamp('completed_at'),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
    /** Check-in answers inside the lesson, keyed by section index. */
    checks: jsonb('checks').$type<Record<string, { correct: boolean }>>().notNull().default({}),
    bookmarked: boolean('bookmarked').notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lessonId] }), index('lesson_progress_user_idx').on(t.userId, t.updatedAt)],
);

/** Australian Schools List and international GeoNames schools, independent of Arena teams. */
export const schoolDirectory = pgTable('school_directory', {
  id: integer('id').primaryKey(),
  name: text('name').notNull(),
  region: text('region').notNull(),
  country: text('country').notNull(),
  suburb: text('suburb'),
  searchName: text('search_name'),
  aliases: text('aliases').array(),
  priority: integer('priority').notNull().default(0),
}, (t) => [
  index('school_directory_name_trgm').using('gin', t.name.op('gin_trgm_ops')),
  index('school_directory_suburb').on(t.suburb),
]);
