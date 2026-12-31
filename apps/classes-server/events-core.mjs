// Client events (front-end tracking): what the browser may tell us, and how the server checks it. Shared by Play
// (apps/server/src/routes/events.ts) and Classes (server.mjs); the browser side is packages/shared/src/tracker.ts.
//
// The browser is not trusted. It names an event and gives a few props; the server decides who did it (the session),
// when (its own clock), from where (IP, user agent), keeps only registered events and registered props, and shapes every
// value (type, length, range). Nothing typed into a field and no page content is ever part of an event, by construction:
// there is no prop that could carry it, and unknown props are dropped.
import { annotate, cleanMeta } from "./audit-core.mjs";
import { exportActivity } from "./observability.mjs";

const s = (max) => ["s", max];
const n = (min, max) => ["n", min, max];
const b = () => ["b"];

/** Props shared by the explicit key-action events. */
const KEY = { surface: s(30), ref: s(80), kind: s(30), courseId: s(60), len: n(0, 100000), count: n(0, 100000), via: s(20) };

/** Every event a browser may send. An event or prop that is not listed here is dropped. */
export const CLIENT_EVENTS = {
  // Automatic
  visit_start: { referrerHost: s(80), w: n(0, 10000), h: n(0, 10000), lang: s(16), touch: b() },
  page_view: { fromPath: s(200), via: s(10) },
  page_leave: { dwellMs: n(0, 86_400_000), activeMs: n(0, 86_400_000), via: s(10), other: n(0, 100000) },
  click: { tag: s(24), role: s(30), label: s(60), track: s(60), to: s(200), kind: s(12) },
  api_request: {
    method: ["match", /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/],
    requestId: ["match", /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i],
    status: n(0, 599), durationMs: n(0, 86_400_000),
  },
  js_error: {
    kind: ["match", /^(error|promise)$/], name: ["match", /^(?:(?:Type|Reference|Syntax|Range|URI|Eval|Aggregate|Abort|Network)?Error|Rejection)$/],
    src: ["match", /^[\w.-]{1,96}\.m?js$/], line: n(0, 10_000_000), col: n(0, 10_000_000),
  },
  dropped: { count: n(0, 1_000_000) },
  // Explicit, from track("name", props) at key actions
  school_pick: { schoolId: n(-2147483648, 2147483647) },
  mina_send: KEY,
  practice_start: KEY,
  arena_queue_start: KEY,
  lesson_open: KEY,
  homework_submit: KEY,
  homework_review: KEY,
  lesson_schedule: KEY,
  invitation_send: KEY,
  file_open: KEY,
};

/** A browser that sends Do Not Track or Global Privacy Control must not be recorded, whatever the client script did. */
export function optedOut(header) {
  return header("dnt") === "1" || header("sec-gpc") === "1";
}

export const LIMITS = { events: 50, bytes: 32 * 1024, retentionDays: 30 };
const VISIT = /^[A-Za-z0-9_-]{8,40}$/;
const NAME_CHARS = /[\u0000-\u001f\u007f]/g;

/** A route without its query, hash or secrets: `/reset-password?token=...` -> `/reset-password`, long id-like segments -> `:x`. */
export function cleanPath(value) {
  if (typeof value !== "string") return null;
  const path = value.split(/[?#]/)[0].slice(0, 300);
  if (!path.startsWith("/")) return null;
  return path.split("/").map((seg) => (/^[A-Za-z0-9_-]{32,}$/.test(seg) ? ":x" : seg)).join("/").slice(0, 200);
}

function shape(value, [type, a, c]) {
  if (type === "match") return typeof value === "string" && a.test(value) ? value : undefined;
  if (type === "s") return typeof value === "string" ? value.replace(NAME_CHARS, "").trim().slice(0, a) : undefined;
  if (type === "n") return typeof value === "number" && Number.isFinite(value) ? Math.min(c, Math.max(a, Math.round(value))) : undefined;
  if (type === "b") return typeof value === "boolean" ? value : undefined;
  return undefined;
}

/**
 * Check one posted batch. `raw` is the parsed JSON: { v: 1, vid, events: [{ n, t, p, s, props }] }.
 * Returns { visitId, events: [{ name, clientTs, path, seq, props }], rejected } or { error } for a batch that is not usable.
 */
export function validateBatch(raw, now = Date.now()) {
  if (!raw || typeof raw !== "object" || raw.v !== 1) return { error: "Unsupported batch" };
  if (typeof raw.vid !== "string" || !VISIT.test(raw.vid)) return { error: "Bad visit id" };
  if (!Array.isArray(raw.events)) return { error: "Missing events" };
  const events = [];
  let rejected = 0;
  for (const e of raw.events.slice(0, LIMITS.events)) {
    const schema = typeof e?.n === "string" && Object.hasOwn(CLIENT_EVENTS, e.n) ? CLIENT_EVENTS[e.n] : null;
    if (!schema) { rejected++; continue; }
    const props = {};
    for (const [key, spec] of Object.entries(schema)) {
      const value = shape(e.props?.[key], spec);
      if (value !== undefined && value !== "") props[key] = value;
    }
    // A client clock a day off is ignored; the server's own time is what is stored.
    const t = typeof e.t === "number" && Number.isFinite(e.t) && Math.abs(e.t - now) < 86_400_000 ? Math.round(e.t) : null;
    events.push({
      name: e.n,
      clientTs: t,
      path: cleanPath(e.p),
      seq: Number.isInteger(e.s) && e.s >= 0 && e.s < 1_000_000 ? e.s : null,
      props: cleanMeta(props), // masks anything email-shaped that slipped into a label
    });
  }
  rejected += Math.max(0, raw.events.length - LIMITS.events);
  return { visitId: raw.vid, events, rejected };
}

/** A small per-key fixed-window limiter for the ingest endpoints (per process, like Play's own rate limiter). */
export class Limiter {
  constructor(now = Date.now) { this.now = now; this.hits = new Map(); }
  /** 0 when allowed (and counted: `cost` units), else ms until the window resets. */
  take(key, max, windowMs, cost = 1) {
    const t = this.now();
    const h = this.hits.get(key);
    if (!h || h.resetAt <= t) {
      this.hits.set(key, { n: cost, resetAt: t + windowMs });
      if (this.hits.size > 20_000) for (const [k, v] of this.hits) if (v.resetAt <= t) this.hits.delete(k);
      return 0;
    }
    if (h.n + cost > max) return h.resetAt - t;
    h.n += cost;
    return 0;
  }
}

// Visits this server instance has already stored a place and device for (a bounded memory: newest 5000).
const placed = new Set();
const remember = (visitId) => {
  placed.add(visitId);
  if (placed.size > 5000) placed.delete(placed.values().next().value);
};
export const forgetVisits = () => placed.clear(); // tests
/** Call after rows were written: the visit now has its place and device stored, so later batches need not. Not for an empty batch or a failed write. */
export function markPlaced(rows) {
  if (rows?.length) remember(rows[0].visitId);
}

// A 202 stops clients from retrying a failed write. Surface the loss independently of HTTP status.
export async function storeBatch(rows, write) {
  if (!rows.length) return;
  const jsErrors = rows.filter(row => row.name === "js_error").length;
  let writeFailed = false;
  try {
    await write(rows);
    markPlaced(rows);
  } catch {
    writeFailed = true;
    console.error("Client events write failed");
  }
  if (jsErrors || writeFailed) annotate({ browserBatch: { jsErrors, writeFailed } });
  if (!writeFailed) exportActivity(rows);
}

/**
 * Rows ready for client_events, stamped by the server. `who` is { id, role, sessionRef } or null; `request` is { ip, userAgent }.
 * Where from and on what device is stored once per visit, not on every row (it was about 45 percent of a row): on the
 * visit_start row, and when a batch arrives for a visit this instance has not yet stored (its visit_start was lost, or went
 * to another instance), on the first row of that batch. A visit counts as stored only after the caller has written rows
 * for it and calls markPlaced(rows): an empty batch or a failed write leaves the next batch to stamp. Later rows join on visit_id.
 */
export function toRows(app, batch, who, request) {
  const hasStart = batch.events.some((e) => e.name === "visit_start");
  const stampFirst = !hasStart && !placed.has(batch.visitId);
  return batch.events.map((e, i) => {
    const stamp = hasStart ? e.name === "visit_start" : stampFirst && i === 0;
    return {
      app,
      name: e.name,
      actorId: who?.id ?? null,
      actorRole: who?.role ?? null,
      visitId: batch.visitId,
      sessionRef: who?.sessionRef ?? null,
      path: e.path,
      seq: e.seq,
      clientTs: e.clientTs == null ? null : new Date(e.clientTs),
      ip: stamp ? request.ip || null : null,
      userAgent: stamp ? request.userAgent || null : null,
      props: e.props,
    };
  });
}
