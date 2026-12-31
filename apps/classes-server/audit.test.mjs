// The audit log end to end: a real Classes server on a temporary local Postgres database, a few real flows, then the
// audit_events rows they left. Skipped when the local Play Postgres from apps/server/.env is not running.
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
  { id: "tutor", name: "Tutor", role: "teacher", manageTeachers: true, students: ["kim"], key: key() },
  { id: "kim", name: "Kim", role: "student", year: 11, subjects: ["math"], students: ["kim"], key: key() },
  { id: "kim-parent", name: "Kim's parent", role: "parent", students: ["kim"], key: key() },
];
const adelaide = (offsetDays = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" }).format(Date.now() + offsetDays * 86400000);
const freePort = () => new Promise(done => {
  const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); });
});

let admin, db, server, origin, data, dbName, available = false;
const cookies = {};
const call = async (who, path, body, headers = {}) => {
  const res = await fetch(origin + path, { method: body ? "POST" : "GET", redirect: "manual",
    headers: { ...(body && { "content-type": "application/json" }), ...(cookies[who] && { cookie: cookies[who] }), ...headers }, body: body && JSON.stringify(body) });
  return { status: res.status, requestId: res.headers.get("x-request-id"), body: await res.json().catch(() => ({})), cookie: res.headers.getSetCookie?.()[0]?.split(";")[0] };
};
const events = async (where = db``) => {
  // The write is not part of the request: wait until the table stops growing.
  let last = -1;
  for (let i = 0; i < 50; i++) {
    await new Promise(r => setTimeout(r, 100));
    const [{ n }] = await db`select count(*)::int n from audit_events`;
    if (n === last) break;
    last = n;
  }
  return db`select * from audit_events ${where} order by id`;
};

before(async () => {
  if (!baseUrl) return;
  const url = new URL(baseUrl);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) return;
  admin = postgres(url.href, { max: 1 });
  try { await admin`select 1`; } catch { await admin.end(); return; }
  available = true;
  dbName = "classes_audit_test_" + randomBytes(6).toString("hex");
  await admin`create database ${admin(dbName)}`;
  url.pathname = "/" + dbName;
  db = postgres(url.href, { max: 2 });
  const migrations = join(root, "apps/server/drizzle");
  for (const name of readdirSync(migrations).filter(n => n.endsWith(".sql")).sort()) await db.unsafe(readFileSync(join(migrations, name), "utf8"));
  for (const { key: k, ...p } of roster)
    await db`insert into classes_accounts values (${p.id}, ${db.json({ ...p, productTour: "skipped" })}, ${hashKey(k)})`;
  data = mkdtempSync(join(tmpdir(), "classes-audit-"));
  writeFileSync(join(data, "roster.json"), "[]");
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  const issuers = {};
  for (const role of ["STUDENT", "TEACHER", "PARENT"]) issuers[`VERTILE_CLASSES_${role}_AUTH_URL`] = `http://localhost:${await freePort()}`;
  server = spawn(process.execPath, ["--import", join(import.meta.dirname, "invitation-test-mail.mjs"), join(import.meta.dirname, "server.mjs")], {
    cwd: root, stdio: "ignore",
    env: { ...process.env, ...issuers, DATABASE_URL: url.href, CLASSES_DATA: data, CLASSES_PORT: String(port), RESEND_API_KEY: "test-only", PDF_WATERMARK_KEY: key(), CRON_SECRET: "test-cron" },
  });
  for (let i = 0; i < 100; i++) {
    if (await fetch(origin + "/").then(r => r.ok, () => false)) break;
    await new Promise(r => setTimeout(r, 100));
  }
});
after(async () => {
  server?.kill();
  await db?.end();
  if (dbName) await admin`drop database if exists ${admin(dbName)} with (force)`;
  await admin?.end();
  if (data) rmSync(data, { recursive: true, force: true });
});

test("sign-in history survives: every login and failed login is a row with ip, device and a session reference", async t => {
  if (!available) return t.skip("local Postgres is not running");
  const ua = "AuditTest/1.0 (KimLaptop)";
  for (const [who, person] of [["tutor", roster[0]], ["kim", roster[1]], ["parent", roster[2]]])
    cookies[who] = (await call(who, "/api/login", { key: person.key }, { "user-agent": ua, "x-forwarded-for": "203.0.113.9" })).cookie;
  const denied = await call("nobody", "/api/login", { key: "f".repeat(64) }, { "user-agent": ua });
  assert.equal(denied.status, 401);
  const rows = await events(db`where action in ('auth.login', 'auth.login_failed')`);
  const logins = rows.filter(r => r.action === "auth.login").sort((a, b) => a.actor_id.localeCompare(b.actor_id)); // writes are not ordered
  assert.deepEqual(logins.map(r => [r.actor_id, r.actor_role, r.outcome]), [["kim", "student", "ok"], ["kim-parent", "parent", "ok"], ["tutor", "teacher", "ok"]]);
  for (const r of logins) {
    assert.equal(r.app, "classes");
    assert.equal(r.ip, "203.0.113.9");
    assert.equal(r.user_agent, ua);
    assert.equal(r.route, "/api/login");
    assert.ok(r.request_id && r.ts);
  }
  const token = cookies.kim.split("=")[1];
  assert.equal(logins[0].session_ref, hashKey(token).slice(0, 16), "the session reference is a hash prefix of the session token, never the token");
  const failed = rows.find(r => r.action === "auth.login_failed");
  assert.ok(denied.requestId);
  assert.equal(failed.request_id, denied.requestId);
  assert.deepEqual([failed.actor_id, failed.outcome, failed.status], [null, "denied", 401]);
  // The session row is deleted on logout; the history is not.
  assert.equal((await call("kim", "/api/logout", {})).status, 200);
  cookies.kim = (await call("kim", "/api/login", { key: roster[1].key })).cookie;
  await events(); // wait for the writes
  const [{ n }] = await db`select count(*)::int n from audit_events where actor_id = 'kim' and action = 'auth.login'`;
  const [{ out }] = await db`select count(*)::int out from audit_events where actor_id = 'kim' and action = 'auth.logout'`;
  assert.deepEqual([n, out], [2, 1]);
});

test("lesson, schedule, hand-in and marking are recorded with the student as subject and no content", async t => {
  if (!available) return t.skip("local Postgres is not running");
  const questions = [{ kind: "short", prompt: "SECRET-PROMPT Differentiate $x^2$.", marks: "2", answer: "2x", solution: "Power rule." },
    { kind: "single", prompt: "Which is $\\frac{d}{dx}(3x)$?", marks: "1", options: ["$3$", "$3x$"], correct: [0] }];
  const created = await call("tutor", "/api/classes", { prepared: true, subject: "math", title: "Differentiation", notes: "PRIVATE-NOTES power rule.",
    homeworkDraft: { questions, due: null, assessmentType: "homework", reviewMode: "final" } });
  const id = created.body.id;
  assert.equal((await call("tutor", `/api/classes/${id}/notes`, { title: "Differentiation", notes: "PRIVATE-NOTES power rule.", student: "kim", subject: "math" })).status, 200);
  assert.equal((await call("tutor", `/api/classes/${id}/schedule`, { date: adelaide(2), time: "16:00", minutes: 60 })).status, 200);
  const sections = [{ kind: "questions", title: "Practice", questions: [questions[0]] }];
  assert.equal((await call("tutor", `/api/classes/${id}/sections`, { sections })).status, 200);
  assert.equal((await call("kim", `/api/classes/${id}/answer/0`, { text: "KIM-ANSWER-2x" })).status, 200);
  const answered = await call("kim", `/api/classes/${id}/answer/1`, { text: "$3$" });
  const submit = await call("kim", `/api/classes/${id}/submit`, {});
  assert.ok(answered.status === 200 && submit.status === 200, `answer ${answered.status} submit ${submit.status} ${JSON.stringify(submit.body)}`);
  assert.equal((await call("kim", `/api/classes/${id}/review`, { review: [] })).status, 403, "a student cannot release marks");
  const review = await call("tutor", `/api/classes/${id}/review`, { review: [{ mark: 2, feedback: "PRIVATE-FEEDBACK" }, { mark: 1, feedback: "" }] });
  assert.ok([200, 400].includes(review.status), "review " + review.status);

  const rows = await events(db`where target_id = ${id} or action like 'record.%'`);
  const by = action => rows.filter(r => r.action === action);
  assert.equal(by("record.create").length, 1);
  assert.deepEqual([by("record.create")[0].actor_id, by("record.create")[0].target_id, by("record.create")[0].meta.prepared], ["tutor", id, true]);
  assert.deepEqual([by("record.schedule")[0].actor_id, by("record.schedule")[0].subject_id, by("record.schedule")[0].outcome], ["tutor", "kim", "ok"]);
  assert.deepEqual(by("record.sections").map(row => [row.actor_id, row.subject_id, row.outcome]), [["tutor", "kim", "ok"]]);
  const handIn = by("homework.submit")[0];
  assert.deepEqual([handIn.actor_id, handIn.actor_role, handIn.subject_id, handIn.target_type, handIn.target_id, handIn.status, handIn.meta.questions], ["kim", "student", "kim", "record", id, 200, 2]);
  const denied = by("homework.review").find(r => r.actor_id === "kim");
  assert.deepEqual([denied.outcome, denied.status], ["denied", 403]);
  assert.ok(by("homework.review").some(r => r.actor_id === "tutor"));
  assert.equal(rows.filter(r => r.action === "homework.submit").length, 1, "saving single answers is not audited");
  const all = JSON.stringify(await db`select * from audit_events`);
  for (const secret of ["SECRET-PROMPT", "PRIVATE-NOTES", "KIM-ANSWER-2x", "PRIVATE-FEEDBACK", roster[1].key, cookies.kim.split("=")[1]]) assert.ok(!all.includes(secret), "audit rows must not contain " + secret);
});

test("invitations: send and revoke are recorded with the email domain only, and a parent opening the records is one row per ten minutes", async t => {
  if (!available) return t.skip("local Postgres is not running");
  assert.equal((await call("tutor", "/api/students/kim/invitations", { role: "student", email: "kim.private@example.com" })).status, 200);
  assert.equal((await call("tutor", "/api/students/kim/invitations/revoke", { role: "student" })).status, 200);
  assert.equal((await call("kim", "/api/students/kim/invitations", { role: "student", email: "x@example.com" })).status, 403);
  for (let i = 0; i < 3; i++) assert.equal((await call("parent", "/api/home")).status, 200);
  await call("kim", "/api/home");
  await call("tutor", "/api/home");
  const rows = await events();
  const send = rows.find(r => r.action === "invitation.send" && r.actor_id === "tutor");
  assert.deepEqual([send.subject_id, send.outcome, send.meta.role, send.meta.emailDomain], ["kim", "ok", "student", "example.com"]);
  assert.ok(rows.some(r => r.action === "invitation.revoke" && r.outcome === "ok"));
  const refused = rows.find(r => r.action === "invitation.send" && r.actor_id === "kim");
  assert.deepEqual([refused.outcome, refused.status], ["denied", 403]);
  assert.deepEqual(rows.filter(r => r.action === "records.view").map(r => [r.actor_id, r.actor_role]).sort(), [["kim-parent", "parent"], ["tutor", "teacher"]], "students reading their own records are not audited; repeats are throttled");
  assert.ok(!JSON.stringify(rows).includes("kim.private@example.com"));
});

test("audit_events is append-only: no update, no delete, no truncate", async t => {
  if (!available) return t.skip("local Postgres is not running");
  await assert.rejects(db`update audit_events set action = 'auth.logout'`, /append-only/);
  await assert.rejects(db`delete from audit_events`, /only deleted by the retention job/);
  await assert.rejects(db`truncate audit_events`, /append-only/);
  await db.begin(async tx => {
    await tx`select set_config('audit.purge', 'on', true)`;
    await tx`delete from audit_events where ts < now() - interval '100 years'`;
  });
});

const batch = (events, vid = "visit-abc12345") => ({ v: 1, vid, events: events.map((e, i) => ({ t: Date.now(), s: i, ...e })) });
const clientRows = async (where = db``) => {
  await new Promise(r => setTimeout(r, 200));
  return db`select * from client_events ${where} order by id`;
};

test("client events: the server decides who, keeps only registered events and props, and masks what looks like an email", async t => {
  if (!available) return t.skip("local Postgres is not running");
  await db`delete from client_events`;
  // Before sign-in: no actor. Whatever actor the browser claims is ignored.
  const anon = await call("anon", "/api/events", batch([{ n: "visit_start", p: null, props: { w: 1280 } }, { n: "page_view", p: "/sign-in.html?token=SECRET", props: { via: "load" }, actor: "tutor", actorId: "tutor" }], "visit-anon0001"), { "x-forwarded-for": "198.51.100.77", "user-agent": "Anon/1" });
  assert.equal(anon.status, 202);
  const spoof = await call("kim", "/api/events", batch([
    { n: "visit_start", p: null, props: { lang: "en-AU" } },
    { n: "click", p: "/week", actor: "tutor", props: { tag: "button", role: "button", label: "Mail kim.private@example.com", track: "send", value: "TYPED-SECRET", actorId: "tutor", answer: "42" } },
    { n: "page_leave", p: "/week", props: { dwellMs: 12345.6, activeMs: 99999999999999, via: "push" } },
    { n: "not_registered", p: "/week", props: { a: 1 } },
    { n: "js_error", p: "/week/" + "x".repeat(40), props: { kind: "error", name: "TypeError", msg: "boom ".repeat(100), src: "https://x.test/app.js?v=1", line: 10, col: 2 } },
  ], "visit-kim00001"), { "x-forwarded-for": "203.0.113.5", "user-agent": "KimBrowser/9" });
  assert.deepEqual([spoof.status, spoof.body.accepted, spoof.body.rejected], [202, 4, 1]);
  const rows = await clientRows();
  const a = rows.find(r => r.visit_id === "visit-anon0001" && r.name === "page_view");
  assert.deepEqual([a.actor_id, a.actor_role, a.session_ref, a.path, a.app], [null, null, null, "/sign-in.html", "classes"]);
  const av = rows.find(r => r.visit_id === "visit-anon0001" && r.name === "visit_start");
  assert.deepEqual([av.ip, av.user_agent], ["198.51.100.77", "Anon/1"], "ip and device are stored on visit_start");
  assert.deepEqual([a.ip, a.user_agent], [null, null], "and not on the other rows of the visit");
  const mine = rows.filter(r => r.visit_id === "visit-kim00001");
  assert.equal(mine.length, 4);
  for (const r of mine) {
    assert.deepEqual([r.actor_id, r.actor_role], ["kim", "student"], "who it was comes from the session");
    assert.deepEqual([r.ip, r.user_agent], r.name === "visit_start" ? ["203.0.113.5", "KimBrowser/9"] : [null, null]);
    assert.equal(r.session_ref, hashKey(cookies.kim.split("=")[1]).slice(0, 16));
    assert.ok(Math.abs(Date.now() - r.ts.getTime()) < 20000, "the time is the server's");
  }
  const click = mine.find(r => r.name === "click");
  assert.deepEqual(click.props, { tag: "button", role: "button", label: "Mail k***@example.com", track: "send" }, "unregistered props (value, answer, actorId) are dropped, emails masked");
  const leave = mine.find(r => r.name === "page_leave");
  assert.deepEqual(leave.props, { dwellMs: 12346, activeMs: 86400000, via: "push" }, "numbers are rounded and capped");
  const err = mine.find(r => r.name === "js_error");
  assert.deepEqual(err.props, { kind: "error", name: "TypeError", line: 10, col: 2 });
  assert.match(err.path, /^\/week\/:x$/, "an id-like path segment is masked");
  assert.ok(!JSON.stringify(rows).includes("TYPED-SECRET") && !JSON.stringify(rows).includes("kim.private@example.com") && !JSON.stringify(rows).includes("SECRET"));
});

test("client events: bad, oversized and flooding requests are refused without touching the table", async t => {
  if (!available) return t.skip("local Postgres is not running");
  const post = (body, headers = {}) => fetch(origin + "/api/events", { method: "POST", headers: { "content-type": "text/plain", ...headers }, body });
  assert.equal((await post("not json")).status, 400);
  assert.equal((await post(JSON.stringify({ v: 2, vid: "visit-abc12345", events: [] }))).status, 400);
  assert.equal((await post(JSON.stringify({ v: 1, vid: "bad id!", events: [] }))).status, 400);
  assert.equal((await post(JSON.stringify(batch([{ n: "click", p: "/x", props: { label: "z".repeat(40000) } }])))).status, 413);
  const [{ before }] = await db`select count(*)::int before from client_events`;
  // Anonymous: 10 batches a minute per IP, then 429 with Retry-After.
  const flood = [];
  for (let i = 0; i < 14; i++) flood.push(await post(JSON.stringify(batch([{ n: "page_view", p: "/x" }], "visit-flood001")), { "x-forwarded-for": "192.0.2.50" }));
  const limited = flood.filter(r => r.status === 429);
  assert.ok(limited.length >= 3 && flood.slice(0, 3).every(r => r.status === 202), flood.map(r => r.status).join());
  assert.ok(Number(limited[0].headers.get("retry-after")) > 0);
  assert.ok(flood.filter(r => r.status === 202).length <= 10);
  await new Promise(r => setTimeout(r, 200));
  const [{ after }] = await db`select count(*)::int after from client_events`;
  assert.equal(after - before, flood.filter(r => r.status === 202).length);
});

test("client events: a request with Do Not Track or Global Privacy Control is answered 202 and nothing is stored", async t => {
  if (!available) return t.skip("local Postgres is not running");
  const [{ before }] = await db`select count(*)::int before from client_events`;
  for (const headers of [{ dnt: "1" }, { "sec-gpc": "1" }]) {
    const res = await fetch(origin + "/api/events", { method: "POST", headers: { "content-type": "text/plain", ...headers }, body: JSON.stringify(batch([{ n: "visit_start", p: null, props: {} }, { n: "click", p: "/x", props: { track: "a.b" } }], "visit-optout002")) });
    assert.equal(res.status, 202);
    assert.deepEqual(await res.json(), { accepted: 0, rejected: 0 });
  }
  await new Promise(r => setTimeout(r, 200));
  assert.equal((await db`select count(*)::int n from client_events`)[0].n, before);
});

test("client events: the purge route refuses POST and any call without the secret, and deletes nothing", async t => {
  if (!available) return t.skip("local Postgres is not running");
  await db`insert into client_events (app, name, visit_id, ts) values ('classes', 'page_view', 'visit-keep00001', now() - interval '45 days')`;
  for (const init of [{ method: "POST" }, { method: "POST", headers: { authorization: "Bearer test-cron" } }, { method: "GET", headers: { authorization: "Bearer test-cro" } }, { method: "GET", headers: { authorization: "Bearer test-cron-x" } }, { method: "GET", headers: { authorization: "test-cron" } }]) {
    const res = await fetch(origin + "/api/events/purge", init);
    assert.notEqual(res.status, 200, JSON.stringify(init));
  }
  assert.equal((await db`select count(*)::int n from client_events where visit_id = 'visit-keep00001'`)[0].n, 1, "nothing was purged");
  await db`delete from client_events where visit_id = 'visit-keep00001'`.catch(() => {});
});

test("client events: the 30-day purge needs the cron secret, deletes old client events and leaves the audit log alone", async t => {
  if (!available) return t.skip("local Postgres is not running");
  await db`insert into client_events (app, name, visit_id, ts) values ('classes', 'page_view', 'visit-old00001', now() - interval '40 days'), ('play', 'click', 'visit-old00002', now() - interval '31 days'), ('classes', 'click', 'visit-new00001', now() - interval '29 days')`;
  const [{ audit }] = await db`select count(*)::int audit from audit_events`;
  assert.equal((await fetch(origin + "/api/events/purge")).status, 401);
  assert.equal((await fetch(origin + "/api/events/purge", { headers: { authorization: "Bearer wrong" } })).status, 401);
  const done = await fetch(origin + "/api/events/purge", { headers: { authorization: "Bearer test-cron" } });
  assert.equal(done.status, 200);
  assert.ok((await done.json()).purged >= 2);
  const left = await db`select visit_id from client_events where visit_id like 'visit-old%' or visit_id like 'visit-new%'`;
  assert.deepEqual(left.map(r => r.visit_id), ["visit-new00001"]);
  assert.equal((await db`select count(*)::int n from audit_events`)[0].n >= audit, true, "audit rows are not purged");
  await assert.rejects(db`update client_events set name = 'x'`, /not edited/, "rows are never edited");
});
