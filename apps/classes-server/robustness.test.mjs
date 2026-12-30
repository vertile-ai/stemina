// Robustness: a real server against a temporary local Postgres (skipped without one, like prepared.test.mjs), with
// stored rows that are old, partial or malformed. No single missing optional field may take /api/home, /api/calendar
// or a lesson action down, and untimed past lessons (time: null) keep working (the 503 incident of December 2026).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test, { after, before } from "node:test";
import { parseEnv } from "node:util";
import postgres from "postgres";
import { hashKey } from "./database.mjs";

const root = resolve(import.meta.dirname, "../..");
const envFile = join(root, "apps/server/.env");
const baseUrl = process.env.DATABASE_URL || (existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")).DATABASE_URL : "");
const key = () => randomBytes(32).toString("hex");
const roster = [
  { id: "tutor", name: "Tutor", role: "teacher", manageTeachers: true, isAdmin: true, students: ["kim", "lee"], key: key() },
  { id: "kim", name: "Kim", role: "student", year: 11, subjects: ["math"], students: ["kim"], key: key(),
    tuitionBalance: { purchasedHours: "98", manualAdjustmentHours: 99, paidCents: null } },
  { id: "kim-parent", name: "Kim's parent", role: "parent", students: ["kim"], key: key() },
  { id: "lee", name: "Lee", role: "student", year: 11, subjects: ["math"], key: key() },
  // A parent whose list was stored as a string must see nothing (never a substring match) and must still load.
  { id: "odd-parent", name: "Odd parent", role: "parent", students: "kim", key: key() },
];
const adelaide = (offsetDays = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" }).format(Date.now() + offsetDays * 86400000);
const freePort = () => new Promise(done => {
  const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); });
});

let admin, db, server, origin, data, dbName, available = false;
const cookies = {};
const call = async (who, path, body) => {
  const res = await fetch(origin + path, { method: body ? "POST" : "GET",
    headers: { ...(body && { "content-type": "application/json" }), ...(cookies[who] && { cookie: cookies[who] }) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(8000) }).catch(error => { throw new Error(`${path}: ${error.message}`); });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, body: json, cookie: res.headers.getSetCookie?.()[0]?.split(";")[0] };
};
const slot = (id, extra) => ({ id, teacher: "tutor", student: "kim", subject: "math", weekly: false, from: adelaide(-10), until: null,
  time: "16:00", minutes: 60, changes: {}, ...extra });
const insertSlot = (s) => db`insert into classes_slots values (${s.id}, ${db.json(s)})`;
const insertRecord = (c) => db`insert into classes_records values (${c.id}, ${db.json(c)})`;

before(async () => {
  if (!baseUrl) return;
  const url = new URL(baseUrl);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) return;
  admin = postgres(url.href, { max: 1 });
  try { await admin`select 1`; } catch { await admin.end(); return; }
  available = true;
  dbName = "classes_robustness_test_" + randomBytes(6).toString("hex");
  await admin`create database ${admin(dbName)}`;
  url.pathname = "/" + dbName;
  db = postgres(url.href, { max: 2 });
  const migrations = join(root, "apps/server/drizzle");
  for (const name of readdirSync(migrations).filter(n => n.endsWith(".sql")).sort()) await db.unsafe(readFileSync(join(migrations, name), "utf8"));
  for (const { key: k, ...p } of roster)
    await db`insert into classes_accounts values (${p.id}, ${db.json({ ...p, productTour: "skipped" })}, ${hashKey(k)})`;
  // Malformed and legacy rows, inserted as they might be stored.
  const { changes, ...noChanges } = slot("no-changes", { weekly: true, from: adelaide(-21) });
  await insertSlot(noChanges);
  await insertSlot(slot("untimed", { from: adelaide(-5), time: null }));
  await insertSlot(slot("bad-from", { from: "someday" }));
  await insertSlot(slot("array-changes", { from: adelaide(-3), changes: [1, 2, 3] }));
  await insertSlot(slot("bad-time", { from: adelaide(-4), time: "4pm", minutes: "sixty" }));
  await insertRecord({ id: "legacy-1", teacher: "tutor", student: "kim", subject: "math", title: "Old submitted homework", date: adelaide(-30),
    notes: "Imported.", status: "Submitted", publication: "published", assessmentType: "quiz",
    questions: [{ kind: "short", prompt: "Q1", marks: 2 }, { kind: "blank", prompt: "a □", marks: 1 }, null],
    answers: [{ text: "x" }, { text: "y", files: null, locked: true }] });
  await insertRecord({ id: "legacy-2", teacher: "tutor", student: "kim", title: "Bare notes", date: adelaide(-40), notes: "n" });
  await insertRecord({ id: "legacy-3", teacher: "tutor", student: "kim", subject: "math", title: "Reviewed, no review", date: adelaide(-50),
    status: "Reviewed", questions: { not: "an array" }, answers: "none", materials: null, publication: "published" });
  await insertRecord({ id: "legacy-4", teacher: "tutor", student: "kim", subject: "math", title: "Assigned, no answers", date: adelaide(-2),
    status: "Assigned", publication: "published", questions: [{ kind: "short", prompt: "Explain.", marks: 2 }], due: adelaide(7) });
  data = mkdtempSync(join(tmpdir(), "classes-robustness-"));
  writeFileSync(join(data, "roster.json"), "[]");
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  const issuers = {};
  for (const role of ["STUDENT", "TEACHER", "PARENT"]) issuers[`VERTILE_CLASSES_${role}_AUTH_URL`] = `http://localhost:${await freePort()}`;
  server = spawn(process.execPath, ["--import", join(import.meta.dirname, "invitation-test-mail.mjs"), join(import.meta.dirname, "server.mjs")], {
    cwd: root, stdio: "ignore",
    env: { ...process.env, ...issuers, DATABASE_URL: url.href, CLASSES_DATA: data, CLASSES_PORT: String(port), RESEND_API_KEY: "test-only", PDF_WATERMARK_KEY: key() },
  });
  for (let i = 0; i < 100; i++) {
    if (await fetch(origin + "/").then(r => r.ok, () => false)) break;
    await new Promise(r => setTimeout(r, 100));
  }
  for (const [who, person] of [["tutor", roster[0]], ["kim", roster[1]], ["parent", roster[2]], ["odd", roster[4]]])
    cookies[who] = (await call(who, "/api/login", { key: person.key })).cookie;
});
after(async () => {
  server?.kill();
  await db?.end();
  if (dbName) await admin`drop database if exists ${admin(dbName)} with (force)`;
  await admin?.end();
  if (data) rmSync(data, { recursive: true, force: true });
});

const skip = t => { if (!available) { t.skip("local Postgres is not running"); return true; } return false; };

test("/api/home loads for every role despite malformed slots and legacy records", async t => {
  if (skip(t)) return;
  for (const who of ["tutor", "kim", "parent", "odd"]) {
    const res = await call(who, "/api/home");
    assert.equal(res.status, 200, who + ": " + JSON.stringify(res.body));
    assert.equal(res.body.warnings, undefined, who + " has no degraded sections: " + JSON.stringify(res.body.warnings));
  }
  const tutor = (await call("tutor", "/api/home")).body;
  assert.deepEqual(tutor.classes.map(c => c.id).sort(), ["legacy-1", "legacy-2", "legacy-3", "legacy-4"]);
  const legacy = tutor.classes.find(c => c.id === "legacy-1");
  assert.equal(legacy.assessmentType, "homework");
  assert.equal(legacy.answers.length, 3);
  assert.ok(legacy.answers.every(a => Array.isArray(a.files)));
  assert.ok(tutor.missingWriteUps.some(o => o.slot === "untimed" && o.time === null), "an untimed past lesson is a missing write-up");
  assert.ok(!tutor.missingWriteUps.some(o => o.slot === "bad-from"), "a slot with no start date is left out");
  const kim = tutor.students.find(s => s.id === "kim");
  assert.equal(kim.tuitionBalance.purchasedHours, 98);
  const odd = (await call("odd", "/api/home")).body;
  assert.deepEqual(odd.students, [], "a students string is not a list");
  assert.deepEqual(odd.classes, []);
  const parent = (await call("parent", "/api/home")).body;
  assert.ok(parent.classes.some(c => c.id === "legacy-4"));
});

test("/api/calendar returns untimed lessons first on their day and skips only the malformed slot", async t => {
  if (skip(t)) return;
  const res = await call("tutor", `/api/calendar?from=${adelaide(-30)}&to=${adelaide(7)}`);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const slots = new Set(res.body.occurrences.map(o => o.slot));
  for (const id of ["no-changes", "untimed", "array-changes", "bad-time"]) assert.ok(slots.has(id), id);
  assert.ok(!slots.has("bad-from"));
  const untimed = res.body.occurrences.find(o => o.slot === "untimed");
  assert.equal(untimed.time, null);
  assert.equal((await call("kim", `/api/calendar?from=${adelaide(-30)}&to=${adelaide(7)}`)).status, 200);
});

test("calendar actions work on a slot stored without changes and store the normalised shape", async t => {
  if (skip(t)) return;
  const key = (await call("tutor", `/api/calendar?from=${adelaide(-21)}&to=${adelaide(7)}`)).body.occurrences
    .find(o => o.slot === "no-changes" && o.date > adelaide(0))?.key;
  assert.ok(key, "an upcoming lesson of the slot");
  const res = await call("tutor", "/api/slots/no-changes/occurrence", { key, action: "cancel" });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const [{ slot: stored }] = await db`select slot from classes_slots where id = 'no-changes'`;
  assert.deepEqual(stored.changes, { [key]: { cancelled: true } });
  const moved = await call("tutor", "/api/slots/array-changes/occurrence", { key: adelaide(-3), action: "move", date: adelaide(-3), time: "17:00" });
  assert.equal(moved.status, 200, JSON.stringify(moved.body));
});

test("a student can answer and hand in homework stored without answers, and bad input is a 4xx", async t => {
  if (skip(t)) return;
  const answer = await call("kim", "/api/classes/legacy-4/answer/0", { text: "Because." });
  assert.equal(answer.status, 200, JSON.stringify(answer.body));
  const [{ record }] = await db`select record from classes_records where id = 'legacy-4'`;
  assert.deepEqual(record.answers, [{ text: "Because.", files: [] }]);
  assert.deepEqual([record.materials, record.paper], [[], []]);
  const bad = await call("kim", "/api/classes/legacy-4/answer/0", { text: 42 });
  assert.equal(bad.status, 400);
  const submit = await call("kim", "/api/classes/legacy-4/submit", {});
  assert.equal(submit.status, 200, JSON.stringify(submit.body));
  for (const [path, body] of [["/api/slots", { student: "kim", subject: "math", date: "soon", minutes: 60, time: "16:00" }],
    ["/api/slots", { student: "kim", subject: "math", date: adelaide(3), minutes: "lots", time: "16:00" }],
    ["/api/classes", { student: "kim", subject: "math", date: adelaide(0), title: "", questions: "x" }]]) {
    const res = await call("tutor", path, body);
    assert.ok(res.status >= 400 && res.status < 500, path + " " + res.status);
  }
});

test("a teacher can open legacy records for review and the parent can read a Reviewed record with no review", async t => {
  if (skip(t)) return;
  const draft = await call("tutor", "/api/classes/legacy-1/review-draft", { review: [{ mark: null }, { mark: null }, { mark: null }] });
  assert.equal(draft.status, 200, JSON.stringify(draft.body));
  const parent = (await call("parent", "/api/home")).body;
  const reviewed = parent.classes.find(c => c.id === "legacy-3");
  assert.equal(reviewed.review, null);
  assert.deepEqual(reviewed.questions, []);
});

test("/api/health is public, answers with the database state and returns no data", async t => {
  if (skip(t)) return;
  const res = await call("nobody", "/api/health");
  assert.equal(res.status, 200);
  const { email, ...rest } = res.body;
  assert.deepEqual(rest, { ok: true, db: "up" });
  // Email counts only, no addresses (email-log.mjs emailHealth); null when email_send_log is missing.
  assert.ok(email === null || Object.keys(email).sort().join() === "failed,rejectedQuota,resendSentToday,windowMinutes", JSON.stringify(email));
  assert.equal((await fetch(origin + "/api/health", { method: "HEAD" })).status, 200);
});

test("a new student's timed lessons count towards tuition from the day they are added (lessonUsageCutover)", async t => {
  if (skip(t)) return;
  const created = await call("tutor", "/api/students", { name: "New learner" });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  const id = created.body.id;
  const [{ profile }] = await db`select profile from classes_accounts where id = ${id}`;
  assert.ok(!Number.isNaN(Date.parse(profile.lessonUsageCutover)), "the new student has a cutover");
  assert.equal((await call("tutor", `/api/students/${id}/enrolment`, { year: 11, subjects: ["math"] })).status, 200);
  // A lesson that ended after the cutover is counted; one that ended before it (yesterday) is not.
  await db`update classes_accounts set profile = profile || ${db.json({ lessonUsageCutover: new Date(Date.now() - 3 * 86400000).toISOString() })} where id = ${id}`;
  const slot = await call("tutor", "/api/slots", { student: id, subject: "math", weekly: false, date: adelaide(-1), time: "10:00", minutes: 90 });
  assert.equal(slot.status, 200);
  assert.equal((await call("tutor", "/api/students/" + id + "/tuition-balance", { purchasedHours: 10, completedHours: 0, paidCents: null })).status, 200);
  const balance = async () => (await call("tutor", "/api/home")).body.students.find(s => s.id === id).tuitionBalance;
  const counted = await balance();
  assert.equal(counted.completedHours, 1.5);
  assert.equal(counted.pendingHours, 1.5, "a lesson that ended yesterday is still pending");
  // The admin lists the usage record and confirms it at 60 minutes: the balance follows.
  const usage = await call("tutor", `/api/students/${id}/lesson-usage`);
  assert.equal(usage.status, 200, JSON.stringify(usage.body));
  const record = usage.body.records.find(r => r.slotId === slot.body.id);
  assert.deepEqual([record?.durationMinutes, record?.status], [90, "pending"]);
  assert.equal((await call("tutor", `/api/lesson-usage/${record.id}`, { durationMinutes: 60, status: "completed" })).status, 200);
  const confirmed = await balance();
  assert.deepEqual([confirmed.completedHours, confirmed.pendingHours], [1, 0]);
});

// Monitoring, 6 Dec 2026: homework.assign answered 500 for a null scoring criterion. Malformed questions are a 400
// and leave the lesson untouched; the same homework, well formed, is then set.
test("setting homework with null or wrongly typed question fields is a 400, never a 500", async t => {
  if (skip(t)) return;
  await insertRecord({ id: "assign-1", teacher: "tutor", student: "kim", subject: "math", title: "Notes", date: adelaide(-1),
    notes: "n", status: "Class notes" });
  const working = { kind: "working", prompt: "Show it.", marks: 2 };
  for (const questions of [[{ ...working, criteria: [null] }], [{ ...working, criteria: [{ prompt: null, marks: 2 }] }],
    [{ kind: "short", prompt: null, marks: 1 }], [{ kind: "short", prompt: "Parts", parts: [null] }], [null],
    [{ kind: "choice", prompt: "p", marks: 1, options: ["a", "b"], correct: [], subject: "gamsat", bankId: 5 }], "none"]) {
    const res = await call("tutor", "/api/classes/assign-1/assignment", { questions });
    assert.equal(res.status, 400, JSON.stringify(questions) + " → " + JSON.stringify(res.body));
  }
  const [{ record }] = await db`select record from classes_records where id = 'assign-1'`;
  assert.equal(record.status, "Class notes");
  const set = await call("tutor", "/api/classes/assign-1/assignment", { questions: [{ ...working, criteria: [{ prompt: "Method", marks: 2 }] }] });
  assert.equal(set.status, 200, JSON.stringify(set.body));
});

// Malformed bodies and wrong types on every teaching write (moved here from the production suite, which only failed on a
// 5xx). Every answer must be a 4xx unless the combination is legitimately valid: those are listed in `accepted` below, each
// with its reason. An accepted write changes state that later requests depend on (it may end the slot, publish the record,
// claim the cadence...), so after every 2xx the fixtures are rebuilt and the next request starts from a clean state.
const WRONG = [null, 0, -1, 1e308, true, "", "x", "2026-02-30", [], [null], [{}], {}, { a: null }];
const RAW = ["not json", "[]", "null", "\"str\"", "{"];
const SWEEP_QUESTIONS = [
  { kind: "choice", prompt: "Which is the derivative of x^2?", marks: 1, options: ["x", "2x", "x^2"], correct: [1] },
  { kind: "short", prompt: "Differentiate 3x^3.", marks: 2, answer: "9x^2" },
  { kind: "multi", prompt: "Pick", marks: 1, options: ["a", "b", "c"], correct: [0, 2] },
  { kind: "short", prompt: "Parts", parts: [{ label: "a", prompt: "one", marks: 1 }, { label: "b", prompt: "two", marks: 1 }] },
  { kind: "working", prompt: "Show working", marks: 2 },
];
// [route, path from the fixtures, keys the handler reads]; every key is set to each wrong value in turn.
const TEACHER_WRITES = [
  ["/api/students", () => "/api/students", ["name", "email"]],
  ["contact", f => `/api/students/${f.student}/contact`, ["email"]],
  ["parents", f => `/api/students/${f.student}/parents`, ["name", "email", "phone", "link"]],
  ["invitations", f => `/api/students/${f.student}/invitations`, ["role", "email", "parent"]],
  ["invitations/revoke", f => `/api/students/${f.student}/invitations/revoke`, ["role", "parent"]],
  ["tuition-balance", f => `/api/students/${f.student}/tuition-balance`, ["purchasedHours", "completedHours", "paidCents", "hourlyRateCents"]],
  ["enrolment", f => `/api/students/${f.student}/enrolment`, ["year", "subjects"]],
  ["identity", () => "/api/students/identity", ["student", "firstName", "lastName", "dob"]],
  ["topic-order", () => "/api/topic-order", ["student", "subject", "name", "move"]],
  ["/api/slots", () => "/api/slots", ["student", "subject", "weekly", "date", "time", "minutes"]],
  ["occurrence", f => `/api/slots/${f.slot}/occurrence`, ["key", "action", "date", "time"]],
  ["change", f => `/api/slots/${f.slot}/change`, ["from", "time", "minutes"]],
  ["end", f => `/api/slots/${f.slot}/end`, ["from"]],
  ["/api/classes", () => "/api/classes", ["student", "subject", "date", "title", "notes", "questions", "due", "minutes", "slot", "key", "prepared", "homeworkDraft", "assessmentType", "reviewMode"]],
  ["notes", f => `/api/classes/${f.record}/notes`, ["title", "date", "notes", "minutes", "due", "homeworkDraft"]],
  ["publish", f => `/api/classes/${f.record}/publish`, ["materialIds", "lesson", "assignment", "fileHomework", "due", "reviewMaterialIds"]],
  ["assignment", f => `/api/classes/${f.record}/assignment`, ["questions", "due", "assessmentType", "reviewMode"]],
  ["review", f => `/api/classes/${f.record}/review`, ["review", "feedback"]],
  ["review-draft", f => `/api/classes/${f.record}/review-draft`, ["review"]],
  ["source", f => `/api/classes/${f.record}/source`, ["path", "caption"]],
  ["schedule", f => `/api/classes/${f.prepared}/schedule`, ["student", "slot", "key", "date", "time", "minutes", "materialIds"]],
  ["materials", f => `/api/classes/${f.record}/materials?name=x.txt`, ["size", "receipt"]],
  ["question-bank/import", () => "/api/question-bank/import", ["file", "source"]],
  ["/api/cadences", () => "/api/cadences", ["student", "subject", "daysOfWeek", "publishTime", "timezone", "questionCount", "startsOn", "endsOn", "title"]],
  ["cadence", f => `/api/cadences/${f.cadence}`, ["paused"]],
  ["teachers/invitations", () => "/api/teachers/invitations", ["email"]],
  ["lesson-usage", () => "/api/lesson-usage/nope", ["durationMinutes", "status"]],
  ["time-zone", () => "/api/time-zone", ["timeZone"]],
];
// Legitimately valid combinations, as narrow as possible: [route, body as JSON, reason].
const accepted = [
  ["contact", '{"email":null}', "null clears the optional contact email"],
  ["contact", '{"email":""}', "an empty address clears the optional contact email (what the form sends)"],
  ["cadence", '{"paused":true}', "true is a valid value for the paused switch"],
  ["answer/0", '{"text":""}', "an empty answer clears a single-choice answer"],
  ["answer/0", '{"text":"x"}', "\"x\" is one of this question's options"],
  ["answer/1", '{"text":""}', "an empty answer clears a short answer"],
  ["answer/1", '{"text":"x"}', "any text is a valid short answer"],
  ["answer/1", '{"text":"2026-02-30"}', "any text is a valid short answer"],
  ["answer/2", '{"selected":[]}', "ticking nothing clears a multiple-answer question"],
  ["answer/4", '{"lines":[]}', "no working lines clears the working"],
  ["answer/4", '{"lines":[{}]}', "a blank working line (no formula, no note) is dropped, as the editor's empty line is"],
];
const isAccepted = (route, body) => accepted.some(([r, b]) => r === route && b === JSON.stringify(body));

let sweepCount = 0;
async function sweepFixtures() {
  const n = ++sweepCount;
  const ok = (res, what) => { assert.equal(res.status, 200, what + ": " + JSON.stringify(res.body)); return res.body; };
  const student = ok(await call("tutor", "/api/students", { name: "Fuzz learner " + n }), "student").id;
  ok(await call("tutor", `/api/students/${student}/enrolment`, { year: 11, subjects: ["math", "physics"] }), "enrolment");
  const slot = ok(await call("tutor", "/api/slots", { student, subject: "math", weekly: true, date: adelaide(1), time: "16:00", minutes: 60 }), "slot").id;
  const record = ok(await call("tutor", "/api/classes", { student, subject: "math", date: adelaide(0), notes: "Teacher notes.", questions: [], title: "Fuzz " + n }), "record").id;
  const prepared = ok(await call("tutor", "/api/classes", { prepared: true, subject: "math", title: "Fuzz prepared " + n }), "prepared").id;
  const cadence = ok(await call("tutor", "/api/cadences", { student, subject: "math", daysOfWeek: [1], publishTime: "23:59",
    timezone: "Australia/Adelaide", questionCount: 1, startsOn: adelaide(30) }), "cadence").id;
  // Kim's Assigned homework, for the student's writes.
  const homework = "fuzz-homework-" + n;
  await insertRecord({ id: homework, teacher: "tutor", student: "kim", subject: "math", title: "Fuzz homework " + n, date: adelaide(0),
    notes: "n", status: "Assigned", publication: "published", questions: SWEEP_QUESTIONS, due: adelaide(7) });
  return { student, slot, record, prepared, cadence, homework };
}

async function send(who, path, raw) {
  const res = await fetch(origin + path, { method: "POST", headers: { "content-type": "application/json", cookie: cookies[who] },
    body: raw, signal: AbortSignal.timeout(8000) }).catch(error => { throw new Error(`${path}: ${error.message}`); });
  return { status: res.status, text: (await res.text()).slice(0, 120) };
}

test("malformed bodies and wrong types on every teaching write are a 4xx unless listed as valid, never a 5xx", async t => {
  if (skip(t)) return;
  let fx = await sweepFixtures();
  const failures = [];
  const seen = new Set();
  const attempt = async (who, route, path, body) => {
    const raw = typeof body === "string" ? body : JSON.stringify(body);
    const res = await send(who, path(fx), raw);
    if (res.status >= 400 && res.status < 500) return;
    const allowed = res.status < 300 && typeof body !== "string" && isAccepted(route, body);
    if (allowed) seen.add(route + " " + raw);
    else failures.push(`${who} ${route} ${raw} → ${res.status} ${res.text}`);
    if (res.status < 300) fx = await sweepFixtures();
  };
  for (const [route, path, keys] of TEACHER_WRITES) {
    for (const raw of RAW) await attempt("tutor", route, path, raw);
    for (const value of WRONG) await attempt("tutor", route, path, Object.fromEntries(keys.map(k => [k, value])));
    // One key wrong at a time on an otherwise empty body.
    for (const k of keys) for (const value of [null, [null], { x: [null] }]) await attempt("tutor", route, path, { [k]: value });
  }
  // The student's writes on an Assigned record (hand-in excluded: it ignores its body).
  for (const i of [0, 1, 2, 3, 4]) for (const value of WRONG) for (const key of ["text", "selected", "parts", "lines"])
    await attempt("kim", `answer/${i}`, f => `/api/classes/${f.homework}/answer/${i}`, { [key]: value });
  for (const value of WRONG) await attempt("kim", "feedback", f => `/api/classes/${f.homework}/feedback/0`, { vote: value, reasons: value, comment: value });
  for (const raw of RAW) await attempt("kim", "answer/0", f => `/api/classes/${f.homework}/answer/0`, raw);
  assert.deepEqual(failures, [], "every malformed write is refused with a 4xx");
  assert.deepEqual(accepted.map(([r, b]) => r + " " + b).filter(x => !seen.has(x)), [], "every listed exception is still reached");
});
