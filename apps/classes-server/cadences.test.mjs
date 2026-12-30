// Homework cadence rules: run with `pnpm classes:test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, latestOccurrence, localParts, readCadence, validTimezone, weekday } from "./cadences.mjs";

const adelaide = { daysOfWeek: [1, 6], publishTime: "08:00", timezone: "Australia/Adelaide", questionCount: 5, title: "GAMSAT homework" };
const cadence = (config = adelaide, startsOn = "2026-11-01", endsOn = null) => ({ config, startsOn, endsOn });

test("local date, weekday and time follow the cadence timezone", () => {
  // 2026-11-29 21:30 UTC is Monday 30 November 08:00 in Adelaide (ACDT, UTC+10:30) but still Sunday in London.
  const now = new Date("2026-11-29T21:30:00Z");
  assert.deepEqual(localParts(now, "Australia/Adelaide"), { date: "2026-11-30", weekday: 1, time: "08:00" });
  assert.deepEqual(localParts(now, "Europe/London"), { date: "2026-11-29", weekday: 7, time: "21:30" });
  assert.deepEqual(localParts(new Date("2026-06-29T22:30:00Z"), "Australia/Adelaide"), { date: "2026-06-30", weekday: 2, time: "08:00" }, "ACST, UTC+9:30");
});

test("weekday and addDays use ISO weekdays across month ends", () => {
  assert.equal(weekday("2026-11-30"), 1);
  assert.equal(weekday("2026-12-05"), 6);
  assert.equal(weekday("2026-12-06"), 7);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
});

test("before the publish time the latest occurrence is the previous cadence day", () => {
  // Monday 30 November 07:59 Adelaide: Monday's set is not due yet, Saturday 28 November's is.
  assert.deepEqual(latestOccurrence(cadence(), new Date("2026-11-29T21:29:00Z")), { date: "2026-11-28", due: "2026-11-30" });
  assert.deepEqual(latestOccurrence(cadence(), new Date("2026-11-29T21:30:00Z")), { date: "2026-11-30", due: "2026-12-05" }, "Monday 08:00; due on Saturday");
  assert.deepEqual(latestOccurrence(cadence(), new Date("2026-12-05T05:00:00Z")), { date: "2026-12-05", due: "2026-12-07" }, "Saturday's set is due Monday");
});

test("on a non-cadence day the latest occurrence is the last cadence day, and only that one", () => {
  // Thursday 3 December: Monday's set (30 November), not Saturday 28 November's as well.
  assert.deepEqual(latestOccurrence(cadence(), new Date("2026-12-03T05:00:00Z")), { date: "2026-11-30", due: "2026-12-05" });
  // After a long absence still just the latest one.
  assert.deepEqual(latestOccurrence(cadence(), new Date("2027-01-13T05:00:00Z")), { date: "2027-01-11", due: "2027-01-16" });
});

test("the publish time follows Adelaide daylight saving", () => {
  // Saturday 4 April 2026 is ACDT (UTC+10:30); Saturday 11 April 2026 is ACST (UTC+9:30).
  const c = cadence(adelaide, "2026-01-01");
  assert.equal(latestOccurrence(c, new Date("2026-04-03T21:29:00Z")).date, "2026-03-30");
  assert.equal(latestOccurrence(c, new Date("2026-04-03T21:30:00Z")).date, "2026-04-04");
  assert.equal(latestOccurrence(c, new Date("2026-04-10T22:29:00Z")).date, "2026-04-06");
  assert.equal(latestOccurrence(c, new Date("2026-04-10T22:30:00Z")).date, "2026-04-11");
});

test("nothing is due before the start date or after the end date", () => {
  const monday = new Date("2026-11-29T22:00:00Z");
  assert.equal(latestOccurrence(cadence(adelaide, "2026-12-01"), monday), null);
  assert.equal(latestOccurrence(cadence(adelaide, "2026-11-01", "2026-11-29"), monday).date, "2026-11-28", "the last set before the end date");
  assert.equal(latestOccurrence(cadence(adelaide, "2026-11-30", "2026-11-30"), monday).date, "2026-11-30");
  assert.equal(latestOccurrence(cadence(adelaide, "2026-11-29"), new Date("2026-11-29T21:29:00Z")), null, "a cadence starting Sunday has no earlier set");
});

test("a single-day cadence is due a week later", () => {
  assert.deepEqual(latestOccurrence(cadence({ ...adelaide, daysOfWeek: [1] }), new Date("2026-11-29T22:00:00Z")), { date: "2026-11-30", due: "2026-12-07" });
});

test("readCadence accepts a tutor's Monday and Saturday 08:00 Adelaide cadence", () => {
  const roster = { students: ["jason"], subjectsOf: { jason: ["gamsat"] }, today: "2026-11-28" };
  const c = readCadence({ student: "jason", subject: "gamsat", daysOfWeek: ["6", 1, 6], publishTime: "08:00", timezone: "Australia/Adelaide", questionCount: "5" }, roster);
  assert.deepEqual(c, {
    student: "jason", subject: "gamsat", startsOn: "2026-11-28", endsOn: null,
    config: { daysOfWeek: [1, 6], publishTime: "08:00", timezone: "Australia/Adelaide", questionCount: 5, title: "GAMSAT homework" },
  });
});

test("readCadence refuses what the tutor must fix", () => {
  const roster = { students: ["jason"], subjectsOf: { jason: ["gamsat"], other: ["gamsat"] }, today: "2026-11-28" };
  const ok = { student: "jason", subject: "gamsat", daysOfWeek: [1], publishTime: "08:00", timezone: "Australia/Adelaide", questionCount: 5 };
  const refused = (change, message) => assert.throws(() => readCadence({ ...ok, ...change }, roster), (e) => e.status === 400 && e.message === message);
  refused({ student: "other" }, "Choose a student from your roster.");
  refused({ subject: "chemistry" }, "Choose a subject this student is enrolled in.");
  refused({ subject: "history" }, "Choose a subject.");
  refused({ daysOfWeek: [] }, "Choose at least one day.");
  refused({ daysOfWeek: [0] }, "Choose at least one day.");
  refused({ publishTime: "8am" }, "Choose a publish time.");
  refused({ publishTime: "24:00" }, "Choose a publish time.");
  refused({ timezone: "Mars/Olympus" }, "Choose a timezone.");
  refused({ questionCount: 0 }, "Use 1–60 questions.");
  refused({ startsOn: "2026-12-01", endsOn: "2026-11-30" }, "Choose an end date after the start date.");
});

test("validTimezone", () => {
  assert.equal(validTimezone("Australia/Adelaide"), true);
  assert.equal(validTimezone("Nowhere/Else"), false);
  assert.equal(validTimezone(""), false);
});
