// "Practise on Play" link codes (POST /api/play-link), against a real server and a temporary local Postgres database.
// Skipped when the local Play Postgres from apps/server/.env is not running. Play's side (POST /api/classes/link) is
// checked by `pnpm test:api`.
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
  { id: "tutor", name: "Tutor", role: "teacher", students: ["kim"], key: key() },
  { id: "kim", name: "Kim", role: "student", students: ["kim"], key: key() },
  { id: "kim-parent", name: "Kim's parent", role: "parent", students: ["kim"], key: key() },
];
const freePort = () => new Promise(done => {
  const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); });
});

let admin, db, server, origin, data, dbName, available = false;
const post = async (path, body, cookie) => {
  const res = await fetch(origin + path, { method: "POST", headers: { "content-type": "application/json", ...(cookie && { cookie }) }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => ({})), cookie: res.headers.getSetCookie?.()[0]?.split(";")[0] };
};
const login = async person => (await post("/api/login", { key: person.key })).cookie;

before(async () => {
  if (!baseUrl) return;
  const url = new URL(baseUrl);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) return;
  admin = postgres(url.href, { max: 1 });
  try { await admin`select 1`; } catch { await admin.end(); return; }
  available = true;
  dbName = "classes_play_link_test_" + randomBytes(6).toString("hex");
  await admin`create database ${admin(dbName)}`;
  url.pathname = "/" + dbName;
  db = postgres(url.href, { max: 2 });
  const migrations = join(root, "apps/server/drizzle");
  for (const name of readdirSync(migrations).filter(n => n.endsWith(".sql")).sort()) await db.unsafe(readFileSync(join(migrations, name), "utf8"));
  for (const { key: k, ...p } of roster) await db`insert into classes_accounts values (${p.id}, ${db.json(p)}, ${hashKey(k)})`;
  data = mkdtempSync(join(tmpdir(), "classes-play-link-"));
  writeFileSync(join(data, "roster.json"), "[]");
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  const issuers = {};
  for (const role of ["STUDENT", "TEACHER", "PARENT"]) issuers[`VERTILE_CLASSES_${role}_AUTH_URL`] = `http://localhost:${await freePort()}`;
  server = spawn(process.execPath, [join(import.meta.dirname, "server.mjs")], {
    cwd: root, stdio: "ignore",
    env: { ...process.env, ...issuers, DATABASE_URL: url.href, CLASSES_DATA: data, CLASSES_PORT: String(port), WEB_PORT: "5199", PDF_WATERMARK_KEY: key() },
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

test("a student gets a Play link whose code is stored only as a hash, with a 10-minute expiry", async (t) => {
  if (!available) return t.skip("local Postgres is not running");
  const res = await post("/api/play-link", {}, await login(roster[1]));
  assert.equal(res.status, 200);
  const url = new URL(res.body.url);
  assert.equal(url.origin + url.pathname, "http://localhost:5199/link/classes");
  const code = new URLSearchParams(url.hash.slice(1)).get("code");
  assert.match(code, /^[A-Za-z0-9_-]{43}$/);
  const [{ profile }] = await db`select profile from classes_accounts where id = 'kim'`;
  assert.equal(profile.playLink.hash, hashKey(code));
  assert.ok(!JSON.stringify(profile).includes(code));
  assert.ok(Math.abs(profile.playLink.expires - (Date.now() + 10 * 60 * 1000)) < 60 * 1000);
});

test("teachers and parents cannot create a Play link", async (t) => {
  if (!available) return t.skip("local Postgres is not running");
  for (const person of [roster[0], roster[2]]) {
    const res = await post("/api/play-link", {}, await login(person));
    assert.equal(res.status, 403, person.role);
    const [{ profile }] = await db`select profile from classes_accounts where id = ${person.id}`;
    assert.equal(profile.playLink, undefined);
  }
});
