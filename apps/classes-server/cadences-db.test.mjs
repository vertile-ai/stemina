// The cadence scheduler and teacher routes against a temporary database on the local Play Postgres
// (apps/server/.env, as in pnpm classes:test:e2e). Lazy publishing: skipped when that database is not configured or not local.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { parseEnv } from "node:util";
import postgres from "postgres";
import { cadenceRoute, catchUpCadences } from "./cadences.mjs";

const root = resolve(import.meta.dirname, "../..");
const envPath = join(root, "apps/server/.env");
const base = existsSync(envPath) ? parseEnv(readFileSync(envPath, "utf8")).DATABASE_URL : undefined;
const local = base && ["127.0.0.1", "localhost"].includes(new URL(base).hostname);
const skip = local ? false : "needs the local Play Postgres in apps/server/.env (pnpm dev:setup)";

let admin, sql, dbName;
const monday0800 = new Date("2026-11-29T21:30:00Z"); // Monday 30 November 2026, 08:00 Adelaide
const teacher = { id: "t1", role: "teacher", students: ["s1"], subjectsOf: { s1: ["gamsat"] }, name: "Tutor" };
const account = (profile) => sql`insert into classes_accounts values (${profile.id}, ${sql.json(profile)}, ${"key-" + profile.id})`;
const question = (n) => ({ id: `gamsat:e2e-${n}`, subject: "gamsat", file: "unit-1.md", order: n, topic: "Section 1", kind: "choice",
  prompt: `Question ${n}`, marks: 1, options: ["A", "B", "C", "D"], correct: [n % 4] });
const route = (method, target, body, user = teacher) => {
  const url = new URL("http://localhost" + target);
  return cadenceRoute(sql, { path: url.pathname, method, url, user, body: async () => body, today: "2026-11-28", now: new Date("2026-11-27T00:00:00Z") });
};
const create = (extra = {}) => route("POST", "/api/cadences", {
  student: "s1", subject: "gamsat", daysOfWeek: [1, 6], publishTime: "08:00", timezone: "Australia/Adelaide", questionCount: 2, ...extra,
});

before(async () => {
  if (skip) return;
  admin = postgres(base, { max: 1, onnotice: () => {} });
  dbName = "classes_cadence_test_" + randomBytes(6).toString("hex");
  await admin`create database ${admin(dbName)}`;
  const url = new URL(base);
  url.pathname = "/" + dbName;
  sql = postgres(url.href, { max: 2, onnotice: () => {} });
  const migrations = join(root, "apps/server/drizzle");
  for (const name of readdirSync(migrations).filter((n) => n.endsWith(".sql")).sort())
    await sql.unsafe(readFileSync(join(migrations, name), "utf8"));
  await account({ ...teacher, subjectsOf: undefined });
  await account({ id: "s1", role: "student", students: ["s1"], subjects: ["gamsat"], name: "Jason", contactEmail: "student@example.com" });
  await account({ id: "s2", role: "student", students: ["s2"], subjects: ["gamsat"], name: "Other" });
  for (const n of [1, 2, 3, 4, 5]) await sql`insert into classes_questions values (${question(n).id}, ${sql.json(question(n))})`;
});
after(async () => {
  if (skip) return;
  await sql.end();
  await admin`drop database ${admin(dbName)} with (force)`;
  await admin.end();
});

test("teacher creates, lists and pauses a cadence for a student on their roster", { skip }, async () => {
  const { id } = await create();
  const { cadences } = await route("GET", "/api/cadences?student=s1");
  assert.deepEqual(cadences.map((c) => [c.id, c.student, c.subject, c.config.daysOfWeek, c.config.publishTime, c.paused]),
    [[id, "s1", "gamsat", [1, 6], "08:00", false]]);
  await assert.rejects(create({ student: "s2" }), { status: 400, message: "Choose a student from your roster." });
  await assert.rejects(route("GET", "/api/cadences", undefined, { id: "s1", role: "student" }), { status: 403 });
  await assert.rejects(route("POST", "/api/cadences/" + id, { paused: true }, { ...teacher, id: "someone-else" }), { status: 404 });
  assert.equal(await route("GET", "/api/other"), undefined, "other paths are not cadence routes");
  await sql`delete from classes_cadences`;
});

const catchUp = (iso, studentIds = ["s1"]) => catchUpCadences(sql, { studentIds, now: new Date(iso) });
const result = (extra) => ({ published: 0, skipped: 0, empty: 0, failed: 0, ...extra });
const records = async () => (await sql`select record from classes_records order by record->>'date'`).map((r) => r.record);

test("catch-up publishes the latest due set once, with the next unseen bank questions", { skip }, async () => {
  const { id } = await create({ startsOn: "2026-11-30" });
  assert.deepEqual(await catchUp("2026-11-29T21:29:00Z"), result(), "07:59, the cadence has not started");
  assert.deepEqual(await catchUp("2026-11-29T21:30:00Z"), result({ published: 1 }), "Monday 08:00");
  assert.deepEqual(await catchUp("2026-11-29T21:31:00Z"), result(), "a second read publishes nothing");
  assert.deepEqual(await catchUp("2026-11-30T03:00:00Z", ["s2", "s1"]), result(), "nor later the same day");
  const [hw] = await records();
  assert.deepEqual([hw.teacher, hw.student, hw.subject, hw.status, hw.publication, hw.date, hw.due, hw.cadence],
    ["t1", "s1", "gamsat", "Assigned", "published", "2026-11-30", "2026-12-05", id]);
  assert.deepEqual(hw.questions.map((q) => q.bankId), ["gamsat:e2e-1", "gamsat:e2e-2"]);
  assert.equal(hw.answers.length, 2);

  // Saturday's set continues with questions the student has not had.
  await catchUp("2026-12-04T21:30:00Z");
  const sat = (await records()).find((r) => r.date === "2026-12-05");
  assert.deepEqual(sat.questions.map((q) => q.bankId), ["gamsat:e2e-3", "gamsat:e2e-4"]);
  assert.equal(sat.due, "2026-12-07");
});

test("concurrent reads publish a set only once", { skip }, async () => {
  const before = (await records()).length;
  await Promise.all([1, 2, 3, 4].map(() => catchUp("2026-12-06T21:30:00Z")));
  assert.equal((await records()).length, before + 1, "Monday 7 December 08:00");
});

test("only the latest missed set is published, not the ones before it", { skip }, async () => {
  const before = (await records()).length;
  for (const n of [10, 11, 12, 13]) await sql`insert into classes_questions values (${question(n).id}, ${sql.json(question(n))})`;
  // Nobody looked from Monday 7 December until Thursday 17 December: Saturday 12 December and Monday 14 December
  // were missed, and only the latest cadence day before the read (Monday 14 December) is published.
  assert.deepEqual(await catchUp("2026-12-16T21:30:00Z"), result({ published: 1 }));
  assert.deepEqual((await records()).filter((r) => ["2026-12-12", "2026-12-14"].includes(r.date)).map((r) => r.date), ["2026-12-14"]);
  assert.equal((await records()).length, before + 1);
});

test("paused cadences publish nothing until resumed; an exhausted bank retries later", { skip }, async () => {
  const [{ id }] = await sql`select id from classes_cadences`;
  await route("POST", "/api/cadences/" + id, { paused: true });
  assert.equal((await catchUp("2026-12-19T21:30:00Z")).published, 0, "Saturday 19 December, paused");
  await route("POST", "/api/cadences/" + id, { paused: false });
  assert.equal((await catchUp("2026-12-19T21:31:00Z")).published, 1, "resumed: Saturday's set (the last two bank questions)");
  assert.deepEqual(await catchUp("2026-12-20T21:30:00Z"), result({ empty: 1 }), "Monday 21 December: the bank is used up");
  await sql`insert into classes_questions values (${question(6).id}, ${sql.json(question(6))})`;
  assert.deepEqual(await catchUp("2026-12-20T22:00:00Z"), result({ published: 1 }), "a later read publishes it once there are questions");
});

test("the teacher's cadence list read publishes for that student", { skip }, async () => {
  const before = (await records()).length;
  await sql`insert into classes_questions values (${question(7).id}, ${sql.json(question(7))})`;
  const user = { ...teacher };
  const url = new URL("http://localhost/api/cadences?student=s1");
  await cadenceRoute(sql, { path: url.pathname, method: "GET", url, user, body: async () => ({}), today: "2026-11-28", now: new Date("2026-12-25T21:30:00Z") });
  assert.equal((await records()).length, before + 1, "Saturday 26 December 08:00");
});

test("a student no longer enrolled in the subject or on the teacher's roster gets nothing", { skip }, async () => {
  const before = (await records()).length;
  await sql`insert into classes_questions values (${question(8).id}, ${sql.json(question(8))})`;
  await sql`update classes_accounts set profile = profile || '{"subjects": []}'::jsonb where id = 's1'`;
  assert.deepEqual(await catchUp("2027-01-03T21:30:00Z"), result({ skipped: 1 }));
  await sql`update classes_accounts set profile = profile || '{"subjects": ["gamsat"]}'::jsonb where id = 's1'`;
  await sql`update classes_accounts set profile = profile || '{"students": []}'::jsonb where id = 't1'`;
  assert.equal((await catchUp("2027-01-03T21:30:00Z")).skipped, 1);
  assert.equal((await records()).length, before);
});

test("a bank question with a fractional order still publishes, in numeric order", { skip }, async () => {
  await account({ id: "t-frac", role: "teacher", students: ["s-frac"], name: "Frac tutor" });
  await account({ id: "s-frac", role: "student", students: ["s-frac"], subjects: ["gamsat"], name: "Frac student" });
  const frac = (id, order) => ({ id: `gamsat:frac-${id}`, subject: "gamsat", file: "frac.md", order, topic: "Section 1",
    kind: "choice", prompt: `Frac ${id}`, marks: 1, options: ["A", "B", "C", "D"], correct: [0] });
  for (const [id, order] of [["late", 137.5], ["mid", 10], ["early", 2], ["first", 1], ["none", null]])
    await sql`insert into classes_questions values (${frac(id, order).id}, ${sql.json(frac(id, order))})`;
  const user = { id: "t-frac", role: "teacher", students: ["s-frac"], subjectsOf: { "s-frac": ["gamsat"] }, name: "Frac tutor" };
  const { id } = await route("POST", "/api/cadences", {
    student: "s-frac", subject: "gamsat", daysOfWeek: [1, 6], publishTime: "08:00", timezone: "Australia/Adelaide",
    questionCount: 3, startsOn: "2026-11-30",
  }, user);
  assert.deepEqual(await catchUp("2026-11-29T21:30:00Z", ["s-frac"]), result({ published: 1 }));
  const hw = (await records()).find((r) => r.cadence === id);
  assert.deepEqual(hw.questions.map((q) => q.bankId), ["gamsat:frac-first", "gamsat:frac-early", "gamsat:frac-mid"]);
});
