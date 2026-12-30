// email_send_log (email-log.mjs): the pure row and classification without a database, and the real insert, account
// lookup and health counts against a temporary local Postgres database (skipped when apps/server/.env has no local one).
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import test, { after, before } from "node:test";
import { parseEnv } from "node:util";
import postgres from "postgres";
import { emailHash } from "./email-core.mjs";
import { CLASSES_EMAILS } from "./email.mjs";
import { CLASSES_SUBJECTS, classesTemplate, cleanError, emailHealth, isTestAddress, logEmailSend, resendFailure, sendLogRow } from "./email-log.mjs";

test("Resend failures: only the quota counts as rejected_quota; the rate limit and other errors are failed", () => {
  assert.deepEqual(resendFailure(429, { statusCode: 429, name: "daily_quota_exceeded", message: "You have reached your daily email sending quota." }),
    { status: "rejected_quota", errorCode: "429 daily_quota_exceeded", errorMessage: "You have reached your daily email sending quota." });
  assert.equal(resendFailure(429, { name: "monthly_quota_exceeded" }).status, "rejected_quota");
  assert.equal(resendFailure(undefined, { statusCode: 429, name: "daily_quota_exceeded" }).errorCode, "429 daily_quota_exceeded");
  assert.equal(resendFailure(429, { name: "rate_limit_exceeded", message: "Too many requests" }).status, "failed");
  assert.deepEqual(resendFailure(422, { name: "validation_error", message: "Invalid `to` field: bad@@x.com" }).status, "failed");
  assert.deepEqual(resendFailure(500, null), { status: "failed", errorCode: "500", errorMessage: null });
  assert.equal(resendFailure(null, null).errorCode, "no_response");
});

test("error messages are masked, single-line and short", () => {
  assert.equal(cleanError("Unable to send to Kim.Lee@Example.com\nretry"), "Unable to send to k******@example.com retry");
  assert.equal(cleanError("x".repeat(500)).length, 300);
  assert.equal(cleanError(null), null);
});

test("test addresses: plus addresses of the test mailbox and QA addresses only", () => {
  for (const a of ["jexample01+f2-student@example.invalid", "jexample01+play@example.invalid", "exampleqa+classes-qa-parent@gmail.com"]) assert.ok(isTestAddress(a), a);
  for (const a of ["jexample01@example.invalid", "aaron@gmail.com", "exampleqa@gmail.com", "jexample01+x@example.com", "", null]) assert.ok(!isTestAddress(a), String(a));
});

test("the row keeps a hash and a mask, never the address", () => {
  const row = sendLogRow({ app: "classes", to: " Kim@Example.com", category: "invitations", template: "family_invitation",
    provider: "resend", status: "rejected_quota", errorCode: "429 daily_quota_exceeded", errorMessage: "quota for kim@example.com", requestId: "r1" });
  assert.equal(row.recipient_hash, emailHash("kim@example.com"));
  assert.equal(row.recipient_masked, "k**@example.com");
  assert.equal(row.is_test, false);
  assert.equal(row.request_id, "r1");
  assert.ok(!JSON.stringify(row).includes("kim@example.com"));
  assert.throws(() => sendLogRow({ app: "classes", to: "a@b.co", provider: "resend", status: "lost" }));
  assert.throws(() => sendLogRow({ app: "classes", to: "a@b.co", provider: "pigeon", status: "sent" }));
});

test("Classes template names follow the CLASSES_EMAILS subjects", () => {
  const args = { email: "kim@example.com", role: "student", student: "Kim", url: "https://x", text: "t", method: "email", requester: "P", studentEmail: "s@x.co", code: "1" };
  const subjects = Object.values(CLASSES_EMAILS).map((build) => build(args).subject).sort();
  assert.deepEqual(Object.keys(CLASSES_SUBJECTS).sort(), subjects);
  assert.equal(classesTemplate("Assessment due reminder", "reminders"), "due_reminder");
  assert.equal(classesTemplate("Reminder: your Stemina Classes invitation", "reminders"), "family_invite_reminder");
  assert.equal(classesTemplate("Last day to accept your Stemina Classes invitation", "reminders"), "family_invite_last_day");
  assert.equal(classesTemplate("[Test] Reminder: class tomorrow", "reminders"), "class_reminder_test");
  assert.equal(classesTemplate("Reminder: class tomorrow", "reminders"), "class_reminder");
  assert.equal(classesTemplate("Something else", "security"), null);
});

test("logging never throws: a failing or hanging database is reported and the send goes on", async () => {
  const warnings = [];
  const warn = console.warn;
  console.warn = (...a) => warnings.push(a.join(" "));
  try {
    const fragmentOk = (fn) => Object.assign((strings, ...values) => fn(strings, values), {});
    const broken = fragmentOk((strings) => strings.join("").includes("insert") ? Promise.reject(Object.assign(new Error("relation missing"), { code: "42P01" })) : { fragment: true });
    assert.equal(await logEmailSend(broken, { app: "classes", to: "a@b.co", provider: "resend", status: "sent" }), false);
    const hanging = fragmentOk((strings) => strings.join("").includes("insert") ? new Promise(() => {}) : { fragment: true });
    assert.equal(await logEmailSend(hanging, { app: "classes", to: "a@b.co", provider: "resend", status: "sent" }, { timeoutMs: 20 }), false);
    assert.equal(await logEmailSend(broken, { app: "classes", to: "a@b.co", provider: "resend", status: "bogus" }), false);
    assert.equal(await emailHealth(fragmentOk(() => Promise.reject(new Error("down")))), null);
  } finally {
    console.warn = warn;
  }
  assert.equal(warnings.length, 3);
  assert.ok(warnings.every((w) => w.startsWith("email_send_log write failed:")));
});

// Against a temporary local database ------------------------------------------------------------------------------
const root = resolve(import.meta.dirname, "../..");
const envFile = join(root, "apps/server/.env");
const baseUrl = process.env.DATABASE_URL || (existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")).DATABASE_URL : "");
let admin, sql, dbName, available = false;

before(async () => {
  if (!baseUrl) return;
  const url = new URL(baseUrl);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) return;
  admin = postgres(url.href, { max: 1, onnotice: () => {} });
  try { await admin`select 1`; } catch { await admin.end(); return; }
  available = true;
  dbName = "email_log_test_" + randomBytes(6).toString("hex");
  await admin`create database ${admin(dbName)}`;
  url.pathname = "/" + dbName;
  sql = postgres(url.href, { max: 2, onnotice: () => {} });
  const migrations = join(root, "apps/server/drizzle");
  for (const name of readdirSync(migrations).filter(n => n.endsWith(".sql")).sort()) await sql.unsafe(readFileSync(join(migrations, name), "utf8"));
});
after(async () => {
  await sql?.end();
  if (dbName) await admin`drop database if exists ${admin(dbName)} with (force)`;
  await admin?.end();
});

test("rows are written with the owner's account id, and the health counts see problems and Resend sends", async t => {
  if (!available) return t.skip("no local Postgres");
  await sql`insert into classes_accounts values ('kim', ${sql.json({ id: "kim", role: "student", loginEmail: "kim@example.com" })}, 'h')`;
  assert.equal(await logEmailSend(sql, { app: "classes", to: "Kim@Example.com", category: "reminders", template: "due_reminder",
    provider: "resend", status: "rejected_quota", errorCode: "429 daily_quota_exceeded", requestId: "req-1" }), true);
  assert.equal(await logEmailSend(sql, { app: "classes", to: "nobody@example.com", provider: "resend", status: "sent", messageId: "m1" }), true);
  assert.equal(await logEmailSend(sql, { app: "play", to: "jexample01+play@example.invalid", provider: "gmail_smtp", status: "failed", errorCode: "EAUTH" }), true);
  assert.equal(await logEmailSend(sql, { app: "classes", to: "off@example.com", provider: "none", status: "skipped_unsubscribed" }), true);
  // (the failed row above is the test inbox, so the health count below leaves it out)
  const rows = await sql`select app, account_id, recipient_masked, recipient_hash, is_test, provider, status, error_code, request_id from email_send_log order by id`;
  assert.deepEqual(rows.map(r => [r.app, r.account_id, r.recipient_masked, r.is_test, r.status]), [
    ["classes", "kim", "k**@example.com", false, "rejected_quota"],
    ["classes", null, "n*****@example.com", false, "sent"],
    ["play", null, "j******@example.invalid", true, "failed"],
    ["classes", null, "o**@example.com", false, "skipped_unsubscribed"],
  ]);
  assert.equal(rows[0].recipient_hash, emailHash("kim@example.com"));
  assert.equal(rows[0].request_id, "req-1");
  assert.deepEqual(await emailHealth(sql), { windowMinutes: 30, failed: 0, rejectedQuota: 1, resendSentToday: 1 });
  await assert.rejects(sql`insert into email_send_log (app, recipient_hash, recipient_masked, provider, status) values ('classes', 'h', 'm', 'resend', 'lost')`);
});
