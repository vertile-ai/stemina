import { randomBytes, randomUUID } from "node:crypto";
import { keepAlive } from "./audit-core.mjs";

// The function may freeze after responding. Ship one OTLP/HTTP JSON span with waitUntil.
// Alloy derives metrics and log lines from the same request. No raw URL, account, headers or body.
const endpoint = process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT;
const token = process.env.STEMINA_OTLP_TOKEN;
const enabled = endpoint && token && (endpoint.startsWith("https://") ||
  (!process.env.VERCEL && /^http:\/\/(localhost|127\.0\.0\.1):\d+\//.test(endpoint)));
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
    finish(route, statusCode, error, batch) {
      const end = Math.max(started, Date.now());
      const fields = { level: statusCode >= 500 ? "error" : "info", requestId, method, route, statusCode, durationMs: end - started,
        release: process.env.VERCEL_DEPLOYMENT_ID || "local" };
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
        console.error(JSON.stringify({ service, ...fields, traceId }));
      }
      if (!enabled) return;
      const span = {
        traceId, spanId: randomBytes(8).toString("hex"), parentSpanId: parent?.[2],
        name: method + " " + route, kind: 2, startTimeUnixNano: nanos(started), endTimeUnixNano: nanos(end),
        attributes: Object.entries(fields).map(([k, v]) => attr(k, v)),
        status: { code: fields.level === "error" ? 2 : 0 },
      };
      const body = JSON.stringify({ resourceSpans: [{
        resource: { attributes: [attr("service.name", service)] },
        scopeSpans: [{ scope: { name: "stemina.http" }, spans: [span] }],
      }] });
      keepAlive(fetch(endpoint, {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body, redirect: "error", signal: AbortSignal.timeout(3000),
      }).then(async response => {
        if (!response.ok) throw new Error();
        await response.body?.cancel();
      }).catch(() => console.warn("Telemetry export failed", service, requestId)));
    },
  };
}
