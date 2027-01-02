import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { annotate, currentRequest, keepAlive } from "./audit-core.mjs";

function traffic(extra) {
  return extra?.e2e || process.env.STEMINA_E2E_NO_EXTERNAL === "1" ? "e2e" : "real";
}

// Only developer-authored text belongs in a notification. Never use exception messages or request data.
export class BusinessLogger {
  constructor(prefix) {
    this.prefix = prefix;
  }

  error(error, { code, operation, message }) {
    if (error?.name === "AbortError") return;
    const errorType = error instanceof TypeError ? "TypeError" : error?.name === "TimeoutError" ? "TimeoutError" : "Error";
    annotate({ businessError: { errorCode: code, operation, errorType, alertPrefix: this.prefix, alertMessage: message } });
  }
}

export const log = {
  play: new BusinessLogger("STEMina Play"),
  student: new BusinessLogger("Classes Student"),
  teacher: new BusinessLogger("Classes Teacher"),
  parent: new BusinessLogger("Classes Parent"),
  shared: new BusinessLogger("Classes Shared"),
};

function requestLogger(app, role) {
  if (app === "play") return log.play;
  return role === "student" || role === "teacher" || role === "parent" ? log[role] : log.shared;
}

// Classes may load the server environment after importing this module.
function destination() {
  const token = process.env.OBSERVABILITY_TOKEN;
  const url = token && URL.parse(process.env.OBSERVABILITY_ENDPOINT);
  if (!url || url.username || url.password || url.search || url.hash || url.pathname !== "/") return;
  const local = !process.env.VERCEL && process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol === "https:" || (local && url.protocol === "http:")) return { origin: url.origin, token };
}

async function send({ origin, token }, path, data, service, requestId) {
  try {
    const response = await fetch(origin + path, {
      method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(data), redirect: "error", signal: AbortSignal.timeout(3000),
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error();
  } catch {
    console.warn("Telemetry export failed", service, path, requestId ?? "");
  }
}

// Only fixed screen names can leave the app. Paths, dynamic labels and event props stay local.
const screen = /^\/(?:home|learn|lesson|practice|mistakes|arena|mina|companions|profile|settings|invites|tutoring|assessments|onboarding|sign-in|sign-up|privacy|students|week|homework|new|write|add-student)(?=\/|$)/;
const types = { visit_start: "visit.start", page_view: "page.view", page_leave: "page.leave", click: "action.click", js_error: "error.js" };

export function exportActivity(rows) {
  const target = destination();
  if (!target) return;
  const { app, visitId } = rows[0];
  const events = rows.map(({ name, clientTs, path, props, actorRole }) => {
    const event = { at: clientTs?.getTime() ?? Date.now(), type: types[name] ?? name, page: path?.match(screen)?.[0] };
    if (name === "api_request") {
      return { ...event, type: props.status ? "request.response" : "request.error", name: props.method,
        status: props.status, durationMs: props.durationMs, requestId: props.requestId };
    }
    if (name === "js_error") {
      event.name = props.name;
      event.alertPrefix = requestLogger(app, actorRole).prefix;
    }
    if (name === "page_leave") event.durationMs = props.dwellMs;
    return event;
  });
  keepAlive(send(target, "/v1/rum/activity", {
    app, kind: traffic(currentRequest()?.extra), visitId: createHmac("sha256", target.token).update("visit:" + app + ":" + visitId).digest("hex"),
    environment: process.env.VERCEL_ENV || "local", release: process.env.VERCEL_DEPLOYMENT_ID || "local", events,
  }, app));
}

// Alloy derives metrics and log lines from one OTLP/HTTP JSON span per request.
const attr = (key, value) => ({ key, value: typeof value === "number" ? { intValue: String(value) } : { stringValue: value } });
const nanos = ms => String(ms) + "000000";

export function startRequest(service, method, traceparent) {
  const requestId = randomUUID();
  const started = Date.now();
  const parent = /^00-((?!0{32})[a-f0-9]{32})-((?!0{16})[a-f0-9]{16})-[a-f0-9]{2}$/.exec(traceparent ?? "");
  const traceId = parent?.[1] ?? requestId.replaceAll("-", "");
  if (!/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(method)) method = "OTHER";
  return {
    requestId,
    finish(route, statusCode, error, extra, role) {
      const batch = extra?.browserBatch;
      const end = Math.max(started, Date.now());
      const fields = { level: statusCode >= 500 ? "error" : "info", requestId, method, route, statusCode, durationMs: end - started,
        release: process.env.VERCEL_DEPLOYMENT_ID || "local" };
      fields.traffic = traffic(extra);
      if (fields.traffic === "e2e" && extra?.expectedError && statusCode === 503 && !extra.businessError && !batch?.writeFailed) {
        fields.expectedError = "true";
      }
      if (batch?.jsErrors) fields.jsErrors = batch.jsErrors;
      if (batch?.writeFailed) {
        fields.level = "error";
        fields.errorType = "EventWriteFailed";
      }
      if (statusCode >= 500) {
        // Error messages and stacks can contain SQL values or submitted work.
        const name = error?.name;
        fields.errorType = typeof name === "string" && /^(?:Type|Reference|Syntax|Range|Abort|Timeout|Postgres|DrizzleQuery)Error$/.test(name)
          ? name : error ? "Error" : "HTTP";
      }
      if (fields.level === "error") fields.alertPrefix = requestLogger(service, role).prefix;
      if (extra?.businessError) Object.assign(fields, extra.businessError, { level: "error" });
      if (statusCode >= 500) console.error(JSON.stringify({ service, ...fields, traceId }));
      const target = destination();
      if (!target) return;
      const span = {
        traceId, spanId: randomBytes(8).toString("hex"), parentSpanId: parent?.[2],
        name: method + " " + route, kind: 2, startTimeUnixNano: nanos(started), endTimeUnixNano: nanos(end),
        attributes: Object.entries(fields).map(([k, v]) => attr(k, v)),
        status: { code: fields.level === "error" ? 2 : 0 },
      };
      keepAlive(send(target, "/v1/traces", { resourceSpans: [{
        resource: { attributes: [attr("service.name", service)] },
        scopeSpans: [{ scope: { name: "stemina.http" }, spans: [span] }],
      }] }, service, requestId));
    },
  };
}
