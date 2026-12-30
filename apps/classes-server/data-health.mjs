// The Classes data-health check (pnpm classes:data-health): runs every stored account, slot and record through the same
// pure code the server uses to answer /api/home, /api/calendar, lesson usage and class reminders, and reports anything
// that throws or that the readers had to repair. Pure: the caller reads the rows (scripts/classes-data-health.mjs, in
// a read-only transaction) and prints the findings. Nothing here writes.
import { clock } from "./email-template.mjs";
import { covered } from "./class-reminders.mjs";
import { pendingFamilyRequests } from "./family-links.mjs";
import { planLessonUsage, tuitionView } from "./lesson-usage.mjs";
import {
  addDays, adelaideToday, expandSchedule, feedbackOf, isDate, isTime, missingWriteUps, normaliseAccount, normaliseRecord,
  normaliseSlot, storedSettings, unscheduledPrepared, view, visible, weekStart,
} from "./classes-core.mjs";

const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const STATUSES = ["Class notes", "Assigned", "Submitted", "Reviewed"];

/** Shape problems the readers repair silently. Each is a finding at level "warn": the page works, the row is odd. */
export function slotShapeIssues(slot) {
  if (!isObject(slot)) return ["slot is not an object"];
  const issues = [];
  if (!isDate(slot.from)) issues.push(`from is not a date (${JSON.stringify(slot.from)})`);
  if (slot.time !== null && slot.time !== undefined && !isTime(slot.time)) issues.push(`time is not HH:MM or null (${JSON.stringify(slot.time)})`);
  if (slot.time === undefined) issues.push("time is missing (read as untimed)");
  if (!isObject(slot.changes)) issues.push(`changes is ${slot.changes === undefined ? "missing" : "not an object"}`);
  else for (const [key, change] of Object.entries(slot.changes)) {
    if (!isDate(key)) issues.push(`changes key ${JSON.stringify(key)} is not a date`);
    else if (!isObject(change)) issues.push(`changes[${key}] is not an object`);
    else if (!change.cancelled && change.time != null && !isTime(change.time)) issues.push(`changes[${key}].time is not HH:MM`);
  }
  if (!(Number.isInteger(slot.minutes) && slot.minutes > 0)) issues.push(`minutes is not a positive whole number (${JSON.stringify(slot.minutes)})`);
  if (slot.until != null && !isDate(slot.until)) issues.push(`until is not a date (${JSON.stringify(slot.until)})`);
  if (slot.records !== undefined && !isObject(slot.records)) issues.push("records is not an object");
  return issues;
}
export function recordShapeIssues(record) {
  if (!isObject(record)) return ["record is not an object"];
  const issues = [];
  for (const key of ["questions", "answers", "materials", "paper"])
    if (!Array.isArray(record[key])) issues.push(`${key} is ${record[key] === undefined ? "missing" : "not an array"}`);
  const questions = Array.isArray(record.questions) ? record.questions : [];
  const answers = Array.isArray(record.answers) ? record.answers : [];
  if (answers.length !== questions.length) issues.push(`${answers.length} answers for ${questions.length} questions`);
  questions.forEach((q, i) => { if (!isObject(q)) issues.push(`questions[${i}] is not an object`); });
  answers.forEach((a, i) => {
    if (!isObject(a)) issues.push(`answers[${i}] is not an object`);
    else if (!Array.isArray(a.files)) issues.push(`answers[${i}].files is ${a.files === undefined ? "missing" : "not an array"}`);
  });
  if (!STATUSES.includes(record.status)) issues.push(`status is ${JSON.stringify(record.status)}`);
  const settings = storedSettings(record);
  if ((record.assessmentType ?? "homework") !== settings.assessmentType || (record.reviewMode ?? "final") !== settings.reviewMode)
    issues.push(`assessment settings are invalid (${JSON.stringify([record.assessmentType, record.reviewMode])})`);
  if (typeof record.date !== "string") issues.push("date is not text");
  if (record.homeworkDraft != null && !Array.isArray(record.homeworkDraft?.questions)) issues.push("homeworkDraft.questions is not an array");
  return issues;
}
export function accountShapeIssues(profile) {
  if (!isObject(profile)) return ["profile is not an object"];
  const issues = [];
  if (typeof profile.id !== "string") issues.push("id is missing");
  if (["teacher", "parent", "student"].includes(profile.role) && !Array.isArray(profile.students)) issues.push(`students is ${profile.students === undefined ? "missing" : "not an array"}`);
  if (profile.subjects !== undefined && !Array.isArray(profile.subjects)) issues.push("subjects is not an array");
  if (profile.tuitionBalance != null && !isObject(profile.tuitionBalance)) issues.push("tuitionBalance is not an object");
  return issues;
}

// The summary row schedule() selects from classes_records (record->>'…'), from a whole record.
const summary = (c) => ({
  id: c.id, student: c.student, date: c.date, teacher: c.teacher, publication: c.publication ?? null, subject: c.subject ?? null,
  linked: c.calendarLinked == null ? null : String(c.calendarLinked), prepared: c.prepared == null ? null : String(c.prepared),
});

/** Every finding for the stored data: [{ level: "error"|"warn", check, user?, slot?, record?, message }].
 *  "error" means the server code cannot use it (a slot left out of the calendar, or code that threw); "warn" means the
 *  row is malformed but the readers repair it. */
export function checkClassesData({ accounts, slots, records, usage = [], now = new Date() }) {
  const findings = [];
  const add = (level, check, where, message) => findings.push({ level, check, ...where, message });
  const guard = (check, where, run) => {
    try { return run(); } catch (error) { add("error", check, where, `${error?.name || "Error"}: ${error?.message}`); return undefined; }
  };
  for (const raw of accounts) for (const issue of accountShapeIssues(raw)) add("warn", "account-shape", { user: raw?.id ?? null }, issue);
  for (const raw of slots) for (const issue of slotShapeIssues(raw)) add("warn", "slot-shape", { slot: raw?.id ?? null, user: raw?.student ?? null }, issue);
  for (const raw of records) for (const issue of recordShapeIssues(raw)) add("warn", "record-shape", { record: raw?.id ?? null, user: raw?.student ?? null }, issue);

  const roster = accounts.map(normaliseAccount).filter(Boolean);
  const subjectsOf = Object.fromEntries(roster.filter((p) => p.role === "student").map((p) => [p.id, p.subjects || []]));
  const today = adelaideToday(now);
  const wall = new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Adelaide", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  const summaries = records.filter(isObject).map(summary);
  const teacherNames = new Map(roster.filter((p) => p.role === "teacher").map((p) => [p.id, p.name]));

  // Per user: what /api/home and /api/calendar would compute for them.
  for (const person of roster.filter((p) => ["teacher", "student", "parent"].includes(p.role) && !p.disabled)) {
    const user = { ...person, subjectsOf };
    const where = { user: user.id, role: user.role };
    const mine = new Set(user.students);
    const studentSlots = slots.filter((s) => isObject(s) && mine.has(s.student));
    const studentSummaries = summaries.filter((c) => mine.has(c.student));
    const expand = (check, from, to) => guard(check, where, () => expandSchedule({ user, slots: studentSlots, records: studentSummaries, from, to,
      onError: (error, slot) => add("error", check, { ...where, slot: slot?.id ?? null }, `slot skipped: ${error?.message}`) })) || [];
    if (user.role === "teacher") guard("home.missingWriteUps", where, () => missingWriteUps(expand("home.missingWriteUps", null, today), today, wall));
    const upcoming = expand("home.schedule", weekStart(today), addDays(today, 42));
    expand("calendar", addDays(today, -92), today);
    const votes = new Map();
    for (const raw of records.filter((c) => isObject(c) && mine.has(c.student))) {
      guard("home.classes", { ...where, record: raw.id }, () => {
        if (!visible(user, raw)) return;
        if (!unscheduledPrepared(raw) || user.role === "teacher") view(raw, user, teacherNames.get(raw.teacher), today);
        if (user.role === "student") feedbackOf(raw, votes);
      });
    }
    for (const student of roster.filter((p) => p.role === "student" && mine.has(p.id)))
      guard("home.students", { ...where, student: student.id }, () => tuitionView({ role: user.role, admin: user.manageTeachers === true }, student.tuitionBalance, { pending: 0, completed: 0 }));
    if (user.role === "student") guard("home.familyRequests", where, () => pendingFamilyRequests(roster, user));
    // Class reminders: the occurrences a reminder would cover and the time it would print.
    if (user.role === "teacher") guard("reminders", where, () => {
      const rule = { skipStudents: [], skipSlots: [], ...(user.emails?.class_reminder?.rule || {}) };
      const occurrences = covered(upcoming, { ...rule, skipStudents: Array.isArray(rule.skipStudents) ? rule.skipStudents : [],
        skipSlots: Array.isArray(rule.skipSlots) ? rule.skipSlots : [] }, roster);
      for (const o of occurrences) if (!clock(o.time)) add("error", "reminders", { ...where, slot: o.slot }, `reminder would print no time for ${o.date}`);
    });
  }

  // Lesson usage, per student, as a dry run: what evaluateLessonUsage would insert or complete now.
  const existing = new Map(usage.map((u) => [u.id, u.status]));
  for (const student of roster.filter((p) => p.role === "student")) {
    const where = { user: student.id, role: "student" };
    guard("lesson-usage", where, () => {
      const cutover = student.lessonUsageCutover ? new Date(student.lessonUsageCutover) : now;
      const plan = planLessonUsage({ slots: slots.filter((s) => s?.student === student.id),
        cutoverByStudent: new Map([[student.id, Number.isNaN(cutover.getTime()) ? now : cutover]]), existing, now });
      for (const { slot, error } of plan.errors) add("error", "lesson-usage", { ...where, slot }, error);
      for (const u of plan.toInsert) add("info", "lesson-usage", { ...where, slot: u.slotId }, `would record ${u.durationMinutes} min on ${u.lessonDate} (${u.status})`);
      for (const id of plan.toUpdate) add("info", "lesson-usage", { ...where }, `would complete ${id}`);
    });
  }
  // Every stored slot must normalise to a slot (not null).
  for (const raw of slots) if (!normaliseSlot(raw)) add("error", "slot-shape", { slot: raw?.id ?? null }, "slot cannot be read");
  for (const raw of records) if (!normaliseRecord(raw)) add("error", "record-shape", { record: raw?.id ?? null }, "record cannot be read");
  return findings;
}
