// The data-health check (pnpm classes:data-health) on malformed fixtures: shape problems are warnings, nothing the
// server code repairs is reported as an error, and every finding names its user / slot / record.
import { test } from "node:test";
import assert from "node:assert/strict";
import { accountShapeIssues, checkClassesData, recordShapeIssues, slotShapeIssues } from "./data-health.mjs";

const now = new Date("2026-12-06T08:00:00Z");
const accounts = [
  { id: "t1", role: "teacher", name: "Tutor", students: ["s1"], manageTeachers: true,
    emails: { class_reminder: { rule: { enabled: true, hoursBefore: 24, toStudent: true, toParents: true, skipStudents: null } } } },
  { id: "s1", role: "student", name: "Aaron", students: ["s1"], subjects: ["math"], lessonUsageCutover: "2026-11-30T00:00:00Z",
    tuitionBalance: { purchasedHours: 98, manualAdjustmentHours: 99 } },
  { id: "p1", role: "parent", name: "Parent", students: "s1" },
  null,
];
const slots = [
  { id: "untimed", teacher: "t1", student: "s1", subject: "math", weekly: false, from: "2026-05-03", until: null, time: null, minutes: 240, changes: {} },
  { id: "weekly", teacher: "t1", student: "s1", subject: "math", weekly: true, from: "2026-11-01", until: null, time: "16:30", minutes: 90 },
  { id: "bad", teacher: "t1", student: "s1", subject: "math", weekly: true, from: "later", time: "4pm", minutes: "x", changes: [] },
];
const records = [
  { id: "r1", teacher: "t1", student: "s1", subject: "math", title: "Old", date: "2026-05-03", status: "Submitted", publication: "published",
    questions: [{ kind: "short", prompt: "Q", marks: 1 }], answers: [] },
  { id: "r2", teacher: "t1", student: "s1", subject: "math", title: "Fine", date: "2026-12-06", status: "Class notes", publication: "published",
    questions: [], answers: [], materials: [], paper: [] },
];

test("shape checks name each problem", () => {
  assert.deepEqual(slotShapeIssues(slots[0]), []);
  assert.ok(slotShapeIssues(slots[1]).includes("changes is missing"));
  assert.deepEqual(slotShapeIssues(slots[2]).length, 4);
  assert.ok(recordShapeIssues(records[0]).includes("0 answers for 1 questions"));
  assert.ok(recordShapeIssues(records[0]).includes("materials is missing"));
  assert.deepEqual(recordShapeIssues(records[1]), []);
  assert.deepEqual(accountShapeIssues(accounts[2]), ["students is not an array"]);
  assert.deepEqual(accountShapeIssues(null), ["profile is not an object"]);
});

test("checkClassesData: malformed rows are warnings, the slot with no start date is the only error, usage is a dry run", () => {
  const findings = checkClassesData({ accounts, slots, records, usage: [], now });
  const errors = findings.filter(f => f.level === "error");
  assert.ok(errors.length > 0 && errors.every(f => f.slot === "bad"), JSON.stringify(errors));
  assert.ok(findings.some(f => f.level === "warn" && f.check === "record-shape" && f.record === "r1"));
  assert.ok(findings.some(f => f.level === "warn" && f.check === "account-shape" && f.user === "p1"));
  const usage = findings.filter(f => f.level === "info" && f.check === "lesson-usage");
  assert.ok(usage.some(f => f.slot === "weekly"), "the weekly lesson after the cutover would be recorded");
  assert.ok(!usage.some(f => f.slot === "untimed"), "untimed lessons are not counted");
});

test("checkClassesData on clean data has no errors or warnings", () => {
  const clean = checkClassesData({ accounts: accounts.slice(0, 2), slots: [slots[0]], records: [records[1]], now });
  assert.deepEqual(clean.filter(f => f.level !== "info"), []);
});
