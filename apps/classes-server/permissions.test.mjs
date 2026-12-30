// Permission boundaries and session handling: a real server against a temporary local Postgres (skipped without one,
// like robustness.test.mjs). Covers what the production E2E (e2e/prod/specs/classes/signin.spec.ts) cannot reach
// without real sign-ins: a second (non-admin) teacher, expired sessions and invitations, pending accounts, lesson-usage
// records.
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
  { id: "tutor", name: "Tutor", role: "teacher", manageTeachers: true, isAdmin: true, students: ["kim", "lee"] },
  { id: "co", name: "Co-teacher", role: "teacher", students: ["kim"] },
  { id: "other", name: "Other teacher", role: "teacher", students: ["max"] },
  { id: "kim", name: "Kim", role: "student", year: 11, subjects: ["math"], students: ["kim"] },
  { id: "lee", name: "Lee", role: "student", year: 11, subjects: ["math"], students: ["lee"] },
  { id: "max", name: "Max", role: "student", year: 10, subjects: ["math"], students: ["max"] },
  { id: "kim-parent", name: "Kim's parent", role: "parent", students: ["kim"] },
  { id: "newcomer", name: "newcomer@example.com", role: "pending", students: [] },
  { id: "invited", name: "Invited", role: "student", students: ["invited"], invitedEmail: "invited@example.com" },
].map((p) => ({ ...p, key: key() }));
const freePort = () => new Promise(done => {
  const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); });
});
const adelaide = (offsetDays = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" }).format(Date.now() + offsetDays * 86400000);

let admin, db, server, origin, data, dbName, available = false, cookieName;
const cookies = {};
const call = async (who, path, body, method = body ? "POST" : "GET", headers = {}) => {
  const res = await fetch(origin + path, { method, redirect: "manual",
    headers: { ...(body && { "content-type": "application/json" }), ...(cookies[who] && { cookie: cookies[who] }), ...headers },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, body: json, headers: res.headers };
};
const usage = async (id) => (await db`select duration_minutes as minutes, status from classes_lesson_usage where id = ${id}`)[0];

before(async () => {
  if (!baseUrl) return;
  const url = new URL(baseUrl);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) return;
  admin = postgres(url.href, { max: 1, onnotice: () => {} });
  try { await admin`select 1`; } catch { await admin.end(); return; }
  available = true;
  dbName = "classes_permissions_test_" + randomBytes(6).toString("hex");
  await admin`create database ${admin(dbName)}`;
  url.pathname = "/" + dbName;
  db = postgres(url.href, { max: 2, onnotice: () => {} });
  const migrations = join(root, "apps/server/drizzle");
  for (const name of readdirSync(migrations).filter(n => n.endsWith(".sql")).sort()) await db.unsafe(readFileSync(join(migrations, name), "utf8"));
  for (const { key: k, ...p } of roster) {
    const profile = { ...p, productTour: "skipped", timeZone: "Australia/Adelaide" };
    if (p.id === "invited") Object.assign(profile, { invitationHash: hashKey("expired-" + k), invitationExpires: Date.now() - 1000 });
    await db`insert into classes_accounts values (${p.id}, ${db.json(profile)}, ${hashKey(k)})`;
  }
  for (const [student, id] of [["kim", "kim-slot"], ["max", "max-slot"]])
    await db`insert into classes_slots values (${id}, ${db.json({ id, teacher: student === "kim" ? "tutor" : "other", student, subject: "math",
      weekly: false, from: adelaide(2), until: null, time: "16:00", minutes: 60, changes: {} })})`;
  for (const [id, status] of [["u-pending", "pending"], ["u-done", "completed"]])
    await db`insert into classes_lesson_usage (id, student_id, slot_id, lesson_date, lesson_end_time, duration_minutes, status)
      values (${id}, 'kim', 'kim-slot', ${adelaide(-1)}, now() - interval '1 day', 60, ${status})`;
  data = mkdtempSync(join(tmpdir(), "classes-permissions-"));
  writeFileSync(join(data, "roster.json"), "[]");
  const port = await freePort();
  cookieName = "classes_session_" + port;
  origin = `http://127.0.0.1:${port}`;
  const issuers = {};
  for (const role of ["STUDENT", "TEACHER", "PARENT"]) issuers[`VERTILE_CLASSES_${role}_AUTH_URL`] = `http://localhost:${await freePort()}`;
  server = spawn(process.execPath, ["--import", join(import.meta.dirname, "invitation-test-mail.mjs"), join(import.meta.dirname, "server.mjs")], {
    cwd: root, stdio: "ignore",
    env: { ...process.env, ...issuers, DATABASE_URL: url.href, CLASSES_DATA: data, CLASSES_PORT: String(port), RESEND_API_KEY: "test-only", PDF_WATERMARK_KEY: key(), CLASSES_STORAGE_KEY: key(), CLASSES_STORAGE_URL: "http://localhost" },
  });
  for (let i = 0; i < 100; i++) {
    if (await fetch(origin + "/").then(r => r.ok, () => false)) break;
    await new Promise(r => setTimeout(r, 100));
  }
  for (const person of roster) {
    if (person.id === "invited") continue;
    const res = await fetch(origin + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: person.key }) });
    assert.equal(res.status, 200, "login " + person.id);
    cookies[person.id] = res.headers.getSetCookie()[0].split(";")[0];
  }
});
after(async () => {
  server?.kill();
  await db?.end();
  if (dbName) await admin`drop database if exists ${admin(dbName)} with (force)`;
  await admin?.end();
  if (data) rmSync(data, { recursive: true, force: true });
});
const skip = t => { if (!available) { t.skip("local Postgres is not running"); return true; } return false; };

test("a student or parent can never edit or delete lesson-usage records (tuition hours)", async t => {
  if (skip(t)) return;
  for (const who of ["kim", "kim-parent"]) {
    for (const id of ["u-pending", "u-done"]) {
      assert.equal((await call(who, `/api/lesson-usage/${id}`, { durationMinutes: 15, status: "completed" })).status, 403, `${who} edits ${id}`);
      assert.equal((await call(who, `/api/lesson-usage/${id}`, undefined, "DELETE")).status, 403, `${who} deletes ${id}`);
    }
    assert.equal((await call(who, "/api/students/kim/lesson-usage")).status, 403, `${who} lists usage`);
  }
  assert.deepEqual(await usage("u-pending"), { minutes: 60, status: "pending" });
  assert.deepEqual(await usage("u-done"), { minutes: 60, status: "completed" });
});

test("lesson usage: a non-admin co-teacher may confirm a pending lesson only; another teacher has no access", async t => {
  if (skip(t)) return;
  assert.equal((await call("co", "/api/lesson-usage/u-done", { durationMinutes: 30, status: "completed" })).status, 403);
  assert.equal((await call("co", "/api/lesson-usage/u-done", undefined, "DELETE")).status, 403);
  assert.equal((await call("co", "/api/students/kim/lesson-usage")).status, 403, "listing is admin only");
  assert.equal((await call("other", "/api/lesson-usage/u-pending", { durationMinutes: 30, status: "completed" })).status, 403);
  assert.deepEqual(await usage("u-done"), { minutes: 60, status: "completed" });
  assert.equal((await call("co", "/api/lesson-usage/u-pending", { durationMinutes: 90, status: "pending" })).status, 200);
  assert.deepEqual(await usage("u-pending"), { minutes: 90, status: "pending" });
  assert.equal((await call("tutor", "/api/students/kim/lesson-usage")).status, 200);
});

test("family-management endpoints reject students, parents and a non-admin teacher", async t => {
  if (skip(t)) return;
  const writes = [
    ["/api/students", { name: "Nope" }],
    ["/api/students/kim/enrolment", { year: 12, subjects: ["math"] }],
    ["/api/students/kim/tuition-balance", { purchasedHours: 100, completedHours: 0, paidCents: null }],
    ["/api/students/kim/parents", { name: "Someone", email: "someone@example.com" }],
    ["/api/students/kim/invitations", { role: "student", email: "kim@example.com" }],
    ["/api/students/kim/contact", { email: "kim@example.com" }],
    ["/api/students/identity", { student: "kim", firstName: "K", lastName: "M", dob: "2008-01-01" }],
    ["/api/teachers/invitations", { email: "t@example.com" }],
  ];
  for (const who of ["kim", "kim-parent", "co", "other"])
    for (const [path, body] of writes) assert.equal((await call(who, path, body)).status, 403, `${who} POST ${path}`);
  for (const who of ["kim", "kim-parent"]) {
    assert.equal((await call(who, "/api/students/directory?q=kim")).status, 403, `${who} directory`);
    assert.equal((await call(who, "/api/slots", { student: "kim" })).status, 403, `${who} POST /api/slots`);
    assert.equal((await call(who, "/api/topic-order", { student: "kim", subject: "math", topic: "x" })).status, 403, `${who} topic order`);
  }
  const kim = (await db`select profile from classes_accounts where id = 'kim'`)[0].profile;
  assert.equal(kim.year, 11);
  assert.equal(kim.tuitionBalance, undefined);
});

test("each role only sees its own students", async t => {
  if (skip(t)) return;
  const ids = async (who) => (await call(who, "/api/home")).body.students.map((s) => s.id).sort();
  assert.deepEqual(await ids("kim"), ["kim"]);
  assert.deepEqual(await ids("kim-parent"), ["kim"]);
  assert.deepEqual(await ids("other"), ["max"], "another teacher's roster stays out");
  assert.deepEqual(await ids("co"), ["kim"]);
  const calendar = async (who) => (await call(who, `/api/calendar?from=${adelaide(0)}&to=${adelaide(7)}`)).body.occurrences.map((o) => o.student);
  assert.deepEqual([...new Set(await calendar("kim"))], ["kim"]);
  assert.deepEqual([...new Set(await calendar("other"))], ["max"]);
  assert.equal((await call("other", "/api/students/kim/enrolment", { year: 12, subjects: ["math"] })).status, 403);
});

test("role-only endpoints: product tour, play link, family links", async t => {
  if (skip(t)) return;
  assert.equal((await call("tutor", "/api/product-tour", { outcome: "skipped" })).status, 403);
  assert.equal((await call("kim", "/api/product-tour", { outcome: "maybe" })).status, 400);
  assert.equal((await call("kim", "/api/product-tour", { outcome: "completed" })).status, 200);
  for (const who of ["tutor", "kim-parent"]) assert.equal((await call(who, "/api/play-link", {})).status, 403, who + " play link");
  assert.equal((await call("kim", "/api/play-link", {})).status, 200);
  assert.equal((await call("kim", "/api/family/request", { method: "email", email: "x@example.com" })).status, 403);
  assert.equal((await call("tutor", "/api/family/verify", { code: "123456" })).status, 403);
  assert.equal((await call("kim-parent", "/api/family/approve", { parent: "kim-parent" })).status, 403);
  assert.equal((await call("kim-parent", "/api/family/verify", { code: "12" })).status, 400);
  assert.equal((await call("kim-parent", "/api/family/verify", { code: "123456" })).status, 400, "no request pending");
  assert.equal((await call("kim", "/api/family/approve", { parent: "kim-parent" })).status, 400, "no request pending");
  assert.equal((await call("kim", "/api/time-zone", { timeZone: "Mars/Olympus" })).status, 400);
  assert.equal((await call("kim", "/api/time-zone", { timeZone: "Australia/Sydney" })).status, 200);
});

test("pending account: an empty home, everything else refused", async t => {
  if (skip(t)) return;
  const home = await call("newcomer", "/api/home");
  assert.equal(home.status, 200);
  assert.equal(home.body.user.role, "pending");
  assert.deepEqual([home.body.students, home.body.classes, home.body.schedule], [[], [], []]);
  for (const [path, body] of [["/api/calendar?from=2026-01-01&to=2026-01-31"], ["/api/play-link", {}], ["/api/product-tour", { outcome: "skipped" }],
    ["/api/family/request", { method: "email", email: "x@example.com" }], ["/api/students", { name: "x" }]])
    assert.equal((await call("newcomer", path, body)).status, 403, "pending " + path);
});

test("sessions: missing, forged, expired and logged-out cookies get 401", async t => {
  if (skip(t)) return;
  assert.equal((await call(null, "/api/home")).status, 401);
  assert.equal((await call(null, "/api/home", undefined, "GET", { cookie: `${cookieName}=${"0".repeat(64)}` })).status, 401);
  assert.equal((await call(null, "/api/home", undefined, "GET", { cookie: `${cookieName}=not-a-token` })).status, 401);
  // An expired session row.
  const token = key();
  await db`insert into classes_sessions values (${hashKey(token)}, 'kim', ${Date.now() - 1000})`;
  assert.equal((await call(null, "/api/home", undefined, "GET", { cookie: `${cookieName}=${token}` })).status, 401);
  // A disabled account's live session.
  const live = key();
  await db`insert into classes_sessions values (${hashKey(live)}, 'lee', ${Date.now() + 60000})`;
  assert.equal((await call(null, "/api/home", undefined, "GET", { cookie: `${cookieName}=${live}` })).status, 200);
  await db`update classes_accounts set profile = profile || '{"disabled":true}' where id = 'lee'`;
  assert.equal((await call(null, "/api/home", undefined, "GET", { cookie: `${cookieName}=${live}` })).status, 401);
  await db`update classes_accounts set profile = profile - 'disabled' where id = 'lee'`;
  // Logout ends the session server-side; the old cookie no longer works.
  const res = await fetch(origin + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: roster.find((p) => p.id === "kim").key }) });
  const cookie = res.headers.getSetCookie()[0];
  assert.match(cookie, /HttpOnly; SameSite=Strict; Path=\/; Max-Age=43200/);
  const kim = cookie.split(";")[0];
  assert.equal((await call(null, "/api/logout", {}, "POST", { cookie: kim })).status, 200);
  assert.equal((await call(null, "/api/home", undefined, "GET", { cookie: kim })).status, 401);
  assert.equal((await call(null, "/api/logout", {}, "POST", { cookie: kim })).status, 401);
});

test("invitations: an expired or unknown key is refused by /api/join", async t => {
  if (skip(t)) return;
  const invited = roster.find((p) => p.id === "invited");
  assert.equal((await call(null, "/api/join", { key: "expired-" + invited.key })).status, 401);
  assert.equal((await call(null, "/api/join", { key: key() })).status, 401);
  assert.equal((await call(null, "/api/join", { key: "short" })).status, 401);
  assert.equal((await call(null, "/api/join", { key: 42 })).status, 401);
});

test("sign-in flow: start validates its input; a tampered or missing state ends at the sign-in notice", async t => {
  if (skip(t)) return;
  assert.equal((await call(null, "/api/vertile/start", { role: "admin" })).status, 400);
  assert.equal((await call(null, "/api/vertile/start", { role: "student", invitationKey: "abc" })).status, 400);
  const started = await call(null, "/api/vertile/start", { role: "parent" });
  assert.equal(started.status, 200);
  const authorize = new URL(started.body.url);
  assert.equal(authorize.searchParams.get("client_id"), "stemina-classes-parent");
  assert.equal(authorize.searchParams.get("code_challenge_method"), "S256");
  const flow = started.headers.getSetCookie()[0].split(";")[0];
  const state = authorize.searchParams.get("state");
  for (const [query, cookie] of [[`state=tampered&code=x`, flow], [`state=${state}`, flow], [`state=${state}&code=x`, ""]]) {
    const res = await call(null, "/api/vertile/callback?" + query, undefined, "GET", cookie ? { cookie } : {});
    assert.equal(res.status, 303, query);
    assert.match(res.headers.get("location"), /^\/sign-in\.html#notice=Sign-in%20expired/, query);
    assert.match(res.headers.getSetCookie().join("\n"), /classes_oauth_\d+=;.*Max-Age=0/, "the flow cookie is cleared");
  }
  assert.equal((await call(null, "/api/vertile/start", { role: "student" }, "POST", { origin: "https://evil.example" })).status, 403);
});

test("lesson sections: only the lesson's teacher edits them, only its student answers, nothing leaks to the family", async t => {
  if (skip(t)) return;
  const id = "sections-lesson";
  await db`insert into classes_records values (${id}, ${db.json({ id, teacher: "tutor", student: "kim", subject: "math", title: "Logs",
    date: adelaide(1), notes: "Logs", next: "", status: "Class notes", publication: "published", questions: [], answers: [], materials: [], paper: [] })})`;
  const q = { kind: "short", prompt: "Solve $e^x = 7$.", marks: 2, answer: "$x = \\ln 7$", solution: "Take ln of both sides." };
  const sections = [{ kind: "questions", title: "In-class practice", questions: [q] }, { kind: "homework" }];
  for (const who of ["kim", "kim-parent"]) assert.equal((await call(who, `/api/classes/${id}/sections`, { sections })).status, 403, who);
  for (const who of ["co", "other"]) assert.equal((await call(who, `/api/classes/${id}/sections`, { sections })).status, 404, who);
  assert.equal((await call("tutor", `/api/classes/${id}/sections`, { sections: Array.from({ length: 9 }, () => sections[0]) })).status, 400);
  assert.equal((await call("tutor", `/api/classes/${id}/sections`, { sections: [{ kind: "questions", title: "", questions: [] }] })).status, 400);
  assert.equal((await call("tutor", `/api/classes/${id}/sections`, { sections: [{ kind: "questions", title: "X", questions: [{ kind: "short", prompt: "", marks: 1 }] }] })).status, 400);
  const saved = await call("tutor", `/api/classes/${id}/sections`, { sections });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.sections.map(s => s.kind), ["questions", "homework"]);
  const sid = saved.body.sections[0].id;
  assert.match(sid, /^[0-9a-f-]{36}$/, "the server names a new section");
  for (const who of ["kim-parent", "tutor"]) assert.equal((await call(who, `/api/classes/${id}/section-answer/${sid}`, { index: 0, text: "ln 7" })).status, 403, who);
  assert.equal((await call("lee", `/api/classes/${id}/section-answer/${sid}`, { index: 0, text: "ln 7" })).status, 404);
  assert.equal((await call("kim", `/api/classes/${id}/section-answer/nope`, { index: 0, text: "ln 7" })).status, 400);
  assert.equal((await call("kim", `/api/classes/${id}/section-answer/${sid}`, { index: 3, text: "ln 7" })).status, 400);
  assert.equal((await call("kim", `/api/classes/${id}/section-answer/${sid}`, { index: 0, text: "ln 7" })).status, 200);
  const lessonFor = async who => (await call(who, "/api/home")).body.classes.find(c => c.id === id);
  const kimView = (await lessonFor("kim")).sections[0];
  assert.equal(kimView.questions[0].solution, undefined);
  assert.deepEqual(kimView.answers, [{ text: "ln 7" }]);
  assert.deepEqual((await lessonFor("kim-parent")).sections[0].answers, []);
  // Reordering and showing solutions keeps the student's answer to an unchanged question.
  const shown = await call("tutor", `/api/classes/${id}/sections`, { sections: [{ kind: "homework" }, { id: sid, kind: "questions", title: "In-class practice", solutions: true, questions: [q] }] });
  assert.equal(shown.status, 200);
  assert.deepEqual(shown.body.sections.map(s => s.id), ["homework", sid]);
  const parentView = (await lessonFor("kim-parent")).sections[1];
  assert.equal(parentView.questions[0].solution, "Take ln of both sides.");
  assert.deepEqual(parentView.answers, [{ text: "ln 7" }]);
  const [{ record }] = await db`select record from classes_records where id = ${id}`;
  assert.equal(record.status, "Class notes", "sections never touch the homework workflow");
  // A draft lesson with a question section can be published without a file.
  await db`update classes_records set record = record || '{"publication":"draft"}'::jsonb where id = ${id}`;
  assert.equal((await call("tutor", `/api/classes/${id}/publish`, { materialIds: [] })).status, 200);
  assert.equal((await db`select record->>'publication' as p from classes_records where id = ${id}`)[0].p, "published");
});

test("lesson sections: the display mode is validated, defaults to all on one page, and survives a save that leaves it out", async t => {
  if (skip(t)) return;
  const id = "sections-display-lesson";
  await db`insert into classes_records values (${id}, ${db.json({ id, teacher: "tutor", student: "kim", subject: "math", title: "Logs",
    date: adelaide(1), notes: "Logs", next: "", status: "Class notes", publication: "published", questions: [], answers: [], materials: [], paper: [] })})`;
  const q = { kind: "short", prompt: "Solve $e^x = 7$.", marks: 2, answer: "$x = \\ln 7$", solution: "Take ln of both sides." };
  const url = `/api/classes/${id}/sections`;
  for (const display of ["paged", "", 1, true, {}]) assert.equal((await call("tutor", url, { sections: [{ kind: "questions", title: "X", display, questions: [q] }] })).status, 400, JSON.stringify(display));
  for (const who of ["kim", "kim-parent"]) assert.equal((await call(who, url, { sections: [{ kind: "questions", title: "X", display: "single", questions: [q] }] })).status, 403, who);
  const first = await call("tutor", url, { sections: [{ kind: "questions", title: "A", questions: [q] }, { kind: "questions", title: "B", display: "single", questions: [q, q] }] });
  assert.equal(first.status, 200);
  assert.deepEqual(first.body.sections.filter(s => s.kind === "questions").map(s => s.display), ["all", "single"], "left out means all on one page");
  const [a, b] = first.body.sections;
  const again = await call("tutor", url, { sections: [{ id: a.id, kind: "questions", title: "A", display: "single", questions: [q] }, { id: b.id, kind: "questions", title: "B", questions: [q, q] }, { kind: "homework" }] });
  assert.deepEqual(again.body.sections.filter(s => s.kind === "questions").map(s => s.display), ["single", "single"], "a value sent is used; one left out stays as it was");
  const lessonFor = async who => (await call(who, "/api/home")).body.classes.find(c => c.id === id);
  assert.deepEqual((await lessonFor("tutor")).sections.filter(s => s.kind === "questions").map(s => s.display), ["single", "single"]);
});

test("section answers stay on the same question after editing a formula and removing an earlier question", async t => {
  if (skip(t)) return;
  const id = "section-formulas";
  const lesson = { id, teacher: "tutor", student: "kim", subject: "math", title: "Working",
    date: adelaide(1), notes: "Rates", status: "Class notes", publication: "published" };
  await db`insert into classes_records values (${id}, ${db.json(lesson)})`;
  const url = "/api/classes/" + id;
  const figure = "/api/gamsat-figures/" + "f".repeat(64) + ".png";
  const keyImage = "/api/gamsat-figures/" + "b".repeat(64) + ".png";
  const questions = [
    { kind: "short", prompt: "Warm-up", marks: 1 },
    { kind: "working", prompt: "Consider $\\ln x = 2 \\iff x = e^2$.", marks: 2 },
    { kind: "extended", bankId: "figure", source: "Private folder", prompt: "Explain. ![Graph](" + figure + ")", solution: "![Key](" + keyImage + ")", parts: ["a", "b"].map(label => ({ label, marks: 1, prompt: "Step " + label, answer: "Key" })) },
  ];
  const save = section => call("tutor", url + "/sections", { sections: [section] });
  const first = await save({ kind: "questions", title: "Rates", questions });
  const section = first.body.sections[0];
  const answer = (index, data) => call("kim", url + "/section-answer/" + section.id, { index, questionId: section.questions[index].id, ...data });
  const lines = [{ note: "Therefore $x=e^2$.", formula: "" }];
  const parts = ["$\\frac12$", "Explain the units."];
  assert.equal((await answer(1, { lines })).status, 200);
  assert.equal((await answer(2, { parts })).status, 200);
  const edited = section.questions.slice(1);
  edited[0].prompt = "Consider $\\ln x=2\\iff x=e^2$.";
  const result = await save({ ...section, questions: edited, display: "single" });
  assert.equal(result.status, 200);
  const view = async who => (await call(who, "/api/home")).body.classes.find(c => c.id === id).sections[0];
  const student = await view("kim");
  assert.deepEqual(student.answers, [{ text: "", lines }, { text: "", parts }]);
  assert.equal(student.questions[1].parts[0].answer, undefined);
  assert.equal(student.questions[1].source, undefined);
  assert.equal((await call("kim", figure)).status, 302);
  assert.equal((await call("lee", figure)).status, 404);
  assert.equal((await call("kim", keyImage)).status, 404);
  assert.deepEqual((await view("kim-parent")).answers, []);
  assert.equal((await answer(1, { lines })).status, 400, "a stale tab must not overwrite a different question");
  await save({ ...section, questions: edited, solutions: true });
  assert.deepEqual((await view("kim-parent")).answers, student.answers);
  assert.equal((await call("kim-parent", keyImage)).status, 302);
});

test("editable diagrams stay private to one learner and question, and a draft alone cannot be handed in", async t => {
  if (skip(t)) return;
  const id = "diagrams";
  const question = { id: "circuit", kind: "short", prompt: "Draw a circuit.", marks: 1 };
  const lesson = { id, teacher: "tutor", student: "kim", subject: "math", title: "Circuits",
    date: adelaide(1), status: "Assigned", publication: "published", questions: [question],
    sections: [{ kind: "questions", id: "lab", title: "Practice", questions: [question], solutions: true }] };
  await db`insert into classes_records values (${id}, ${db.json(lesson)})`;
  const base = "/api/classes/" + id, lab = base + "/diagram/lab?question=circuit", homework = base + "/diagram/0";
  const draft = { id: "d1", title: "Private sketch", items: [
    { id: "r", type: "resistor", color: "#202939", x: 0, y: 0, w: 100, h: 44, r: 0, label: "R" },
    { id: "w", type: "wire", color: "#202939", a: { node: "r", port: 1 }, b: { x: 120, y: 0 } },
  ] };
  assert.equal((await call("kim", lab, draft)).status, 200);
  assert.deepEqual((await call("kim", lab)).body.drafts, [draft]);
  assert.deepEqual((await call("kim", homework)).body.drafts, []);
  for (const role of ["tutor", "kim-parent"]) {
    assert.equal((await call(role, lab)).status, 403);
    assert.equal((await call(role, lab, draft)).status, 403);
    const section = (await call(role, "/api/home")).body.classes.find(c => c.id === id).sections[0];
    assert.deepEqual(section.answers, [{ text: "" }]);
    assert.equal(section.answered, 0);
  }
  assert.equal((await call("lee", lab)).status, 404);
  assert.equal((await call("kim", homework, draft)).status, 200);
  assert.equal((await call("kim", base + "/submit", {})).status, 400);
  assert.equal((await call("kim", base + "/answer/0", { text: "Series" })).status, 200);
  assert.equal((await call("kim", base + "/submit", {})).status, 200);
  assert.equal((await call("kim", homework, draft)).status, 400);
});
