// The audit wrapper (audit-core.mjs): what it records, and that it can never break the function it wraps.
import assert from "node:assert/strict";
import test from "node:test";
import { ACTIONS, cleanMeta, createAuditor, flushAudit, maskEmail, requestInfo, runWithRequest, setActor } from "./audit-core.mjs";

const setup = (write) => {
  const events = [];
  const auditor = createAuditor({ app: "classes", write: write ?? (async (e) => { events.push(e); }) });
  return { events, ...auditor };
};
const request = () => requestInfo({ "x-forwarded-for": "203.0.113.7, 10.0.0.1", "user-agent": "TestBrowser/1.0", "x-vercel-id": "syd1::abc" });

test("a successful call is recorded with who, what, target, ip, user agent and request id, and returns its own result", async () => {
  const { audited, events } = setup();
  const submit = audited({
    action: "homework.submit",
    target: ({ args }) => ({ type: "record", id: args[0], subject: "kim" }),
    record: { questions: "result.questions", extra: ({ args }) => args[1].extra },
  }, async (id, extra) => ({ ok: true, questions: 2, status: 200, extra }));
  const result = await runWithRequest(request(), async () => { setActor({ id: "kim", role: "student" }, "sess123"); return submit("rec-1", { extra: "hi" }); });
  assert.deepEqual(result, { ok: true, questions: 2, status: 200, extra: { extra: "hi" } });
  await flushAudit();
  assert.equal(events.length, 1);
  const [e] = events;
  assert.deepEqual([e.app, e.action, e.actorId, e.actorRole, e.targetType, e.targetId, e.subjectId, e.outcome, e.status],
    ["classes", "homework.submit", "kim", "student", "record", "rec-1", "kim", "ok", 200]);
  assert.deepEqual([e.ip, e.userAgent, e.requestId, e.sessionRef], ["203.0.113.7", "TestBrowser/1.0", "syd1::abc", "sess123"]);
  assert.deepEqual(e.meta, { questions: 2, extra: "hi" });
});

test("a failing call is recorded as an error (or denied for 401/403) and the original error is rethrown unchanged", async () => {
  const { audited, events } = setup();
  const boom = new Error("database down");
  const failing = audited({ action: "homework.review" }, async () => { throw boom; });
  await assert.rejects(runWithRequest(request(), () => failing()), (e) => e === boom);
  const forbidden = audited({ action: "homework.review", target: () => ({ type: "record", id: "r2" }) }, async () => { throw Object.assign(new Error("Read only."), { status: 403, code: "READ_ONLY" }); });
  await assert.rejects(runWithRequest(request(), () => forbidden()), /Read only/);
  await flushAudit();
  assert.deepEqual(events.map((e) => [e.outcome, e.status]), [["error", 500], ["denied", 403]]);
  assert.equal(events[1].meta.errorCode, "READ_ONLY");
  assert.equal(events[1].targetId, "r2");
});

test("a failing, throwing or hanging audit write never breaks the wrapped call", async () => {
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args.join(" "));
  try {
    for (const write of [async () => { throw Object.assign(new Error("relation does not exist"), { code: "42P01" }); }, () => { throw new Error("sync boom"); }]) {
      const { audited } = setup(write);
      const fn = audited({ action: "auth.logout" }, async () => "fine");
      assert.equal(await runWithRequest(request(), () => fn()), "fine");
      await flushAudit();
    }
    // The write error is logged by code only, never with its message (which could carry row values).
    assert.ok(logged.some((l) => l.includes("Audit write failed") && l.includes("42P01")));
    assert.ok(!logged.some((l) => l.includes("relation does not exist")));
    // Spec extractors that throw are skipped too.
    const { audited, events } = setup();
    const fn = audited({ action: "auth.logout", target: () => { throw new Error("bad extractor"); }, record: { a: () => { throw new Error("x"); }, b: () => 1 } }, async () => "still fine");
    assert.equal(await runWithRequest(request(), () => fn()), "still fine");
    await flushAudit();
    assert.ok(events.length === 0 || events[0].meta.b === 1);
  } finally {
    console.error = original;
  }
});

test("an audit write that hangs is abandoned after the timeout and does not delay or break the call", async () => {
  process.env.AUDIT_WRITE_TIMEOUT_MS = "40";
  const original = console.error;
  const logged = [];
  console.error = (...args) => logged.push(args.join(" "));
  try {
    const { audited } = setup(() => new Promise(() => {}));
    const started = Date.now();
    assert.equal(await runWithRequest(request(), () => audited({ action: "auth.logout" }, async () => "done")()), "done");
    assert.ok(Date.now() - started < 30, "the call does not wait for the write");
    await flushAudit();
    assert.ok(logged.some((l) => l.includes("AUDIT_TIMEOUT")));
  } finally {
    console.error = original;
    delete process.env.AUDIT_WRITE_TIMEOUT_MS;
  }
});

test("only allow-listed fields are recorded, and secrets are scrubbed even when allow-listed by mistake", async () => {
  const { audited, events } = setup();
  const fn = audited({
    action: "invitation.send",
    record: {
      emailDomain: ({ args }) => args[0].email.split("@")[1],
      email: ({ args }) => args[0].email,
      password: ({ args }) => args[0].password,
      answer: () => "2x + 3",
      invitationToken: () => "a".repeat(64),
      notes: () => "private note",
      reason: () => "sent to jason@example.com by mistake",
      key: () => "abc",
      ticket: () => "x".repeat(60),
      count: () => 3,
    },
  }, async () => ({}));
  await runWithRequest(request(), () => fn({ email: "jason@example.com", password: "hunter2-hunter2" }));
  await flushAudit();
  const meta = events[0].meta;
  assert.deepEqual(Object.keys(meta).sort(), ["count", "emailDomain", "reason", "ticket"]);
  assert.equal(meta.emailDomain, "example.com");
  assert.equal(meta.reason, "sent to j***@example.com by mistake");
  assert.equal(meta.ticket, "[redacted]");
  const text = JSON.stringify(events);
  for (const secret of ["hunter2", "jason@example.com", "2x + 3", "private note"]) assert.ok(!text.includes(secret), secret);
});

test("cleanMeta masks emails, caps size, drops forbidden keys and keeps ids and counts", () => {
  assert.equal(maskEmail("jules@example.com"), "j***@example.com");
  assert.equal(maskEmail("nonsense"), "[redacted]");
  const meta = cleanMeta({ id: "7c9e6679-7425-40de-944b-e07fc1f90ae7", n: 4, ok: true, long: "word ".repeat(100), nested: { deep: { deeper: 1 }, pass: "no", fine: 2 }, list: [1, "b@c.de", { token: "t" }] });
  assert.equal(meta.id, "7c9e6679-7425-40de-944b-e07fc1f90ae7");
  assert.equal(meta.long.length, 200);
  assert.deepEqual(meta.nested, { deep: { deeper: 1 }, fine: 2 }); // pass is dropped
  assert.deepEqual(meta.list, [1, "b***@c.de", {}]);
  assert.deepEqual(cleanMeta({ big: Array.from({ length: 20 }, () => "word ".repeat(40)) }), { truncated: true });
});

test("an unknown action is refused when the wrapper is declared, not at request time", () => {
  const { audited } = setup();
  assert.throws(() => audited({ action: "made.up" }, async () => {}), /Unknown audit action/);
  assert.ok("auth.login" in ACTIONS && "homework.submit" in ACTIONS);
});

test("`on: error` records only failures, an action function can skip a call, and views are throttled", async () => {
  const { audited, events } = setup();
  const login = audited({ action: "auth.login_failed", on: "error" }, async (ok) => { if (!ok) throw Object.assign(new Error("no"), { status: 401 }); return "in"; });
  await runWithRequest(request(), () => login(true));
  await assert.rejects(runWithRequest(request(), () => login(false)));
  const picky = audited({ action: (ctx) => (ctx.args[0] === "submit" ? "homework.submit" : null) }, async () => "x");
  await runWithRequest(request(), () => picky("answer"));
  await runWithRequest(request(), () => picky("submit"));
  const view = audited({ action: "records.view", throttleMs: 60_000, target: () => ({ type: "home", id: "p1" }) }, async () => "x");
  await runWithRequest(request(), async () => { setActor({ id: "p1", role: "parent" }); await view(); await view(); await view(); });
  await flushAudit();
  assert.deepEqual(events.map((e) => [e.action, e.outcome]), [["auth.login_failed", "denied"], ["homework.submit", "ok"], ["records.view", "ok"]]);
});

test("without a request (a script or a test) the call still works and is recorded with no actor", async () => {
  const { audited, events } = setup();
  assert.equal(await audited({ action: "auth.logout" }, async () => 7)(), 7);
  await flushAudit();
  assert.equal(events[0].actorId, null);
});

test("a streamed result is recorded when the stream ends, not when the function returns, and a stream that never ends writes nothing", async () => {
  const events = [];
  let end;
  const adapter = { input: () => ({}), output: () => ({ status: 200, result: undefined, streamEnd: new Promise((r) => (end = r)) }) };
  const { audited } = createAuditor({ app: "play", write: async (e) => { events.push(e); }, adapter });
  const open = audited({ action: "arena.stream", record: { reason: ({ stream }) => stream?.reason, ms: ({ stream }) => stream?.durationMs } }, async () => "response");
  assert.equal(await runWithRequest(request(), () => open()), "response", "the caller gets the response at once");
  await flushAudit();
  assert.equal(events.length, 0, "nothing yet: the stream is still open");
  end({ reason: "abort", durationMs: 1234, firstChunkMs: 5, chunks: 3, bytes: 99 });
  await new Promise((r) => setTimeout(r, 10));
  await flushAudit();
  assert.deepEqual([events.length, events[0].meta, events[0].outcome], [1, { reason: "abort", ms: 1234 }, "ok"]);
  // The stream itself failed: that is an error outcome.
  const failed = createAuditor({ app: "play", write: async (e) => { events.push(e); }, adapter: { input: () => ({}), output: () => ({ status: 200, streamEnd: Promise.reject(new Error("socket")) }) } });
  await failed.audited({ action: "arena.stream" }, async () => 1)();
  await new Promise((r) => setTimeout(r, 10));
  await flushAudit();
  assert.deepEqual([events.length, events[1].outcome, events[1].status], [2, "error", 200]);
});

test("the new Ask Mina and Arena actions are registered and token counts are numbers that survive scrubbing", () => {
  for (const a of ["mina.turn", "mina.conversation_start", "mina.aside", "arena.queue_join", "arena.match_start", "arena.match_finish", "arena.forfeit", "arena.rating_change", "arena.stream", "arena.season_roll"]) assert.ok(a in ACTIONS, a);
  assert.deepEqual(cleanMeta({ inputTokens: 5, outputTokens: 7, totalTokens: 12, authToken: "abc", attempted: true }), { inputTokens: 5, outputTokens: 7, totalTokens: 12, attempted: true });
});
