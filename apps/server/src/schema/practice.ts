// Owner: workstream C (practice, question bank, marking). The Arena (workstream D) reads `questions` where
// arena = true; it never writes them. Rows of `questions` are loaded from /content by `pnpm content:load`.
import { boolean, index, integer, jsonb, pgTable, real, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import type { AttemptResponse, MarkingStep, MinaStoredBlock, PracticeSummary, QuestionBody, QuestionFeedbackReason, QuestionKind, QuestionVote, StepResult } from '@app/shared';
import { user } from './auth';
import { courses, concepts, topics } from './catalog';

export const questions = pgTable(
  'questions',
  {
    id: text('id').primaryKey(), // 'chemistry/DEMO3/units'
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id, { onDelete: 'cascade' }),
    conceptId: text('concept_id')
      .notNull()
      .references(() => concepts.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<QuestionKind>().notNull(),
    /** 1 (warm-up) … 5 (exam-hard). Practice picks around the learner's mastery; Arena uses 2–4. */
    difficulty: integer('difficulty').notNull().default(2),
    marks: integer('marks').notNull().default(1),
    /** Markdown + $KaTeX$. */
    stem: text('stem').notNull(),
    /** Kind-specific data: options and answer for mcq, value/tolerance/unit for numeric, model answer for worked. */
    body: jsonb('body').$type<QuestionBody>().notNull(),
    /** The marking scheme, one entry per mark-bearing step ("Moles → concentration"). */
    steps: jsonb('steps').$type<MarkingStep[]>().notNull().default([]),
    hints: jsonb('hints').$type<string[]>().notNull().default([]),
    solution: text('solution').notNull().default(''),
    /** Short enough and single-answer, so it can be a 20-second Arena round. */
    arena: boolean('arena').notNull().default(false),
    source: text('source'), // 'Stemina original', 'Adapted from …'
    /** Elo difficulty b_q (lib/recommend/elo.ts): seeded 0.8·(difficulty − 3) by content:load, then moved by every
     *  practice answer. content:load keeps it once elo_n > 0. */
    eloB: real('elo_b').notNull().default(0),
    eloN: integer('elo_n').notNull().default(0),
  },
  (t) => [index('questions_concept_idx').on(t.conceptId, t.difficulty), index('questions_course_arena_idx').on(t.courseId, t.arena)],
);

/** A practice set: 5 questions by default, picked when the set starts. */
export const practiceSessions = pgTable(
  'practice_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    /** Null for a mixed set across the course ("weak spots first"). */
    conceptId: text('concept_id').references(() => concepts.id, { onDelete: 'set null' }),
    mode: text('mode').$type<'adaptive' | 'concept' | 'review' | 'challenge'>().notNull(),
    questionIds: jsonb('question_ids').$type<string[]>().notNull(),
    hintsAllowed: integer('hints_allowed').notNull().default(2),
    /** Hints shown so far, by question id. */
    hintsUsed: jsonb('hints_used').$type<Record<string, number>>().notNull().default({}),
    xpEarned: integer('xp_earned').notNull().default(0),
    startedAt: timestamp('started_at').notNull().defaultNow(),
    completedAt: timestamp('completed_at'),
    /** Written by …/finish: what the end screen shows. */
    summary: jsonb('summary').$type<PracticeSummary>(),
  },
  (t) => [index('practice_sessions_user_idx').on(t.userId, t.startedAt)],
);

export const attempts = pgTable(
  'attempts',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id').references(() => practiceSessions.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    questionId: text('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    response: jsonb('response').$type<AttemptResponse>().notNull(),
    correct: boolean('correct').notNull(),
    marksAwarded: integer('marks_awarded').notNull(),
    marksTotal: integer('marks_total').notNull(),
    stepResults: jsonb('step_results').$type<StepResult[]>().notNull().default([]),
    hintsUsed: integer('hints_used').notNull().default(0),
    /** The option picked (mcq tiles), for spotting a repeated wrong choice. */
    choice: integer('choice'),
    timeMs: integer('time_ms'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  // One attempt per question in a set: a double submit (two taps, a retried request) cannot record it twice.
  (t) => [index('attempts_user_idx').on(t.userId, t.createdAt), uniqueIndex('attempts_session_question_idx').on(t.sessionId, t.questionId)],
);

/** Mina messages: the asides in practice and lessons and the Ask Mina page. Context says where the learner asked from. */
export const minaMessages = pgTable(
  'mina_messages',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    context: jsonb('context').$type<{ lessonId?: string; questionId?: string; sessionId?: string; attachments?: import('../lib/mina-attachments').MinaAttachment[] }>().notNull().default({}),
    role: text('role').$type<'user' | 'mina'>().notNull(),
    text: text('text').notNull(),
    /** AI replies only: LLM tokens used and the REP charged for them. */
    tokens: integer('tokens'),
    repCost: integer('xp_cost'),
    /** Ask Mina (routes/mina.ts) only: the conversation, and Mina's typed blocks with answers (and the learner's pick). */
    conversationId: text('conversation_id'),
    blocks: jsonb('blocks').$type<(MinaStoredBlock & { choice?: number })[]>(),
    /** Ask Mina, Mina's rows: the bank concept the conversation is about (tagged on its first turn, carried forward), so
     *  its question blocks are served from that concept's questions. Null when the conversation maps to no concept. */
    conceptId: text('concept_id').references(() => concepts.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('mina_messages_user_idx').on(t.userId, t.createdAt)],
);

/**
 * A learner's thumbs up or down on a question, once its answer was shown. One row per person per question in each
 * app (a re-vote updates it), kept for filtering questions later and as training data. Play: `question_id` is
 * `questions.id`, `user_id` is `user.id`, context `{ sessionId }`. Classes (apps/classes-server): `question_id` is the
 * bank id or `${recordId}:${index}`, `user_id` is `classes_accounts.id`, context `{ recordId, index, subject?, topic? }`.
 * No foreign keys: the two apps' ids live in different tables.
 */
export const questionFeedback = pgTable(
  'question_feedback',
  {
    id: text('id').primaryKey(),
    app: text('app').$type<'play' | 'classes'>().notNull(),
    questionId: text('question_id').notNull(),
    userId: text('user_id').notNull(),
    vote: text('vote').$type<QuestionVote>().notNull(),
    /** Down votes only: QUESTION_FEEDBACK_REASONS codes. */
    reasons: jsonb('reasons').$type<QuestionFeedbackReason[]>().notNull().default([]),
    comment: text('comment'),
    context: jsonb('context').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('question_feedback_user_idx').on(t.app, t.userId, t.questionId), index('question_feedback_question_idx').on(t.app, t.questionId, t.vote)],
);

/** Every item the recommender served (docs/recommender-plan.md section 6): one row per question in a practice set or
 *  Ask Mina bank question, with what the model predicted, so later phases can join it to `attempts` and evaluate. */
export const recommendationLog = pgTable(
  'recommendation_log',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** 'practice:adaptive', 'practice:concept', 'practice:review', 'practice:challenge', 'mina'. */
    surface: text('surface').notNull(),
    /** The practice set the item was served in (practice_sessions.id); null for Mina. */
    sessionId: text('session_id'),
    itemId: text('item_id').notNull(),
    rank: integer('rank').notNull(),
    pCorrect: real('p_correct').notNull(),
    score: real('score').notNull(),
    reason: text('reason').notNull(),
    servedAt: timestamp('served_at').notNull().defaultNow(),
  },
  (t) => [index('recommendation_log_user_idx').on(t.userId, t.servedAt)],
);
