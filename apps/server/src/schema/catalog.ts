// Owner: workstream B (Learn + content). The course catalogue and the text teaching content.
// Rows are written by `pnpm content:load` from /content (see docs/content.md); never edited by hand in the DB.
//
//   courses ─< topics ─< dimensions ─< concepts ─< lessons
//
// A course is one subject area of the public catalogue (packages/content/topics.ts): 'mathematics', 'physics',
// 'chemistry', 'biology'. Topics are the catalogue's topics (Arena scopes use them), each with one dimension (its row
// on the mastery map); concepts are the dot points under them (code "C2.2b").
// Concepts were called skills until Nov 2026 (migration 0026_concept_rename), renamed so they are not confused with agent
// skills (SKILL.md). The API still accepts the old names from older clients: /api/skills/:id, ?skill=, skillId, mode 'skill'.
import { index, integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core';
import type { LessonSection, SubjectArea } from '@app/shared';

export const courses = pgTable('courses', {
  id: text('id').primaryKey(), // 'chemistry'
  name: text('name').notNull(), // 'Chemistry', 'Mathematics'
  shortName: text('short_name').notNull(), // 'Chemistry', 'Maths'
  area: text('area').$type<SubjectArea>().notNull(),
  /** Ranked Arena scopes besides the whole course (mathematics: one per strand, 'Calculus'), as topic numbers. */
  arenaScopes: jsonb('arena_scopes').$type<{ label: string; hint: string; topics: number[] }[]>().notNull().default([]),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const topics = pgTable(
  'topics',
  {
    id: text('id').primaryKey(), // 'chemistry/t6'
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    name: text('name').notNull(), // 'Equilibrium'
  },
  (t) => [index('topics_course_idx').on(t.courseId, t.number)],
);

export const dimensions = pgTable(
  'dimensions',
  {
    id: text('id').primaryKey(), // 'chemistry/equilibrium'
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id, { onDelete: 'cascade' }),
    name: text('name').notNull(), // 'Equilibrium'
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('dimensions_course_idx').on(t.courseId, t.sortOrder)],
);

export const concepts = pgTable(
  'concepts',
  {
    id: text('id').primaryKey(), // 'chemistry/C2.2b'
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    dimensionId: text('dimension_id')
      .notNull()
      .references(() => dimensions.id, { onDelete: 'cascade' }),
    code: text('code').notNull(), // 'C2.2b', shown in the mastery map
    name: text('name').notNull(), // 'Calculating Kc and comparing with Q'
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('concepts_dimension_idx').on(t.dimensionId, t.sortOrder), index('concepts_course_idx').on(t.courseId)],
);

/** Text lessons: ordered sections of Markdown with $KaTeX$ maths, plus worked examples and a check-in. */
export const lessons = pgTable(
  'lessons',
  {
    id: text('id').primaryKey(), // 'chemistry/le-chatelier'
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    conceptId: text('concept_id')
      .notNull()
      .references(() => concepts.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    summary: text('summary').notNull().default(''),
    minutes: integer('minutes').notNull().default(10),
    xp: integer('xp').notNull().default(120),
    sections: jsonb('sections').$type<LessonSection[]>().notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('lessons_concept_idx').on(t.conceptId, t.sortOrder), index('lessons_course_idx').on(t.courseId)],
);
