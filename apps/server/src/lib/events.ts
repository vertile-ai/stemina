// POST /api/events: the browser's batches of client events (page views, clicks, key actions, errors).
// The browser is not trusted: who it was comes from the session, never from the body; time is ours; only registered
// events and props are kept (apps/classes-server/events-core.mjs); the whole thing is rate limited. The answer is
// always short and the client never waits on it. Rows go to client_events, kept 30 days (docs/user-activity-audit-plan.md).
import { Hono } from 'hono';
import { LIMITS, Limiter, markPlaced, optedOut, toRows, validateBatch, type ClientEventRow } from '../../../classes-server/events-core.mjs';
import { clientIp, currentRequest, requestInfo } from '../../../classes-server/audit-core.mjs';

export interface EventsDeps {
  /** Store rows. May throw: the batch is then dropped, the client is told 202 anyway (it must not retry a flood into a broken DB). */
  write: (rows: ClientEventRow[]) => Promise<unknown>;
  /** The signed-in person behind the request, from the session or null. */
  actor: (headers: Headers) => Promise<{ id: string; role?: string | null; sessionRef?: string | null } | null>;
  limiter?: Limiter;
}

/** Per signed-in person (or per IP when anonymous): 30 batches a minute, 600 events a minute. */
const BATCHES = { signedIn: 30, anonymous: 10 };
const EVENTS_PER_MIN = 600;

export function eventsRoute({ write, actor, limiter = new Limiter() }: EventsDeps) {
  const route = new Hono();
  route.post('/events', async (c) => {
    c.header('Cache-Control', 'no-store');
    if (process.env.CLIENT_EVENTS === 'off') return c.body(null, 204);
    // Do Not Track / Global Privacy Control: keep nothing, answer as if kept so the client does not retry.
    if (optedOut((name) => c.req.header(name))) return c.json({ accepted: 0, rejected: 0 }, 202);
    const declared = Number(c.req.header('content-length') ?? 0);
    if (declared > LIMITS.bytes) return c.json({ error: 'Too large' }, 413);
    const text = await c.req.text(); // sendBeacon posts text/plain: read the body as text whatever the type
    if (text.length > LIMITS.bytes) return c.json({ error: 'Too large' }, 413);
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { return c.json({ error: 'Not JSON' }, 400); }
    const batch = validateBatch(raw);
    if ('error' in batch && batch.error) return c.json({ error: batch.error }, 400);
    const request = currentRequest() ?? requestInfo(c.req.raw.headers);
    const who = await actor(c.req.raw.headers).catch(() => null);
    const key = who ? `u:${who.id}` : `ip:${clientIp(c.req.raw.headers) ?? 'unknown'}`;
    const accepted = (batch as { events: unknown[] }).events.length;
    const wait = limiter.take(`b:${key}`, who ? BATCHES.signedIn : BATCHES.anonymous, 60_000) || limiter.take(`e:${key}`, EVENTS_PER_MIN, 60_000, accepted);
    if (wait) { c.header('Retry-After', String(Math.ceil(wait / 1000))); return c.json({ error: 'Slow down' }, 429); }
    const rows = toRows('play', batch as { visitId: string; events: any[] }, who, request);
    if (rows.length) {
      try { await write(rows); markPlaced(rows); } catch (e: any) { console.error('Client events write failed', e?.code || e?.name || 'unknown'); }
    }
    return c.json({ accepted: rows.length, rejected: (batch as { rejected: number }).rejected }, 202);
  });
  return route;
}
