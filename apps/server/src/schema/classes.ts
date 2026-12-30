import { sql } from "drizzle-orm";
import { bigint, boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

// Play's recommender finds the Classes student linked to a Play user by `profile->>'playUserId'`
// (apps/server/src/lib/recommend/classes.ts), and that student's records by `record->>'student'`.
export const classesAccounts = pgTable(
  "classes_accounts",
  {
    id: text("id").primaryKey(),
    profile: jsonb("profile").notNull(),
    keyHash: text("key_hash").notNull().unique(),
  },
  (t) => [index("classes_accounts_play_user_idx").on(sql`(${t.profile}->>'playUserId')`)],
);

export const classesRecords = pgTable(
  "classes_records",
  {
    id: text("id").primaryKey(),
    record: jsonb("record").notNull(),
  },
  (t) => [index("classes_records_student_idx").on(sql`(${t.record}->>'student')`)],
);

export const classesSessions = pgTable("classes_sessions", {
  hash: text("hash").primaryKey(),
  userId: text("user_id").notNull().references(() => classesAccounts.id),
  expires: bigint("expires", { mode: "number" }).notNull(),
});

export const classesLibraries = pgTable("classes_libraries", {
  folder: text("folder").primaryKey(),
  files: jsonb("files").notNull(),
});

// A student's lesson slot (weekly or one-off) and its per-date changes, as one JSON document.
export const classesSlots = pgTable("classes_slots", {
  id: text("id").primaryKey(),
  slot: jsonb("slot").notNull(),
});

// One question bank question (from a SACE bank file) as one JSON document; `pnpm classes:sync` replaces them all.
export const classesQuestions = pgTable("classes_questions", {
  id: text("id").primaryKey(),
  question: jsonb("question").notNull(),
});

// A homework cadence: a tutor's recurring homework for one student. `config` holds { daysOfWeek: [1..7, Monday = 1],
// publishTime: "HH:MM", timezone, questionCount, title }. Dates are YYYY-MM-DD in the cadence's timezone.
export const classesCadences = pgTable(
  "classes_cadences",
  {
    id: text("id").primaryKey(),
    teacherId: text("teacher_id").notNull().references(() => classesAccounts.id, { onDelete: "cascade" }),
    studentId: text("student_id").notNull().references(() => classesAccounts.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    config: jsonb("config").notNull(),
    startsOn: text("starts_on").notNull(),
    endsOn: text("ends_on"),
    paused: boolean("paused").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("classes_cadences_teacher_idx").on(t.teacherId), index("classes_cadences_student_idx").on(t.studentId)],
);

// One row per published occurrence, so a cadence publishes each date at most once however often the scheduler runs.
// record_id is kept without a foreign key: deleting the homework must not make the scheduler publish that date again.
export const classesCadenceRuns = pgTable(
  "classes_cadence_runs",
  {
    cadenceId: text("cadence_id").notNull().references(() => classesCadences.id, { onDelete: "cascade" }),
    publishDate: text("publish_date").notNull(),
    recordId: text("record_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.cadenceId, t.publishDate] })],
);

// Lesson usage tracking: when a scheduled lesson's end time passes, it counts toward tuition hours.
// Each row tracks one lesson occurrence. Status progresses: pending (< 2 days after end) → completed (≥ 2 days).
// Admins can edit/delete any record; non-admins can only edit pending ones.
export const classesLessonUsage = pgTable(
  "classes_lesson_usage",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id").notNull().references(() => classesAccounts.id, { onDelete: "cascade" }),
    slotId: text("slot_id").notNull(),
    lessonDate: text("lesson_date").notNull(),
    lessonEndTime: timestamp("lesson_end_time", { withTimezone: true }).notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    status: text("status").notNull().$type<"pending" | "completed">(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("classes_lesson_usage_student_idx").on(t.studentId),
    index("classes_lesson_usage_slot_date_idx").on(t.slotId, t.lessonDate),
  ],
);
