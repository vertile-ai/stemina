// Closing an account (DELETE /api/account), erasing it 30 days later (lib/erase-accounts.ts) and the reminder-email switch
// (/api/email-reminders), through the whole app (sign-in middleware, better-auth's session hook, the session routes) against a temporary database on the
// local Play Postgres. Skipped when it is not running. The users here exist only in that temporary database.
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { parseEnv } from 'node:util';
import type { Hono } from 'hono';
import type { AppEnv } from '../src/context';
import postgres from 'postgres';

const root = resolve(import.meta.dirname, '../../..');
const envPath = join(root, 'apps/server/.env');
const env = existsSync(envPath) ? parseEnv(readFileSync(envPath, 'utf8')) : {};
const local = env.DATABASE_URL && ['127.0.0.1', 'localhost'].includes(new URL(env.DATABASE_URL).hostname);
const SECRET = 'test-secret-test-secret-test-secret-1';
const PASSWORD = 'correct-horse-9';
let admin: postgres.Sql | undefined, db: postgres.Sql | undefined, dbName = '';
let app: Hono<AppEnv>;
const ids: Record<string, string> = {};
let identities: postgres.Sql | undefined; // the sign-in service's own database, from its own migrations

before(async () => {
  if (!local) return;
  admin = postgres(env.DATABASE_URL!, { max: 1 });
  try { await admin`select 1`; } catch { await admin.end(); admin = undefined; return; }
  dbName = 'play_account_test_' + randomBytes(6).toString('hex');
  await admin.unsafe(`create database ${dbName}`);
  const url = new URL(env.DATABASE_URL!);
  url.pathname = '/' + dbName;
  db = postgres(url.href, { max: 2 });
  const dir = join(root, 'apps/server/drizzle');
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) await db.unsafe(readFileSync(join(dir, name), 'utf8'));
  process.env.DATABASE_URL = url.href;
  process.env.BETTER_AUTH_URL = env.BETTER_AUTH_URL ?? 'http://localhost:3100';
  process.env.BETTER_AUTH_SECRET = SECRET;
  await admin.unsafe(`create database ${dbName}_auth`);
  url.pathname = `/${dbName}_auth`;
  identities = postgres(url.href, { max: 1 });
  const authDir = join(root, 'apps/auth/drizzle');
  for (const name of readdirSync(authDir).filter((n) => n.endsWith('.sql')).sort()) await identities.unsafe(readFileSync(join(authDir, name), 'utf8'));
  delete process.env.VERTILE_CLIENT_SECRET; // sign-in never leaves this process: the local password fallback answers
  delete process.env.RESEND_API_KEY;
  await db`insert into orgs (id, name) values ('stemina', 'Stemina')`;
  await db`insert into roles (org_id, key, name, permissions) values ('stemina', 'learner', 'Learner', '[]'), ('stemina', 'owner', 'Owner', '["tutoring.manage"]')`;
  await db`insert into courses (id, name, short_name, area) values ('chemistry', 'Chemistry', 'Chemistry', 'chemistry')`;
  await db`insert into seasons (id, number, starts_at, ends_at) values ('s1', 1, now() - interval '1 day', now() + interval '30 days')`;
  const { createLogin } = await import('../src/auth');
  for (const who of ['gone', 'friend', 'staff']) ids[who] = await createLogin(`${who}@example.com`, who, PASSWORD);
  await db`update members set role_key = 'owner' where user_id = ${ids.staff}`;
  await db`update profiles set state = 'SA' where user_id in (${ids.gone}, ${ids.friend})`;
  const rank = { tier: 'Silver', division: 2, lp: 40, wins: 3, losses: 1 };
  for (const [who, score] of [['gone', 900], ['friend', 500]] as const) {
    await db`insert into arena_ratings (user_id, course_id, season_id, rank, ladder_score, mmr) values (${ids[who]}, 'chemistry', 's1', ${db.json(rank)}, ${score}, 1000)`;
  }
  await db`insert into study_days (user_id, day, minutes) values (${ids.gone}, current_date, 25)`;
  await db`insert into arena_queue (user_id, course_id, kind, scope, mmr) values (${ids.gone}, 'chemistry', 'ranked', ${db.json({ kind: 'course', ids: ['chemistry'], label: 'Whole course' })}, 1000)`;
  ({ default: app } = await import('../src/app'));
});

after(async () => {
  if (db) await (await import('../src/db')).sql.end();
  await db?.end();
  await identities?.end();
  if (dbName) for (const name of [dbName, `${dbName}_auth`]) await admin!.unsafe(`drop database if exists ${name} with (force)`);
  await admin?.end();
});

const json = { 'content-type': 'application/json' };
async function signIn(who: string) {
  const res = await app.request('/api/session/sign-in', { method: 'POST', headers: json, body: JSON.stringify({ email: `${who}@example.com`, password: PASSWORD }) });
  return { res, cookie: res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
}
const call = (cookie: string, path: string, method = 'GET', body?: unknown) =>
  app.request(path, { method, headers: { ...json, cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
/** A session that was not made through better-auth (as a phone token stays valid after the account closes). */
async function rawSessionCookie(userId: string) {
  const token = randomBytes(24).toString('hex');
  await db!`insert into session (id, token, user_id, expires_at) values (${randomBytes(8).toString('hex')}, ${token}, ${userId}, now() + interval '1 day')`;
  return `stemina.session_token=${encodeURIComponent(`${token}.${createHmac('sha256', SECRET).update(token).digest('base64')}`)}`;
}

test('a learner can set a 2-character handle, but a 1-character handle is rejected', async (t) => {
  if (!db) return t.skip('the local Postgres is not running');
  const cookie = (await signIn('friend')).cookie;
  const [{ handle: original }] = await db`select handle from profiles where user_id = ${ids.friend}`;
  try {
    const ok = await call(cookie, '/api/profile', 'PATCH', { handle: 'GG' });
    assert.equal(ok.status, 200);
    const [{ handle: saved }] = await db`select handle from profiles where user_id = ${ids.friend}`;
    assert.equal(saved, 'gg');
    for (const h of ['g', '', 'a'.repeat(21), 'a.b']) {
      const bad = await call(cookie, '/api/profile', 'PATCH', { handle: h });
      assert.equal(bad.status, 400, h);
      const body = (await bad.json()) as { error: string };
      assert.match(body.error, /Handles are 2–20 letters, numbers or _/);
    }
    const [{ handle: unchanged }] = await db`select handle from profiles where user_id = ${ids.friend}`;
    assert.equal(unchanged, 'gg');
  } finally {
    await db`update profiles set handle = ${original} where user_id = ${ids.friend}`;
  }
});

test('a learner deletes their account: blocked everywhere, hidden from others, learning data kept', async (t) => {
  if (!db) return t.skip('the local Postgres is not running');
  const gone = await signIn('gone');
  assert.equal(gone.res.status, 200);
  const friend = (await signIn('friend')).cookie;
  const [{ friend_code: code }] = await db`select friend_code from profiles where user_id = ${ids.gone}`;
  const board = async () => (await (await call(friend, '/api/arena/leaderboard?course=chemistry&scope=state')).json()) as { rows: { handle: string; me: boolean; pos: number }[]; me: { pos: number } | null };
  assert.equal((await board()).rows.length, 2);

  const del = await call(gone.cookie, '/api/account', 'DELETE');
  assert.equal(del.status, 200);
  assert.match(del.headers.get('set-cookie') ?? '', /stemina\.session_token=;.*Max-Age=0/);
  const [u] = await db`select deleted_at from "user" where id = ${ids.gone}`;
  assert.ok(u.deleted_at, 'deleted_at is set');
  assert.equal((await db`select count(*)::int n from session where user_id = ${ids.gone}`)[0].n, 0, 'every session ended');
  assert.equal((await db`select count(*)::int n from arena_queue where user_id = ${ids.gone}`)[0].n, 0, 'out of the queue');

  assert.equal((await call(gone.cookie, '/api/me')).status, 401, 'the old cookie is signed out');
  const survivor = await call(await rawSessionCookie(ids.gone), '/api/me');
  assert.equal(survivor.status, 403);
  assert.deepEqual(await survivor.json(), { error: 'This account was deleted. To get it back, email hello@stemina.com.au within 30 days of deleting it.', code: 'ACCOUNT_DELETED' });

  const again = await signIn('gone');
  assert.equal(again.res.status, 403, 'no new session');
  assert.equal(((await again.res.json()) as { code: string }).code, 'ACCOUNT_DELETED');
  assert.equal(again.cookie.includes('session_token'), false);
  assert.equal((await db`select count(*)::int n from "user" where email = 'gone@example.com'`)[0].n, 1, 'no second account');
  // The email-code and Google routes create their session here: the refusal becomes the sign-in screen's message.
  const { setLocalSession } = await import('../src/lib/vertile-session');
  await assert.rejects(setLocalSession({} as never, ids.gone), (e: { status?: number; code?: string }) => e.status === 403 && e.code === 'ACCOUNT_DELETED');

  const after = await board();
  assert.deepEqual(after.rows.map((r) => r.pos), [1], 'off the ladder');
  assert.equal(after.rows[0].me, true);
  const byCode = await call(friend, '/api/friends', 'POST', { code });
  const unknown = await call(friend, '/api/friends', 'POST', { code: 'ZZZZZZZZ' });
  assert.equal(byCode.status, 400);
  assert.deepEqual(await byCode.json(), await unknown.json(), 'a deleted code answers like an unknown one');

  assert.equal((await db`select count(*)::int n from study_days where user_id = ${ids.gone}`)[0].n, 1, 'learning records kept');
  assert.equal((await db`select count(*)::int n from arena_ratings where user_id = ${ids.gone}`)[0].n, 1);
  assert.equal((await db`select count(*)::int n from profiles where user_id = ${ids.gone}`)[0].n, 1);
  const [audit] = await db`select action, actor_id, meta from audit_events where action = 'account.delete'`;
  assert.deepEqual([audit?.action, audit?.actor_id], ['account.delete', ids.gone]);
});

test('30 days later the account is erased everywhere, and only that account', async (t) => {
  if (!db) return t.skip('the local Postgres is not running');
  const { dueAccounts, eraseAccount } = await import('../src/lib/erase-accounts');
  const listed = async () => (await dueAccounts()).map((a) => a.id);
  const gone = ids.gone;
  const exists = async () => (await db!`select 1 from "user" where id = ${gone}`).length === 1;
  await db`insert into account (id, account_id, provider_id, user_id, identity_email, created_at, updated_at) values ('v1', 'vertile-sub-1', 'vertile', ${gone}, 'gone@example.com', now(), now())`;
  await identities!`insert into "user" (id, name, email) values ('vertile-sub-1', 'gone', 'gone@example.com'), ('vertile-sub-2', 'friend', 'friend@example.com')`;
  await identities!`insert into session (id, token, user_id, expires_at) values ('s1', 't1', 'vertile-sub-1', now() + interval '1 day')`;
  await db`insert into mina_messages (id, user_id, conversation_id, role, text) values ('mm1', ${gone}, 'c1', 'user', 'hello')`;
  await db`insert into friendships (user_id, friend_id, status) values (${gone}, ${ids.friend}, 'accepted'), (${ids.friend}, ${gone}, 'accepted')`;
  await db`insert into question_feedback (id, app, question_id, user_id, vote) values ('qf1', 'play', 'q1', ${gone}, 'up')`;
  await db`insert into client_events (app, name, actor_id, visit_id) values ('play', 'page_view', ${gone}, 'v')`;
  await db`insert into invites (id, inviter_id, invitee_id, invitee_email, invite_code, status) values ('i1', ${ids.friend}, ${gone}, 'gone@example.com', 'CODE1', 'accepted')`;
  await db`insert into schools (id, name, state, join_code) values ('sch', 'School', 'SA', 'JOIN')`;
  await db`insert into league_teams (season_id, school_id, course_id, roster_user_ids) values ('s1', 'sch', 'chemistry', ${db.json([gone, ids.friend])})`;
  await db`insert into classes_accounts (id, key_hash, profile) values ('student-1', 'k', ${db.json({ role: 'student', name: 'Kim', playUserId: gone })})`;
  await db`insert into arena_matches (id, kind, course_id, season_id, scope, question_ids, stage, status, finished_at)
    values ('m1', 'friend', 'chemistry', 's1', ${db.json({ kind: 'course', ids: ['chemistry'], label: 'Whole course' })}, '[]', 'normal', 'finished', now())`;
  await db`insert into arena_match_players (match_id, user_id, side, result) values ('m1', ${gone}, 'a', 'loss'), ('m1', ${ids.friend}, 'b', 'win')`;

  await db`update "user" set deleted_at = (now() at time zone 'UTC') - interval '29 days 23 hours' where id = ${gone}`;
  assert.deepEqual(await listed(), [], 'not before 30 days');
  assert.equal(await eraseAccount(gone, identities!), false);
  assert.ok(await exists());

  // A closed staff account is never due.
  await db`update "user" set deleted_at = (now() at time zone 'UTC') - interval '90 days' where id = ${ids.staff}`;
  await db`update "user" set deleted_at = (now() at time zone 'UTC') - interval '30 days 1 minute' where id = ${gone}`;
  assert.deepEqual(await listed(), [gone]);
  await db`update "user" set deleted_at = null where id = ${ids.staff}`;

  await identities!`alter table verification rename to verification_away`;
  await assert.rejects(eraseAccount(gone, identities!));
  await identities!`alter table verification_away rename to verification`;
  assert.ok(await exists(), 'nothing is erased while the identity still stands');
  assert.equal((await db`select 1 from mina_messages where user_id = ${gone}`).length, 1);

  assert.equal(await eraseAccount(gone, identities!), true);
  assert.deepEqual((await identities!`select id from "user"`).map((u) => u.id), ['vertile-sub-2'], 'only their identity');
  assert.equal((await identities!`select 1 from session`).length, 0);

  // No table of the database names the person any more, except the record of the erasure itself.
  const columns = await db`select table_name as t, column_name as c from information_schema.columns where table_schema = 'public' and data_type in ('text', 'jsonb')`;
  const left: string[] = [];
  for (const { t: table, c } of columns) {
    const [{ n }] = await db`select count(*)::int n from ${db(table)} where ${db(c)}::text like ${`%${gone}%`} or ${db(c)}::text ilike '%gone@example.com%'`;
    if (n) left.push(`${table}.${c}`);
  }
  assert.deepEqual(left, ['audit_events.target_id']);
  const [audit] = await db`select action, actor_role, outcome from audit_events where target_id = ${gone} and actor_role = 'system'`;
  assert.deepEqual({ ...audit }, { action: 'account.erase', actor_role: 'system', outcome: 'ok' });

  // Everyone else keeps their own.
  assert.deepEqual((await db`select roster_user_ids from league_teams`)[0].roster_user_ids, [ids.friend]);
  assert.deepEqual((await db`select profile from classes_accounts`)[0].profile.name, 'Kim');
  assert.equal((await db`select status from invites where id = 'i1'`)[0].status, 'accepted');
  const { view } = await import('../src/lib/match');
  const past = await view('m1', ids.friend);
  assert.equal(past.opponent.handle, 'Deleted player');
  assert.equal(past.result?.outcome, 'win');
  assert.deepEqual(await listed(), [], 'nothing left to erase');
});

test('staff cannot close their account here', async (t) => {
  if (!db) return t.skip('the local Postgres is not running');
  const { cookie } = await signIn('staff');
  const res = await call(cookie, '/api/account', 'DELETE');
  assert.equal(res.status, 403);
  assert.equal(((await res.json()) as { error: string }).error, 'Contact hello@stemina.com.au to close a staff account.');
  assert.equal((await db`select deleted_at from "user" where id = ${ids.staff}`)[0].deleted_at, null);
});

test('email reminders switch only the reminders category, and never turn account emails back on', async (t) => {
  if (!db) return t.skip('the local Postgres is not running');
  const { cookie } = await signIn('friend');
  const get = async () => (await call(cookie, '/api/email-reminders')).json();
  assert.deepEqual(await get(), { on: true, email: 'friend@example.com' });
  assert.equal((await call(cookie, '/api/email-reminders', 'PUT', { on: false })).status, 200);
  assert.deepEqual(await get(), { on: false, email: 'friend@example.com' });
  assert.equal((await call(cookie, '/api/email-reminders', 'PUT', { on: 'yes' })).status, 400);
  await db`update email_preferences set unsubscribed_all = true`;
  assert.equal((await call(cookie, '/api/email-reminders', 'PUT', { on: true })).status, 200);
  const [row] = await db`select unsubscribed_all, categories from email_preferences`;
  assert.equal(row.unsubscribed_all, false);
  assert.deepEqual(row.categories, { reminders: true, security: false });
  assert.deepEqual(await get(), { on: true, email: 'friend@example.com' });
});
