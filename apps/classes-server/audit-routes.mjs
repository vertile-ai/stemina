// Classes: what is auditable, in one table. Each entry is "this request -> this action, this target, these facts".
// `auditRoutes(handler)` wraps the Classes request handler: a request that matches an entry runs through
// `audited(spec, handler)` (audit-core.mjs), anything else goes straight to the handler. The handler itself only
// tells the audit who the person is (`setActor`) and, where it has just loaded a record, whose it is (`annotate`).
import { ACTIONS, createAuditor, hashRef, outcomeOf, requestInfo, runWithRequest, currentRequest } from "./audit-core.mjs";
import { startRequest } from "./observability.mjs";

export { annotate, parkBody, setActor, flushAudit, cleanMeta, maskEmail } from "./audit-core.mjs";

/** Insert one row into audit_events (apps/server/src/schema/audit.ts). */
export const writer = (sql) => async (e) => {
  await sql`insert into audit_events (app, action, actor_id, actor_role, subject_id, target_type, target_id, outcome, status,
      session_ref, ip, user_agent, request_id, route, meta)
    values (${e.app}, ${e.action}, ${e.actorId ?? null}, ${e.actorRole ?? null}, ${e.subjectId ?? null}, ${e.targetType ?? null},
      ${e.targetId ?? null}, ${e.outcome}, ${e.status ?? null}, ${e.sessionRef ?? null}, ${e.ip ?? null}, ${e.userAgent ?? null},
      ${e.requestId ?? null}, ${e.route ?? null}, ${sql.json(e.meta ?? {})})`;
};

/** Node http handlers: (req, res). The outcome is the status the handler wrote. The body was parsed by the handler and
 *  parked on the request (`body()` in server.mjs), and the route's params and query were set when the route matched. */
export const httpAdapter = {
  input: () => {
    const info = currentRequest() || {};
    return { request: info, params: info.params, query: info.query, route: info.route, readBody: () => info.body };
  },
  output: (args, result, error) => ({ status: error ? (error.status ?? 500) : args[1]?.statusCode, result }),
};

const x = (ctx) => ctx.request.extra || {};
const emailDomain = (ctx) => String(ctx.body?.email ?? ctx.body?.invitedEmail ?? "").split("@")[1];
const student = (ctx) => ctx.params?.id ?? ctx.body?.student ?? x(ctx).subject;
const record = (ctx) => ({ type: "record", id: ctx.params?.id, subject: x(ctx).subject });

const loginAction = (ctx) => (x(ctx).loginFailed || (ctx.status ?? 200) >= 400 ? "auth.login_failed" : ctx.actor ? "auth.login" : null);
const login = {
  action: loginAction,
  outcome: (ctx) => (x(ctx).loginFailed ? "denied" : undefined),
  target: (ctx) => ({ type: "session", id: ctx.request.sessionRef }),
  record: { role: (ctx) => x(ctx).role, invited: (ctx) => x(ctx).invited === true, method: (ctx) => (ctx.route?.includes("callback") ? "vertile" : "private-link") },
};

// Homework and lesson operations on /api/classes/:id/:op. Saving one answer and checking one answer are not audited
// (they are autosave noise, the hand-in is); the contents of answers are never recorded anywhere.
const OPS = {
  submit: "homework.submit", review: "homework.review", "review-draft": "homework.review_draft", publish: "record.publish",
  withdraw: "record.withdraw", schedule: "record.schedule", unschedule: "record.unschedule", assignment: "homework.assign", sections: "record.sections",
};
const upload = (ctx) => ["materials", "paper", "answer", "section-answer"].includes(ctx.params?.op) && ctx.query?.name !== undefined;

const OP_SPEC = {
  action: (ctx) => (upload(ctx) ? (ctx.body?.receipt ? "file.upload" : null) : OPS[ctx.params.op] ?? null),
  target: (ctx) => (upload(ctx) ? { type: "file", id: x(ctx).fileId, subject: x(ctx).subject } : record(ctx)),
  record: {
    record: (ctx) => ctx.params.id,
    scheduled: (ctx) => (ctx.params.op === "schedule" ? ctx.body?.student || x(ctx).subject : undefined),
    files: (ctx) => (upload(ctx) ? 1 : undefined),
    // A count from the handler's own annotate(); never what the answers or feedback say.
    questions: (ctx) => x(ctx).questions,
  },
};

export const ROUTES = [
  // Sign-in, sign-out. (The Vertile callback marks a failed sign-in with annotate({ loginFailed: true }).)
  { method: "GET", path: "/api/vertile/callback", spec: login },
  { method: "POST", path: "/api/login", spec: login },
  { method: "POST", path: "/api/logout", spec: { action: "auth.logout", target: (ctx) => ({ type: "session", id: ctx.request.sessionRef }) } },
  // Invitations and access
  { method: "POST", path: "/api/students/:id/invitations", spec: { action: "invitation.send", target: (c) => ({ type: "account", id: c.params.id, subject: c.params.id }),
    record: { role: ({ body }) => body?.role, emailDomain } } },
  { method: "POST", path: "/api/students/:id/invitations/revoke", spec: { action: "invitation.revoke", target: (c) => ({ type: "account", id: c.params.id, subject: c.params.id }),
    record: { role: ({ body }) => body?.role } } },
  { method: "POST", path: "/api/teachers/invitations", spec: { action: "teacher.invite", record: { emailDomain } } },
  { method: "POST", path: "/api/teachers/:id/students", spec: { action: "teacher.students_set", target: (c) => ({ type: "account", id: c.params.id }),
    record: { count: ({ body }) => body?.students?.length } } },
  { method: "POST", path: "/api/teachers/:id/disable", spec: { action: "teacher.disable", target: (c) => ({ type: "account", id: c.params.id }) } },
  { method: "POST", path: "/api/students", spec: { action: "student.create", target: (ctx) => ({ type: "account", id: x(ctx).created }) } },
  { method: "POST", path: "/api/students/identity", spec: { action: "student.identity_set", target: (c) => ({ type: "account", id: c.body?.student, subject: c.body?.student }) } },
  { method: "POST", path: "/api/students/:id/contact", spec: { action: "student.contact_set", target: (c) => ({ type: "account", id: c.params.id, subject: c.params.id }), record: { hasEmail: ({ body }) => Boolean(body?.email) } } },
  { method: "POST", path: "/api/students/:id/parents", spec: { action: "student.parent_add", target: (c) => ({ type: "account", id: c.params.id, subject: c.params.id }), record: { linked: ({ body }) => body?.link !== undefined } } },
  { method: "POST", path: "/api/family/request", spec: { action: "family.link_request" } },
  { method: "POST", path: "/api/family/verify", spec: { action: "family.link_confirm", record: { step: () => "details" } } },
  { method: "POST", path: "/api/family/approve", spec: { action: "family.link_confirm", record: { step: () => "email" } } },
  // Lessons and homework
  { method: "POST", path: "/api/classes", spec: { action: "record.create", target: (ctx) => ({ type: "record", id: x(ctx).created, subject: ctx.body?.student || undefined }),
    record: { prepared: ({ body }) => body?.prepared === true, subject: ({ body }) => body?.subject, questions: ({ body }) => body?.questions?.length } } },
  { method: "POST", path: "/api/classes/:id/:op", spec: OP_SPEC },
  { method: "POST", path: "/api/classes/:id/:op/:arg", spec: OP_SPEC },
  { method: "GET", path: "/api/classes/:id/:op/:arg", spec: {
    action: (ctx) => (ctx.params.op === "files" ? "file.download" : null),
    target: (ctx) => ({ type: "file", id: ctx.params.arg, subject: x(ctx).subject }),
    record: { record: (ctx) => ctx.params.id } } },
  { method: "GET", path: "/api/library/:student/files/:file", spec: { action: "file.download", target: (c) => ({ type: "library_file", id: c.params.file, subject: c.params.student }) } },
  // A tutor or parent reading a student's records (the lists in /api/home). Students reading their own are not audited.
  // One row per person per ten minutes: it is "who looked at this child's records", not a page-view log.
  { method: "GET", path: "/api/home", spec: { action: "records.view", when: (ctx) => ctx.actor && ["teacher", "parent"].includes(ctx.actor.role), throttleMs: 10 * 60 * 1000,
    target: (ctx) => ({ type: "home", id: ctx.actor?.id }), record: { students: (ctx) => x(ctx).students } } },
];

const compile = ({ method, path, spec }) => {
  const names = [];
  const regex = new RegExp("^" + path.replace(/:([a-z]+)/g, (_, n) => (names.push(n), "([^/]+)")) + "$");
  return { method, path, names, regex, spec };
};

/** Wrap the Classes handler. `sql` is the Classes postgres.js client. Returns { handler, record }. */
export function auditRoutes(sql, handler) {
  const { audited, record: recordEvent } = createAuditor({ app: "classes", write: writer(sql), adapter: httpAdapter });
  const routes = ROUTES.map(compile).map((r) => ({ ...r, run: audited(r.spec, handler) }));
  return {
    record: recordEvent,
    handler: async (req, res) => {
      const url = new URL(req.url, "http://localhost");
      if (!url.pathname.startsWith("/api/")) return handler(req, res);
      const route = routes.find((r) => r.method === req.method && r.regex.test(url.pathname));
      const params = {};
      route?.regex.exec(url.pathname).slice(1).forEach((value, i) => { params[route.names[i]] = decodeURIComponent(value); });
      const op = startRequest("classes", req.method, req.headers.traceparent);
      res.setHeader("X-Request-Id", op.requestId);
      const info = requestInfo(req.headers, { requestId: op.requestId, params, route: route?.path, query: Object.fromEntries(url.searchParams) });
      const result = await runWithRequest(info, () => (route ? route.run(req, res) : handler(req, res)));
      const fixed = /^\/api\/(?:health|events|events\/purge|reminders|class-reminders|slots|library|question-bank|question-bank\/import|profile|home|calendar|join|product-tour|topic-order|time-zone|play-link|vertile\/start|students\/directory|worksheet\/(?:verify|watermark))$/;
      op.finish(route?.path ?? (fixed.test(url.pathname) ? url.pathname : "/api/*"), res.statusCode, info.extra?.requestError, info.extra, info.actor?.role);
      return result;
    },
  };
}

export { ACTIONS, hashRef, outcomeOf };
