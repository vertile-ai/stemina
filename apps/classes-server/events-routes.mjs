// Classes' side of the client events: POST /api/events (the browser's batches) and the 30-day purge.
// Same rules as Play (apps/server/src/lib/events.ts): the session decides who, the server's clock decides when, only
// registered events and props are kept (events-core.mjs), rate limited, and the browser never waits on the answer.
import { clientIp, requestInfo, currentRequest } from "./audit-core.mjs";
import { LIMITS, Limiter, markPlaced, optedOut, toRows, validateBatch } from "./events-core.mjs";

const limiter = new Limiter();
const BATCHES = { signedIn: 30, anonymous: 10 };
const EVENTS_PER_MIN = 600;

const COLUMNS = ["app", "name", "actor_id", "actor_role", "visit_id", "session_ref", "path", "seq", "client_ts", "ip", "user_agent", "props"];

export async function writeClientEvents(sql, rows) {
  const values = rows.map((r) => ({ app: r.app, name: r.name, actor_id: r.actorId, actor_role: r.actorRole, visit_id: r.visitId,
    session_ref: r.sessionRef, path: r.path, seq: r.seq, client_ts: r.clientTs, ip: r.ip, user_agent: r.userAgent, props: sql.json(r.props) }));
  await sql`insert into client_events ${sql(values, ...COLUMNS)}`;
}

const reply = (res, status, value, headers = {}) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(value));
};

/** Handle one POST /api/events. `who` is { id, role, sessionRef } from the session, or null before sign-in. */
export async function ingestEvents({ sql, req, res, who, write = (rows) => writeClientEvents(sql, rows), take = limiter }) {
  if (process.env.CLIENT_EVENTS === "off") { res.statusCode = 204; return res.end(); }
  // Do Not Track / Global Privacy Control: keep nothing, answer as if kept so the client does not retry.
  if (optedOut((name) => req.headers[name])) { req.resume(); return reply(res, 202, { accepted: 0, rejected: 0 }); }
  if (Number(req.headers["content-length"] || 0) > LIMITS.bytes) return reply(res, 413, { error: "Too large" });
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > LIMITS.bytes) return reply(res, 413, { error: "Too large" });
    chunks.push(chunk);
  }
  let raw;
  try { raw = JSON.parse(Buffer.concat(chunks).toString()); } catch { return reply(res, 400, { error: "Not JSON" }); }
  const batch = validateBatch(raw);
  if (batch.error) return reply(res, 400, { error: batch.error });
  const key = who ? "u:" + who.id : "ip:" + (clientIp(req.headers) ?? "unknown");
  const wait = take.take("b:" + key, who ? BATCHES.signedIn : BATCHES.anonymous, 60_000) || take.take("e:" + key, EVENTS_PER_MIN, 60_000, batch.events.length);
  if (wait) return reply(res, 429, { error: "Slow down" }, { "Retry-After": String(Math.ceil(wait / 1000)) });
  const rows = toRows("classes", batch, who, currentRequest() ?? requestInfo(req.headers));
  if (rows.length) {
    try { await write(rows); markPlaced(rows); } catch (e) { console.error("Client events write failed", e?.code || e?.name || "unknown"); }
  }
  return reply(res, 202, { accepted: rows.length, rejected: batch.rejected });
}

/** Delete client events older than `days` (default: the 30-day retention). The same table holds Play's, so one call covers both apps. */
export async function purgeClientEvents(sql, days = LIMITS.retentionDays) {
  const [{ purged }] = await sql`select purge_client_events(${days}::int) as purged`;
  return Number(purged);
}
