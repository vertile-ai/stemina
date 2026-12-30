import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { and, eq, gt, sql } from 'drizzle-orm';
import { createLocalJWKSet, jwtVerify } from 'jose';
import { auth, ISSUER } from './auth';
import { createAccountHandoff } from './account-handoff';
import { db, ensureProductDatabase } from './db';
import { list } from './env';
import { parsePolicy, type ClientPolicy } from './policy';
import { currentProductId, productAccountClientId, productAllowsClient } from './product';
import { withClient } from './request-client';
import { oauthClient, session, user, verification } from './schema';
import { takeRateLimit } from './rate-limit';
import { isNoEmail, listAliases, removeAlias, resolveLoginEmail, startAliasVerification, verifyAlias, withAliasDelivery } from './email-alias';
import { sendEmail } from './email';

// Headless, per-app authentication for product backends. A confidential client (client_id + secret) collects
// credentials in its own UI and calls these APIs. Vertile does the identity work and returns tokens scoped to that
// client. No Vertile session cookie is returned, so signing in to one product cannot sign the browser into another.

export const HEADLESS_SCOPES = 'openid profile email offline_access';

export type AuthedClient = {
  clientId: string;
  redirectUri: string;
  secret: string;
  policy: ClientPolicy;
  public: boolean;
};

export class HeadlessError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
  }
}

export const jsonError = (status: number, message: string, code: string) => new HeadlessError(message, status, code);

const b64url = (buf: Buffer) => buf.toString('base64url');
const hashSecret = (secret: string) => createHash('sha256').update(secret).digest('base64url');

function pkce() {
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

function equalHash(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function bodyObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

async function readJson(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (!text) return {};
  try {
    return bodyObject(JSON.parse(text));
  } catch {
    throw jsonError(400, 'Request body must be JSON.', 'invalid_request');
  }
}

function field(body: Record<string, unknown>, key: string) {
  const value = body[key];
  return typeof value === 'string' ? value : '';
}

/** Look up a registered client, or null when it does not exist or is disabled. */
export async function loadRegisteredClient(clientId: string) {
  if (!clientId) return null;
  await ensureProductDatabase();
  const productId = currentProductId();
  if (!productAllowsClient(productId, clientId)) return null;
  const [row] = await db.select().from(oauthClient).where(eq(oauthClient.clientId, clientId));
  if (!row || row.disabled) return null;
  const policy = parsePolicy(row.metadata);
  if (!policy || policy.productId !== productId) return null;
  const redirectUri = row.redirectUris?.[0];
  if (!redirectUri) return null;
  return { row, policy, redirectUri };
}

/**
 * Authenticate a confidential client from HTTP Basic or the JSON body. Public clients cannot call the credential
 * APIs: they go through their product backend, which holds the secret.
 */
export async function authenticateConfidentialClient(req: Request, body: Record<string, unknown> = {}): Promise<AuthedClient> {
  let clientId = field(body, 'client_id');
  let secret = field(body, 'client_secret');
  const header = req.headers.get('authorization');
  if (header?.startsWith('Basic ')) {
    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
    const i = decoded.indexOf(':');
    if (i >= 0) {
      clientId = decoded.slice(0, i);
      secret = decoded.slice(i + 1);
    }
  }
  if (!clientId || !secret) throw jsonError(401, 'Client authentication required.', 'invalid_client');
  const loaded = await loadRegisteredClient(clientId);
  if (!loaded || loaded.row.public || !loaded.row.clientSecret) throw jsonError(401, 'Client authentication failed.', 'invalid_client');
  if (!equalHash(hashSecret(secret), loaded.row.clientSecret)) throw jsonError(401, 'Client authentication failed.', 'invalid_client');
  return { clientId, redirectUri: loaded.redirectUri, secret, policy: loaded.policy, public: false };
}

/** The real client IP, using the same header list as better-auth's rate limiter. */
export function clientIp(req: Request) {
  const names = (process.env.CLIENT_IP_HEADER || 'x-forwarded-for').split(',').map((x) => x.trim());
  for (const name of names) {
    const value = req.headers.get(name);
    if (value) return value.split(',')[0]!.trim();
  }
  return 'local';
}

/**
 * The end user's address for a request that has already passed `authenticateConfidentialClient`. A product backend
 * calls server-to-server, so `clientIp` is the backend's address; it forwards its visitor's address in
 * `x-end-user-ip`. Never call this for unauthenticated or browser-facing routes: anyone could set the header.
 */
export function endUserIp(req: Request) {
  const forwarded = req.headers.get('x-end-user-ip')?.trim();
  return forwarded && isIP(forwarded) ? forwarded : clientIp(req);
}

/**
 * Database-backed per-key limit, same table as better-auth. No-op when rate limits are off.
 * `window` is seconds; `max` is the number of allowed hits in that window.
 */
export async function enforceRateLimit(key: string, window: number, max: number) {
  if (!(await takeRateLimit(key, window, max))) throw jsonError(429, 'Too many attempts. Please try again later.', 'RATE_LIMITED');
}

/**
 * Call better-auth in-process (works on Vercel, no loopback HTTP). `ip` is the caller's address: without it better-auth's
 * own limits (3 sign-in starts per 10 s) count every visitor in one shared bucket.
 */
async function callAuth(path: string, init: { method?: string; headers?: Record<string, string>; body?: string; ip?: string } = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('origin', ISSUER);
  if (init.ip && init.ip !== 'local') headers.set((process.env.CLIENT_IP_HEADER || 'x-forwarded-for').split(',')[0]!.trim(), init.ip);
  if (!headers.has('accept')) headers.set('accept', init.method === 'POST' ? 'application/json' : 'text/html');
  if (!headers.has('sec-fetch-mode') && init.method !== 'POST') headers.set('sec-fetch-mode', 'navigate');
  return auth.handler(
    new Request(new URL(path, ISSUER), {
      method: init.method ?? 'GET',
      headers,
      body: init.body,
      redirect: 'manual',
    }),
  );
}

/**
 * Start an authorization request for this client and return the signed OAuth query the hosted pages would send back,
 * plus the PKCE verifier used to exchange the code. The user is not signed in yet.
 */
async function startAuthorization(client: AuthedClient, resource: string, ip?: string) {
  if (resource) {
    const allowed = (process.env.VALID_AUDIENCES ?? '').split(',').map((x) => x.trim()).filter(Boolean);
    if (allowed.length && !allowed.includes(resource)) throw jsonError(400, 'Unknown resource.', 'invalid_request');
  }
  const { verifier, challenge } = pkce();
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: client.clientId,
    redirect_uri: client.redirectUri,
    scope: HEADLESS_SCOPES,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state: b64url(randomBytes(12)),
  });
  if (resource) params.set('resource', resource);
  const res = await callAuth(`/api/auth/oauth2/authorize?${params}`, { ip });
  const location = res.headers.get('location');
  if (!location || res.status !== 302) throw jsonError(500, 'Unable to start sign-in.', 'server_error');
  const url = new URL(location, ISSUER);
  if (url.origin === new URL(client.redirectUri).origin && url.searchParams.get('error')) {
    throw jsonError(400, url.searchParams.get('error_description') || url.searchParams.get('error') || 'Authorization failed.', 'invalid_request');
  }
  return { oauthQuery: url.search.slice(1), verifier, redirectUri: client.redirectUri };
}

type TokenSet = {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  token_type: string;
  expires_in: number;
  expires_at?: number;
  scope?: string;
};

async function exchangeCode(client: AuthedClient, code: string, verifier: string, resource: string, ip?: string): Promise<TokenSet> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: client.redirectUri,
    code_verifier: verifier,
    client_id: client.clientId,
    client_secret: client.secret,
  });
  if (resource) body.set('resource', resource);
  const res = await callAuth('/api/auth/oauth2/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    ip,
  });
  const json = (await res.json().catch(() => ({}))) as TokenSet & { error?: string; error_description?: string };
  if (!res.ok || !json.access_token) {
    throw jsonError(res.status || 400, json.error_description || json.error || 'Unable to issue tokens.', json.error || 'invalid_grant');
  }
  return json;
}

function codeFromSignIn(res: Response, body: { url?: string }, redirectUri: string) {
  const target = body.url ?? res.headers.get('location');
  if (!target) return null;
  try {
    const url = new URL(target, ISSUER);
    if (!redirectUri.startsWith(url.origin + url.pathname) && url.origin + url.pathname !== new URL(redirectUri).origin + new URL(redirectUri).pathname) return null;
    return url.searchParams.get('code');
  } catch {
    return null;
  }
}

async function compactUser(user: { id: string; email: string; name: string; emailVerified: boolean }) {
  const emails = await listAliases(user.id);
  return {
    id: user.id,
    product_id: currentProductId(),
    email: isNoEmail(user.email) ? undefined : user.email,
    emails,
    name: user.name,
    email_verified: user.emailVerified && emails.length > 0,
  };
}

async function findUserByEmail(email: string) {
  const ctx = await auth.$context;
  return (await ctx.internalAdapter.findUserByEmail(email.toLowerCase()))?.user ?? null;
}

async function freshBearerUser(req: Request): Promise<{ userId: string; sessionId: string }> {
  const token = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw jsonError(401, 'An access token is required.', 'invalid_token');
  const audiences = list(process.env.VALID_AUDIENCES);
  let userId: string | undefined;
  let sessionId: string | undefined;
  try {
    const verified = await jwtVerify(token, createLocalJWKSet(await auth.api.getJwks()), {
      issuer: ISSUER,
      audience: audiences.length ? audiences : `${ISSUER}/api/auth`,
    });
    userId = verified.payload.sub;
    sessionId = typeof verified.payload.sid === 'string' ? verified.payload.sid : undefined;
  } catch {
    throw jsonError(401, 'Invalid or expired access token.', 'invalid_token');
  }
  // Access JWTs intentionally do not copy auth_time: refresh grants would make that claim ambiguous. The sid claim
  // points to Better Auth's server-side session, whose createdAt is the actual provider sign-in time and remains
  // stable across access-token refresh. This is the freshness check for email mutations.
  const [loginSession] = sessionId
    ? await db.select({ userId: session.userId }).from(session)
      .where(and(eq(session.id, sessionId), gt(session.createdAt, sql`(now() at time zone 'UTC') - interval '10 minutes'`))).limit(1)
    : [];
  if (!userId || !loginSession || loginSession.userId !== userId) {
    throw jsonError(401, 'Sign in again before changing email addresses.', 'fresh_auth_required');
  }
  const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.id, userId)).limit(1);
  if (!existing) throw jsonError(401, 'Account not found.', 'invalid_token');
  return { userId, sessionId: sessionId! };
}

export async function headlessEmailStep(req: Request) {
  const body = await readJson(req);
  const client = await authenticateConfidentialClient(req, body);
  const intent = new URL(req.url).pathname.endsWith('/email-intent');
  const email = field(body, 'email').trim().toLowerCase();
  if (!email || email.length > 320) throw jsonError(400, 'Enter a valid email.', 'invalid_request');
  const ip = endUserIp(req);
  await enforceRateLimit(`v1:email-step:${intent}:${ip}`, 60, intent ? 60 : 30);
  if (!intent) await enforceRateLimit(`v1:send-code:${email}`, 60, 2);
  const canonical = (await resolveLoginEmail(email)) ?? email;
  return withClient(client.clientId, client.policy, async () => {
    const run = () => callAuth(intent ? '/api/auth/email-intent' : '/api/auth/email-otp/send-verification-otp', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: canonical, type: 'sign-in' }), ip,
    });
    const res = canonical !== email ? await withAliasDelivery(email, run) : await run();
    const result = await res.json();
    if (!res.ok) throw jsonError(res.status, result.message || 'Unable to continue.', result.code || 'invalid_request');
    return result;
  });
}

/** Issue per-client tokens after a successful email/password sign-in, without returning a Vertile session cookie. */
export async function headlessSignIn(req: Request) {
  const body = await readJson(req);
  const client = await authenticateConfidentialClient(req, body);
  return withClient(client.clientId, client.policy, async () => {
  if (!client.policy.providers.includes('email')) throw jsonError(403, `email sign-in is not available for ${client.policy.branding.name}.`, 'FORBIDDEN');
  const email = field(body, 'email').trim().toLowerCase();
  const password = field(body, 'password');
  const otp = field(body, 'otp');
  const resource = field(body, 'resource');
  if (!email || (!password && !otp)) throw jsonError(400, 'Email and password are required.', 'invalid_request');
  if (isNoEmail(email)) throw jsonError(400, 'Use a real email address.', 'invalid_request');
  const ip = endUserIp(req);
  await enforceRateLimit(`v1:sign-in:ip:${ip}`, 60, 30);
  await enforceRateLimit(`v1:sign-in:email:${email}`, 60, 5);
  if (!resource) throw jsonError(400, 'resource is required (the product API origin, used as the access token audience).', 'invalid_request');
  const canonical = (await resolveLoginEmail(email)) ?? email;

  const { oauthQuery, verifier } = await startAuthorization(client, resource, ip);
  const run = () => callAuth(otp ? '/api/auth/sign-in/email-otp' : '/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: canonical, ...(otp ? { otp } : { password }), oauth_query: oauthQuery }),
      ip,
    });
  const res = canonical !== email ? await withAliasDelivery(email, run) : await run();
  const json = (await res.json().catch(() => ({}))) as { url?: string; code?: string; message?: string };
  if (res.status === 403 && json.code === 'EMAIL_NOT_VERIFIED') {
    throw jsonError(403, json.message || 'Verify your email first. We sent you a new link.', 'EMAIL_NOT_VERIFIED');
  }
  if (otp && !res.ok) throw jsonError(res.status, 'The sign-in code is invalid or expired.', 'INVALID_OTP');
  if (!res.ok) throw jsonError(401, 'Invalid email or password.', 'INVALID_EMAIL_OR_PASSWORD');
  const code = codeFromSignIn(res, json, client.redirectUri);
  if (!code) throw jsonError(401, 'Invalid email or password.', 'INVALID_EMAIL_OR_PASSWORD');
  const tokens = await exchangeCode(client, code, verifier, resource, ip);
  const user = await findUserByEmail(canonical);
  return { ...tokens, user: user ? await compactUser(user) : undefined };
  });
}

/** Create an unverified account and send a product-branded verification email. No session, no tokens. */
export async function headlessSignUp(req: Request) {
  const body = await readJson(req);
  const client = await authenticateConfidentialClient(req, body);
  return withClient(client.clientId, client.policy, async () => {
  if (!client.policy.providers.includes('email')) throw jsonError(403, `email sign-in is not available for ${client.policy.branding.name}.`, 'FORBIDDEN');
  if (client.policy.signup !== 'open') throw jsonError(403, `${client.policy.branding.name} does not accept new accounts.`, 'FORBIDDEN');
  const email = field(body, 'email').trim().toLowerCase();
  const password = field(body, 'password');
  const name = field(body, 'name').trim();
  const resource = field(body, 'resource');
  if (!email || !password || !name) throw jsonError(400, 'Name, email and password are required.', 'invalid_request');
  if (isNoEmail(email)) throw jsonError(400, 'Use a real email address.', 'invalid_request');
  if (name.length > 80) throw jsonError(400, 'Names are 1–80 characters.', 'invalid_request');
  if (password.length < 8 || password.length > 128) throw jsonError(400, 'Passwords are 8–128 characters.', 'invalid_request');
  const ip = endUserIp(req);
  await enforceRateLimit(`v1:sign-up:ip:${ip}`, 60 * 60, 40);

  const existingEmail = await resolveLoginEmail(email);
  const existing = existingEmail ? await findUserByEmail(existingEmail) : null;
  if (existing) {
    // Do not say whether the email is taken. If it is unverified, send another link.
    if (!existing.emailVerified) {
      await auth.api.sendVerificationEmail({ body: { email: existingEmail! }, asResponse: true }).catch(() => {});
    }
    return { ok: true as const };
  }

  const { oauthQuery } = await startAuthorization(client, resource, ip);
  const res = await callAuth('/api/auth/sign-up/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, email, password, oauth_query: oauthQuery }),
    ip,
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { message?: string; code?: string };
    if (res.status === 403) throw jsonError(403, json.message || 'Sign-up is not available.', json.code || 'FORBIDDEN');
    throw jsonError(400, json.message || 'Unable to create the account.', json.code || 'invalid_request');
  }
  return { ok: true as const };
  });
}

export async function headlessRequestVerification(req: Request) {
  const body = await readJson(req);
  const client = await authenticateConfidentialClient(req, body);
  return withClient(client.clientId, client.policy, async () => {
  const email = field(body, 'email').trim().toLowerCase();
  if (!email) throw jsonError(400, 'Email is required.', 'invalid_request');
  await enforceRateLimit(`v1:verify:ip:${endUserIp(req)}`, 60 * 60, 40);
  const canonical = (await resolveLoginEmail(email)) ?? email;
  await auth.api.sendVerificationEmail({ body: { email: canonical } }).catch(() => {});
  return { ok: true as const };
  });
}

/** Consume a verification token issued by better-auth. */
export async function headlessVerifyEmail(req: Request) {
  const url = new URL(req.url);
  const body = req.method === 'POST' ? await readJson(req) : {};
  const token = field(body, 'token') || url.searchParams.get('token') || '';
  if (!token) throw jsonError(400, 'A verification token is required.', 'invalid_request');
  try {
    const res = await auth.api.verifyEmail({ query: { token }, asResponse: true });
    if (!res.ok) throw jsonError(400, 'This verification link is invalid or has expired.', 'INVALID_TOKEN');
  } catch (error) {
    if (error instanceof HeadlessError) throw error;
    throw jsonError(400, 'This verification link is invalid or has expired.', 'INVALID_TOKEN');
  }
  return { ok: true as const };
}

export async function headlessRequestPasswordReset(req: Request) {
  const body = await readJson(req);
  const client = await authenticateConfidentialClient(req, body);
  return withClient(client.clientId, client.policy, async () => {
  const email = field(body, 'email').trim().toLowerCase();
  if (!email) throw jsonError(400, 'Email is required.', 'invalid_request');
  await enforceRateLimit(`v1:reset:ip:${endUserIp(req)}`, 60 * 60, 5);
  await enforceRateLimit(`v1:reset:email:${email}`, 60 * 60, 5);
  const redirectTo = client.policy.branding.resetUrl || client.policy.branding.appUrl || `${ISSUER}/reset-password`;
  const canonical = (await resolveLoginEmail(email)) ?? email;
  const send = () => auth.api.requestPasswordReset({ body: { email: canonical, redirectTo } });
  await (canonical === email ? send() : withAliasDelivery(email, send)).catch(() => {});
  return { ok: true as const };
  });
}

/** List the verified email addresses belonging to the identity behind a fresh product access token. */
export async function headlessListEmailAliases(req: Request) {
  const { userId } = await freshBearerUser(req);
  const emails = await listAliases(userId);
  return { emails, has_email: emails.length > 0 };
}

/** Send a short-lived OTP to a new address before it is attached to this product identity. */
export async function headlessRequestEmailAlias(req: Request) {
  const body = await readJson(req);
  const { userId } = await freshBearerUser(req);
  const email = field(body, 'email').trim().toLowerCase();
  await startAliasVerification(userId, email, async (code, target) => {
    await sendEmail(target, 'otp', code, currentProductId());
  }).catch((error: unknown) => {
    throw jsonError(400, error instanceof Error ? error.message : 'Unable to start email verification.', 'INVALID_EMAIL');
  });
  return { ok: true as const };
}

/** Attach an address after its OTP has been verified. */
export async function headlessVerifyEmailAlias(req: Request) {
  const body = await readJson(req);
  const { userId } = await freshBearerUser(req);
  const email = field(body, 'email').trim().toLowerCase();
  const code = field(body, 'code');
  if (!email || !code) throw jsonError(400, 'Email and verification code are required.', 'invalid_request');
  try {
    const alias = await verifyAlias(userId, email, code);
    return { ok: true as const, email: alias };
  } catch (error: unknown) {
    throw jsonError(400, error instanceof Error ? error.message : 'Unable to verify email.', 'INVALID_EMAIL_CODE');
  }
}

/** Remove one address. The final address requires a fresh session plus explicit acknowledgement. */
export async function headlessRemoveEmailAlias(req: Request) {
  const body = await readJson(req);
  const { userId } = await freshBearerUser(req);
  const id = field(body, 'id');
  if (!id) throw jsonError(400, 'Email address id is required.', 'invalid_request');
  try {
    const emails = await removeAlias(userId, id, { acknowledgeLastEmail: body.acknowledgeLastEmail === true });
    return { ok: true as const, emails, has_email: emails.length > 0 };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unable to remove email.';
    throw jsonError(message.includes('final email') ? 403 : 400, message, message.includes('final email') ? 'acknowledge_last_email_required' : 'INVALID_EMAIL');
  }
}

/** Exchange a fresh product token for a one-use hosted account-settings session. */
export async function headlessAccountHandoff(req: Request) {
  const { userId } = await freshBearerUser(req);
  const token = await createAccountHandoff(userId);
  const clientId = productAccountClientId();
  return { url: `${ISSUER}/account/handoff?token=${encodeURIComponent(token)}&client_id=${encodeURIComponent(clientId)}` };
}

export async function headlessResetPassword(req: Request) {
  const body = await readJson(req);
  // The token is proof enough; still require a confidential client so this is not a public brute-force surface.
  const client = await authenticateConfidentialClient(req, body);
  return withClient(client.clientId, client.policy, async () => {
  const token = field(body, 'token');
  const password = field(body, 'new_password') || field(body, 'password');
  if (!token || !password) throw jsonError(400, 'A reset token and a new password are required.', 'invalid_request');
  if (password.length < 8 || password.length > 128) throw jsonError(400, 'Passwords are 8–128 characters.', 'invalid_request');
  const res = await auth.api.resetPassword({ body: { token, newPassword: password }, asResponse: true });
  if (!res.ok) throw jsonError(400, 'This reset link is invalid or has expired.', 'INVALID_TOKEN');
  return { ok: true as const };
  });
}

/**
 * Start a social sign-in in the browser: validate the client and PKCE request, then redirect straight to the
 * provider. No Vertile page is shown. After the provider returns, Vertile issues a code and redirects to the
 * product's callback; the auth route strips any Vertile session cookie on the way out.
 */
export async function headlessSocialAuthorize(req: Request) {
  const url = new URL(req.url);
  const clientId = url.searchParams.get('client_id') ?? '';
  const provider = url.searchParams.get('provider') ?? '';
  const redirectUri = url.searchParams.get('redirect_uri') ?? '';
  const state = url.searchParams.get('state') ?? '';
  const challenge = url.searchParams.get('code_challenge') ?? '';
  const method = url.searchParams.get('code_challenge_method') ?? 'S256';
  const resource = url.searchParams.get('resource') ?? '';
  const scope = url.searchParams.get('scope') ?? HEADLESS_SCOPES;
  await enforceRateLimit(`v1:social:ip:${clientIp(req)}`, 60, 20);

  const loaded = await loadRegisteredClient(clientId);
  if (!loaded) throw jsonError(400, 'Unknown app.', 'invalid_client');
  if (!loaded.row.redirectUris?.includes(redirectUri)) throw jsonError(400, 'invalid redirect uri', 'invalid_request');
  if (!provider || !loaded.policy.providers.includes(provider) || provider === 'email') {
    throw jsonError(403, `${provider || 'this'} sign-in is not available for ${loaded.policy.branding.name}.`, 'FORBIDDEN');
  }
  if (!challenge || method !== 'S256') throw jsonError(400, 'PKCE (S256) is required.', 'invalid_request');

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    scope,
    state,
    code_challenge: challenge,
    code_challenge_method: method,
  });
  if (resource) params.set('resource', resource);
  const authorize = await callAuth(`/api/auth/oauth2/authorize?${params}`);
  const login = authorize.headers.get('location');
  if (!login || authorize.status !== 302) throw jsonError(500, 'Unable to start sign-in.', 'server_error');
  const loginUrl = new URL(login, ISSUER);
  const oauthQuery = loginUrl.search.slice(1);
  const social = await callAuth('/api/auth/sign-in/social', {
    ip: clientIp(req),
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider, oauth_query: oauthQuery, callbackURL: '/', errorCallbackURL: loginUrl.pathname + loginUrl.search }),
  });
  const target = ((await social.json().catch(() => ({}))) as { url?: string }).url ?? social.headers.get('location');
  if (!target) {
    if (social.status >= 400) throw jsonError(social.status, `${provider} sign-in is not available.`, 'FORBIDDEN');
    throw jsonError(500, 'Unable to start social sign-in.', 'server_error');
  }
  const headers = new Headers({ location: new URL(target, ISSUER).toString() });
  for (const cookie of social.headers.getSetCookie()) headers.append('set-cookie', cookie);
  return new Response(null, { status: 302, headers });
}

/**
 * Delete the signed-in user's Vertile account (in-app account deletion, App Store guideline 5.1.1(v)). No client
 * secret: possession of the user's own valid access token authorises deleting that user.
 */
export async function headlessDeleteAccount(req: Request) {
  const header = req.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) throw jsonError(401, 'An access token is required.', 'invalid_token');
  // Access tokens are JWTs signed with this service's own keys, with aud = a product API (VALID_AUDIENCES). ID tokens
  // (aud = client_id) are not accepted.
  const audiences = list(process.env.VALID_AUDIENCES);
  let userId: string | undefined;
  try {
    const { payload } = await jwtVerify(token, createLocalJWKSet(await auth.api.getJwks()), {
      issuer: ISSUER,
      audience: audiences.length ? audiences : `${ISSUER}/api/auth`,
    });
    userId = payload.sub;
  } catch {
    // Signature, issuer, audience or expiry failed.
  }
  if (!userId) throw jsonError(401, 'Invalid or expired access token.', 'invalid_token');
  const ctx = await auth.$context;
  // Removes sessions, linked accounts (password hash, social tokens) and the user. OAuth access and refresh tokens and
  // consents cascade from the user row (lib/schema.ts). Password-reset tokens hold the user id as their value.
  await ctx.internalAdapter.deleteUser(userId);
  await db.delete(verification).where(eq(verification.value, userId));
  return { ok: true as const };
}

export function errorResponse(err: unknown): Response {
  if (err instanceof HeadlessError) {
    return Response.json({ error: err.message, code: err.code }, { status: err.status, headers: { 'cache-control': 'no-store' } });
  }
  console.error(err);
  return Response.json({ error: 'Something went wrong. Please try again.', code: 'server_error' }, { status: 500, headers: { 'cache-control': 'no-store' } });
}

export function ok(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
}
