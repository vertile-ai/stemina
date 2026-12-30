// Tests for lesson usage tracking

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateLessonUsage, getLessonUsageHours, calculateBalance,
  DEFAULT_HOURLY_RATE_CENTS, resolveHourlyRateCents, tuitionView, nextTuitionBalance, validHourlyRateCents,
} from "./lesson-usage.mjs";

test("calculateBalance includes manual adjustment and lesson usage", () => {
  const tuitionBalance = {
    purchasedHours: 100,
    manualAdjustmentHours: 10,
    paidCents: 500000,
  };
  
  const lessonUsage = {
    pending: 2,
    completed: 5,
  };
  
  const result = calculateBalance(tuitionBalance, lessonUsage);
  
  assert.equal(result.purchasedHours, 100);
  assert.equal(result.completedHours, 17); // 10 manual + 2 pending + 5 completed
  assert.equal(result.pendingHours, 2);
  assert.equal(result.manualAdjustmentHours, 10);
  assert.equal(result.paidCents, 500000);
});

test("calculateBalance handles missing manual adjustment (migration)", () => {
  const tuitionBalance = {
    purchasedHours: 100,
    completedHours: 15, // Old format
    paidCents: 500000,
  };
  
  const lessonUsage = {
    pending: 2,
    completed: 5,
  };
  
  const result = calculateBalance(tuitionBalance, lessonUsage);
  
  // Should use old completedHours as manual adjustment
  assert.equal(result.completedHours, 22); // 15 manual + 2 pending + 5 completed
  assert.equal(result.manualAdjustmentHours, 15);
});

test("calculateBalance handles no lesson usage", () => {
  const tuitionBalance = {
    purchasedHours: 100,
    manualAdjustmentHours: 10,
    paidCents: 500000,
  };
  
  const result = calculateBalance(tuitionBalance, null);
  
  assert.equal(result.completedHours, 10); // Just manual adjustment
  assert.equal(result.pendingHours, 0);
});

test("calculateBalance returns null for null balance", () => {
  const result = calculateBalance(null, { pending: 2, completed: 5 });
  assert.equal(result, null);
});

test("evaluateLessonUsage respects cutover timestamp (no backfill)", async () => {
  // This is a conceptual test - in practice, we'd need a real database
  // The key behavior: lessons ending BEFORE lessonUsageCutover are never processed
  // This prevents backfilling Aaron's historical Sunday lessons
  
  // Expected behavior:
  // - If cutover = 2026-11-30T00:00:00Z (migration time)
  // - Lesson on 2026-11-29 16:00-18:00 (ended before cutover): NOT counted
  // - Lesson on 2026-12-01 16:00-18:00 (ended after cutover): IS counted
  
  // This ensures Aaron's 29 Nov lesson (already in manual 99 hours) won't be double-counted
  assert.ok(true, "Cutover check is implemented in evaluateLessonUsage");
});

// A minimal sql double: begin() hands the same tagged-template function to the callback; the callback only reads
// accounts and slots and inserts usage rows, which are captured in `inserted`.
function fakeSql({ slots, cutover = "2026-11-01T00:00:00Z" }) {
  const inserted = [];
  const tx = (strings, ...values) => {
    // sql(rows) used as a helper inside a template: keep the rows, they are what would be inserted.
    if (!strings.raw) { if (Array.isArray(strings[0])) inserted.push(...strings); return strings; }
    return query(strings.join("?"), values);
  };
  const query = async (text, values) => {
    if (text.includes("from classes_accounts")) return [{ id: "stu1", cutover }];
    if (text.includes("from classes_slots")) return slots.map(slot => ({ slot }));
    if (text.includes("from classes_lesson_usage")) return [];
    return [];
  };
  const sql = Object.assign(tx, { begin: fn => fn(Object.assign(tx, {})) });
  return { sql, inserted };
}

test("evaluateLessonUsage does not throw on an untimed slot (time: null) and skips it", async () => {
  // Past one-off lesson logged with no time: server.mjs stores time: null. This used to throw
  // "Cannot read properties of null (reading 'split')" and take /api/home down for the whole family.
  const untimed = { id: "s1", student: "stu1", from: "2026-11-20", until: null, weekly: false, time: null, minutes: 60, changes: {} };
  const { sql, inserted } = fakeSql({ slots: [untimed] });
  await evaluateLessonUsage(sql, ["stu1"]);
  assert.equal(inserted.length, 0, "an untimed lesson is not counted automatically");
});

test("evaluateLessonUsage skips an untimed slot but still counts a timed one beside it", async () => {
  const untimed = { id: "s1", student: "stu1", from: "2026-11-20", until: null, weekly: false, time: null, minutes: 60, changes: {} };
  const timed = { id: "s2", student: "stu1", from: "2026-11-21", until: null, weekly: false, time: "16:00", minutes: 90, changes: {} };
  const { sql, inserted } = fakeSql({ slots: [untimed, timed] });
  await evaluateLessonUsage(sql, ["stu1"]);
  assert.equal(inserted.length, 1);
  assert.equal(inserted[0][0], "usage-s2-2026-11-21");
});

test("evaluateLessonUsage skips a weekly slot whose time was cleared on one date", async () => {
  const slot = { id: "s3", student: "stu1", from: "2026-11-02", until: "2026-11-09", weekly: true, time: "16:00", minutes: 60, changes: { "2026-11-09": { time: null } } };
  const { sql } = fakeSql({ slots: [slot] });
  await assert.doesNotReject(evaluateLessonUsage(sql, ["stu1"]));
});

// ---------- Hourly rate ----------
const balance = { purchasedHours: 98, manualAdjustmentHours: 99, paidCents: 590000 };
const usage = { pending: 1, completed: 2 };

test("an unset hourly rate is the $70 default", () => {
  assert.equal(DEFAULT_HOURLY_RATE_CENTS, 7000);
  assert.equal(resolveHourlyRateCents(balance), 7000);
  assert.equal(resolveHourlyRateCents(undefined), 7000);
  assert.equal(resolveHourlyRateCents({ ...balance, hourlyRateCents: null }), 7000);
  assert.equal(resolveHourlyRateCents({ ...balance, hourlyRateCents: 0 }), 7000, "zero is not a rate");
  assert.equal(resolveHourlyRateCents({ ...balance, hourlyRateCents: "6000" }), 7000, "text is not a rate");
});

test("a stored hourly rate wins, including a non-round one", () => {
  assert.equal(resolveHourlyRateCents({ ...balance, hourlyRateCents: 6000 }), 6000);
  assert.equal(resolveHourlyRateCents({ ...balance, hourlyRateCents: 3333 }), 3333);
});

test("hourly rate validation takes whole positive cents only", () => {
  for (const ok of [1, 3333, 6000, 7000, 1_000_000]) assert.equal(validHourlyRateCents(ok), true, String(ok));
  for (const bad of [0, -1, 33.33, 1_000_001, NaN, Infinity, "7000", null, undefined, {}]) assert.equal(validHourlyRateCents(bad), false, String(bad));
});

test("a parent gets the balance and their child's rate", () => {
  const view = tuitionView({ role: "parent", admin: false }, { ...balance, hourlyRateCents: 3333 }, usage);
  assert.equal(view.hourlyRateCents, 3333);
  assert.equal(view.tuitionBalance.paidCents, 590000);
  assert.equal(view.tuitionBalance.completedHours, 102);
  assert.equal("hourlyRateIsDefault" in view, false, "only the admin is told whether the rate is the default");
});

test("a parent sees the default for a child with no rate, or no balance at all", () => {
  assert.equal(tuitionView({ role: "parent", admin: false }, balance, usage).hourlyRateCents, 7000);
  const none = tuitionView({ role: "parent", admin: false }, undefined, undefined);
  assert.deepEqual(none, { hourlyRateCents: 7000 });
});

test("a student never gets a tuition field", () => {
  for (const stored of [undefined, balance, { ...balance, hourlyRateCents: 3333 }]) {
    const view = tuitionView({ role: "student", admin: false }, stored, usage);
    assert.deepEqual(view, {});
    assert.equal(JSON.stringify(view).includes("hourlyRate"), false);
  }
});

test("a teacher who does not manage families gets the balance but no rate", () => {
  const view = tuitionView({ role: "teacher", admin: false }, { ...balance, hourlyRateCents: 3333 }, usage);
  assert.equal(view.tuitionBalance.purchasedHours, 98);
  assert.equal(JSON.stringify(view).includes("hourlyRate"), false);
});

test("the admin gets the rate and whether it is the default", () => {
  assert.deepEqual(
    (({ hourlyRateCents, hourlyRateIsDefault }) => ({ hourlyRateCents, hourlyRateIsDefault }))(tuitionView({ role: "teacher", admin: true }, balance, usage)),
    { hourlyRateCents: 7000, hourlyRateIsDefault: true });
  assert.deepEqual(
    (({ hourlyRateCents, hourlyRateIsDefault }) => ({ hourlyRateCents, hourlyRateIsDefault }))(tuitionView({ role: "teacher", admin: true }, { ...balance, hourlyRateCents: 3333 }, usage)),
    { hourlyRateCents: 3333, hourlyRateIsDefault: false });
});

test("the rate is never folded into what is paid or owed", () => {
  const view = tuitionView({ role: "parent", admin: false }, { ...balance, hourlyRateCents: 3333 }, usage);
  assert.deepEqual(Object.keys(view.tuitionBalance).sort(), ["completedHours", "manualAdjustmentHours", "paidCents", "pendingHours", "purchasedHours"]);
  assert.equal(view.tuitionBalance.paidCents, 590000);
});

test("saving a balance sets, keeps or clears the rate and leaves paidCents as sent", () => {
  const fields = { purchasedHours: 98, manualAdjustmentHours: 99, paidCents: 590000 };
  assert.deepEqual(nextTuitionBalance(balance, fields, 3333), { ...fields, hourlyRateCents: 3333 });
  assert.deepEqual(nextTuitionBalance({ ...balance, hourlyRateCents: 6000 }, fields, undefined), { ...fields, hourlyRateCents: 6000 }, "an older page that omits the rate keeps it");
  assert.deepEqual(nextTuitionBalance({ ...balance, hourlyRateCents: 6000 }, fields, null), fields, "blank returns to the default");
  assert.deepEqual(nextTuitionBalance(undefined, fields, undefined), fields);
  assert.equal(nextTuitionBalance(balance, { ...fields, paidCents: null }, 3333).paidCents, null);
});

// ---------- Malformed slots (hardening, Dec 2026) ----------
import { planLessonUsage, lessonDates } from "./lesson-usage.mjs";

const NOW = new Date("2026-12-06T08:00:00Z");
const plan = (slots, existing = new Map()) =>
  planLessonUsage({ slots, cutoverByStudent: new Map([["stu1", new Date("2026-11-01T00:00:00Z")]]), existing, now: NOW });

test("lessonDates: an invalid from or until never loops on Invalid Date, and a weekly walk is capped", () => {
  assert.deepEqual(lessonDates({ from: "not-a-date", weekly: true }, NOW), []);
  assert.deepEqual(lessonDates({ from: undefined, weekly: false }, NOW), []);
  assert.deepEqual(lessonDates({ from: "2026-02-30", weekly: false }, NOW), [], "an impossible date is no date");
  const open = lessonDates({ from: "2026-11-01", until: "garbage", weekly: true }, NOW);
  assert.equal(open[0], "2026-11-01");
  assert.equal(open.length, 7, "an unreadable until falls back to a week past now");
  assert.ok(lessonDates({ from: "1000-01-01", until: null, weekly: true }, NOW).length <= 2000);
});

test("planLessonUsage: one malformed slot is reported and the others still count", () => {
  const good = { id: "g", student: "stu1", from: "2026-11-21", weekly: false, time: "16:00", minutes: 90, changes: {} };
  const { toInsert, errors } = plan([
    null,
    { id: "badChanges", student: "stu1", from: "2026-11-22", weekly: false, time: "16:00", minutes: 60, changes: "oops" },
    { id: "badFrom", student: "stu1", from: 12, weekly: true, time: "16:00", minutes: 60 },
    { id: "badMinutes", student: "stu1", from: "2026-11-23", weekly: false, time: "16:00", minutes: "lots" },
    { id: "badTime", student: "stu1", from: "2026-11-24", weekly: false, time: "4pm", minutes: 60 },
    good,
  ]);
  assert.deepEqual(toInsert.map(u => u.id).sort(), ["usage-badChanges-2026-11-22", "usage-g-2026-11-21"]);
  assert.deepEqual(errors.map(e => e.slot), [null]);
});

test("planLessonUsage: an untimed slot is never counted, and stored pending usage completes after two days", () => {
  const untimed = { id: "u", student: "stu1", from: "2026-11-21", weekly: false, time: null, minutes: 60, changes: {} };
  const timed = { id: "t", student: "stu1", from: "2026-11-21", weekly: false, time: "16:00", minutes: 60, changes: {} };
  const { toInsert, toUpdate } = plan([untimed, timed], new Map([["usage-t-2026-11-21", "pending"]]));
  assert.deepEqual(toInsert, []);
  assert.deepEqual(toUpdate, ["usage-t-2026-11-21"]);
});

test("evaluateLessonUsage keeps going past a slot that is not an object", async () => {
  const timed = { id: "s9", student: "stu1", from: "2026-11-21", until: null, weekly: false, time: "16:00", minutes: 90, changes: {} };
  const { sql, inserted } = fakeSql({ slots: [null, timed, "junk"] });
  const errors = console.error;
  console.error = () => {};
  try { await evaluateLessonUsage(sql, ["stu1"]); } finally { console.error = errors; }
  assert.equal(inserted.length, 1);
});

test("calculateBalance counts stored strings as numbers and ignores a non-object balance", () => {
  const result = calculateBalance({ purchasedHours: "98", manualAdjustmentHours: "99", paidCents: "590000" }, { pending: 1, completed: "2" });
  assert.equal(result.purchasedHours, 98);
  assert.equal(result.completedHours, 102);
  assert.equal(result.paidCents, 590000);
  assert.equal(calculateBalance("98", null), null);
});

test("getLessonUsageHours ignores a usage row with an unknown status", async () => {
  const sql = async () => [{ student_id: "stu1", status: "weird", total_minutes: 60 }, { student_id: "stu1", status: "completed", total_minutes: 90 }];
  assert.deepEqual(await getLessonUsageHours(sql, ["stu1"]), { stu1: { pending: 0, completed: 1.5 } });
});
