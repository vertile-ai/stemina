// Email preferences and suppressions against a temporary local Postgres database (skipped when apps/server/.env has
// no local one). Footer copy, tokens and the webhook signature are covered without a database in
// apps/server/test/email.test.ts.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import test, { after, before } from "node:test";
import { parseEnv } from "node:util";
import postgres from "postgres";
import { applyResendEvent, canSend, checkMail, emailHash, handleEmailPage, handleEmailStatus, readPreferences, signEmailToken, unsubscribeLinks } from "./email-core.mjs";

const root = resolve(import.meta.dirname, "../..");
const envFile = join(root, "apps/server/.env");
const baseUrl = process.env.DATABASE_URL || (existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")).DATABASE_URL : "");
let admin, sql, dbName, available = false;

before(async () => {
  if (!baseUrl) return;
  const url = new URL(baseUrl);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) return;
  admin = postgres(url.href, { max: 1 });
  try { await admin`select 1`; } catch { await admin.end(); return; }
  available = true;
  dbName = "email_prefs_test_" + randomBytes(6).toString("hex");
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

test("reminders and account emails can be turned off; invitations and parent access are sent even after unsubscribing from all", async t => {
  if (!available) return t.skip("no local Postgres");
  const email = "Kim@Example.com";
  const env = { EMAIL_REMINDERS_SECRET: "test-only-reminder-key", EMAIL_PREFS_SECRET: "test-only-secret" };
  assert.equal(await canSend(sql, email, "reminders"), true);
  const token = new URL(unsubscribeLinks(email, "reminders", env).unsubscribe).searchParams.get("t");
  const oneClick = await handleEmailPage(sql, { page: "unsubscribe", method: "POST", token, form: { "List-Unsubscribe": "One-Click" }, env });
  assert.deepEqual([oneClick.status, oneClick.body], [200, ""]);
  assert.equal(await canSend(sql, "kim@example.com", "reminders"), false);
  assert.equal(await canSend(sql, email, "security"), true);
  assert.deepEqual(JSON.parse((await handleEmailStatus(sql, { token, env })).body), { send: false });

  const back = await handleEmailPage(sql, { page: "preferences", method: "POST", token, form: { reminders: "on" }, env });
  assert.match(back.body, /Saved\./);
  assert.equal(await canSend(sql, email, "reminders"), true);

  // An address that unsubscribed from everything before the required categories existed: account and sign-in emails honour it again.
  await sql`update email_preferences set unsubscribed_all = true, categories = '{"security": false, "invitations": false}'::jsonb where email_hash = ${emailHash(email)}`;
  assert.equal(await canSend(sql, email, "reminders"), false);
  assert.equal(await canSend(sql, email, "security"), false);
  for (const c of ["invitations", "family_requests"]) assert.equal(await canSend(sql, email, c), true, c);
  assert.deepEqual((await readPreferences(sql, emailHash(email))).categories,
    { security: false, invitations: true, family_requests: true, reminders: false });
  // Saving the preferences page replaces that old choice, so everything optional can be turned back on.
  await handleEmailPage(sql, { page: "preferences", method: "POST", token, form: { reminders: "on", security: "on" }, env });
  assert.equal(await canSend(sql, email, "reminders"), true);
  assert.equal(await canSend(sql, email, "security"), true);

  // A sign-in email's unsubscribe link (also the one-click POST) turns off account and sign-in emails, and Vertile's status check sees it.
  const security = signEmailToken("pat@example.com", "security", env.EMAIL_PREFS_SECRET);
  assert.deepEqual(JSON.parse((await handleEmailStatus(sql, { token: security, env })).body), { send: true });
  const confirm = await handleEmailPage(sql, { page: "unsubscribe", method: "GET", token: security, env });
  assert.match(confirm.body, /sign-in codes/);
  const done = await handleEmailPage(sql, { page: "unsubscribe", method: "POST", token: security, form: { "List-Unsubscribe": "One-Click" }, env });
  assert.deepEqual([done.status, done.body], [200, ""]);
  assert.equal(await canSend(sql, "pat@example.com", "security"), false);
  assert.equal(await canSend(sql, "pat@example.com", "invitations"), true);
  assert.deepEqual(JSON.parse((await handleEmailStatus(sql, { token: security, env })).body), { send: false });
  assert.equal((await handleEmailStatus(sql, { token: "v1.bad.token", env })).status, 400);
});

test("hard bounces and complaints suppress the address; soft bounces and other events do not", async t => {
  if (!available) return t.skip("no local Postgres");
  assert.deepEqual(await applyResendEvent(sql, { type: "email.bounced", data: { to: ["soft@example.com"], bounce: { type: "Transient" } } }), { suppressed: 0 });
  assert.deepEqual(await applyResendEvent(sql, { type: "email.delivered", data: { to: ["ok@example.com"] } }), { suppressed: 0 });
  await applyResendEvent(sql, { type: "email.bounced", data: { to: ["hard@example.com"], bounce: { type: "Permanent" } } });
  await applyResendEvent(sql, { type: "email.complained", data: { to: ["angry@example.com"] } });
  assert.equal(await canSend(sql, "soft@example.com", "invitations"), true);
  assert.equal(await canSend(sql, "HARD@example.com", "invitations"), false);
  assert.equal(await canSend(sql, "angry@example.com", "security"), false);
});

test("checkMail passes a good email and throws on each sending-rule problem", () => {
  const good = { from: "Stemina Classes <no-reply@stemina.com.au>", html: '<p>Hi</p><img src="https://classes.stemina.com.au/logo.png">', text: "Hi" };
  checkMail(good);
  for (const bad of [
    { ...good, from: "Stemina <no-reply@classes.stemina.com.au>" },
    { ...good, attachments: [{ filename: "logo.png" }] },
    { ...good, html: '<img src="cid:logo">' },
    { ...good, html: '<img src="https://example.com/logo.png">' },
    { ...good, html: "<img src='http://stemina.com.au/logo.png'>" },
    { ...good, text: "" },
  ]) assert.throws(() => checkMail(bad), /Email breaks the sending rules/, JSON.stringify(bad).slice(0, 120));
});
