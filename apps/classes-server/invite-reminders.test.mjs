// Reminders for an unclaimed parent invitation (invite-reminders.mjs): the schedule (pure), the two templates, and the
// whole path against a real server and a temporary local Postgres database: the invitation is sent through the API, the
// scheduler's /api/class-reminders call runs at pinned times (CLASSES_SCHEDULER_TEST_CLOCK), and Resend is replaced by
// invitation-test-mail.mjs. The database tests are skipped when the local Play Postgres from apps/server/.env is not running.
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
import { CLASSES_EMAILS, classesMail } from "./email.mjs";
import { classesTemplate } from "./email-log.mjs";
import { FINAL_REMINDER_WINDOW_MS, FIRST_REMINDER_AFTER_MS, INVITE_TTL_MS, expiryText, reminderDue } from "./invite-reminders.mjs";

const DAY = 86400000;
const HOUR = 3600000;

// ---- schedule (pure) -------------------------------------------------------------------------------------------------
const E = Date.parse("2026-12-15T05:00:00Z"); // expiry; the invitation was sent at E - 30 days
const parent = (extra = {}) => ({ role: "parent", invitationHash: "h", invitedEmail: "p@example.com", invitationExpires: E, students: ["kim"], ...extra });

test("an invitation lives 30 days; reminders fall 3 days after sending and in the last 24 hours", () => {
  assert.equal(INVITE_TTL_MS, 30 * DAY);
  assert.equal(FIRST_REMINDER_AFTER_MS, 3 * DAY);
  assert.equal(FINAL_REMINDER_WINDOW_MS, DAY);
});
test("reminderDue: first at day 3, final in the last 24 hours, each once, never after expiry", () => {
  assert.equal(reminderDue(parent(), E - 27 * DAY - 1), null, "before day 3");
  assert.equal(reminderDue(parent(), E - 27 * DAY), "first", "exactly 3 days after sending");
  assert.equal(reminderDue(parent(), E - 2 * DAY), "first", "a late run still sends it");
  assert.equal(reminderDue(parent({ invitationReminders: { first: E - 27 * DAY } }), E - 2 * DAY), null, "first is sent once");
  assert.equal(reminderDue(parent({ invitationReminders: { first: 1 } }), E - DAY - 1), null, "nothing between the two");
  assert.equal(reminderDue(parent({ invitationReminders: { first: 1 } }), E - DAY), "final", "24 hours before expiry");
  assert.equal(reminderDue(parent(), E - 12 * HOUR), "final", "both due at once: only the last-day one");
  assert.equal(reminderDue(parent({ invitationReminders: { first: 1, final: 2 } }), E - HOUR), null, "final is sent once");
  assert.equal(reminderDue(parent(), E), null, "expired");
  assert.equal(reminderDue(parent(), E + DAY), null, "expired");
});
test("reminderDue: only an unclaimed, enabled parent with a live invitation", () => {
  const now = E - 27 * DAY;
  assert.equal(reminderDue(parent({ role: "student" }), now), null);
  assert.equal(reminderDue(parent({ role: "teacher" }), now), null);
  assert.equal(reminderDue(parent({ identityId: "sub" }), now), null, "claimed");
  assert.equal(reminderDue(parent({ playUserId: "u" }), now), null, "claimed through Play");
  assert.equal(reminderDue(parent({ disabled: true }), now), null);
  assert.equal(reminderDue(parent({ invitationHash: undefined }), now), null, "revoked");
  assert.equal(reminderDue(parent({ invitedEmail: undefined }), now), null, "revoked");
  assert.equal(reminderDue(parent({ invitationExpires: undefined }), now), null);
  assert.equal(reminderDue(undefined, now), null);
});
test("expiryText is in the parent's own time zone", () => {
  assert.equal(expiryText(E, "Australia/Adelaide", E - 3 * HOUR), "today at 3:30 pm ACDT");
  assert.equal(expiryText(E, "Australia/Adelaide", E - 20 * HOUR), "tomorrow at 3:30 pm ACDT");
  assert.equal(expiryText(E, "Australia/Adelaide", E - 4 * DAY), "Tue, 15 Dec at 3:30 pm ACDT");
  assert.equal(expiryText(E, "Australia/Perth", E - 4 * DAY), "Tue, 15 Dec at 1:00 pm AWST");
  assert.equal(expiryText(E, undefined, E - 4 * DAY), expiryText(E, "Australia/Adelaide", E - 4 * DAY), "no zone: Adelaide");
});

// ---- templates -------------------------------------------------------------------------------------------------------
test("the two reminder templates are distinct parent emails with the invitation's card, link and the reminders footer", () => {
  const url = "https://classes.stemina.com.au/#invite=" + "b".repeat(64);
  const args = { email: "p@example.com", student: "Kim", expires: "tomorrow at 3:30 pm ACDT", url };
  const gentle = CLASSES_EMAILS.familyInviteReminder(args), last = CLASSES_EMAILS.familyInviteLastDay(args);
  assert.notEqual(gentle.subject, last.subject);
  assert.match(gentle.subject, /^Reminder:/);
  assert.match(last.subject, /^Last day/);
  for (const m of [gentle, last]) {
    assert.equal(m.options.category, "reminders");
    assert.equal(m.options.role, "parent");
    assert.equal(m.options.action, "Open invitation");
    const mail = classesMail("p@example.com", m.subject, m.message, m.options);
    for (const part of [mail.html, mail.text]) {
      assert.ok(part.includes(url.replaceAll("&", "&amp;")) || part.includes(url), "claim link");
      assert.match(part, /tomorrow at 3:30 pm ACDT/);
      assert.match(part, /Kim’s tutor/);
      assert.match(part, /Vertile AI Pty Ltd \(ABN 11 688 480 499\)/);
    }
    assert.match(mail.html, /Unsubscribe/i, "optional category: unsubscribe link");
    assert.ok(mail.headers?.["List-Unsubscribe"] || mail.text.includes("Unsubscribe"), "unsubscribe");
  }
  assert.match(last.message, /last reminder/i);
  assert.match(last.message, /expires tomorrow at 3:30 pm ACDT/);
  assert.equal(classesTemplate(gentle.subject, "reminders"), "family_invite_reminder");
  assert.equal(classesTemplate(last.subject, "reminders"), "family_invite_last_day");
});

// ---- whole path ------------------------------------------------------------------------------------------------------
const root = resolve(import.meta.dirname, "../..");
const envFile = join(root, "apps/server/.env");
const baseUrl = process.env.DATABASE_URL || (existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")).DATABASE_URL : "");
const key = () => randomBytes(32).toString("hex");
const roster = [
  { id: "tutor", name: "Tutor", role: "teacher", manageTeachers: true, students: ["kim"], key: key() },
  { id: "kim", name: "Kim Lee", firstName: "Kim", role: "student", students: ["kim"], key: key() },
  { id: "kim-parent", name: "Kim's parent", role: "parent", students: ["kim"], key: key() },
];
const CRON_SECRET = "test-only-cron-secret";
const freePort = () => new Promise(done => {
  const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); });
});
let admin, db, server, origin, data, dbName, available = false;
const mails = () => (existsSync(join(data, "mail.jsonl")) ? readFileSync(join(data, "mail.jsonl"), "utf8").trim().split("\n").filter(Boolean) : []).map(line => JSON.parse(line));
const profile = async id => (await db`select profile from classes_accounts where id = ${id}`)[0].profile;
const post = async (path, body, cookie) => {
  const res = await fetch(origin + path, { method: "POST", headers: { "content-type": "application/json", ...(cookie && { cookie }) }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => ({})), cookie: res.headers.getSetCookie?.()[0]?.split(";")[0] };
};
const tokenIn = mail => /#invite=([0-9a-f]{64})/.exec(mail.html)[1];
// The scheduler's call, with the clock pinned to `at`.
const run = async at => {
  const res = await fetch(`${origin}/api/class-reminders?now=${new Date(at).toISOString()}`, { headers: { authorization: "Bearer " + CRON_SECRET } });
  assert.equal(res.status, 200);
  return (await res.json()).inviteReminders;
};

before(async () => {
  if (!baseUrl) return;
  const url = new URL(baseUrl);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) return;
  admin = postgres(url.href, { max: 1 });
  try { await admin`select 1`; } catch { await admin.end(); return; }
  available = true;
  dbName = "classes_invite_reminders_test_" + randomBytes(6).toString("hex");
  await admin`create database ${admin(dbName)}`;
  url.pathname = "/" + dbName;
  db = postgres(url.href, { max: 2 });
  const migrations = join(root, "apps/server/drizzle");
  for (const name of readdirSync(migrations).filter(n => n.endsWith(".sql")).sort()) await db.unsafe(readFileSync(join(migrations, name), "utf8"));
  for (const { key: k, ...p } of roster)
    await db`insert into classes_accounts values (${p.id}, ${db.json({ ...p, productTour: "skipped" })}, ${hashKey(k)})`;
  data = mkdtempSync(join(tmpdir(), "classes-invite-reminders-"));
  writeFileSync(join(data, "roster.json"), "[]");
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  const issuers = {};
  for (const role of ["STUDENT", "TEACHER", "PARENT"]) issuers[`VERTILE_CLASSES_${role}_AUTH_URL`] = `http://localhost:${await freePort()}`;
  server = spawn(process.execPath, ["--import", join(import.meta.dirname, "invitation-test-mail.mjs"), join(import.meta.dirname, "server.mjs")], {
    cwd: root, stdio: "ignore",
    env: { ...process.env, ...issuers, DATABASE_URL: url.href, CLASSES_DATA: data, CLASSES_PORT: String(port), RESEND_API_KEY: "test-only",
      PDF_WATERMARK_KEY: key(), CRON_SECRET, CLASSES_SCHEDULER_TEST_CLOCK: "1", EMAIL_PREFS_SECRET: "test-only-email-prefs-secret" },
  });
  for (let i = 0; i < 100; i++) {
    if (await fetch(origin + "/").then(r => r.ok, () => false)) return;
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error("Classes test server did not start.");
});
after(async () => {
  server?.kill();
  await db?.end();
  if (dbName) await admin`drop database if exists ${admin(dbName)} with (force)`;
  await admin?.end();
  if (data) rmSync(data, { recursive: true, force: true });
});

test("parent invitation reminders: day 3 and the last day, once each, ending with revoke, re-invite and claim", async t => {
  if (!available) return t.skip("local Postgres is not running");
  const tutor = (await post("/api/login", { key: roster[0].key })).cookie;
  const invitePath = "/api/students/kim/invitations";
  const invite = body => post(invitePath, { role: "parent", parent: "kim-parent", email: "p@example.com", ...body }, tutor);
  const revoke = () => post(`${invitePath}/revoke`, { role: "parent", parent: "kim-parent" }, tutor);
  // Real expiry for the test: a fixed time of day, in the future, whatever day the test runs.
  const expiry = Math.floor(Date.now() / DAY) * DAY + 31 * DAY + 5 * HOUR;
  const firstDue = expiry - 27 * DAY;
  const pin = async (extra = {}) => db`update classes_accounts set profile = profile || ${db.json({ invitationExpires: expiry, timeZone: "Australia/Adelaide", ...extra })} where id = 'kim-parent'`;
  const count = () => mails().length;
  const join = async token => (await post("/api/join", { key: token })).status;

  assert.equal((await invite()).status, 200);
  const invitationToken = tokenIn(mails().at(-1));
  await pin();
  assert.deepEqual((await profile("kim-parent")).invitationReminders, {}, "a new invitation starts with no reminders");
  let n = count();

  await t.test("nothing before day 3", async () => {
    assert.deepEqual(await run(firstDue - 60000), { sent: 0, failed: 0, deferred: 0 });
    assert.equal(count(), n);
  });
  let firstToken;
  await t.test("day 3: the gentle reminder, to the invited address, with a working link", async () => {
    assert.deepEqual(await run(firstDue), { sent: 1, failed: 0, deferred: 0 });
    assert.equal(count(), n + 1);
    const mail = mails().at(-1);
    assert.equal(mail.to, "p@example.com");
    assert.match(mail.subject, /^Reminder: your Stemina Classes invitation/);
    assert.match(mail.text, /Kim’s tutor/);
    assert.ok(mail.text.includes("open until " + expiryText(expiry, "Australia/Adelaide", firstDue)), "the real expiry, in the parent's zone");
    assert.match(mail.html, /Unsubscribe/i);
    firstToken = tokenIn(mail);
    assert.notEqual(firstToken, invitationToken);
    assert.equal(await join(firstToken), 200, "the reminder's link claims the same invitation");
    assert.equal(await join(invitationToken), 200, "the first email's link still works");
    const after = await profile("kim-parent");
    assert.equal(after.invitationReminders.first, firstDue);
    assert.equal(after.invitationHash, hashKey(invitationToken), "the invitation itself is unchanged");
    assert.ok(!JSON.stringify(after).includes(firstToken), "the reminder token is stored only as a hash");
  });
  await t.test("each reminder is sent at most once", async () => {
    n = count();
    for (const at of [firstDue, expiry - 3 * DAY, expiry - 2 * DAY, expiry - DAY - 60000]) assert.equal((await run(at)).sent, 0);
    assert.equal(count(), n);
  });
  await t.test("the last day: the last-day reminder, 24 hours before the real expiry", async () => {
    assert.deepEqual(await run(expiry - DAY), { sent: 1, failed: 0, deferred: 0 });
    const mail = mails().at(-1);
    assert.match(mail.subject, /^Last day to accept your Stemina Classes invitation/);
    assert.ok(mail.text.includes("expires " + expiryText(expiry, "Australia/Adelaide", expiry - DAY)), "the real expiry, in the parent's zone");
    assert.match(mail.text, /expires tomorrow at /);
    const token = tokenIn(mail);
    assert.equal(await join(token), 200);
    assert.equal(await join(firstToken), 200);
    for (const at of [expiry - DAY, expiry - 3 * HOUR, expiry - 1000]) assert.equal((await run(at)).sent, 0);
    assert.equal(count(), n + 1);
    assert.equal(await join(token), 200);
  });
  await t.test("revoking ends the reminders and every link", async () => {
    assert.equal((await revoke()).status, 200);
    const after = await profile("kim-parent");
    assert.ok(!("invitationReminders" in after));
    assert.equal(await join(firstToken), 401);
    n = count();
    assert.equal((await run(firstDue)).sent, 0);
    assert.equal(count(), n);
  });
  await t.test("a new invitation gets its own reminders", async () => {
    assert.equal((await invite({ email: "p2@example.com" })).status, 200);
    n = count();
    await pin();
    assert.deepEqual((await profile("kim-parent")).invitationReminders, {});
    assert.equal(await join(firstToken), 401, "the old reminder link stays dead");
    assert.equal((await run(firstDue)).sent, 1);
    assert.equal(mails().at(-1).to, "p2@example.com");
    assert.match(mails().at(-1).subject, /^Reminder:/);
    assert.equal((await run(expiry - DAY)).sent, 1);
    assert.match(mails().at(-1).subject, /^Last day/);
  });
  await t.test("a run that finds both due (scheduler was down) sends only the last-day reminder", async () => {
    assert.equal((await revoke()).status, 200);
    assert.equal((await invite()).status, 200);
    await pin();
    n = count();
    assert.equal((await run(expiry - 3 * HOUR)).sent, 1);
    assert.match(mails().at(-1).subject, /^Last day/);
    assert.equal((await run(expiry - 2 * HOUR)).sent, 0);
    assert.equal(count(), n + 1);
  });
  await t.test("an expired invitation gets nothing", async () => {
    assert.equal((await revoke()).status, 200);
    assert.equal((await invite()).status, 200);
    await pin();
    n = count();
    assert.equal((await run(expiry)).sent, 0);
    assert.equal((await run(expiry + 2 * DAY)).sent, 0);
    assert.equal(count(), n);
  });
  await t.test("a claimed parent gets nothing", async () => {
    assert.equal((await revoke()).status, 200);
    assert.equal((await invite()).status, 200);
    await pin();
    await db`update classes_accounts set profile = (profile - 'invitationHash' - 'invitationExpires' - 'invitedEmail' - 'invitationReminders') || ${db.json({ identityId: "sub-1", joined: true })} where id = 'kim-parent'`;
    n = count();
    assert.equal((await run(firstDue)).sent, 0);
    assert.equal(count(), n);
    // a claimed profile that still carries stale invitation fields is skipped too
    await db`update classes_accounts set profile = profile || ${db.json({ invitationHash: "x", invitedEmail: "p@example.com", invitationExpires: expiry })} where id = 'kim-parent'`;
    assert.equal((await run(firstDue)).sent, 0);
    assert.equal(count(), n);
    await db`update classes_accounts set profile = profile - 'identityId' - 'invitationHash' - 'invitedEmail' - 'invitationExpires' where id = 'kim-parent'`;
  });
  await t.test("quiet hours: waits for 07:00 in the parent's zone, still before expiry", async () => {
    assert.equal((await invite()).status, 200);
    await pin({ timeZone: "America/New_York" }); // 00:00 in New York at the expiry's time of day
    n = count();
    assert.deepEqual(await run(firstDue), { sent: 0, failed: 0, deferred: 1 });
    assert.equal(count(), n);
    assert.deepEqual((await profile("kim-parent")).invitationReminders, {}, "left unmarked for a later run");
    assert.deepEqual(await run(firstDue + 7 * HOUR), { sent: 1, failed: 0, deferred: 0 });
    assert.match(mails().at(-1).subject, /^Reminder:/);
    assert.equal((await run(expiry - DAY)).deferred, 1);
    assert.deepEqual(await run(expiry - DAY + 7 * HOUR), { sent: 1, failed: 0, deferred: 0 });
    assert.match(mails().at(-1).subject, /^Last day/);
    assert.match(mails().at(-1).text, /expires (today|tomorrow) at (12|1):00 am/);
  });
  await t.test("student invitations get no reminders", async () => {
    assert.equal((await post(invitePath, { role: "student", email: "s@example.com" }, tutor)).status, 200);
    await db`update classes_accounts set profile = profile || ${db.json({ invitationExpires: expiry })} where id = 'kim'`;
    n = count();
    assert.equal((await run(firstDue)).sent, 0);
    assert.equal((await run(expiry - DAY)).sent, 0);
    assert.equal(count(), n);
  });
});
