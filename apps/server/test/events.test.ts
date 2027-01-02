// POST /api/events on Play (src/lib/events.ts over apps/classes-server/events-core.mjs): the server stamps who, when and
// from where; the browser can only name registered events and props; floods are refused. Part 2 writes to a temporary
// database on the local Play Postgres (skipped when it is not running) and checks the 30-day purge.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { parseEnv } from 'node:util';
import postgres from 'postgres';
import { flushAudit, requestInfo, runWithRequest } from '../../classes-server/audit-core.mjs';
import { CLIENT_EVENTS, Limiter, cleanPath, forgetVisits, markPlaced, toRows, validateBatch, type ClientEventRow } from '../../classes-server/events-core.mjs';
import { log, startRequest } from '../../classes-server/observability.mjs';
import { eventsRoute } from '../src/lib/events';

const vid = 'visit-abc12345';
const post = (app: ReturnType<typeof eventsRoute>, body: unknown, headers: Record<string, string> = {}) =>
  app.request('/events', { method: 'POST', headers: { 'content-type': 'text/plain', 'user-agent': 'PlayBrowser/3', 'x-forwarded-for': '198.51.100.9', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const envelope = (events: object[], id = vid) => ({ v: 1, vid: id, events: events.map((e, i) => ({ t: Date.now(), s: i, ...e })) });

test('validateBatch keeps registered events and props, shapes every value and counts what it refuses', () => {
  const out = validateBatch(envelope([
    { n: 'click', p: '/arena?x=1#h', props: { tag: 'button', label: 'ab '.repeat(100), role: 'button', secret: 'x', value: 'typed' } },
    { n: 'page_leave', p: '/home', props: { dwellMs: -5, activeMs: 3.7, via: 'push' } },
    { n: 'page_view', p: 'javascript:alert(1)', props: {} },
    { n: 'made_up', p: '/x' },
    { p: '/x' },
    null as unknown as object,
  ]));
  assert.ok(!('error' in out && out.error));
  const ok = out as Exclude<ReturnType<typeof validateBatch>, { error: string }>;
  assert.deepEqual(ok.events.map((e) => e.name), ['click', 'page_leave', 'page_view']);
  assert.equal(ok.rejected, 3);
  assert.deepEqual(Object.keys(ok.events[0].props).sort(), ['label', 'role', 'tag']);
  assert.ok((ok.events[0].props.label as string).length <= 60);
  assert.equal(ok.events[0].path, '/arena', 'query and hash are removed');
  assert.deepEqual(ok.events[1].props, { dwellMs: 0, activeMs: 4, via: 'push' });
  assert.equal(ok.events[2].path, null, 'not a route');
});

test('validateBatch refuses a batch that is not ours, ignores a wrong client clock and caps the size', () => {
  assert.ok('error' in validateBatch(null));
  assert.ok('error' in validateBatch({ v: 2, vid, events: [] }));
  assert.ok('error' in validateBatch({ v: 1, vid: 'short', events: [] }));
  assert.ok('error' in validateBatch({ v: 1, vid, events: 'no' }));
  const skewed = validateBatch({ v: 1, vid, events: [{ n: 'page_view', t: 5, p: '/x' }, { n: 'page_view', t: Date.now(), p: '/y' }] }) as any;
  assert.deepEqual(skewed.events.map((e: any) => e.clientTs === null), [true, false]);
  const many = validateBatch({ v: 1, vid, events: Array.from({ length: 80 }, () => ({ n: 'page_view', p: '/x' })) }) as any;
  assert.equal(many.events.length, 50);
  assert.equal(many.rejected, 30);
});

test('paths lose their query, hash and credentials', () => {
  assert.equal(cleanPath('/reset-password?token=abc'), '/reset-password');
  assert.equal(cleanPath('/join/' + 'A'.repeat(40)), '/join/:x');
  assert.equal(cleanPath('/lesson/chemistry%2FC2.2b'), '/lesson/chemistry%2FC2.2b');
  assert.equal(cleanPath('https://evil.test/x'), null);
});

test('every registered prop of every event is something that cannot carry typed text or answers', () => {
  const lengthy = Object.entries(CLIENT_EVENTS).flatMap(([name, props]) => Object.entries(props).filter(([, spec]) => spec[0] === 's' && (spec[1] as number) > 200).map(([k]) => `${name}.${k}`));
  assert.deepEqual(lengthy, [], 'strings are short');
  const names = Object.values(CLIENT_EVENTS).flatMap((p) => Object.keys(p));
  assert.ok(!names.some((k) => /value|text|answer|input|content|body|email|password/i.test(k)), names.join());
});

test('the route stamps actor, time, ip and device itself; whoever the body claims to be is ignored', async () => {
  const written: ClientEventRow[] = [];
  const app = eventsRoute({ write: async (rows) => void written.push(...rows), actor: async () => ({ id: 'u-real', role: 'learner', sessionRef: 'sess-9' }) });
  const res = await post(app, envelope([
    { n: 'visit_start', p: null, props: { w: 1280, h: 800 } },
    { n: 'click', p: '/practice', actor: 'u-admin', actorId: 'u-admin', props: { tag: 'button', role: 'button', actorId: 'u-admin', label: 'Check' } },
  ]));
  assert.equal(res.status, 202);
  assert.deepEqual(await res.json(), { accepted: 2, rejected: 0 });
  // ip and device are stored once per visit, on visit_start; the rest of the visit joins on visit_id.
  assert.deepEqual([written[0].name, written[0].actorId, written[0].ip, written[0].userAgent], ['visit_start', 'u-real', '198.51.100.9', 'PlayBrowser/3']);
  assert.deepEqual([written[1].actorId, written[1].actorRole, written[1].sessionRef, written[1].ip, written[1].userAgent, written[1].app, written[1].visitId], ['u-real', 'learner', 'sess-9', null, null, 'play', vid]);
  assert.deepEqual(written[1].props, { tag: 'button', role: 'button', label: 'Check' });
});

test('only stored activity reaches the collector, without identities, labels or dynamic routes', async (t) => {
  const env = process.env;
  process.env = { ...env, OBSERVABILITY_ENDPOINT: 'https://collector.test', OBSERVABILITY_TOKEN: 'test-token' };
  t.after(() => { process.env = env; });
  const send = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }));
  const request = startRequest('play', 'POST');
  const at = Date.now();
  const batch = envelope([
    { n: 'click', t: at, p: '/lesson/private-id?secret=1', props: { label: 'private-label' } },
    { n: 'api_request', t: at, props: { method: 'POST', requestId: request.requestId, status: 200, durationMs: 31 } },
    { n: 'unknown' },
  ]);
  const actor = async () => ({ id: 'private-actor', sessionRef: 'private-session' });
  await post(eventsRoute({ actor, write: async () => { throw new Error(); } }), batch);
  const app = eventsRoute({ actor, write: async () => {} });
  await post(app, batch, { 'sec-gpc': '1' });
  assert.equal(send.mock.callCount(), 0);
  await post(app, batch);
  const info = requestInfo({}, { requestId: request.requestId });
  runWithRequest(info, () => log.play.error(new TypeError('private-student-answer'), {
    code: 'AI_COMPLETION_FAILED', operation: 'ai.complete', message: 'AI completion failed',
  }));
  request.finish('/api/lesson/:id', 200, undefined, info.extra);
  await flushAudit();
  const [activity, trace] = send.mock.calls.map(({ arguments: [url, options] }) => {
    assert.equal(new Headers(options?.headers).get('authorization'), 'Bearer test-token');
    return { url, body: JSON.parse(String(options?.body)) };
  });
  assert.equal(activity.url, 'https://collector.test/v1/rum/activity');
  assert.equal(activity.body.app, 'play');
  assert.match(activity.body.visitId, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(activity.body), /private-|visit-abc|PlayBrowser|198\.51\.100\.9|secret/);
  assert.deepEqual(activity.body.events, [
    { at, type: 'action.click', page: '/lesson' },
    { at, type: 'request.response', name: 'POST', requestId: request.requestId, status: 200, durationMs: 31 },
  ]);
  assert.equal(trace.url, 'https://collector.test/v1/traces');
  assert.ok(JSON.stringify(trace.body).includes(request.requestId));
  const span = trace.body.resourceSpans[0].scopeSpans[0].spans[0];
  assert.equal(span.status.code, 2);
  const attrs = Object.fromEntries(span.attributes.map(({ key, value }: { key: string; value: { stringValue: string } }) => [key, value.stringValue]));
  assert.equal(attrs.errorCode, 'AI_COMPLETION_FAILED');
  assert.equal(attrs.alertPrefix, 'STEMina Play');
  assert.equal(attrs.alertMessage, 'AI completion failed');
  assert.doesNotMatch(JSON.stringify(span), /private-student-answer/);
});

test('ip and device go on visit_start; a batch for a visit whose visit_start this instance never saw stamps its first row, once', () => {
  forgetVisits();
  const req = { ip: '198.51.100.9', userAgent: 'PlayBrowser/3' };
  const batch = (visitId: string, names: string[]) => ({ visitId, events: names.map((name, seq) => ({ name, seq, path: '/home', clientTs: null, props: {} })) });
  const stamped = (rows: ClientEventRow[]) => rows.map((r) => (r.ip ? 1 : 0));
  const written = (rows: ClientEventRow[]) => { markPlaced(rows); return rows; }; // what the route does after a successful write
  assert.deepEqual(stamped(written(toRows('play', batch('visit-aaaaaaaa', ['visit_start', 'page_view', 'click']), null, req))), [1, 0, 0]);
  assert.deepEqual(stamped(written(toRows('play', batch('visit-aaaaaaaa', ['click', 'click']), null, req))), [0, 0], 'the start was stored: nothing more is stamped');
  assert.deepEqual(stamped(toRows('play', batch('visit-bbbbbbbb', ['page_view', 'click', 'click']), null, req)), [1, 0, 0], 'no visit_start in the batch and none stored before: first row');
  assert.deepEqual(stamped(toRows('play', batch('visit-bbbbbbbb', ['page_view', 'click']), null, req)), [1, 0], 'not marked until it is written: a failed write leaves it to the next batch');
  markPlaced([]);
  assert.deepEqual(stamped(toRows('play', batch('visit-bbbbbbbb', ['click']), null, req)), [1], 'an empty write marks nothing');
  written(toRows('play', batch('visit-bbbbbbbb', ['click', 'click']), null, req));
  assert.deepEqual(stamped(toRows('play', batch('visit-bbbbbbbb', ['click', 'click']), null, req)), [0, 0], 'only once per visit');
  assert.deepEqual(toRows('play', batch('visit-cccccccc', ['page_view']), null, req)[0].userAgent, 'PlayBrowser/3');
  forgetVisits();
});

test('a visit counts as stored only after rows were written: an empty batch or a failed write leaves the next batch to stamp ip and device', async () => {
  forgetVisits();
  const written: ClientEventRow[][] = [];
  let failNext = false;
  const app = eventsRoute({ write: async (rows) => { if (failNext) { failNext = false; throw Object.assign(new Error('db down'), { code: 'ECONNRESET' }); } written.push(rows); }, actor: async () => null });
  const quiet = console.error; console.error = () => {};
  try {
    const id = 'visit-stampcase1';
    // 1. nothing but unregistered events: no rows, nothing written, the visit is not marked
    const empty = await post(app, envelope([{ n: 'made_up', p: '/x' }], id));
    assert.deepEqual(await empty.json(), { accepted: 0, rejected: 1 });
    // 2. a real batch without visit_start, but the database fails: still not marked
    failNext = true;
    assert.equal((await post(app, envelope([{ n: 'page_view', p: '/home', props: {} }, { n: 'click', p: '/home', props: { track: 'a.b' } }], id))).status, 202);
    assert.equal(written.length, 0);
    // 3. the next batch stamps its first row (and only that one)
    await post(app, envelope([{ n: 'page_view', p: '/home', props: {} }, { n: 'click', p: '/home', props: { track: 'a.b' } }], id));
    assert.deepEqual(written[0].map((r) => r.ip), ['198.51.100.9', null]);
    // 4. now it is marked: the next one carries none
    await post(app, envelope([{ n: 'click', p: '/home', props: { track: 'a.c' } }], id));
    assert.deepEqual(written[1].map((r) => r.ip), [null]);
  } finally { console.error = quiet; forgetVisits(); }
});

test('a request that carries Do Not Track or Global Privacy Control is answered like any other but nothing is stored', async () => {
  const written: ClientEventRow[] = [];
  const app = eventsRoute({ write: async (rows) => void written.push(...rows), actor: async () => ({ id: 'u1', role: 'learner' }) });
  for (const headers of [{ dnt: '1' }, { 'sec-gpc': '1' }, { dnt: '1', 'sec-gpc': '1' }] as Record<string, string>[]) {
    const res = await post(app, envelope([{ n: 'visit_start', p: null, props: {} }, { n: 'click', p: '/home', props: { track: 'a.b' } }], 'visit-optout001'), headers);
    assert.equal(res.status, 202);
    assert.deepEqual(await res.json(), { accepted: 0, rejected: 0 }, 'same shape as a success, so the client does not retry');
  }
  assert.equal(written.length, 0);
  // Not opting out: DNT 0 / GPC 0 / absent are recorded.
  for (const headers of [{ dnt: '0' }, { 'sec-gpc': '0' }, {}] as Record<string, string>[]) await post(app, envelope([{ n: 'click', p: '/home', props: { track: 'a.b' } }], 'visit-optin00001'), headers);
  assert.equal(written.length, 3);
  forgetVisits();
});

test('before sign-in the actor is empty; a missing or failing session lookup does not stop the batch', async () => {
  const written: ClientEventRow[] = [];
  const anon = eventsRoute({ write: async (rows) => void written.push(...rows), actor: async () => null });
  assert.equal((await post(anon, envelope([{ n: 'page_view', p: '/sign-in' }]))).status, 202);
  const broken = eventsRoute({ write: async (rows) => void written.push(...rows), actor: async () => { throw new Error('session store down'); } });
  assert.equal((await post(broken, envelope([{ n: 'page_view', p: '/sign-in' }]))).status, 202);
  assert.deepEqual(written.map((r) => r.actorId), [null, null]);
});

test('bad JSON is 400, an oversized body 413, and a failing database write is swallowed (the browser must not retry into it)', async () => {
  const app = eventsRoute({ write: async () => { throw Object.assign(new Error('db down'), { code: 'ECONNREFUSED' }); }, actor: async () => null });
  assert.equal((await post(app, 'nope')).status, 400);
  assert.equal((await post(app, { v: 9, vid, events: [] })).status, 400);
  assert.equal((await post(app, 'x'.repeat(40_000))).status, 413);
  assert.equal((await post(app, envelope([{ n: 'page_view', p: '/x' }]))).status, 202);
});

test('limits: anonymous callers get 10 batches a minute per IP, signed-in people 30, and 600 events a minute; 429 says when to retry', async () => {
  const sink = async () => {};
  const anon = eventsRoute({ write: sink, actor: async () => null, limiter: new Limiter() });
  const codes: number[] = [];
  for (let i = 0; i < 12; i++) codes.push((await post(anon, envelope([{ n: 'page_view', p: '/x' }]))).status);
  assert.deepEqual(codes, [...Array(10).fill(202), 429, 429]);
  assert.ok(Number((await post(anon, envelope([{ n: 'page_view', p: '/x' }]))).headers.get('retry-after')) > 0);
  assert.equal((await post(anon, envelope([{ n: 'page_view', p: '/x' }]), { 'x-forwarded-for': '203.0.113.200' })).status, 202, 'another IP has its own allowance');
  const user = eventsRoute({ write: sink, actor: async () => ({ id: 'u1' }), limiter: new Limiter() });
  const fifty = envelope(Array.from({ length: 50 }, () => ({ n: 'page_view', p: '/x' })));
  const results: number[] = [];
  for (let i = 0; i < 14; i++) results.push((await post(user, fifty)).status);
  assert.equal(results.filter((c) => c === 202).length, 12, '12 x 50 = 600 events, then the event allowance is spent');
});

// ---- Part 2: the table

const root = resolve(import.meta.dirname, '../../..');
const envPath = join(root, 'apps/server/.env');
const env = existsSync(envPath) ? parseEnv(readFileSync(envPath, 'utf8')) : {};
const local = env.DATABASE_URL && ['127.0.0.1', 'localhost'].includes(new URL(env.DATABASE_URL).hostname);
let admin: postgres.Sql | undefined, db: postgres.Sql | undefined, dbName = '';
let app: ReturnType<typeof eventsRoute>;

before(async () => {
  if (!local) return;
  admin = postgres(env.DATABASE_URL!, { max: 1 });
  try { await admin`select 1`; } catch { await admin.end(); admin = undefined; return; }
  dbName = 'play_events_test_' + randomBytes(6).toString('hex');
  await admin.unsafe(`create database ${dbName}`);
  const url = new URL(env.DATABASE_URL!);
  url.pathname = '/' + dbName;
  db = postgres(url.href, { max: 2 });
  const dir = join(root, 'apps/server/drizzle');
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) await db.unsafe(readFileSync(join(dir, name), 'utf8'));
  process.env.DATABASE_URL = url.href;
  const { db: appDb } = await import('../src/db');
  const { clientEvents } = await import('../src/schema');
  app = eventsRoute({ write: (rows) => appDb.insert(clientEvents).values(rows), actor: async () => ({ id: 'u-db', role: 'learner', sessionRef: 's1' }) });
});
after(async () => {
  if (db) await (await import('../src/db')).sql.end();
  await db?.end();
  if (dbName) await admin!.unsafe(`drop database if exists ${dbName} with (force)`);
  await admin?.end();
});

test('integration: events land in client_events with server stamps, rows cannot be edited, and the purge keeps 30 days', async (t) => {
  if (!db) return t.skip('the local Postgres is not running');
  const res = await post(app, envelope([
    { n: 'visit_start', p: null, props: { w: 1280 } },
    { n: 'page_view', p: '/home', props: { via: 'load' } },
    { n: 'click', p: '/home', props: { tag: 'a', role: 'link', label: 'Practice', to: '/practice' } },
    { n: 'mina_send', p: '/mina', props: { surface: 'ask-mina', len: 42, text: 'MY QUESTION' } },
  ], 'visit-db000001'));
  assert.equal(res.status, 202);
  const rows = await db`select * from client_events order by id`;
  assert.deepEqual(rows.map((r) => r.name), ['visit_start', 'page_view', 'click', 'mina_send']);
  assert.deepEqual([rows[0].actor_id, rows[0].actor_role, rows[0].app, rows[0].ip, rows[0].visit_id, rows[0].seq], ['u-db', 'learner', 'play', '198.51.100.9', 'visit-db000001', 0]);
  assert.deepEqual(rows.slice(1).map((r) => [r.ip, r.user_agent]), [[null, null], [null, null], [null, null]], 'ip and device only on visit_start');
  assert.deepEqual(rows[3].props, { surface: 'ask-mina', len: 42 });
  assert.ok(!JSON.stringify(rows).includes('MY QUESTION'));
  await assert.rejects(db`update client_events set name = 'x'`, /not edited/);
  await db`insert into client_events (app, name, visit_id, ts) values ('play', 'click', 'visit-old00001', now() - interval '31 days'), ('play', 'click', 'visit-old00002', now() - interval '29 days')`;
  const [{ purged }] = await db`select purge_client_events() as purged`;
  assert.equal(Number(purged), 1);
  assert.deepEqual((await db`select visit_id from client_events where visit_id like 'visit-old%'`).map((r) => r.visit_id), ['visit-old00002']);
  const [{ n }] = await db`select count(*)::int n from audit_events`;
  assert.equal(typeof n, 'number', 'audit_events is a separate table the purge never touches');
});
