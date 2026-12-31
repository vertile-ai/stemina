// The audit log core, shared by Play (apps/server/src/lib/audit.ts) and Classes (audit-routes.mjs).
//
// You declare what is auditable by wrapping a function (a route handler or a service function):
//
//   const create = audited({
//     action: "invite.create",                                  // must be in ACTIONS below
//     target: ({ result }) => ({ type: "invite", id: result.id }),
//     record: { hasEmail: ({ body }) => Boolean(body.email), emailSent: "result.emailSent" },  // the allow-list
//   }, handler);
//
// The wrapper never changes what `handler` returns or throws, and a failure to write the audit row never reaches
// the caller: it is logged (error code only) and dropped. Rows go straight into the audit_events table
// (apps/server/src/schema/audit.ts), which is append-only.
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";
import net from "node:net";

/** Every auditable action. A wrapper naming an action that is not here fails when the server starts. */
export const ACTIONS = {
  // Sign-in and sessions
  "auth.login": "A session was created (signed in)",
  "auth.login_failed": "A sign-in attempt failed",
  "auth.token_login": "A phone app sign-in returned tokens",
  "auth.logout": "Signed out",
  "account.delete": "A learner deleted their own account (closed; erased 30 days later)",
  "account.erase": "An account was erased, at least 30 days after its owner deleted it",
  // Invitations and access
  "invitation.send": "An invitation email was prepared and sent",
  "invitation.revoke": "A pending invitation was revoked",
  "invitation.claim": "An invitation was claimed by signing in",
  "family.link_request": "A parent asked to link to a student",
  "family.link_confirm": "A parent link was confirmed",
  "teacher.invite": "A teacher was invited",
  "teacher.students_set": "A teacher's student list was changed",
  "teacher.disable": "A teacher's access was ended",
  "student.create": "A student profile was created",
  "student.parent_add": "A parent was added or linked to a student",
  "student.contact_set": "A student's contact email was set",
  "student.identity_set": "A student's name or birth date was set",
  "play.invite_create": "A Play invite was created",
  "play.invite_accept": "A Play invite was accepted",
  // Lessons and homework
  "record.create": "A lesson or homework record was created",
  "record.sections": "A tutor saved the lesson sections",
  "record.publish": "A record was published to the family",
  "record.withdraw": "A record was withdrawn to draft",
  "record.schedule": "A prepared lesson was scheduled",
  "record.unschedule": "A prepared lesson was unscheduled",
  "homework.assign": "Homework was assigned",
  "homework.submit": "A student handed in homework",
  "homework.review": "A tutor released marks and feedback",
  "homework.review_draft": "A tutor saved a marking draft",
  "file.upload": "A file was attached",
  "file.download": "A file was opened or downloaded",
  "records.view": "A tutor or parent opened a student's records",
  // Play learning and staff work
  "attempt.submit": "A practice answer was refused (successful answers are rows in attempts, not audited)",
  "practice.finish": "A practice set was finished",
  "assessment.create": "A tutor assigned an assessment",
  "assessment.submit": "A learner handed in an assessment",
  "assessment.release": "A tutor released an assessment's marks",
  "tutoring.status": "A tutoring request was updated",
  // Ask Mina (the tutor chat): metadata only, never the question or the reply
  "mina.turn": "A message was sent to Ask Mina and answered (or failed)",
  "mina.conversation_start": "A new Ask Mina conversation was started",
  "mina.question_answer": "A multiple-choice question inside an Ask Mina reply was answered",
  "mina.aside": "A question was asked to Mina from a lesson, a practice question or the dashboard",
  // Arena (ranked, friendly and school matches)
  "arena.queue_join": "Joined the matchmaking queue (or started a school fixture)",
  "arena.queue_leave": "Left the matchmaking queue",
  "arena.queue_ghost": "Skipped the wait and played a ghost opponent",
  "arena.match_found": "A match was created for a player",
  "arena.match_start": "A player started round 1 of a match",
  "arena.answer": "A round answer was refused (accepted answers are kept in arena_match_players.answers, not audited)",
  "arena.round_timeout": "A round ended without an answer",
  "arena.match_finish": "A match finished for a player",
  "arena.forfeit": "A player answered no round of a finished match",
  "arena.rating_change": "A ranked result changed a player's rating",
  "arena.stream": "A live match event stream was open",
  "arena.season_roll": "A season ended and the next began (automatic)",
  "arena.season_end": "An operator ended the season now",
  "arena.school_join": "A learner joined a school with its code",
  "friend.add": "A friend request was sent",
  "friend.accept": "A friend request was accepted",
  "friend.remove": "A friend was removed or a request declined",
  // The viewer itself
  "audit.view": "Someone read the audit log",
};

const REDACTED = "[redacted]";
// Keys that must never be stored, whatever a spec asks for. A second line of defence behind the per-spec allow-list.
const FORBIDDEN_KEY = /pass(word|wd)?|token|secret|cookie|authorization|^key$|apikey|hash|otp|^code$|answer|response|solution|content|body|notes?$|comment|message|^email$|^phone|dob|birth|private/i;
// Counts of model tokens are numbers, not credentials.
const SAFE_KEY = /^(input|output|prompt|completion|total|cacheRead|cacheWrite)Tokens$/;
const EMAIL = /[^\s@"]+@[^\s@"]+\.[^\s@"]+/g;
const LOOKS_LIKE_SECRET = /^(?:[0-9a-f]{40,}|[A-Za-z0-9_-]{43,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*)$/;
const MAX_STRING = 200;
const MAX_META_BYTES = 2000;

/** `jules@example.com` -> `j***@gmail.com`. Audit rows never carry a full email address. */
export const maskEmail = (value) => {
  const s = String(value ?? "");
  const at = s.lastIndexOf("@");
  return at < 1 ? REDACTED : s[0] + "***" + s.slice(at);
};

function cleanValue(value, depth) {
  if (value === null || typeof value === "boolean" || typeof value === "number") return Number.isFinite(value) || value === null || typeof value === "boolean" ? value : null;
  if (typeof value === "string") {
    if (LOOKS_LIKE_SECRET.test(value)) return REDACTED;
    return value.replace(EMAIL, maskEmail).slice(0, MAX_STRING);
  }
  if (depth >= 2) return undefined;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => cleanValue(v, depth + 1)).filter((v) => v !== undefined);
  if (value && typeof value === "object") return cleanMeta(value, depth + 1);
  return undefined;
}

/** Drop forbidden keys, mask emails, cap lengths and size. Used on everything that reaches `meta`. */
export function cleanMeta(meta, depth = 0) {
  const out = {};
  for (const [key, raw] of Object.entries(meta || {})) {
    if (FORBIDDEN_KEY.test(key) && !SAFE_KEY.test(key)) continue;
    const value = cleanValue(raw, depth);
    if (value !== undefined) out[key] = value;
  }
  if (depth === 0 && JSON.stringify(out).length > MAX_META_BYTES) return { truncated: true };
  return out;
}

export const hashRef = (value) => createHash("sha256").update(String(value)).digest("hex").slice(0, 16);

/** 2xx/3xx ok; 401 and 403 denied; anything else error. */
export const outcomeOf = (status) => (!status || status < 400 ? "ok" : status === 401 || status === 403 ? "denied" : "error");

const header = (headers, name) => {
  const value = typeof headers?.get === "function" ? headers.get(name) : headers?.[name];
  return Array.isArray(value) ? value[0] : value || undefined;
};

/** The client IP from the first usable address of the proxy headers; null when none is a valid IP. */
export function clientIp(headers, names = (process.env.CLIENT_IP_HEADER || "x-forwarded-for").split(",").map((n) => n.trim())) {
  for (const name of [...names, "x-real-ip"]) {
    const first = header(headers, name)?.split(",")[0]?.trim();
    if (first && net.isIP(first)) return first;
  }
  return null;
}

/** What identifies one request: where it came from and, once known, who made it. Filled in as the request goes. */
export function requestInfo(headers, extra = {}) {
  return {
    ip: clientIp(headers),
    userAgent: header(headers, "user-agent")?.slice(0, 200) || null,
    requestId: header(headers, "x-vercel-id") || randomUUID(),
    sessionRef: null,
    actor: null, // { id, role }
    ...extra,
  };
}

const store = new AsyncLocalStorage();
/** Run `fn` with `info` as the current request, so wrapped service functions find the actor, IP and request id. */
export const runWithRequest = (info, fn) => store.run(info, fn);
export const currentRequest = () => store.getStore();
/** Set the signed-in person on the current request (call after the session is verified). */
export function setActor(actor, sessionRef) {
  const info = store.getStore();
  if (!info) return;
  if (actor !== undefined) info.actor = actor;
  if (sessionRef !== undefined) info.sessionRef = sessionRef;
}

/** Add facts learned while handling the request (the student a record belongs to) for the spec's `target`/`record` to read as `request.extra`. */
export function annotate(patch) {
  const info = store.getStore();
  if (info) info.extra = { ...info.extra, ...patch };
}

/** Park the parsed request body on the request, for a spec's `body` (the handler reads the stream once). */
export function parkBody(body) {
  const info = store.getStore();
  if (info) info.body = body;
}

const pending = new Set();
/** Wait for audit writes still in flight (tests, scripts and graceful shutdown). */
export const flushAudit = () => Promise.allSettled([...pending]);

/** Hand a write to the platform so it finishes after the response (Vercel waitUntil); else track it locally. */
export function keepAlive(promise) {
  const vercel = globalThis[Symbol.for("@vercel/request-context")]?.get?.();
  if (vercel?.waitUntil) { vercel.waitUntil(promise); return; }
  pending.add(promise);
  promise.finally(() => pending.delete(promise));
}

const writeTimeout = () => Number(process.env.AUDIT_WRITE_TIMEOUT_MS) || 3000;
/** Store one event. Never throws, never rejects; returns the promise so callers that care can await it. */
export function writeAudit(write, event) {
  const job = (async () => {
    let timer;
    try {
      await Promise.race([
        write(event),
        new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error("timeout"), { code: "AUDIT_TIMEOUT" })), writeTimeout()); }),
      ]);
    } catch (error) {
      // Error code only: the message could carry a row's values.
      console.error("Audit write failed", error?.code || error?.name || "unknown");
    } finally {
      clearTimeout(timer);
    }
  })();
  keepAlive(job);
  return job;
}

const throttled = new Map();
function throttle(key, ms) {
  const now = Date.now();
  if ((throttled.get(key) || 0) > now - ms) return true;
  throttled.set(key, now);
  if (throttled.size > 5000) for (const [k, t] of throttled) if (t < now - ms) throttled.delete(k);
  return false;
}

const readPath = (root, path) => path.split(".").reduce((value, key) => (value == null ? undefined : value[key]), root);

/**
 * Build `audited` for one app.
 *   app      "play" | "classes"
 *   write    async (event) => void, inserts one audit_events row
 *   adapter  how to read a call: { input(args) -> { request, params, query, route, readBody }, output(args, result, error, spec) -> { status, result } }
 */
export function createAuditor({ app, write, adapter = functionAdapter }) {
  function audited(spec, fn) {
    if (typeof spec.action === "string" && !(spec.action in ACTIONS)) throw new Error(`Unknown audit action "${spec.action}"`);
    /** Build and store the row for one finished call (or one ended stream). */
    async function finish(ctx, call, info, failed) {
      const { error } = ctx;
      ctx.body = ctx.body ?? (await call.readBody?.());
      const action = typeof spec.action === "function" ? spec.action(ctx) : spec.action;
      const outcome = spec.outcome?.(ctx) ?? (ctx.stream?.reason === "error" ? "error" : outcomeOf(ctx.status));
      const wanted = spec.on === "error" ? outcome !== "ok" : spec.on === "ok" ? outcome === "ok" : true;
      if (!(action && wanted && (spec.when ? spec.when(ctx) : true))) return;
      if (!(action in ACTIONS)) throw new Error(`Unknown audit action "${action}"`);
      const target = spec.target?.(ctx) || {};
      const meta = {};
      for (const [key, source] of Object.entries(spec.record || {})) {
        try { meta[key] = typeof source === "function" ? source(ctx) : readPath(ctx, source); } catch { /* skip the field */ }
      }
      const event = {
        app, action,
        actorId: ctx.actor?.id ?? null,
        actorRole: ctx.actor?.role ?? null,
        subjectId: target.subject ?? null,
        targetType: target.type ?? null,
        targetId: target.id == null ? null : String(target.id).slice(0, 200),
        outcome,
        status: ctx.status ?? null,
        sessionRef: info.sessionRef ?? null,
        ip: info.ip || null,
        userAgent: info.userAgent || null,
        requestId: info.requestId ?? null,
        route: call.route ?? null,
        meta: cleanMeta({ ...(failed && error?.code ? { errorCode: String(error.code).slice(0, 60) } : {}), ...meta }),
      };
      if (!spec.throttleMs || !throttle(`${event.actorId}|${action}|${event.targetId}`, spec.throttleMs)) writeAudit(write, event);
    }
    return async function auditedCall(...args) {
      let call;
      try { call = await adapter.input(args); } catch { call = {}; }
      const info = call.request || currentRequest() || {};
      let actor = info.actor || null;
      try { if (spec.actor) actor = (await spec.actor({ args, ...call, request: info })) || actor; } catch { /* keep the request's actor */ }
      let result, error, failed = false;
      try {
        result = await fn.apply(this, args);
        return result;
      } catch (e) {
        failed = true; error = e;
        throw e;
      } finally {
        // Everything below is best-effort: nothing here may change what the caller gets.
        try {
          const out = await adapter.output(args, result, error, spec);
          if (out.error) error = out.error;
          const emit = async (stream) => {
            try {
              await finish({ args, ...call, request: info, actor: actor || info.actor || null, result: out.result, error, status: out.status, stream }, call, info, failed);
            } catch (e) { console.error("Audit skipped", e?.code || e?.name || "unknown"); }
          };
          // A streamed response (SSE, chunked) is recorded when the stream ends or the client goes away, never before
          // and never by holding the response back: the adapter hands over a promise for how it ended.
          if (out.streamEnd) void Promise.resolve(out.streamEnd).then(emit, () => emit({ reason: "error" })); // the row is written (and kept alive) when the stream ends
          else await emit();
        } catch (e) {
          console.error("Audit skipped", e?.code || e?.name || "unknown");
        }
      }
    };
  }
  return { audited, /** Record an event that is not a wrapped call. Who, IP, device and request id default to the current request's. */
    record: (event) => {
      const info = currentRequest() || {};
      return writeAudit(write, { app, outcome: "ok", actorId: info.actor?.id ?? null, actorRole: info.actor?.role ?? null, sessionRef: info.sessionRef ?? null,
        ip: info.ip ?? null, userAgent: info.userAgent ?? null, requestId: info.requestId ?? null, route: info.route ?? null, ...event, meta: cleanMeta(event.meta) });
    },
  };
}

/** Plain functions: `args` are the function's own arguments; an error's `status` (or a returned `status`) is the status. */
export const functionAdapter = {
  input: () => ({}),
  output: (args, result, error) => ({ status: error ? (error.status ?? 500) : result?.status, result }),
};
