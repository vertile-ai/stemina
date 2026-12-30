// Prepared lessons: written ahead, teacher-only until scheduled on a student's timetable. Runs a real server against a
// temporary local Postgres database (skipped when apps/server/.env has none). Resend is stubbed by invitation-test-mail.mjs.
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
  { id: "tutor", name: "Tutor", role: "teacher", manageTeachers: true, students: ["kim", "lee"], key: key() },
  { id: "kim", name: "Kim", role: "student", year: 11, subjects: ["math"], students: ["kim"], key: key() },
  { id: "kim-parent", name: "Kim's parent", role: "parent", students: ["kim"], key: key() },
  { id: "lee", name: "Lee", role: "student", year: 11, subjects: ["physics"], students: ["lee"], key: key() },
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
const home = async who => (await call(who, "/api/home")).body;
const ids = list => (list || []).map(c => c.id);
const questions = [
  { kind: "short", prompt: "Differentiate $x^2$.", marks: "2", answer: "2x", solution: "Power rule." },
  { kind: "single", prompt: "Which is $\\frac{d}{dx}(3x)$?", marks: "1", options: ["$3$", "$3x$"], correct: [0] },
];
const lesson = (extra = {}) => ({ prepared: true, subject: "math", title: "Differentiation review", notes: "Power rule and chain rule.",
  homeworkDraft: { questions, due: null, assessmentType: "homework", reviewMode: "final" }, ...extra });
const create = async extra => (await call("tutor", "/api/classes", lesson(extra))).body.id;
const record = async id => (await db`select record from classes_records where id = ${id}`)[0].record;
const slots = async () => (await db`select slot from classes_slots`).map(r => r.slot);

before(async () => {
  if (!baseUrl) return;
  const url = new URL(baseUrl);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) return;
  admin = postgres(url.href, { max: 1 });
  try { await admin`select 1`; } catch { await admin.end(); return; }
  available = true;
  dbName = "classes_prepared_test_" + randomBytes(6).toString("hex");
  await admin`create database ${admin(dbName)}`;
  url.pathname = "/" + dbName;
  db = postgres(url.href, { max: 2 });
  const migrations = join(root, "apps/server/drizzle");
  for (const name of readdirSync(migrations).filter(n => n.endsWith(".sql")).sort()) await db.unsafe(readFileSync(join(migrations, name), "utf8"));
  for (const { key: k, ...p } of roster)
    await db`insert into classes_accounts values (${p.id}, ${db.json({ ...p, productTour: "skipped" })}, ${hashKey(k)})`;
  data = mkdtempSync(join(tmpdir(), "classes-prepared-"));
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
  for (const [who, person] of [["tutor", roster[0]], ["kim", roster[1]], ["parent", roster[2]]])
    cookies[who] = (await call(who, "/api/login", { key: person.key })).cookie;
});
after(async () => {
  server?.kill();
  await db?.end();
  if (dbName) await admin`drop database if exists ${admin(dbName)} with (force)`;
  await admin?.end();
  if (data) rmSync(data, { recursive: true, force: true });
});

test("a prepared lesson is teacher-only until it is scheduled", async t => {
  if (!available) return t.skip("local Postgres is not running");
  const id = await create();
  assert(id, "an unassigned prepared lesson can be created without a date or student");
  const draft = await record(id);
  assert.equal(draft.student, "");
  assert.equal(draft.publication, "draft");
  assert.equal(draft.homeworkDraft.questions.length, 2);

  const tutor = await home("tutor");
  assert(ids(tutor.prepared).includes(id), "the teacher sees it under prepared lessons");
  assert(!ids(tutor.classes).includes(id), "and not in the ordinary class list");

  await t.test("assigning a student does not show it to the family", async () => {
    assert.equal((await call("tutor", `/api/classes/${id}/notes`, { title: "Differentiation review", notes: "Power rule.", student: "kim", subject: "math" })).status, 200);
    assert.equal((await record(id)).student, "kim");
    for (const who of ["kim", "parent"]) {
      assert(!ids((await home(who)).classes).includes(id), who + " cannot list it");
      assert(!(await home(who)).prepared, who + " gets no prepared list");
      assert.equal((await call(who, `/api/classes/${id}/files/none`)).status, 404, who + " cannot open it");
    }
    assert(ids((await home("tutor")).prepared).includes(id));
  });

  await t.test("it cannot be published without a schedule", async () => {
    const res = await call("tutor", `/api/classes/${id}/publish`, { materialIds: [] });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /Schedule this prepared lesson/);
  });

  await t.test("only the teacher can schedule it", async () => {
    assert([403, 404].includes((await call("kim", `/api/classes/${id}/schedule`, { date: adelaide(1), time: "16:00" })).status));
  });

  await t.test("scheduling needs a start time and a date that is not past", async () => {
    assert.equal((await call("tutor", `/api/classes/${id}/schedule`, { date: adelaide(1) })).status, 400);
    assert.equal((await call("tutor", `/api/classes/${id}/schedule`, { date: adelaide(-1), time: "16:00" })).status, 400);
    assert(!ids((await home("kim")).classes).includes(id));
    assert.equal((await slots()).length, 0);
  });

  const date = adelaide(2);
  await t.test("scheduling on a new time makes it visible to the student and parent", async () => {
    assert.equal((await call("tutor", `/api/classes/${id}/schedule`, { date, time: "16:00", minutes: 60 })).status, 200);
    const [slot] = await slots();
    assert.deepEqual([slot.student, slot.subject, slot.from, slot.time, slot.weekly], ["kim", "math", date, "16:00", false]);
    assert.equal(slot.records[date], id);
    const after = await record(id);
    assert.equal(after.publication, "published");
    assert.equal(after.status, "Assigned", "the prepared questions become the class's questions");
    assert.equal(after.questions.length, 2);
    for (const who of ["kim", "parent"]) {
      const h = await home(who);
      const seen = h.classes.find(c => c.id === id);
      assert(seen, who + " sees the scheduled lesson");
      assert.equal(seen.date, date);
      assert(!("prepared" in seen) && !("scheduled" in seen), "no teacher-only fields");
      assert(h.schedule.some(o => o.date === date && o.time === "16:00" && o.record?.id === id), who + " sees it on the timetable");
    }
    const tutor = await home("tutor");
    assert(!ids(tutor.prepared).includes(id));
    assert(ids(tutor.classes).includes(id));
    assert.equal((await call("tutor", `/api/classes/${id}/schedule`, { date, time: "17:00" })).status, 400, "cannot be scheduled twice");
  });

  await t.test("unscheduling returns it to the teacher only and removes the slot it made", async () => {
    assert.equal((await call("tutor", `/api/classes/${id}/unschedule`, {})).status, 200);
    assert.equal((await slots()).length, 0);
    const back = await record(id);
    assert.equal(back.publication, "draft");
    assert.equal(back.date, "");
    assert.equal(back.calendarLinked, undefined);
    for (const who of ["kim", "parent"]) {
      const h = await home(who);
      assert(!ids(h.classes).includes(id));
      assert(!h.schedule.some(o => o.record?.id === id));
      assert.equal((await call(who, `/api/classes/${id}/files/none`)).status, 404);
    }
    assert(ids((await home("tutor")).prepared).includes(id));
  });
});

test("files attached to a prepared lesson stay private unless chosen when scheduling", async t => {
  if (!available) return t.skip("local Postgres is not running");
  const sheet = { id: "11111111-1111-4111-8111-111111111111", name: "Original sheet.pdf", type: "application/pdf", staffOnly: true, caption: "" };
  const handout = { ...sheet, id: "22222222-2222-4222-8222-222222222222", name: "Handout.pdf" };
  const id = await create({ student: "kim", title: "With files" });
  await db`update classes_records set record = jsonb_set(record, '{materials}', ${db.json([sheet, handout])}) where id = ${id}`;
  const tutorSees = (await home("tutor")).prepared.find(c => c.id === id);
  assert.deepEqual(tutorSees.materials.map(m => m.staffOnly), [true, true], "the teacher sees both files as private");
  assert.equal((await call("tutor", `/api/classes/${id}/schedule`, { date: adelaide(4), time: "09:00", materialIds: [handout.id] })).status, 200);
  for (const who of ["kim", "parent"]) {
    const seen = (await home(who)).classes.find(c => c.id === id);
    assert.deepEqual(seen.materials.map(m => m.name), ["Handout.pdf"], who + " sees only the file the teacher chose");
  }
  assert.equal((await record(id)).materials.find(m => m.id === sheet.id).staffOnly, true);
});

test("scheduling is gated by enrolment, notes and the student's slot", async t => {
  if (!available) return t.skip("local Postgres is not running");
  const id = await create({ student: "", title: "Gated" });
  assert.equal((await call("tutor", `/api/classes/${id}/schedule`, { student: "lee", date: adelaide(3), time: "10:00" })).status, 400, "Lee is not enrolled in maths");
  assert.equal((await call("tutor", `/api/classes/${id}/schedule`, { date: adelaide(3), time: "10:00" })).status, 400, "an unassigned lesson needs a student");
  const bare = await create({ notes: "", title: "No notes" });
  assert.equal((await call("tutor", `/api/classes/${bare}/schedule`, { student: "kim", date: adelaide(3), time: "10:00" })).status, 400, "notes are required");

  await t.test("attaching to an existing weekly class, then cancelling that class, releases the lesson", async u => {
    const start = adelaide(4);
    const made = await call("tutor", "/api/slots", { student: "kim", subject: "math", date: start, time: "15:30", minutes: 60, weekly: true });
    assert.equal(made.status, 200);
    const slot = made.body.id;
    const other = await call("tutor", `/api/classes/${id}/schedule`, { student: "kim", slot, key: adelaide(5) });
    assert.equal(other.status, 400, "the key must be an occurrence of the slot");
    assert.equal((await call("tutor", `/api/classes/${id}/schedule`, { student: "kim", slot, key: start })).status, 200);
    assert.equal((await record(id)).scheduled.created, false);
    assert(ids((await home("kim")).classes).includes(id));
    const clash = await create({ title: "Second" });
    assert.equal((await call("tutor", `/api/classes/${clash}/schedule`, { student: "kim", slot, key: start })).status, 400, "one lesson per class");

    await u.test("enrolment gating hides it if the student is no longer enrolled", async () => {
      await db`update classes_accounts set profile = profile || '{"subjects":["physics"]}'::jsonb where id = 'kim'`;
      assert(!ids((await home("kim")).classes).includes(id));
      assert(!ids((await home("parent")).classes).includes(id));
      await db`update classes_accounts set profile = profile || '{"subjects":["math"]}'::jsonb where id = 'kim'`;
      assert(ids((await home("kim")).classes).includes(id));
    });

    assert.equal((await call("tutor", `/api/slots/${slot}/occurrence`, { key: start, action: "cancel" })).status, 200);
    assert.equal((await record(id)).publication, "draft");
    assert(!ids((await home("kim")).classes).includes(id));
    assert(ids((await home("tutor")).prepared).includes(id));
    assert.equal((await slots()).filter(s => s.id === slot).length, 1, "the teacher's own slot stays");
  });

  await t.test("student work blocks unscheduling", async () => {
    const worked = await create({ title: "Worked" });
    const scheduled = await call("tutor", `/api/classes/${worked}/schedule`, { student: "kim", date: adelaide(6), time: "09:00" });
    assert.equal(scheduled.status, 200, JSON.stringify(scheduled.body));
    const answered = await call("kim", `/api/classes/${worked}/answer/0`, { text: "2x" });
    assert.equal(answered.status, 200, JSON.stringify(answered.body));
    const res = await call("tutor", `/api/classes/${worked}/unschedule`, {});
    assert.equal(res.status, 400);
    assert(ids((await home("kim")).classes).includes(worked));
  });
});
