// Per-user request limits for the API's write routes (answers, hints, Mina, queueing, friend codes, tutoring
// requests). Sign-in and sign-up are limited per IP by better-auth (auth.ts). Counters live in this process's
// memory: right for the single server instance docs/deploy.md describes; several instances would each count alone.
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../context';

export interface Rule {
  /** Requests allowed per window. */
  max: number;
  windowMs: number;
  /** Count only requests the route accepted (2xx): a refused one (a 4xx for invalid input) is given back, so a
   *  learner who fixes a form is not locked out by their own typos. For limits on things that cost us when they
   *  succeed (a tutoring request reaches staff); never for limits that stop guessing (codes, Classes links). */
  acceptedOnly?: boolean;
}

export class FixedWindow {
  private hits = new Map<string, { n: number; resetAt: number }>();
  constructor(private now: () => number = Date.now) {}

  /** Count one request; returns 0 when allowed, else the milliseconds until the window resets. */
  take(key: string, rule: Rule): number {
    const t = this.now();
    const h = this.hits.get(key);
    if (!h || h.resetAt <= t) {
      this.hits.set(key, { n: 1, resetAt: t + rule.windowMs });
      if (this.hits.size > 50_000) this.sweep(t);
      return 0;
    }
    if (h.n >= rule.max) return h.resetAt - t;
    h.n += 1;
    return 0;
  }

  /** Give back one request counted by take() in the current window (a refused request of an acceptedOnly rule). */
  refund(key: string) {
    const h = this.hits.get(key);
    if (h && h.resetAt > this.now() && h.n > 0) h.n -= 1;
  }

  private sweep(t: number) {
    for (const [k, h] of this.hits) if (h.resetAt <= t) this.hits.delete(k);
  }
}

const MINUTE = 60_000;
/** Generous for real play (a practice answer takes seconds, an Arena round 20 s), tight enough to stop scripted abuse. */
export const RULES: { method: string; pattern: RegExp; bucket: string; rule: Rule }[] = [
  { method: 'POST', pattern: /^\/api\/tutoring\/requests$/, bucket: 'tutoring', rule: { max: 5, windowMs: 60 * MINUTE, acceptedOnly: true } },
  { method: 'POST', pattern: /^\/api\/mina\/aside$/, bucket: 'mina-aside', rule: { max: 30, windowMs: MINUTE } },
  // Each email invite sends a real email from our domain: keep one account from using it to mail strangers.
  { method: 'POST', pattern: /^\/api\/invites\/create$/, bucket: 'invites', rule: { max: 20, windowMs: 60 * MINUTE } },
  { method: 'POST', pattern: /^\/api\/(friends|school\/join)$/, bucket: 'codes', rule: { max: 20, windowMs: MINUTE } },
  { method: 'POST', pattern: /^\/api\/classes\/link$/, bucket: 'classes-link', rule: { max: 10, windowMs: 60 * MINUTE } },
  { method: 'POST', pattern: /^\/api\/practice\/sessions$/, bucket: 'sets', rule: { max: 30, windowMs: MINUTE } },
  { method: 'POST', pattern: /^\/api\/practice\/sessions\/[^/]+\/(answer|hint)$/, bucket: 'answers', rule: { max: 60, windowMs: MINUTE } },
  { method: 'POST', pattern: /^\/api\/arena\//, bucket: 'arena', rule: { max: 90, windowMs: MINUTE } },
  // Everything else that writes.
  { method: '*', pattern: /^\/api\//, bucket: 'writes', rule: { max: 240, windowMs: MINUTE } },
];

const store = new FixedWindow();

/** After the sign-in middleware: limit the signed-in person's writes. RATE_LIMIT=0 turns it off (load tests). */
export const rateLimit = (): MiddlewareHandler<AppEnv> => async (c, next) => {
  const method = c.req.method;
  if (process.env.RATE_LIMIT === '0' || method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next();
  const path = c.req.path;
  const r = RULES.find((x) => (x.method === '*' || x.method === method) && x.pattern.test(path));
  if (!r) return next();
  const key = `${r.bucket}:${c.get('member').user.id}`;
  const wait = store.take(key, r.rule);
  if (!wait) {
    await next();
    if (r.rule.acceptedOnly && (c.res.status < 200 || c.res.status >= 300)) store.refund(key);
    return;
  }
  c.header('Retry-After', String(Math.ceil(wait / 1000)));
  return c.json({ error: 'Too many requests. Slow down and try again in a moment.' }, 429);
};
