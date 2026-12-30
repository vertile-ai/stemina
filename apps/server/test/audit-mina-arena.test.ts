// Audit rows for Ask Mina and the Arena (src/routes/mina.ts, src/routes/arena.ts, src/lib/match.ts, queue.ts).
// Part 1 needs no database: the streaming case of the wrapper (an SSE response is recorded when it ends or the client
// leaves, never by holding it back) and recordFor. Part 2 runs the real Ask Mina and Arena routes against a temporary
// database on the local Play Postgres (skipped when it is not running; the Arena flow also needs the local content).
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { parseEnv } from 'node:util';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { streamSSE } from 'hono/streaming';
import postgres from 'postgres';
import { ACTIONS, cleanMeta, flushAudit, requestInfo, runWithRequest, setActor, type AuditEvent } from '../../classes-server/audit-core.mjs';
import type { AppEnv } from '../src/context';

let buildAudit: typeof import('../src/lib/audit').buildAudit;
const events: AuditEvent[] = [];
let audit: ReturnType<typeof buildAudit>;
const member = { user: { id: 'u1', name: 'Una', email: 'una@example.com' }, org: { id: 'o', name: 'o' }, role: { key: 'learner', name: 'Learner', permissions: [] as string[] }, orgId: 'o' };
const headers = { 'content-type': 'application/json', 'user-agent': 'PlayTest/2', 'x-forwarded-for': '198.51.100.4' };

function appFor(userId: string, register: (app: Hono<AppEnv>) => void) {
  const app = new Hono<AppEnv>();
  app.use('*', (c, next) => runWithRequest(requestInfo(c.req.raw.headers), () => next()));
  app.use('*', async (c, next) => { c.set('member', { ...member, user: { id: userId, name: userId, email: userId + '@example.com' } }); setActor({ id: userId, role: 'learner' }, 'sess-' + userId); await next(); });
  app.onError((err, c) => (err instanceof HTTPException ? c.json({ error: err.message }, err.status) : c.json({ error: 'Server error' }, 500)));
  register(app);
  return app;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const streamSpec = { action: 'arena.stream' as const, target: ({ params }: { params?: Record<string, string> }) => ({ type: 'match', id: params?.id }), record: { end: ({ stream }: any) => stream?.reason, durationMs: ({ stream }: any) => stream?.durationMs, firstEventMs: ({ stream }: any) => stream?.firstChunkMs, chunks: ({ stream }: any) => stream?.chunks, bytes: ({ stream }: any) => stream?.bytes } };

// ---- Part 1: streaming

test('a stream that runs to its end is recorded when it ends, and its events reach the client as they are sent', async () => {
  events.length = 0;
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const app = appFor('u1', (a) => a.get('/m/:id/events', audit.audited(streamSpec), (c) => streamSSE(c, async (s) => {
    await s.writeSSE({ event: 'state', data: JSON.stringify({ secret: 'never-recorded' }) });
    await gate; // the second event waits until the test has looked at the first
    await s.writeSSE({ event: 'state', data: 'second' });
  })));
  const res = await app.request('/m/match-1/events', { headers });
  assert.equal(res.status, 200);
  const reader = res.body!.getReader();
  const first = await reader.read(); // the first event arrives while the handler is still running: the wrapper did not wait for the stream
  assert.ok(!first.done && new TextDecoder().decode(first.value).includes('event: state'));
  await flushAudit();
  assert.equal(events.length, 0, 'nothing is written while the stream is still open');
  release();
  while (!(await reader.read()).done);
  await sleep(20);
  await flushAudit();
  assert.equal(events.length, 1);
  const e = events[0];
  assert.deepEqual([e.action, e.actorId, e.targetType, e.targetId, e.outcome, e.status, e.meta.end], ['arena.stream', 'u1', 'match', 'match-1', 'ok', 200, 'complete']);
  assert.equal(e.meta.chunks, 2);
  assert.ok((e.meta.durationMs as number) >= 0 && (e.meta.firstEventMs as number) >= 0);
  assert.ok(!JSON.stringify(e).includes('never-recorded'), 'what was streamed is never stored');
});

test('a client that goes away mid-stream is recorded as an abort', async () => {
  events.length = 0;
  const app = appFor('u1', (a) => a.get('/m/:id/events', audit.audited(streamSpec), (c) => streamSSE(c, async (s) => {
    for (let i = 0; i < 100 && !s.aborted; i++) { await s.writeSSE({ event: 'ping', data: String(i) }); await s.sleep(10); }
  })));
  const res = await app.request('/m/match-2/events', { headers });
  const reader = res.body!.getReader();
  await reader.read();
  await reader.cancel(); // the tab closed
  await sleep(30);
  await flushAudit();
  assert.equal(events.length, 1);
  assert.equal(events[0].meta.end, 'abort');
  assert.equal(events[0].outcome, 'ok');
});

test('a failing audit write cannot break or stall a stream', async () => {
  const bad = buildAudit(async () => { throw Object.assign(new Error('db down'), { code: 'ECONNREFUSED' }); });
  const app = appFor('u1', (a) => a.get('/m/:id/events', bad.audited(streamSpec), (c) => streamSSE(c, async (s) => { await s.writeSSE({ data: 'one' }); })));
  const res = await app.request('/m/match-3/events', { headers });
  assert.equal(res.status, 200);
  assert.ok((await res.text()).includes('data: one'));
  await flushAudit();
});

test('a non-stream response through the same spec is a plain row and 404 before the stream opens is an error row', async () => {
  events.length = 0;
  const app = appFor('u1', (a) => a.get('/m/:id/events', audit.audited(streamSpec), () => { throw new HTTPException(404, { message: 'Match not found' }); }));
  const res = await app.request('/m/nope/events', { headers });
  assert.equal(res.status, 404);
  await flushAudit();
  assert.deepEqual([events[0].outcome, events[0].status, events[0].meta.end], ['error', 404, undefined]);
});

test('token counts are kept as numbers, a token itself never is', () => {
  assert.deepEqual(cleanMeta({ inputTokens: 120, outputTokens: 80, accessToken: 'x', apiKey: 'y', answered: 'B' }), { inputTokens: 120, outputTokens: 80 });
});

// ---- Part 2: the real routes, against a temporary database

const root = resolve(import.meta.dirname, '../../..');
const envPath = join(root, 'apps/server/.env');
const env = existsSync(envPath) ? parseEnv(readFileSync(envPath, 'utf8')) : {};
const local = env.DATABASE_URL && ['127.0.0.1', 'localhost'].includes(new URL(env.DATABASE_URL).hostname);
let admin: postgres.Sql | undefined, db: postgres.Sql | undefined, source: postgres.Sql | undefined, dbName = '';
let minaRoute: Hono<AppEnv>, arenaRoute: Hono<AppEnv>;
let haveArena = false;
let courseId = '';
const origFetch = globalThis.fetch;

before(async () => {
  process.env.BETTER_AUTH_URL ||= env.BETTER_AUTH_URL ?? 'http://localhost:3100';
  process.env.DATABASE_URL ||= 'postgres://nobody@127.0.0.1:1/none';
  if (local) {
    admin = postgres(env.DATABASE_URL!, { max: 1 });
    try { await admin`select 1`; } catch { await admin.end(); admin = undefined; }
  }
  if (!admin) { ({ buildAudit } = await import('../src/lib/audit')); audit = buildAudit(async (e) => { events.push(e); }); return; }
  dbName = 'play_audit_ma_' + randomBytes(6).toString('hex');
  await admin.unsafe(`create database ${dbName}`);
  const url = new URL(env.DATABASE_URL!);
  url.pathname = '/' + dbName;
  db = postgres(url.href, { max: 2 });
  const dir = join(root, 'apps/server/drizzle');
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) await db.unsafe(readFileSync(join(dir, name), 'utf8'));
  // The Arena needs the content: copy one course (its topics, concepts and Arena questions) from the local dev database.
  source = postgres(env.DATABASE_URL!, { max: 1 });
  try {
    const [c] = await source`select id from courses where id in (select course_id from questions where arena) order by id limit 1`;
    if (c) {
      courseId = c.id;
      const copy = async (table: string, where: string, params: unknown[]) => {
        const rows = await source!.unsafe(`select * from ${table} where ${where}`, params as never);
        if (rows.length) await db!.unsafe(`insert into ${table} select * from json_populate_recordset(null::${table}, $1::text::json)`, [JSON.stringify(rows)] as never);
      };
      await copy('courses', 'id = $1', [courseId]);
      await copy('topics', 'course_id = $1', [courseId]);
      await copy('dimensions', 'course_id = $1', [courseId]);
      await copy('concepts', 'course_id = $1', [courseId]);
      await copy('questions', 'course_id = $1 and arena', [courseId]);
      await copy('seasons', 'true', []);
      haveArena = (await db`select count(*)::int n from questions`)[0].n >= 5;
    }
  } catch (e) { console.error('arena fixture not copied:', (e as Error).message); haveArena = false; }
  process.env.DATABASE_URL = url.href;
  process.env.BETTER_AUTH_SECRET ||= env.BETTER_AUTH_SECRET ?? 'test-secret-test-secret-test-secret-1';
  delete process.env.RESEND_API_KEY;
  process.env.AI_API_KEY = 'test-key-not-real';
  process.env.AI_MODEL = 'test-model-7';
  delete process.env.ANTHROPIC_API_KEY;
  ({ buildAudit } = await import('../src/lib/audit'));
  audit = buildAudit(async (e) => { events.push(e); });
  await db`insert into "user" (id, name, email) values ('mina-u', 'Mina User', 'mina@example.com'), ('pa', 'Player A', 'pa@example.com'), ('pb', 'Player B', 'pb@example.com')`;
  ({ mina: minaRoute } = await import('../src/routes/mina'));
  ({ arena: arenaRoute } = await import('../src/routes/arena'));
  const { ensureProfile } = await import('../src/lib/progress');
  for (const [id, email] of [['mina-u', 'mina@example.com'], ['pa', 'pa@example.com'], ['pb', 'pb@example.com']]) await ensureProfile(id, email);
  await db`update profiles set xp_balance = 50`;
  if (haveArena) await db`update profiles set course_ids = ${[courseId]} where user_id in ('pa', 'pb')`;
});
after(async () => {
  globalThis.fetch = origFetch;
  if (db) await (await import('../src/db')).sql.end();
  await db?.end();
  await source?.end();
  if (dbName) await admin!.unsafe(`drop database if exists ${dbName} with (force)`);
  await admin?.end();
});

// Rows are written through the real table writer in these tests: the routes' own `audited` and the service-level
// recordFor/recordAudit all go to audit_events.
const rows = async () => { await flushAudit(); await sleep(150); await flushAudit(); return db!`select * from audit_events order by id`; };
const clear = async () => { await rows(); await db!`select set_config('audit.purge', 'on', false)`; await db!.begin(async (tx) => { await tx`select set_config('audit.purge', 'on', true)`; await tx`delete from audit_events`; }); };
const post = (app: Hono<AppEnv>, path: string, body: unknown, method = 'POST') => app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
const modelReply = (blocks: unknown) => new Response(JSON.stringify({ id: 'x', object: 'chat.completion', created: 1, model: 'test-model-7', choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify({ concept: null, blocks }) }, finish_reason: 'stop' }], usage: { prompt_tokens: 120, completion_tokens: 80, total_tokens: 200 } }), { status: 200, headers: { 'content-type': 'application/json' } });

test('integration: an Ask Mina turn leaves model, latency, tokens and sizes, and neither the question nor the reply', async (t) => {
  if (!db) return t.skip('the local Postgres is not running');
  await clear();
  globalThis.fetch = (async () => modelReply({ kind: 'idea', idea: 'PRIVATE-REPLY-TEXT about catalysts.' })) as typeof fetch;
  const app = appFor('mina-u', (a) => a.route('/api', minaRoute));
  const first = await post(app, '/api/mina', { text: 'PRIVATE-QUESTION-TEXT what is a catalyst?' });
  assert.equal(first.status, 200);
  const { conversationId, repCost, repBalance } = (await first.json()) as { conversationId: string; repCost: number; repBalance: number };
  assert.equal(repBalance, 50 - repCost);
  const second = await post(app, '/api/mina', { text: 'and another one', conversationId });
  assert.equal(second.status, 200);
  const all = await rows();
  const turns = all.filter((r) => r.action === 'mina.turn');
  const starts = all.filter((r) => r.action === 'mina.conversation_start');
  assert.equal(turns.length, 2);
  assert.equal(starts.length, 1, 'only the first turn starts a conversation');
  assert.deepEqual([starts[0].target_type, starts[0].target_id], ['conversation', conversationId]);
  const [a, b] = turns;
  assert.deepEqual([a.actor_id, a.actor_role, a.target_type, a.target_id, a.outcome, a.status], ['mina-u', 'learner', 'conversation', conversationId, 'ok', 200]);
  assert.equal(a.meta.repCost, repCost);
  assert.equal(a.meta.model, 'test-model-7');
  assert.equal(a.meta.inputTokens, 120);
  assert.equal(a.meta.outputTokens, 80);
  assert.equal(a.meta.validation, undefined);
  assert.ok(typeof a.meta.latencyMs === 'number' && a.meta.latencyMs >= 0);
  assert.deepEqual([a.meta.newConversation, a.meta.historyTurns, a.meta.blocks, a.meta.blockTypes, a.meta.surface], [true, 0, 1, 'idea', 'ask-mina']);
  assert.equal(a.meta.textLength, 'PRIVATE-QUESTION-TEXT what is a catalyst?'.length);
  assert.deepEqual([b.meta.newConversation, b.meta.historyTurns], [false, 2], 'the second turn sees the first (user + mina rows)');
  assert.ok(!JSON.stringify(all).includes('PRIVATE'), 'neither the prompt nor the reply is stored');
});

test('integration: an invalid Mina check records only the failing field and reason, without saving or charging', async (t) => {
  if (!db) return t.skip('the local Postgres is not running');
  await clear();
  const app = appFor('mina-u', (a) => a.route('/api', minaRoute));
  const state = async () => (await db!`select xp_balance, xp_spend_carry_micro, (select count(*) from mina_messages where user_id = 'mina-u') as messages from profiles where user_id = 'mina-u'`)[0];
  const before = await state();
  globalThis.fetch = (async () => modelReply({
    kind: 'clarification', idea: 'PRIVATE-REPLY',
    check: { prompt: 'PRIVATE-CHECK', options: { A: 'a', B: 'b', C: 'c', 'PRIVATE-KEY': 'd' } },
  })) as typeof fetch;
  const res = await post(app, '/api/mina', { text: 'PRIVATE-QUESTION' });
  assert.equal(res.status, 502);
  assert.deepEqual(await state(), before);
  const all = await rows();
  assert.equal(all.length, 1);
  assert.equal(all[0].meta.finish, 'stop');
  assert.deepEqual(all[0].meta.validation, { field: 'blocks.check.options', reason: 'unrecognized_keys', extraFields: 1 });
  assert.ok(!JSON.stringify(all).includes('PRIVATE'));
});

test('integration: an Ask Mina turn that fails is recorded with its status and the model facts, and charges nothing', async (t) => {
  if (!db) return t.skip('the local Postgres is not running');
  await clear();
  const app = appFor('mina-u', (a) => a.route('/api', minaRoute));
  globalThis.fetch = (async () => new Response('upstream down', { status: 500 })) as typeof fetch;
  const bad = await post(app, '/api/mina', { text: 'will fail' });
  assert.equal(bad.status, 502);
  await db`update profiles set xp_balance = 0 where user_id = 'mina-u'`;
  const broke = await post(app, '/api/mina', { text: 'no rep' });
  assert.equal(broke.status, 402);
  await db`update profiles set xp_balance = 50 where user_id = 'mina-u'`;
  const all = (await rows()).filter((r) => r.action === 'mina.turn');
  assert.deepEqual(all.map((r) => [r.outcome, r.status, r.meta.failure]), [['error', 502, 502], ['error', 402, 402]]);
  assert.equal(all[0].meta.model, 'test-model-7');
  assert.equal(all[0].meta.finish, 'error');
  assert.equal(all[0].meta.repCost, undefined);
  assert.equal((await rows()).filter((r) => r.action === 'mina.conversation_start').length, 0, 'a failed first turn starts nothing');
});

test('integration: Arena queue, match, answers, finish and rating are all recorded, without the picks', async (t) => {
  if (!db || !haveArena) return t.skip('needs the local Postgres with Arena content');
  await clear();
  const A = appFor('pa', (a) => a.route('/api', arenaRoute));
  const B = appFor('pb', (a) => a.route('/api', arenaRoute));
  const q1 = await post(A, '/api/arena/queue', { courseId, kind: 'ranked' });
  assert.equal(q1.status, 200);
  assert.equal(((await q1.json()) as { queued: boolean }).queued, true);
  const q2 = await post(B, '/api/arena/queue', { courseId, kind: 'ranked' });
  const matchId = ((await q2.json()) as { matchId: string | null }).matchId;
  assert.ok(matchId, 'the second player is paired with the first');
  // Start, then answer five rounds each (always option 0: right or wrong does not matter here).
  for (const [who, app] of [['pa', A], ['pb', B]] as const) {
    void who;
    assert.equal((await post(app, `/api/arena/matches/${matchId}/next`, undefined)).status, 200);
    assert.equal((await post(app, `/api/arena/matches/${matchId}/next`, undefined)).status, 200, 'pressing Start again is idempotent');
    for (let round = 1; round <= 5; round++) {
      const r = await post(app, `/api/arena/matches/${matchId}/answer`, { round, choice: 0, timeMs: 3000 });
      assert.equal(r.status, 200);
      if (round < 5) await post(app, `/api/arena/matches/${matchId}/next`, undefined);
    }
  }
  const dup = await post(A, `/api/arena/matches/${matchId}/answer`, { round: 5, choice: 0, timeMs: 1 });
  assert.equal(dup.status, 409);
  // a refused answer is where the client can send anything: values of the wrong shape are left out, a huge time is clamped
  assert.equal((await post(A, `/api/arena/matches/${matchId}/answer`, { round: '<img src=x>', choice: 0, timeMs: 1e12 })).status, 400);
  const all = await rows();
  const by = (action: string, actor?: string) => all.filter((r) => r.action === action && (!actor || r.actor_id === actor));
  assert.deepEqual([by('arena.queue_join', 'pa').length, by('arena.queue_join', 'pb').length], [1, 1]);
  assert.deepEqual([by('arena.queue_join', 'pa')[0].meta.kind, by('arena.queue_join', 'pa')[0].meta.courseId, by('arena.queue_join', 'pa')[0].meta.queued], ['ranked', courseId, true]);
  assert.equal(by('arena.match_found').length, 2, 'one per live player, from the request that paired them');
  assert.deepEqual(by('arena.match_found').map((r) => r.actor_id).sort(), ['pa', 'pb']);
  // pb's request paired them: pb's row carries pb's ip and device, pa's row is the system's and carries none.
  assert.deepEqual([by('arena.match_found', 'pb')[0].ip, by('arena.match_found', 'pa')[0].ip, by('arena.match_found', 'pa')[0].meta.by], ['198.51.100.4', null, 'system']);
  assert.equal(by('arena.match_start', 'pa').length, 1, 'the repeated Start is not recorded twice');
  // Accepted rounds and answers are not audited: arena_match_players keeps each round's choice, correctness, points, the
  // server's time, the client's claimed time and a server timestamp per player. Only a refused answer is a row.
  assert.equal(by('arena.round_start').length, 0, 'no row per round');
  const refused = by('arena.answer').sort((x, y) => (x.status as number) - (y.status as number)).reverse(); // 409 first, then 400
  assert.equal(refused.length, 2, 'ten accepted answers are not rows; the rejected duplicate and the malformed call are');
  assert.deepEqual([refused[0].actor_id, refused[0].outcome, refused[0].status, refused[0].target_id, refused[0].meta.round, refused[0].meta.clientMs], ['pa', 'error', 409, matchId, 5, 1]);
  assert.deepEqual([refused[1].status, 'round' in refused[1].meta, refused[1].meta.clientMs], [400, false, 600000], 'a round that is not an integer is dropped, an absurd time is clamped');
  assert.ok(!('choice' in refused[0].meta) && !('answer' in refused[0].meta), 'which option was picked is not stored');
  assert.ok(!('arena.round_start' in ACTIONS) && 'arena.answer' in ACTIONS && 'attempt.submit' in ACTIONS);
  const stored = await db!`select user_id, jsonb_array_length(answers)::int n from arena_match_players where match_id = ${matchId!} order by user_id`;
  assert.deepEqual(stored.map((r) => [r.user_id, r.n]), [['pa', 5], ['pb', 5]], 'the answers are in the match table');
  const claimed = await db!`select answers->0 a from arena_match_players where match_id = ${matchId!} and user_id = 'pa'`;
  assert.equal(claimed[0].a.clientMs, 3000, 'what the client claimed is kept beside the time the server measured');
  assert.ok(typeof claimed[0].a.timeMs === 'number' && typeof claimed[0].a.at === 'number' && 'correct' in claimed[0].a && 'points' in claimed[0].a);
  // The match is over for both players
  const fin = by('arena.match_finish');
  assert.equal(fin.length, 2);
  assert.deepEqual(fin.map((r) => r.meta.result).sort().filter((x) => ['win', 'loss', 'draw'].includes(x as string)).length, 2);
  assert.ok(fin.every((r) => r.meta.rounds === 5 && r.meta.forfeit === false && r.meta.kind === 'ranked'));
  const rating = by('arena.rating_change');
  assert.equal(rating.length, 2);
  assert.ok(rating.every((r) => r.meta.before && r.meta.after && typeof r.meta.mmrAfter === 'number'));
  assert.equal(by('arena.forfeit').length, 0);
});

test('integration: a player who never answers forfeits: timeouts, forfeit and a loss are recorded for them, as the system', async (t) => {
  if (!db || !haveArena) return t.skip('needs the local Postgres with Arena content');
  await clear();
  const A = appFor('pa', (a) => a.route('/api', arenaRoute));
  const B = appFor('pb', (a) => a.route('/api', arenaRoute));
  await db`delete from arena_queue`;
  await post(A, '/api/arena/queue', { courseId, kind: 'ranked' });
  const matchId = ((await (await post(B, '/api/arena/queue', { courseId, kind: 'ranked' })).json()) as { matchId: string }).matchId;
  await post(A, `/api/arena/matches/${matchId}/next`, undefined);
  for (let round = 1; round <= 5; round++) { await post(A, `/api/arena/matches/${matchId}/answer`, { round, choice: 0, timeMs: 2000 }); if (round < 5) await post(A, `/api/arena/matches/${matchId}/next`, undefined); }
  // B walks away; an hour later A's screen polls the match, which settles B's rounds and finishes it.
  await db`update arena_matches set created_at = now() - interval '1 hour' where id = ${matchId}`;
  assert.equal((await A.request(`/api/arena/matches/${matchId}`, { headers })).status, 200);
  const all = await rows();
  const mine = (action: string, actor: string) => all.filter((r) => r.action === action && r.actor_id === actor);
  assert.deepEqual(mine('arena.round_timeout', 'pb').map((r) => r.meta.round).sort(), [1, 2, 3, 4, 5]);
  const timeout = mine('arena.round_timeout', 'pb')[0];
  assert.deepEqual([timeout.ip, timeout.user_agent, timeout.session_ref, timeout.meta.by], [null, null, null, 'system'], "A's request settled B's rounds: A's ip and device are not put on B's row");
  assert.equal(mine('arena.forfeit', 'pb').length, 1);
  assert.equal(mine('arena.forfeit', 'pa').length, 0);
  const fb = mine('arena.match_finish', 'pb')[0], fa = mine('arena.match_finish', 'pa')[0];
  assert.deepEqual([fb.meta.result, fb.meta.forfeit, fa.meta.result, fa.meta.forfeit], ['loss', true, 'win', false]);
});

test('integration: the Arena event stream is recorded when the client leaves', async (t) => {
  if (!db || !haveArena) return t.skip('needs the local Postgres with Arena content');
  await clear();
  const A = appFor('pa', (a) => a.route('/api', arenaRoute));
  await db`delete from arena_queue`;
  await db`delete from arena_matches`;
  const B = appFor('pb', (a) => a.route('/api', arenaRoute));
  await post(A, '/api/arena/queue', { courseId, kind: 'ranked' });
  const matchId = ((await (await post(B, '/api/arena/queue', { courseId, kind: 'ranked' })).json()) as { matchId: string }).matchId;
  await clear();
  const res = await A.request(`/api/arena/matches/${matchId}/events`, { headers });
  assert.equal(res.status, 200);
  const reader = res.body!.getReader();
  const chunk = await reader.read();
  assert.ok(new TextDecoder().decode(chunk.value).includes('event: state'));
  await reader.cancel();
  await sleep(700);
  const all = (await rows()).filter((r) => r.action === 'arena.stream');
  assert.equal(all.length, 1);
  assert.deepEqual([all[0].actor_id, all[0].target_id, all[0].meta.end], ['pa', matchId, 'abort']);
  assert.ok(all[0].meta.chunks >= 1);
});
