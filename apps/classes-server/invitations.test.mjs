// Invitation revoke-before-resend, against a real server and a temporary local Postgres database. Skipped when the
// local Play Postgres from apps/server/.env is not running. Resend is replaced by invitation-test-mail.mjs.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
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
  { id: "kim", name: "Kim", role: "student", students: ["kim"], key: key() },
  { id: "kim-parent", name: "Kim's parent", role: "parent", students: ["kim"], key: key() },
];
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
const login = async person => (await post("/api/login", { key: person.key })).cookie;
const tokenIn = mail => /#invite=([0-9a-f]{64})/.exec(mail.html)[1];

before(async () => {
  if (!baseUrl) return;
  const url = new URL(baseUrl);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) return;
  admin = postgres(url.href, { max: 1 });
  try { await admin`select 1`; } catch { await admin.end(); return; }
  available = true;
  dbName = "classes_invite_test_" + randomBytes(6).toString("hex");
  await admin`create database ${admin(dbName)}`;
  url.pathname = "/" + dbName;
  db = postgres(url.href, { max: 2 });
  const migrations = join(root, "apps/server/drizzle");
  for (const name of readdirSync(migrations).filter(n => n.endsWith(".sql")).sort()) await db.unsafe(readFileSync(join(migrations, name), "utf8"));
  for (const { key: k, ...p } of roster)
    await db`insert into classes_accounts values (${p.id}, ${db.json({ ...p, productTour: "skipped" })}, ${hashKey(k)})`;
  data = mkdtempSync(join(tmpdir(), "classes-invitations-"));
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

for (const role of ["student", "parent"]) {
  const id = role === "student" ? "kim" : "kim-parent";
  const invitePath = "/api/students/kim/invitations";
  const body = (email, extra = {}) => ({ role, email, ...(role === "parent" && { parent: id }), ...extra });
  const revokeBody = role === "parent" ? { role, parent: id } : { role };
  const fields = ["invitedEmail", "invitationHash", "invitationExpires"];

  test(`${role} invitation: revoke before resend`, async t => {
    if (!available) return t.skip("local Postgres is not running");
    const tutor = await login(roster[0]);
    const before = mails().length;
    const sent = () => mails().length - before;
    const first = await post(invitePath, body("first@example.com"), tutor);
    assert.equal(first.status, 200);
    assert.equal(sent(), 1);
    const firstToken = tokenIn(mails().at(-1));
    assert.equal((await profile(id)).invitationHash, hashKey(firstToken));
    const mail = mails().at(-1);
    assert.equal(mail.reply_to, "hello@stemina.com.au");
    assert.deepEqual(mail.headers, {});
    for (const part of ["Vertile AI Pty Ltd (ABN 11 688 480 499)", "your tutor invited first@example.com to Stemina Classes"]) {
      assert.ok(mail.html.includes(part) && mail.text.includes(part), part);
    }
    assert.doesNotMatch(mail.html + mail.text, /unsubscribe|Manage email preferences/i);
    assert.ok(mail.text.includes("within 30 days"), "the email states the 30-day expiry");
    assert.doesNotMatch(mail.html + mail.text, /seven days|7 days|Vertile account|through Vertile|on Vertile/);
    const expires = (await profile(id)).invitationExpires;
    assert.ok(Math.abs(expires - (Date.now() + 30 * 86400000)) < 60000, "a family invitation link works for 30 days");

    await t.test("a pending invitation blocks another send and sends nothing", async () => {
      for (const email of ["first@example.com", "second@example.com"]) {
        const again = await post(invitePath, body(email), tutor);
        assert.equal(again.status, 409);
        assert.match(again.body.error || again.body.message, /already pending.*Revoke it before sending another/);
      }
      assert.equal(sent(), 1);
      assert.equal((await profile(id)).invitationHash, hashKey(firstToken));
      assert.equal((await post("/api/join", { key: firstToken })).status, 200);
    });

    await t.test("the teacher home shows the pending invitation", async () => {
      const res = await fetch(origin + "/api/home", { headers: { cookie: tutor } });
      const kim = (await res.json()).students[0];
      const shown = role === "student" ? kim : kim.parents[0];
      assert.equal(shown.invitation.email, "first@example.com");
      assert(shown.invitation.expires > Date.now() + 29 * 86400000);
      if (role === "student") assert.equal(kim.claimState, "Invited");
    });

    await t.test("only a family manager can revoke", async () => {
      const student = await login(roster[1]);
      assert.equal((await post(`${invitePath}/revoke`, revokeBody, student)).status, 403);
      assert.equal((await profile(id)).invitationHash, hashKey(firstToken));
    });

    await t.test("revoking clears the invitation and disables the old link", async () => {
      assert.equal((await post(`${invitePath}/revoke`, revokeBody, tutor)).status, 200);
      const after = await profile(id);
      for (const field of fields) assert(!(field in after), field + " is cleared");
      assert.equal(after.contactEmail, "first@example.com");
      assert.equal((await post("/api/join", { key: firstToken })).status, 401);
      assert.equal((await post(`${invitePath}/revoke`, revokeBody, tutor)).status, 409, "nothing left to revoke");
      const home = await (await fetch(origin + "/api/home", { headers: { cookie: tutor } })).json();
      if (role === "student") assert.equal(home.students[0].claimState, "Unclaimed");
      assert.equal((role === "student" ? home.students[0] : home.students[0].parents[0]).invitation, null);
    });

    let secondToken;
    await t.test("after revoking, a new invitation can be sent and replaces nothing live", async () => {
      assert.equal((await post(invitePath, body("second@example.com"), tutor)).status, 200);
      assert.equal(sent(), 2);
      secondToken = tokenIn(mails().at(-1));
      assert.notEqual(secondToken, firstToken);
      assert.equal((await post("/api/join", { key: firstToken })).status, 401);
      assert.equal((await post("/api/join", { key: secondToken })).status, 200);
      assert.equal((await profile(id)).invitedEmail, "second@example.com");
    });

    await t.test("an expired invitation can be replaced without revoking", async () => {
      await db`update classes_accounts set profile = profile || ${db.json({ invitationExpires: Date.now() - 1000 })} where id = ${id}`;
      assert.equal((await post("/api/join", { key: secondToken })).status, 401, "expired links stop working");
      assert.equal((await post(`${invitePath}/revoke`, revokeBody, tutor)).status, 409, "an expired invitation is not pending");
      assert.equal((await post(invitePath, body("third@example.com"), tutor)).status, 200);
      assert.equal(sent(), 3);
      const thirdToken = tokenIn(mails().at(-1));
      assert.equal((await post("/api/join", { key: thirdToken })).status, 200);
      assert.equal((await post("/api/join", { key: secondToken })).status, 401);
    });

    await t.test("a claimed account can be neither invited nor revoked", async () => {
      await db`update classes_accounts set profile = profile || ${db.json({ identityId: "test-sub-" + id })} where id = ${id}`;
      assert.equal((await post(invitePath, body("fourth@example.com"), tutor)).status, 409);
      assert.equal((await post(`${invitePath}/revoke`, revokeBody, tutor)).status, 409);
      assert.equal(sent(), 3);
    });
  });
}

test("invitations ignore an old opt-out; a bounced address gets no email, and the inviter is not told", async t => {
  if (!available) return t.skip("local Postgres is not running");
  const tutor = await login(roster[0]);
  await db`insert into email_preferences (email_hash, categories, unsubscribed_all, updated_via) values (${hashKey("optout@example.com")}, ${db.json({ invitations: false })}, true, 'test')`;
  await db`insert into email_suppressions (email_hash, reason) values (${hashKey("bounced@example.com")}, 'bounce')`;
  const before = mails().length;
  const res = await post("/api/teachers/invitations", { email: "Bounced@example.com" }, tutor);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(mails().length, before);
  assert.equal((await post("/api/teachers/invitations", { email: "optout@example.com" }, tutor)).status, 200);
  assert.equal(mails().length, before + 1);
  assert.match(mails().at(-1).text, /a Stemina Classes administrator invited optout@example\.com to teach/);
});
