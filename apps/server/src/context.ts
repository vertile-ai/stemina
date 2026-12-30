// What every authenticated /api handler gets: the signed-in person, their org and role (set by the middleware in
// index.ts). Route modules are Hono sub-apps typed with AppEnv.
import { type Permission, can } from '@app/shared';
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';

export interface Member {
  user: { id: string; name: string; email: string };
  org: { id: string; name: string };
  role: { key: string; name: string; permissions: string[] };
  orgId: string;
}

export type AppEnv = { Variables: { member: Member } };

export const userId = (c: Context<AppEnv>) => c.get('member').user.id;

/** `x-stemina-no-ai: 1` makes this request behave as if no AI key were set: pnpm test:e2e, pnpm test:api and the
 *  production suite (pnpm e2e:prod) never call a paid model. Honoured in production too: it only ever takes AI away
 *  from the request that sends it (Mina answers 503, home chips fall back, worked answers keep their rule marks, which
 *  the model can only raise), so it cannot unlock anything or cost anyone else. */
export const aiOff = (c: Context) => c.req.header('x-stemina-no-ai') === '1';

export const requirePermission = (m: Member, p: Permission) => {
  if (!can(m.role, p)) throw new HTTPException(403, { message: `Your role (${m.role.name}) cannot do this` });
};

export const notFound = (what: string) => new HTTPException(404, { message: `${what} not found` });
export const badRequest = (message: string) => new HTTPException(400, { message });

/** Placeholder for endpoints whose contract is fixed (packages/shared/src/api) but whose workstream has not landed. */
export const notBuilt = (c: Context, workstream: string) => c.json({ error: `Not built yet (workstream ${workstream}, docs/build-plan.md)` }, 501);

/** The request's JSON body, which must be an object; anything else (no body, bad JSON, null, a list) is a 400. */
export async function jsonBody<T extends object>(c: Context): Promise<Partial<T>> {
  const b: unknown = await c.req.json().catch(() => undefined);
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw badRequest('Send a JSON object');
  return b as Partial<T>;
}

/** A string field: undefined when absent, a 400 when present but not a string. */
export function optString(v: unknown, field: string): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') throw badRequest(`${field} must be text`);
  return v;
}

/** A Postgres unique violation, raw (postgres.js) or wrapped by drizzle (DrizzleQueryError keeps it as `cause`). */
export function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } } | null;
  return err?.code === '23505' || err?.cause?.code === '23505';
}
