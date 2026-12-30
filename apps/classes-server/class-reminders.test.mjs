// Class reminder run isolation (hardening, Dec 2026): one teacher's bad data never stops the others' reminders, and
// untimed lessons are never reminded.
import { test } from "node:test";
import assert from "node:assert/strict";
import { covered, sendClassReminders } from "./class-reminders.mjs";

const rule = { enabled: true, hoursBefore: 24, toStudent: true, toParents: false, skipStudents: [], skipSlots: [] };

test("covered leaves out untimed and cancelled lessons and unknown students", () => {
  const roster = [{ id: "s1", role: "student", subjects: ["math"] }];
  const out = covered([
    { slot: "a", student: "s1", subject: "math", time: null, cancelled: false },
    { slot: "b", student: "s1", subject: "math", time: "16:00", cancelled: true },
    { slot: "c", student: "ghost", subject: "math", time: "16:00", cancelled: false },
    { slot: "d", student: "s1", subject: "math", time: "16:00", cancelled: false },
  ], rule, roster);
  assert.deepEqual(out.map(o => o.slot), ["d"]);
});

test("sendClassReminders isolates teachers: a failing schedule is counted and the next teacher still runs", async () => {
  const roster = [
    { id: "t-bad", role: "teacher", students: ["s1"], emails: { class_reminder: { rule: { ...rule, skipStudents: null } } } },
    { id: "t-good", role: "teacher", students: "s1", emails: { class_reminder: { rule } } },
    null,
    { id: "s1", role: "student", subjects: ["math"], contactEmail: "s1@example.com" },
  ];
  const sql = async () => roster.map(profile => ({ profile }));
  const asked = [];
  const schedule = async (user) => {
    asked.push([user.id, user.students]);
    if (user.id === "t-bad") throw new TypeError("Cannot read properties of undefined (reading 'teacher')");
    return [];
  };
  const errors = console.error;
  console.error = () => {};
  let outcome;
  try {
    outcome = await sendClassReminders(sql, { schedule, send: async () => true, now: new Date("2026-12-06T00:00:00Z"), appOrigin: "https://x" });
  } finally { console.error = errors; }
  assert.deepEqual(outcome, { sent: 0, failed: 1 });
  assert.deepEqual(asked, [["t-bad", ["s1"]], ["t-good", []]], "a non-array students list is treated as empty, never as a string");
});
