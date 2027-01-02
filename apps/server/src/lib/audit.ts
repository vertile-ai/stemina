// Audit log for Play: declare what is auditable by wrapping a route handler (or any service function) in `audited`.
// The core (shared with Classes) is apps/classes-server/audit-core.mjs; rows go to audit_events in this database.
//
//   invitesRoute.post('/create', audited({
//     action: 'play.invite_create',
//     readResult: true,
//     target: ({ result }) => ({ type: 'invite', id: result?.id }),
//     record: { hasEmail: ({ body }) => Boolean(body?.email), emailSent: 'result.emailSent' },   // the allow-list
//   }, async (c) => { ... }));
//
// It records who (id, role), what, which target, ok/denied/error with the HTTP status, IP, user agent, session and
// request id. It never changes the response and a failed audit write never fails the request.
import type { Context, Handler, MiddlewareHandler } from 'hono';
import { matchedRoutes } from 'hono/route';
import { startRequest } from '../../../classes-server/observability.mjs';
import { annotate, createAuditor, hashRef, requestInfo, runWithRequest, setActor, currentRequest, type Adapter, type AuditEvent, type AuditSpec, type StreamEnd } from '../../../classes-server/audit-core.mjs';
import { aiOff, type AppEnv } from '../context';
import { MINA_ERRORS } from '@app/shared';
import { db } from '../db';
import { auditEvents } from '../schema';

export { ACTIONS, annotate, cleanMeta, flushAudit, hashRef, maskEmail, setActor } from '../../../classes-server/audit-core.mjs';

/** Insert one row. `ts` is the database's clock. */
export const writeEvent = async (e: AuditEvent) => {
  await db.insert(auditEvents).values({ ...e, meta: e.meta ?? {} });
};

/**
 * Watch a streamed response (SSE) without holding it back: every chunk is passed on as it arrives and counted. The
 * returned promise settles when the stream ends: `complete` (the handler closed it), `abort` (the client went away,
 * a cancel on the body) or `error`. Only sizes and timings are kept, never what was sent.
 */
export function tapStream(res: Response): { res: Response; end: Promise<StreamEnd> } {
  const started = Date.now();
  let resolve!: (e: StreamEnd) => void;
  const end = new Promise<StreamEnd>((r) => (resolve = r));
  let chunks = 0;
  let bytes = 0;
  let first: number | null = null;
  let done = false;
  const finish = (reason: StreamEnd['reason']) => {
    if (done) return;
    done = true;
    resolve({ reason, durationMs: Date.now() - started, firstChunkMs: first, chunks, bytes });
  };
  const reader = res.body!.getReader();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done: eof, value } = await reader.read();
        if (eof) {
          controller.close();
          finish('complete');
          return;
        }
        chunks += 1;
        bytes += value.byteLength;
        first ??= Date.now() - started;
        controller.enqueue(value);
      } catch (e) {
        finish('error');
        controller.error(e);
      }
    },
    cancel(reason) {
      finish('abort');
      return reader.cancel(reason);
    },
  });
  return { res: new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers }), end };
}

/** Hono handlers: the context is the first argument, the response (or the error's HTTP status) is the outcome. */
export const honoAdapter: Adapter = {
  input: ([c]) => {
    const ctx = c as Context<AppEnv>;
    const member = ctx.get('member');
    const request = currentRequest() ?? requestInfo(ctx.req.raw.headers);
    if (member && !request.actor) request.actor = { id: member.user.id, role: member.role.key };
    return {
      request,
      params: ctx.req.param(),
      query: ctx.req.query(),
      route: ctx.req.routePath,
      // Hono caches the parsed body, so this is the same object the handler read.
      readBody: () => ctx.req.json().catch(() => undefined),
    };
  },
  output: async (args, result, error, spec) => {
    const ctx = args[0] as Context<AppEnv>;
    // As route middleware (`audited(spec)` before the handler) the handler has run by now: its response is c.res and
    // an error it threw is c.error, already turned into a response by onError. As a wrapper, the handler's own
    // return value or throw is the outcome.
    const thrown = error ?? ctx.error;
    if (error) return { status: (error as { status?: number }).status ?? 500, result: undefined, error };
    const res = (result as Response | undefined) ?? ctx.res;
    // Route middleware form only: the streamed body can be swapped for a watched copy on c.res.
    if (!result && !thrown && res?.body && res.headers.get('content-type')?.includes('text/event-stream')) {
      const tapped = tapStream(res);
      ctx.res = tapped.res;
      return { status: res.status, result: undefined, streamEnd: tapped.end };
    }
    const wantsResult = spec.readResult ?? Object.values(spec.record ?? {}).some((v) => typeof v === 'string' && v.startsWith('result'));
    const json = wantsResult && res?.headers.get('content-type')?.includes('json') ? await res.clone().json().catch(() => undefined) : undefined;
    return { status: thrown ? ((thrown as { status?: number }).status ?? res?.status ?? 500) : res?.status, result: json, error: thrown };
  },
};

/** The Play auditor over any writer: the real table in production, an array in tests. */
export function buildAudit(write: (e: AuditEvent) => Promise<unknown>) {
  const route = createAuditor({ app: 'play', write, adapter: honoAdapter });
  const fns = createAuditor({ app: 'play', write });
  /**
   * Declare a route auditable. Two forms, same spec:
   *   route.post('/create', audited(spec), async (c) => { ... })     route middleware: the handler keeps its types
   *   route.post('/create', audited(spec, async (c) => { ... }))     wraps the handler itself
   */
  function audited(spec: AuditSpec): MiddlewareHandler<AppEnv>;
  function audited<H extends Handler<AppEnv, any>>(spec: AuditSpec, handler: H): H;
  function audited(spec: AuditSpec, handler?: Handler<AppEnv, any>) {
    if (handler) return route.audited(spec, handler);
    return route.audited(spec, async (_c: Context<AppEnv>, next: () => Promise<void>) => { await next(); });
  }
  return {
    audited,
    /** Wrap a service function; the actor, IP and request id come from the request it runs in. */
    auditedFn: fns.audited,
    /** Record an event that is not a wrapped call (for example from a better-auth hook). */
    record: fns.record,
  };
}

const play = buildAudit(writeEvent);
export const audited = play.audited;
export const auditedFn = play.auditedFn;
export const recordAudit = play.record;

/** Record an event for a named user, from code that may run in someone else's request (a poll can settle a match for
 * both players). The request's IP, device and session are kept only when the request is that user's own. */
export function recordFor(userId: string, event: Parameters<typeof recordAudit>[0]) {
  const info = currentRequest();
  const mine = !info?.actor || info.actor.id === userId;
  return recordAudit({
    actorId: userId,
    actorRole: mine ? (info?.actor?.role ?? null) : null,
    ...(mine ? {} : { ip: null, userAgent: null, sessionRef: null, route: null }),
    ...event,
    meta: { ...(mine ? {} : { by: 'system' }), ...event.meta },
  });
}

/** Start a request context for every /api call, so wrapped service functions and hooks can find IP, UA and request id. */
export const auditRequest = (): MiddlewareHandler<AppEnv> => async (c, next) => {
  const op = startRequest('play', c.req.method, c.req.header('traceparent'));
  const info = requestInfo(c.req.raw.headers, { requestId: op.requestId });
  await runWithRequest(info, next);
  c.header('X-Request-Id', op.requestId);
  const route = matchedRoutes(c).find(r => r.method === c.req.method && r.path.startsWith('/api/'))?.path;
  // Only a deliberate AI-off probe can expect this failure. The server also verifies the test identity.
  const expectedError = c.req.method === 'POST' && (route === '/api/mina' || route === '/api/mina/aside')
    && aiOff(c) && c.req.header('x-e2e-expected-status') === '503'
    && c.res.status === 503 && c.error?.message === MINA_ERRORS.unavailable;
  op.finish(route ?? '/api/*', c.res.status, c.error, { ...info.extra, expectedError });
};

/** The current request's IP, user agent and request id, or undefined outside a request. */
export const currentRequestInfo = () => currentRequest();

/** The session reference for a bearer token (the mobile app): a hash prefix, never the token. */
export const bearerRef = (token: string) => 'b:' + hashRef(token);
