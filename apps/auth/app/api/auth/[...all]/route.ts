import { toNextJsHandler } from 'better-auth/next-js';
import { createLocalJWKSet, jwtVerify } from 'jose';
import { auth, ISSUER } from '../../../../lib/auth';
import { stripSessionCookieOnExit } from '../../../../lib/cookies';
import { ensureProductDatabase } from '../../../../lib/db';
import { withAliasDeliveryForRequest } from '../../../../lib/email-alias';

const handler = toNextJsHandler(auth);

async function invalidUserinfoToken(req: Request): Promise<Response | null> {
  if (new URL(req.url).pathname !== '/api/auth/oauth2/userinfo') return null;
  const token = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return Response.json({ error: 'invalid_token' }, { status: 401, headers: { 'www-authenticate': 'Bearer error="invalid_token"' } });
  try {
    await jwtVerify(token, createLocalJWKSet(await auth.api.getJwks()), { issuer: ISSUER });
    return null;
  } catch {
    return Response.json({ error: 'invalid_token' }, { status: 401, headers: { 'www-authenticate': 'Bearer error="invalid_token"' } });
  }
}

async function wrap(req: Request, method: 'GET' | 'POST') {
  await ensureProductDatabase();
  const invalid = await invalidUserinfoToken(req);
  if (invalid) return invalid;
  const response = await withAliasDeliveryForRequest(req, () => handler[method](req));
  const res = response;
  return stripSessionCookieOnExit(res);
}

export const GET = (req: Request) => wrap(req, 'GET');
export const POST = (req: Request) => wrap(req, 'POST');
