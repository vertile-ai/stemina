import { APIError } from 'better-auth';
import type { Context } from 'hono';
import { AUTH_URL, VERTILE_AUTH_URL, WEB_ORIGIN, auth, provisionVertileUser, verifyVertileToken, vertileName, type VertileUserinfo } from '../auth';
import { isProduction } from '../env';
import { ACCOUNT_DELETED, ACCOUNT_DELETED_MESSAGE, isDeleted } from './account';

// Talk to Vertile's headless API as the stemina-web confidential client, then set Stemina's own session cookie
// (web/desktop) or return the tokens (phone app). Vertile never sets a cookie on the user's browser.

const CLIENT_ID = 'stemina-web';

type TokenSet = {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  token_type?: string;
  expires_in?: number;
  user?: { id: string; email?: string; name?: string; email_verified?: boolean; product_id?: unknown };
};

type VertileError = { error?: string; error_description?: string; code?: string; message?: string };

export class SessionError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

function secret() {
  const value = process.env.VERTILE_CLIENT_SECRET ?? '';
  if (!value) throw new SessionError('Stemina is not configured to talk to the account service.', 500, 'server_error');
  return value;
}

/** `ip` is the learner's address: Vertile rate-limits by it (`x-end-user-ip`) instead of this server's address. */
async function vertile(path: string, body: Record<string, unknown>, ip?: string | null, method: 'GET' | 'POST' = 'POST') {
  const res = await fetch(`${VERTILE_AUTH_URL}/api/v1/${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      authorization: `Basic ${Buffer.from(`${CLIENT_ID}:${secret()}`).toString('base64')}`,
      ...(ip ? { 'x-end-user-ip': ip } : {}),
    },
    body: method === 'POST' ? JSON.stringify({ ...body, resource: AUTH_URL }) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as TokenSet & VertileError;
  return { status: res.status, json };
}

async function signCookieValue(value: string, key: string) {
  const cryptoKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(value));
  const b64 = btoa(String.fromCharCode(...new Uint8Array(signature)));
  return encodeURIComponent(`${value}.${b64}`);
}

/** Create a Stemina better-auth session and attach its cookie to this response. */
export async function setLocalSession(c: Context, userId: string) {
  const ctx = await auth.$context;
  // auth.ts refuses a session to a deleted account; say so instead of a server error.
  const session = await ctx.internalAdapter.createSession(userId).catch((error: unknown) => {
    if (isAccountDeletedError(error)) throw accountDeleted();
    throw error;
  });
  if (!session) throw new SessionError('Unable to start a session.', 500, 'server_error');
  const cookie = ctx.authCookies.sessionToken;
  const maxAge = ctx.sessionConfig.expiresIn;
  const signed = await signCookieValue(session.token, ctx.secret);
  const parts = [`${cookie.name}=${signed}`, 'Path=/', 'HttpOnly', `SameSite=${cookie.attributes.sameSite ?? 'Lax'}`];
  if (cookie.attributes.secure) parts.push('Secure');
  if (maxAge) parts.push(`Max-Age=${maxAge}`);
  c.header('Set-Cookie', parts.join('; '), { append: true });
}

const accountDeleted = () => new SessionError(ACCOUNT_DELETED_MESSAGE, 403, ACCOUNT_DELETED);
const isAccountDeletedError = (error: unknown) => error instanceof APIError && (error.body as { code?: string } | undefined)?.code === ACCOUNT_DELETED;

async function provisionFromTokens(tokens: TokenSet) {
  return provisionFromAccessToken(tokens.access_token, tokens.user?.id);
}


export async function provisionFromAccessToken(accessToken: string, sub?: string) {
  const identity = await vertileUserinfo(accessToken);
  if (!identity || identity.product_id !== 'stemina-play')
    throw new SessionError('Sign-in did not finish for Stemina Play.', 401, 'INVALID_PRODUCT');
  const identitySub = typeof identity.sub === 'string' ? identity.sub : undefined;
  if (sub && identitySub && sub !== identitySub)
    throw new SessionError('Sign-in subject did not match the Stemina Play identity.', 401, 'INVALID_SUBJECT');
  const resolved = sub || identitySub;
  if (!resolved) throw new SessionError('Sign-in did not finish.', 401, 'INVALID_EMAIL_OR_PASSWORD');
  const userId = await provisionVertileUser(accessToken, resolved, identity);
  if (!userId) throw new SessionError('Verify your email first. We sent you a new link.', 403, 'EMAIL_NOT_VERIFIED');
  return userId;
}

async function vertileUserinfo(accessToken: string) {
  const res = await fetch(`${VERTILE_AUTH_URL}/api/auth/oauth2/userinfo`, { headers: { authorization: `Bearer ${accessToken}` } });
  return res.ok ? ((await res.json()) as VertileUserinfo) : null;
}

/** Validate a phone token for this API before creating a one-use hosted account-settings handoff. */
export async function mobileAccountEmailsUrl(accessToken: string) {
  const verified = await verifyVertileToken(accessToken);
  if (!verified?.payload.sub || verified.payload.product_id !== 'stemina-play') {
    throw new SessionError('Your mobile sign-in expired. Sign in again to manage your sign-in emails.', 401, 'INVALID_TOKEN');
  }
  if (await isDeleted(await provisionFromAccessToken(accessToken, verified.payload.sub))) throw accountDeleted();
  const url = await accountHandoffUrl(accessToken);
  if (!url) throw new SessionError('The sign-in service did not return a valid account settings link. Please try again.', 502, 'INVALID_HANDOFF');
  return url;
}


export async function emailLoginStep(action: 'email-intent' | 'send-code', email: string, ip?: string | null) {
  if (!email || email.length > 320) throw new SessionError('Enter a valid email address.', 400);
  const localPassword = !isProduction && action === 'email-intent' &&
    (await (await auth.$context).internalAdapter.findUserByEmail(email, { includeAccounts: true }))?.accounts.some(a => a.providerId === 'credential' && a.password);
  const remote = await vertile(action, { email }, ip).catch(error => {
    if (localPassword) return null;
    throw error;
  });
  if (!remote || (localPassword && remote.status >= 400)) return { methods: ['password'], resource: AUTH_URL };
  if (action === 'email-intent' && remote.status === 200) {
    const methods = (remote.json as TokenSet & { methods: string[] }).methods;
    return { methods: localPassword ? [...new Set([...methods, 'password'])] : methods, resource: AUTH_URL };
  }
  if (remote.status >= 400) throw new SessionError(remote.json.message || remote.json.error || 'Could not continue.', remote.status);
  return remote.json;
}

export async function signInWithEmailCode(c: Context, email: string, otp: string, tokens: boolean, ip?: string | null) {
  if (!/^\d{6}$/.test(otp)) throw new SessionError('Enter the six-digit email code.', 400);
  const remote = await vertile('sign-in', { email, otp }, ip);
  if (!remote.json.access_token) throw new SessionError(remote.json.error || 'Invalid or expired email code.', remote.status >= 400 ? remote.status : 401);
  if (tokens) return c.json(remote.json);
  await setLocalSession(c, await provisionFromTokens(remote.json));
  return c.json({ ok: true });
}

/** Try Vertile, and outside production fall back to a seeded local email/password sign-in. */
export async function signInWithPassword(c: Context, email: string, password: string, tokensForClient: boolean, ip?: string | null) {
  if (!email || !password) throw new SessionError('Email and password are required.', 400, 'invalid_request');
  const remote = await vertile('sign-in', { email, password }, ip).catch((err) => {
    if (isProduction) throw err;
    return null;
  });
  if (remote?.status === 200 && remote.json.access_token) {
    if (tokensForClient) return c.json(remote.json);
    await setLocalSession(c, await provisionFromTokens(remote.json));
    return c.json({ ok: true });
  }
  if (remote?.status === 403 && remote.json.code === 'EMAIL_NOT_VERIFIED') {
    throw new SessionError(remote.json.error || 'Verify your email first. We sent you a new link.', 403, 'EMAIL_NOT_VERIFIED');
  }
  if (!isProduction) {
    const local = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
    if (local.status === 403 && ((await local.clone().json().catch(() => null)) as { code?: string } | null)?.code === ACCOUNT_DELETED) throw accountDeleted();
    if (local.ok) {
      const setCookie = local.headers.getSetCookie();
      for (const cookie of setCookie) c.header('Set-Cookie', cookie, { append: true });
      if (tokensForClient) throw new SessionError('This development sign-in is for the web app. Use your Stemina account on the phone.', 401, 'INVALID_EMAIL_OR_PASSWORD');
      return c.json({ ok: true });
    }
  }
  throw new SessionError(remote?.json.error || 'Invalid email or password.', remote?.status === 429 ? 429 : 401, (remote?.json.code as string) || 'INVALID_EMAIL_OR_PASSWORD');
}

export async function signUpWithPassword(email: string, password: string, name: string, ip?: string | null) {
  if (!email || !password || !name) throw new SessionError('Name, email and password are required.', 400, 'invalid_request');
  const remote = await vertile('sign-up', { email, password, name: vertileName(name, email) }, ip);
  if (remote.status >= 400 && remote.status !== 200) {
    throw new SessionError(remote.json.error || remote.json.message || 'Unable to create the account.', remote.status, remote.json.code);
  }
  return { ok: true as const };
}

export async function requestVerification(email: string, ip?: string | null) {
  if (!email) throw new SessionError('Email is required.', 400, 'invalid_request');
  await vertile('request-verification', { email }, ip);
  return { ok: true as const };
}

export async function verifyEmail(token: string, ip?: string | null) {
  if (!token) throw new SessionError('A verification token is required.', 400, 'invalid_request');
  const remote = await vertile('verify-email', { token }, ip);
  if (!remote.status || remote.status >= 400) throw new SessionError(remote.json.error || 'This verification link is invalid or has expired.', 400, 'INVALID_TOKEN');
  return { ok: true as const };
}

export async function requestPasswordReset(email: string, ip?: string | null) {
  if (!email) throw new SessionError('Email is required.', 400, 'invalid_request');
  await vertile('request-password-reset', { email }, ip);
  return { ok: true as const };
}

export async function resetPassword(token: string, password: string, ip?: string | null) {
  if (!token || !password) throw new SessionError('A reset token and a new password are required.', 400, 'invalid_request');
  const remote = await vertile('reset-password', { token, new_password: password }, ip);
  if (remote.status >= 400) throw new SessionError(remote.json.error || 'This reset link is invalid or has expired.', remote.status, remote.json.code);
  return { ok: true as const };
}

export async function refreshTokens(refreshToken: string) {
  if (!refreshToken) throw new SessionError('A refresh token is required.', 400, 'invalid_request');
  const res = await fetch(`${VERTILE_AUTH_URL}/api/auth/oauth2/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: CLIENT_ID,
      client_secret: secret(),
      resource: AUTH_URL,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as TokenSet & VertileError;
  if (!res.ok) throw new SessionError(json.error_description || json.error || 'Unable to refresh the session.', res.status, json.error);
  return json;
}

export async function revokeToken(token: string) {
  if (!token) return;
  await fetch(`${VERTILE_AUTH_URL}/api/auth/oauth2/revoke`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token, client_id: CLIENT_ID, client_secret: secret() }),
  }).catch(() => {});
}

/** Start a social sign-in: set a short-lived PKCE cookie and redirect the browser to Vertile, which sends it on to the provider. */
export function socialAuthorizeUrl(provider: string, next: string, challenge: string, state: string) {
  const redirectUri = `${WEB_ORIGIN}/api/session/social/callback`;
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    provider,
    redirect_uri: redirectUri,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    resource: AUTH_URL,
    scope: 'openid profile email offline_access',
  });
  return { url: `${VERTILE_AUTH_URL}/api/v1/social/authorize?${params}`, redirectUri, next };
}

/** Start a browser re-authentication for hosted Vertile account settings. The access token stays server-side. */
export function accountEmailsAuthorizeUrl(challenge: string, state: string) {
  const redirectUri = `${WEB_ORIGIN}/api/session/account-emails/callback`;
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    resource: AUTH_URL,
    scope: 'openid profile email offline_access',
    prompt: 'login',
  });
  return { url: `${VERTILE_AUTH_URL}/api/auth/oauth2/authorize?${params}`, redirectUri };
}

export async function exchangeSocialCode(code: string, verifier: string, redirectUri: string) {
  const res = await fetch(`${VERTILE_AUTH_URL}/api/auth/oauth2/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
      client_id: CLIENT_ID,
      client_secret: secret(),
      resource: AUTH_URL,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as TokenSet & VertileError;
  if (!res.ok || !json.access_token) throw new SessionError(json.error_description || json.error || 'Sign-in did not finish.', res.status || 401, json.error);
  return json;
}

/** Exchange a fresh product token for a hosted account settings URL, validating the issuer response first. */
export async function accountHandoffUrl(accessToken: string) {
  const response = await fetch(`${VERTILE_AUTH_URL}/api/v1/account/handoff`, {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: '{}',
  }).catch(() => null);
  if (response && (response.status === 401 || response.status === 403)) {
    // A valid-but-stale mobile token must return through the app's normal sign-in/refresh path; never fall back to
    // an anonymous browser account page that could belong to another identity.
    throw new SessionError('Your sign-in is no longer fresh. Sign in again to manage your sign-in emails.', 401, 'STALE_TOKEN');
  }
  if (!response?.ok) return null;
  const body = await response.json().catch(() => null) as { url?: unknown } | null;
  if (!body || typeof body.url !== 'string') return null;
  try {
    const url = new URL(body.url);
    if (url.origin !== VERTILE_AUTH_URL || url.pathname !== '/account/handoff') return null;
    if (!url.searchParams.get('token') || url.searchParams.get('client_id') !== CLIENT_ID) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export { WEB_ORIGIN };
