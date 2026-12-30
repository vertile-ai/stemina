// Regression tests for classes-core.mjs: every reader must survive old, partial or malformed stored rows. Untimed past
// lessons (time: null) are a legitimate state and must keep working (the /api/home 503 of December 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  collect, compareOccurrences, expandSchedule, feedbackOf, homeworkState, isFileHomework, missingWriteUps,
  normaliseAccount, normaliseRecord, normaliseSlot, section, storedSettings, view,
} from "./classes-core.mjs";

const teacher = { id: "t1", role: "teacher", students: ["s1"] };
const student = { id: "s1", role: "student", students: ["s1"], subjectsOf: { s1: ["math"] } };
const parent = { id: "p1", role: "parent", students: ["s1"], subjectsOf: { s1: ["math"] } };
const slot = (extra = {}) => ({ id: "slot1", teacher: "t1", student: "s1", subject: "math", weekly: false, from: "2026-11-20",
  until: null, time: "16:30", minutes: 60, changes: {}, ...extra });
const quiet = () => {};

test("normaliseSlot fills a missing changes object, keeps time null and drops malformed changes", () => {
  const { changes, ...noChanges } = slot();
  assert.deepEqual(normaliseSlot(noChanges).changes, {});
  assert.equal(normaliseSlot(slot({ time: null })).time, null, "untimed stays untimed");
  assert.equal(normaliseSlot(slot({ time: "4pm" })).time, null, "a malformed time is treated as untimed");
  assert.equal(normaliseSlot(slot({ minutes: "90" })).minutes, 90);
  assert.equal(normaliseSlot(slot({ minutes: "x" })).minutes, null);
  const odd = normaliseSlot(slot({ changes: { "2026-11-20": null, nope: { cancelled: true }, "2026-11-27": { cancelled: 1 },
    "2026-12-04": { date: "2026-12-05", time: "25:00" }, "2026-12-11": { date: "garbage" } } }));
  assert.deepEqual(odd.changes, { "2026-11-27": { cancelled: true }, "2026-12-04": { date: "2026-12-05", time: null } });
  assert.deepEqual(normaliseSlot(slot({ changes: [1, 2] })).changes, {});
  assert.equal(normaliseSlot(null), null);
  assert.equal(normaliseSlot("slot"), null);
  assert.deepEqual(normaliseSlot(slot({ records: null })).records, {});
});

test("expandSchedule handles a slot with no changes, an untimed slot and sorts untimed lessons first on their day", () => {
  const { changes, ...noChanges } = slot({ id: "a", weekly: true, from: "2026-11-01", time: "16:00" });
  const untimed = slot({ id: "b", from: "2026-11-08", time: null });
  const out = expandSchedule({ user: teacher, slots: [noChanges, untimed], records: [], from: "2026-11-01", to: "2026-11-15", onError: quiet });
  assert.deepEqual(out.map(o => [o.date, o.time, o.slot]), [
    ["2026-11-01", "16:00", "a"], ["2026-11-08", null, "b"], ["2026-11-08", "16:00", "a"], ["2026-11-15", "16:00", "a"],
  ]);
});

test("expandSchedule reports a malformed slot and still returns the others", () => {
  const errors = [];
  const out = expandSchedule({
    user: teacher, records: [], from: "2026-11-01", to: "2026-11-30",
    slots: [null, slot({ id: "bad", from: "not a date" }), slot({ id: "bad2", from: undefined }), slot({ id: "good" }), "junk"],
    onError: (error, s) => errors.push(s?.id ?? null),
  });
  assert.deepEqual(out.map(o => o.slot), ["good"]);
  assert.deepEqual(errors, [null, "bad", "bad2", null]);
});

test("expandSchedule with no start (`from` null) and a huge range is bounded", () => {
  const weekly = slot({ weekly: true, from: "1900-01-01" });
  const out = expandSchedule({ user: teacher, slots: [weekly], records: [], from: null, to: "2026-12-06", onError: quiet });
  assert.ok(out.length > 0 && out.length <= 600, "weekly walk is capped");
});

test("expandSchedule matches an unlinked write-up and survives records with odd fields", () => {
  const records = [{ id: "r1", student: "s1", date: "2026-11-20", teacher: "t1", subject: "math", publication: null }, null];
  const out = expandSchedule({ user: teacher, slots: [slot()], records, from: "2026-11-01", to: "2026-11-30", onError: quiet });
  assert.equal(out[0].record.id, "r1");
  assert.equal(out[0].state, "done");
});

test("expandSchedule moves and cancels with an untimed slot moved to a timed one", () => {
  const s = slot({ weekly: true, from: "2026-11-01", time: null, changes: { "2026-11-08": { cancelled: true }, "2026-11-15": { date: "2026-11-16", time: "10:00" } } });
  const out = expandSchedule({ user: teacher, slots: [s], records: [], from: "2026-11-01", to: "2026-11-22", onError: quiet });
  assert.deepEqual(out.map(o => [o.key, o.date, o.time, o.state]), [
    ["2026-11-01", "2026-11-01", null, "planned"], ["2026-11-08", "2026-11-08", null, "cancelled"],
    ["2026-11-15", "2026-11-16", "10:00", "moved"], ["2026-11-22", "2026-11-22", null, "planned"],
  ]);
});

test("compareOccurrences never throws on missing dates or times", () => {
  const list = [{ date: "2026-01-02", time: "09:00" }, { date: null, time: null }, { date: "2026-01-02", time: null }, {}];
  assert.doesNotThrow(() => list.sort(compareOccurrences));
});

test("missingWriteUps: untimed past lessons count, untimed today does not, timed today counts once ended", () => {
  const occ = [
    { date: "2026-12-01", time: null, record: null, cancelled: false, minutes: 60 },
    { date: "2026-12-06", time: null, record: null, cancelled: false, minutes: 60 },
    { date: "2026-12-06", time: "09:00", record: null, cancelled: false, minutes: 60 },
    { date: "2026-12-06", time: "17:00", record: null, cancelled: false, minutes: 60 },
    { date: "2026-12-05", time: "09:00", record: { id: "r" }, cancelled: false, minutes: 60 },
    { date: "2026-12-05", time: "09:00", record: null, cancelled: true, minutes: 60 },
    { date: "2026-12-06", time: "09:00", record: null, cancelled: false, minutes: null },
  ];
  const out = missingWriteUps(occ, "2026-12-06", "12:00");
  assert.deepEqual(out.map(o => o.date + " " + o.time), ["2026-12-06 09:00", "2026-12-06 09:00", "2026-12-01 null"]);
});

test("normaliseRecord gives arrays everywhere and one answer per question", () => {
  const c = normaliseRecord({ id: "r", questions: [{ kind: "short", prompt: "Q1", marks: 1 }, null, { kind: "choice", prompt: "Q3", marks: 1 }],
    answers: [{ text: "x" }, "junk"], status: "Assigned" });
  assert.equal(c.answers.length, 3);
  assert.deepEqual(c.answers[0], { text: "x", files: [] });
  assert.deepEqual(c.answers[1], { text: "", files: [] });
  assert.deepEqual(c.questions[1], { kind: "short", prompt: "", marks: 0, options: [] });
  assert.deepEqual(c.questions[2].options, []);
  assert.deepEqual([c.materials, c.paper], [[], []]);
  const extra = normaliseRecord({ id: "r", questions: [{ kind: "short", prompt: "Q", marks: 1 }], answers: [{ text: "a", files: [] }, { text: "b", files: [] }] });
  assert.equal(extra.answers.length, 1, "answers beyond the questions are dropped");
  assert.equal(normaliseRecord({ id: "r" }).status, "Class notes");
  assert.equal(normaliseRecord({ id: "r", questions: "nope" }).questions.length, 0);
  assert.equal(normaliseRecord(null), null);
  assert.deepEqual(normaliseRecord({ id: "r", homeworkDraft: { due: null } }).homeworkDraft.questions, []);
});

test("view never throws on a record missing files, materials, answers or with odd settings", () => {
  const odd = { id: "r1", teacher: "t1", student: "s1", subject: "math", title: "Old lesson", date: "2026-05-03", status: "Submitted",
    questions: [{ kind: "short", prompt: "Q", marks: 2 }, { kind: "blank", prompt: "a □", marks: 1 }],
    answers: [{ text: "x" }, { text: "y", files: null, locked: true }], assessmentType: "quiz", reviewMode: null };
  for (const user of [teacher, student, parent]) assert.doesNotThrow(() => view(odd, user, "Tutor", "2026-12-06"), user.role);
  const v = view(odd, teacher, "Tutor", "2026-12-06");
  assert.deepEqual(v.answers.map(a => a.files), [[], []]);
  assert.deepEqual(v.materials, []);
  assert.equal(v.assessmentType, "homework");
  assert.equal(view({ id: "r2", student: "s1", status: "Reviewed", questions: [] }, parent, "", "2026-12-06").review, null);
});

test("view hides keys from the family until marks are released", () => {
  const c = { id: "r", student: "s1", status: "Assigned", publication: "published", date: "2026-12-01",
    questions: [{ kind: "choice", prompt: "Q", marks: 1, options: ["a", "b"], correct: [0], solution: "s" }], answers: [{ text: "", files: [] }], materials: [{ id: "m", staffOnly: true }] };
  const v = view(c, student, "", "2026-12-06");
  assert.equal(v.questions[0].correct, undefined);
  assert.equal(v.questions[0].solution, undefined);
  assert.deepEqual(v.materials, []);
  assert.equal(v.state, "todo");
});

test("feedbackOf tolerates answers shorter than questions", () => {
  const c = { id: "r", status: "Reviewed", questions: [{ kind: "short", prompt: "a", bankId: "b1" }, { kind: "short", prompt: "b" }], answers: [] };
  assert.deepEqual(feedbackOf(c, new Map([["b1", "up"]])), { 0: { vote: "up" }, 1: { vote: null } });
});

test("isFileHomework, homeworkState and storedSettings tolerate missing fields", () => {
  assert.equal(isFileHomework({ status: "Assigned" }), true);
  assert.equal(isFileHomework({ status: "Class notes" }), false);
  assert.equal(homeworkState({ status: "Assigned", due: "2026-12-01" }, "2026-12-06"), "overdue");
  assert.deepEqual(storedSettings({ assessmentType: "nope" }), { assessmentType: "homework", reviewMode: "final" });
});

test("normaliseAccount makes students and subjects arrays of strings", () => {
  assert.deepEqual(normaliseAccount({ id: "p", students: "s1" }).students, []);
  assert.deepEqual(normaliseAccount({ id: "p", students: ["s1", null, 3] }).students, ["s1"]);
  assert.deepEqual(normaliseAccount({ id: "p", subjects: null }).subjects, []);
  assert.equal(normaliseAccount({ id: "p" }).subjects, undefined);
  assert.equal(normaliseAccount(null), null);
  assert.equal(normaliseAccount({ name: "no id" }), null);
});

test("section returns the fallback and a warning; collect leaves out only the bad item", async () => {
  const warnings = [];
  const errors = console.error;
  console.error = () => {};
  try {
    assert.deepEqual(await section("classes", warnings, [], async () => { throw new TypeError("boom"); }), []);
    assert.equal(await section("ok", warnings, 0, () => 5), 5);
    assert.deepEqual(collect("students", warnings, [{ id: 1 }, { id: 2 }, { id: 3 }], (x) => {
      if (x.id === 2) throw new Error("bad row");
      return x.id === 3 ? undefined : x.id;
    }), [1]);
  } finally {
    console.error = errors;
  }
  assert.deepEqual(warnings, ["classes", "students"]);
});

// ---------- Lesson sections ----------
import { normaliseSections, sectionsView } from "./classes-core.mjs";
const practice = (extra = {}) => ({ id: "sec1", kind: "questions", title: "In-class practice", solutions: false,
  questions: [{ kind: "short", prompt: "Solve e^x = 7", marks: 2, options: [], answer: "x = ln 7", solution: "Take ln of both sides." }],
  answers: [{ text: "ln 7", files: [] }], ...extra });
const lesson = (extra = {}) => ({ id: "r1", teacher: "t1", student: "s1", subject: "math", title: "Logs", date: "2026-12-13",
  status: "Class notes", questions: [], answers: [], ...extra });

test("sections: a record from before sections is just its homework, so the view is unchanged", () => {
  assert.deepEqual(normaliseSections(lesson()), [{ id: "homework", kind: "homework", title: "" }]);
  const v = view(lesson(), student, "Tutor", "2026-12-12");
  assert.deepEqual(v.sections, [{ id: "homework", kind: "homework", title: "Homework" }]);
  const { sections, ...rest } = v;
  const { sections: _, ...before } = view(lesson({ sections: undefined }), student, "Tutor", "2026-12-12");
  assert.deepEqual(rest, before);
});

test("sections: order is kept, homework appears once, odd entries are dropped", () => {
  const s = normaliseSections(lesson({ sections: [practice(), { id: "homework", kind: "homework" }, { id: "homework", kind: "homework" }, null, { id: "x", kind: "video" }, practice()] }));
  assert.deepEqual(s.map((x) => x.id), ["sec1", "homework"]);
  const missing = normaliseSections(lesson({ sections: [practice()] }));
  assert.deepEqual(missing.map((x) => x.id), ["sec1", "homework"], "homework goes last when the stored order leaves it out");
  assert.equal(normaliseSections(lesson({ sections: [practice({ answers: undefined })] }))[0].answers.length, 1, "one answer per question");
});

test("sections: the family never sees answers or solutions until the teacher shows them", () => {
  const hidden = lesson({ sections: [practice()] });
  const t = sectionsView(hidden, teacher)[0];
  assert.equal(t.questions[0].solution, "Take ln of both sides.");
  assert.deepEqual(t.answers, [{ text: "ln 7" }]);
  const s = sectionsView(hidden, student)[0];
  assert.equal(s.questions[0].solution, undefined);
  assert.equal(s.questions[0].answer, undefined);
  assert.deepEqual(s.answers, [{ text: "ln 7" }], "a student sees their own answers");
  const p = sectionsView(hidden, parent)[0];
  assert.equal(p.questions[0].answer, undefined);
  assert.deepEqual(p.answers, [], "a parent sees answers only once solutions are shown");
  const shown = lesson({ sections: [practice({ solutions: true })] });
  assert.equal(sectionsView(shown, parent)[0].questions[0].answer, "x = ln 7");
  assert.deepEqual(sectionsView(shown, parent)[0].answers, [{ text: "ln 7" }]);
});

test("sections: display is all on one page unless the section says one question per page", () => {
  const stored = lesson({ sections: [practice(), practice({ id: "sec2", display: "single" }), practice({ id: "sec3", display: "weird" })] });
  assert.deepEqual(normaliseSections(stored).filter((x) => x.kind === "questions").map((x) => x.display), ["all", "single", "all"]);
  assert.deepEqual(sectionsView(stored, student).filter((x) => x.kind === "questions").map((x) => x.display), ["all", "single", "all"]);
  assert.equal(sectionsView(stored, parent)[1].display, "single", "a parent sees the same layout");
});
