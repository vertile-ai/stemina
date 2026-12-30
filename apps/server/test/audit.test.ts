// The audit wrapper for Play routes (src/lib/audit.ts over apps/classes-server/audit-core.mjs).
// Part 1 needs no database. Part 2 runs two real routes (invites) against a temporary database on the local Play
// Postgres from .env and reads the audit_events rows they leave; it is skipped when that is not running.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { parseEnv } from 'node:util';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import postgres from 'postgres';
import { flushAudit, requestInfo, runWithRequest, setActor, type AuditEvent } from '../../classes-server/audit-core.mjs';
import type { AppEnv } from '../src/context';
import { auditEnum, auditId } from '../src/lib/audit-clean';

// The src modules open their database connection when imported, so they are imported in before(), after this test has
// pointed DATABASE_URL at its own temporary database.
let buildAudit: typeof import('../src/lib/audit').buildAudit;

// ---- Part 1: the wrapper on Hono handlers and service functions

const events: AuditEvent[] = [];
let audit: ReturnType<typeof buildAudit>;
const member = { user: { id: 'u1', name: 'Una', email: 'una@example.com' }, org: { id: 'o', name: 'o' }, role: { key: 'learner', name: 'Learner', permissions: [] as string[] }, orgId: 'o' };

/** A tiny app shaped like app.ts: request context first, then the signed-in person, then the routes. */
function appWith(register: (app: Hono<AppEnv>) => void) {
  const app = new Hono<AppEnv>();
  app.use('*', (c, next) => runWithRequest(requestInfo(c.req.raw.headers), () => next()));
  app.use('*', async (c, next) => { c.set('member', member); setActor({ id: member.user.id, role: member.role.key }, 'sess-1'); await next(); });
  app.onError((err, c) => (err instanceof HTTPException ? c.json({ error: err.message }, err.status) : c.json({ error: 'Server error' }, 500)));
  register(app);
  return app;
}
const headers = { 'content-type': 'application/json', 'user-agent': 'PlayTest/2', 'x-forwarded-for': '198.51.100.4' };
const last = async () => { await flushAudit(); return events.at(-1)!; };

test('route middleware: a successful request is recorded with actor, target, allow-listed facts, ip, ua and session', async () => {
  events.length = 0;
  const app = appWith((a) => a.post('/things/:id', audit.audited({
    action: 'play.invite_create', readResult: true,
    target: ({ params, result }) => ({ type: 'invite', id: result?.id ?? params?.id }),
    record: { hasEmail: ({ body }) => Boolean(body?.email), emailSent: 'result.emailSent', domain: ({ body }) => String(body?.email).split('@')[1] },
  }), (c) => c.json({ id: 'inv-9', emailSent: true, secret: 'not-recorded' })));
  const res = await app.request('/things/abc', { method: 'POST', headers, body: JSON.stringify({ email: 'friend@example.com' }) });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { id: 'inv-9', emailSent: true, secret: 'not-recorded' }, 'the response is untouched');
  const e = await last();
  assert.deepEqual([e.app, e.action, e.actorId, e.actorRole, e.targetType, e.targetId, e.outcome, e.status], ['play', 'play.invite_create', 'u1', 'learner', 'invite', 'inv-9', 'ok', 200]);
  assert.deepEqual([e.ip, e.userAgent, e.sessionRef, e.route], ['198.51.100.4', 'PlayTest/2', 'sess-1', '/things/:id']);
  assert.deepEqual(e.meta, { hasEmail: true, emailSent: true, domain: 'example.com' });
  assert.ok(!JSON.stringify(e).includes('friend@example.com') && !JSON.stringify(e).includes('not-recorded'));
});

test('an error thrown by the handler is recorded (400 error, 403 denied, 500 error) and the response is the same as without audit', async () => {
  events.length = 0;
  const app = appWith((a) => {
    a.post('/bad', audit.audited({ action: 'assessment.submit' }), () => { throw new HTTPException(400, { message: 'Missing answer' }); });
    a.post('/no', audit.audited({ action: 'assessment.release' }), () => { throw new HTTPException(403, { message: 'Nope' }); });
    a.post('/boom', audit.audited({ action: 'practice.finish' }), () => { throw new Error('db exploded'); });
  });
  const statuses = [];
  for (const path of ['/bad', '/no', '/boom']) statuses.push((await app.request(path, { method: 'POST', headers, body: '{}' })).status);
  assert.deepEqual(statuses, [400, 403, 500]);
  await flushAudit();
  assert.deepEqual(events.map((e) => [e.action, e.outcome, e.status]), [['assessment.submit', 'error', 400], ['assessment.release', 'denied', 403], ['practice.finish', 'error', 500]]);
});

test('a failure-only audit (the practice and Arena answer routes): accepted calls leave no row, refused ones do, with ids only', async () => {
  events.length = 0;
  const app = appWith((a) => a.post('/x/answer', audit.audited({
    action: 'attempt.submit',
    when: ({ status }) => (status ?? 0) >= 400,
    target: ({ params }) => ({ type: 'practice_session', id: params?.id }),
    record: { questionId: ({ body }) => auditId(body?.questionId), kind: ({ body }) => auditEnum(body?.response?.kind, ['mcq', 'text'] as const) },
  }), (c) => { if (c.req.header('x-refuse')) throw new HTTPException(409, { message: 'Already answered' }); return c.json({ correct: true }); }));
  assert.equal((await app.request('/x/answer', { method: 'POST', headers, body: JSON.stringify({ questionId: 'q1', response: { kind: 'text', text: 'SECRET WORK' } }) })).status, 200);
  assert.equal((await app.request('/x/answer', { method: 'POST', headers: { ...headers, 'x-refuse': '1' }, body: JSON.stringify({ questionId: 'q1', response: { kind: 'text', text: 'SECRET WORK' } }) })).status, 409);
  await flushAudit();
  assert.deepEqual(events.map((e) => [e.action, e.outcome, e.status]), [['attempt.submit', 'error', 409]]);
  assert.deepEqual(events[0].meta, { questionId: 'q1', kind: 'text' });
  assert.ok(!JSON.stringify(events).includes('SECRET WORK'));
  // a refused call is where the client sends anything: a value of the wrong shape is left out of the row
  events.length = 0;
  await app.request('/x/answer', { method: 'POST', headers: { ...headers, 'x-refuse': '1' }, body: JSON.stringify({ questionId: 'my password is hunter2 <b>', response: { kind: 'the answer is B' } }) });
  await flushAudit();
  assert.deepEqual(events.map((e) => e.meta), [{}]);
});

test('wrapping the handler itself works too, and an action function can skip a call', async () => {
  events.length = 0;
  const app = appWith((a) => a.post('/x/:action', audit.audited({
    action: (ctx) => ({ submit: 'assessment.submit' } as Record<string, string>)[ctx.params?.action ?? ''],
  }, (c) => c.json({ ok: true }))));
  await app.request('/x/answer', { method: 'POST', headers, body: '{}' });
  await app.request('/x/submit', { method: 'POST', headers, body: '{}' });
  await flushAudit();
  assert.deepEqual(events.map((e) => e.action), ['assessment.submit']);
});

test('a failing or hanging audit write never breaks the request', async () => {
  const logged: string[] = [];
  const original = console.error;
  console.error = (...a: unknown[]) => logged.push(a.join(' '));
  process.env.AUDIT_WRITE_TIMEOUT_MS = '30';
  try {
    for (const write of [async () => { throw Object.assign(new Error('connection refused'), { code: 'ECONNREFUSED' }); }, () => new Promise<void>(() => {})]) {
      const broken = buildAudit(write);
      const app = appWith((a) => a.post('/ok', broken.audited({ action: 'practice.finish' }), (c) => c.json({ fine: true })));
      const res = await app.request('/ok', { method: 'POST', headers, body: '{}' });
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { fine: true });
    }
    await flushAudit();
    assert.ok(logged.some((l) => l.includes('ECONNREFUSED')) && logged.some((l) => l.includes('AUDIT_TIMEOUT')));
    assert.ok(!logged.some((l) => l.includes('connection refused')), 'only the error code is logged');
  } finally {
    console.error = original;
    delete process.env.AUDIT_WRITE_TIMEOUT_MS;
  }
});

test('the field allow-list: unlisted data never appears, and forbidden names are dropped even when listed', async () => {
  events.length = 0;
  const app = appWith((a) => a.post('/answer', audit.audited({
    action: 'assessment.submit',
    record: { questionId: ({ body }) => body?.questionId, answer: ({ body }) => body?.response?.text, password: () => 'x', token: () => 'y', email: ({ body }) => body?.email },
  }), (c) => c.json({ ok: true })));
  await app.request('/answer', { method: 'POST', headers, body: JSON.stringify({ questionId: 'q1', response: { text: 'MY-WORKED-ANSWER' }, email: 'kid@school.edu', other: 'unlisted' }) });
  const e = await last();
  assert.deepEqual(e.meta, { questionId: 'q1' });
  assert.ok(!JSON.stringify(e).includes('MY-WORKED-ANSWER') && !JSON.stringify(e).includes('kid@school.edu'));
});

test('service functions are auditable too: the actor and request come from the request they run in', async () => {
  events.length = 0;
  const grant = audit.auditedFn({ action: 'tutoring.status', target: ({ args }) => ({ type: 'tutoring_request', id: args[0] as string }), record: { status: 'result.status' } },
    async (id: string) => ({ id, status: 'matched' }));
  await runWithRequest(requestInfo({ 'x-forwarded-for': '192.0.2.8' }), async () => { setActor({ id: 'tutor-1', role: 'tutor' }, 'sess-t'); await grant('req-5'); });
  const e = await last();
  assert.deepEqual([e.actorId, e.actorRole, e.targetId, e.ip, e.sessionRef, e.meta], ['tutor-1', 'tutor', 'req-5', '192.0.2.8', 'sess-t', { status: 'matched' }]);
});

test('an action that is not in the registry is refused when the route is declared', () => {
  assert.throws(() => audit.audited({ action: 'not.a.real.action' }), /Unknown audit action/);
});

// ---- Part 2: two real routes and the real table

const root = resolve(import.meta.dirname, '../../..');
const envPath = join(root, 'apps/server/.env');
const env = existsSync(envPath) ? parseEnv(readFileSync(envPath, 'utf8')) : {};
const local = env.DATABASE_URL && ['127.0.0.1', 'localhost'].includes(new URL(env.DATABASE_URL).hostname);
let admin: postgres.Sql | undefined, db: postgres.Sql | undefined, dbName = '';
let invitesRoute: Hono<AppEnv>;

before(async () => {
  process.env.BETTER_AUTH_URL ||= env.BETTER_AUTH_URL ?? 'http://localhost:3100';
  process.env.DATABASE_URL ||= 'postgres://nobody@127.0.0.1:1/none'; // Part 1 never connects
  if (local) {
    admin = postgres(env.DATABASE_URL!, { max: 1 });
    try { await admin`select 1`; } catch { await admin.end(); admin = undefined; }
  }
  if (!admin) { ({ buildAudit } = await import('../src/lib/audit')); audit = buildAudit(async (e) => { events.push(e); }); return; }
  dbName = 'play_audit_test_' + randomBytes(6).toString('hex');
  await admin.unsafe(`create database ${dbName}`);
  const url = new URL(env.DATABASE_URL!);
  url.pathname = '/' + dbName;
  db = postgres(url.href, { max: 2 });
  const dir = join(root, 'apps/server/drizzle');
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) await db.unsafe(readFileSync(join(dir, name), 'utf8'));
  // The route modules read these when imported.
  process.env.DATABASE_URL = url.href;
  process.env.BETTER_AUTH_URL ||= env.BETTER_AUTH_URL ?? 'http://localhost:3100';
  process.env.BETTER_AUTH_SECRET ||= env.BETTER_AUTH_SECRET ?? 'test-secret-test-secret-test-secret-1';
  delete process.env.RESEND_API_KEY; // an invite with an email must never send mail from a test
  ({ buildAudit } = await import('../src/lib/audit'));
  audit = buildAudit(async (e) => { events.push(e); });
  await db`insert into "user" (id, name, email) values ('inviter', 'Ina Inviter', 'ina@example.com'), ('friend', 'Fred Friend', 'fred@example.com')`;
  ({ invitesRoute } = await import('../src/routes/invites'));
});
after(async () => {
  if (db) await (await import('../src/db')).sql.end(); // the route modules' own connection pool
  await db?.end();
  if (dbName) await admin!.unsafe(`drop database if exists ${dbName} with (force)`);
  await admin?.end();
});

const invitesApp = (id: string) => {
  const app = new Hono<AppEnv>();
  app.use('*', (c, next) => runWithRequest(requestInfo(c.req.raw.headers), () => next()));
  app.use('*', async (c, next) => { c.set('member', { ...member, user: { id, name: id, email: id + '@example.com' } }); setActor({ id, role: 'learner' }, 'sess-' + id); await next(); });
  app.route('/api/invites', invitesRoute);
  return app;
};
const rows = async () => { await flushAudit(); await new Promise((r) => setTimeout(r, 100)); return db!`select * from audit_events order by id`; };

test('integration: creating and accepting a Play invite leaves audit_events rows, without the code or the email', async (t) => {
  if (!db) return t.skip('the local Postgres is not running');
  const create = await invitesApp('inviter').request('/api/invites/create', { method: 'POST', headers, body: JSON.stringify({}) });
  assert.equal(create.status, 200);
  const { inviteCode } = await create.json() as { inviteCode: string };
  const accept = await invitesApp('friend').request(`/api/invites/${inviteCode}/accept`, { method: 'POST', headers, body: '{}' });
  assert.equal(accept.status, 200);
  const bad = await invitesApp('friend').request('/api/invites/NOPE0000/accept', { method: 'POST', headers, body: '{}' });
  assert.equal(bad.status, 404);
  const all = await rows();
  const [made, accepted, missing] = all;
  assert.deepEqual([made.action, made.actor_id, made.actor_role, made.target_type, made.outcome, made.status, made.app], ['play.invite_create', 'inviter', 'learner', 'invite', 'ok', 200, 'play']);
  assert.deepEqual([made.ip, made.user_agent, made.session_ref, made.route], ['198.51.100.4', 'PlayTest/2', 'sess-inviter', '/api/invites/create']);
  assert.deepEqual([accepted.action, accepted.actor_id, accepted.outcome, accepted.meta.accepted], ['play.invite_accept', 'friend', 'ok', true]);
  assert.deepEqual([missing.outcome, missing.status], ['error', 404]);
  assert.ok(!JSON.stringify(all).includes(inviteCode), 'the invite code is a sign-up credential and is not stored');
});
