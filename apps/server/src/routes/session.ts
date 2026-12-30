import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import type { AppEnv } from '../context';
import { auth } from '../auth';
import { ACCOUNT_DELETED } from '../lib/account';
import { audited } from '../lib/audit';
import { clientIp } from '../../../classes-server/audit-core.mjs';
import {
  accountEmailsAuthorizeUrl,
  accountHandoffUrl,
  SessionError,
  WEB_ORIGIN,
  exchangeSocialCode,
  mobileAccountEmailsUrl,
  provisionFromAccessToken,
  requestPasswordReset,
  requestVerification,
  resetPassword,
  refreshTokens,
  revokeToken,
  setLocalSession,
  signInWithPassword,
  emailLoginStep,
  signInWithEmailCode,
  signUpWithPassword,
  socialAuthorizeUrl,
  verifyEmail,
} from '../lib/vertile-session';

// Public session routes: the product UI posts here. Registered before the sign-in middleware.

const b64url = (buf: Buffer) => buf.toString('base64url');
const ACCOUNT_EMAILS_COOKIE = 'stemina.account-emails';

type AccountEmailsFlow = { state: string; verifier: string; userId: string };

function signAccountEmailsFlow(flow: AccountEmailsFlow) {
  const value = b64url(Buffer.from(JSON.stringify(flow)));
  const signature = createHmac('sha256', process.env.BETTER_AUTH_SECRET ?? '').update(value).digest('base64url');
  return `${value}.${signature}`;
}

function readAccountEmailsFlow(value: string): AccountEmailsFlow | null {
  const [payload, signature] = value.split('.');
  if (!payload || !signature) return null;
  const expected = createHmac('sha256', process.env.BETTER_AUTH_SECRET ?? '').update(payload).digest('base64url');
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const flow = JSON.parse(Buffer.from(payload, 'base64url').toString()) as AccountEmailsFlow;
    return flow && typeof flow.state === 'string' && typeof flow.verifier === 'string' && typeof flow.userId === 'string' ? flow : null;
  } catch {
    return null;
  }
}

function accountEmailsCookie(value: string, maxAge: number) {
  return `${ACCOUNT_EMAILS_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${WEB_ORIGIN.startsWith('https:') ? '; Secure' : ''}`;
}

function field(body: Record<string, unknown>, key: string) {
  const value = body[key];
  return typeof value === 'string' ? value : '';
}

async function jsonBody(c: { req: { json: () => Promise<unknown> } }) {
  try {
    const value = await c.req.json();
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function wantsTokens(c: { req: { query: (k: string) => string | undefined } }, body: Record<string, unknown>) {
  return body.tokens === true || c.req.query('tokens') === '1';
}

export const session = new Hono<AppEnv>();

session.onError((err, c) => {
  if (err instanceof SessionError) return c.json({ error: err.message, code: err.code }, err.status as 400);
  console.error(err);
  return c.json({ error: 'Something went wrong. Please try again.', code: 'server_error' }, 500);
});

for (const action of ['email-intent', 'send-code'] as const) {
  session.post('/' + action, async c => c.json(await emailLoginStep(action, field(await jsonBody(c), 'email').trim().toLowerCase(), clientIp(c.req.raw.headers))));
}

// Audited: a failed attempt is recorded here (with the reason code, never the email or password). A web sign-in that
// works is recorded as `auth.login` when better-auth creates the session (auth.ts); a phone sign-in has no local
// session, so it is recorded as `auth.token_login`.
session.post('/sign-in', audited({
  action: (ctx) => (ctx.error ? 'auth.login_failed' : wantsTokens({ req: { query: (k) => ctx.query?.[k] } }, ctx.body ?? {}) ? 'auth.token_login' : null),
  record: { method: ({ body }) => (body && 'otp' in body ? 'email-code' : 'password') },
}, async (c) => {
  const body = await jsonBody(c);
  const ip = clientIp(c.req.raw.headers);
  if ('otp' in body) return signInWithEmailCode(c, field(body, 'email').trim().toLowerCase(), field(body, 'otp'), wantsTokens(c, body), ip);
  return signInWithPassword(c, field(body, 'email').trim().toLowerCase(), field(body, 'password'), wantsTokens(c, body), ip);
}));

session.post('/sign-up', async (c) => {
  const body = await jsonBody(c);
  return c.json(await signUpWithPassword(field(body, 'email').trim().toLowerCase(), field(body, 'password'), field(body, 'name').trim(), clientIp(c.req.raw.headers)));
});

session.post('/request-verification', async (c) => {
  const body = await jsonBody(c);
  return c.json(await requestVerification(field(body, 'email').trim().toLowerCase(), clientIp(c.req.raw.headers)));
});

session.post('/verify-email', async (c) => {
  const body = await jsonBody(c);
  return c.json(await verifyEmail(field(body, 'token') || c.req.query('token') || '', clientIp(c.req.raw.headers)));
});

session.post('/request-password-reset', async (c) => {
  const body = await jsonBody(c);
  return c.json(await requestPasswordReset(field(body, 'email').trim().toLowerCase(), clientIp(c.req.raw.headers)));
});

session.post('/reset-password', async (c) => {
  const body = await jsonBody(c);
  return c.json(await resetPassword(field(body, 'token'), field(body, 'new_password') || field(body, 'password'), clientIp(c.req.raw.headers)));
});

session.post('/refresh', async (c) => {
  const body = await jsonBody(c);
  return c.json(await refreshTokens(field(body, 'refresh_token')));
});

session.post('/revoke', async (c) => {
  const body = await jsonBody(c);
  await revokeToken(field(body, 'refresh_token') || field(body, 'token'));
  return c.json({ ok: true });
});

/** Re-authenticate the current Play session before opening Vertile's hosted email settings. */
session.post('/account-emails', async (c) => {
  const token = c.req.header('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return c.json({ error: 'Sign in again to manage your sign-in emails.', code: 'SIGNED_OUT' }, 401);
  const url = await mobileAccountEmailsUrl(token);
  c.header('Cache-Control', 'private, no-store');
  return c.json({ url });
});

session.get('/account-emails', async (c) => {
  // This endpoint is for the web cookie flow. Mobile must POST with its own bearer so a browser's last identity can
  // never be used for a different app account.
  if (c.req.query('mode') === 'mobile') {
    return c.json({ error: 'The mobile account-settings link must be requested by the signed-in app.', code: 'SIGNED_OUT' }, 401);
  }
  const current = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!current) return c.redirect(`${WEB_ORIGIN}/sign-in?error=${encodeURIComponent('Sign in to manage your sign-in emails.')}`, 302);
  const state = b64url(randomBytes(16));
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash('sha256').update(verifier).digest());
  const { url } = accountEmailsAuthorizeUrl(challenge, state);
  const signed = signAccountEmailsFlow({ state, verifier, userId: current.user.id });
  c.header('Set-Cookie', accountEmailsCookie(signed, 600), { append: true });
  return c.redirect(url, 302);
});

session.get('/account-emails/callback', async (c) => {
  const raw = (c.req.header('cookie') ?? '')
    .split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith(`${ACCOUNT_EMAILS_COOKIE}=`))
    ?.slice(ACCOUNT_EMAILS_COOKIE.length + 1);
  c.header('Set-Cookie', accountEmailsCookie('', 0), { append: true });
  const state = c.req.query('state') ?? '';
  const code = c.req.query('code') ?? '';
  let flow: AccountEmailsFlow | null = null;
  try { flow = raw ? readAccountEmailsFlow(decodeURIComponent(raw)) : null; } catch { flow = null; }
  const fail = (reason: string) => c.redirect(`${WEB_ORIGIN}/sign-in?error=${encodeURIComponent(reason)}`, 302);
  if (!flow || flow.state !== state || !code) return fail('Account re-authentication did not finish. Please try again.');
  const current = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!current || current.user.id !== flow.userId) return fail('Your Play session expired. Sign in again to manage your sign-in emails.');
  try {
    const redirectUri = `${WEB_ORIGIN}/api/session/account-emails/callback`;
    const tokens = await exchangeSocialCode(code, flow.verifier, redirectUri);
    const userId = await provisionFromAccessToken(tokens.access_token, tokens.user?.id);
    if (userId !== flow.userId) return fail('Sign in with the same account you already use for Play.');
    const handoff = await accountHandoffUrl(tokens.access_token);
    if (!handoff) return fail('The sign-in service did not return a valid account settings link. Please try again.');
    return c.redirect(handoff, 302);
  } catch (err) {
    return fail(err instanceof SessionError ? err.message : 'Account re-authentication did not finish. Please try again.');
  }
});

session.get('/social/google', async (c) => {
  const next = c.req.query('next') || '/home';
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash('sha256').update(verifier).digest());
  const state = b64url(randomBytes(16));
  const { url, redirectUri } = socialAuthorizeUrl('google', next, challenge, state);
  const payload = encodeURIComponent(JSON.stringify({ verifier, state, next, redirectUri }));
  c.header('Set-Cookie', `stemina.social=${payload}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`, { append: true });
  return c.redirect(url, 302);
});

session.get('/social/callback', async (c) => {
  const code = c.req.query('code') ?? '';
  const state = c.req.query('state') ?? '';
  const error = c.req.query('error');
  const raw = (c.req.header('cookie') ?? '')
    .split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith('stemina.social='))
    ?.slice('stemina.social='.length);
  c.header('Set-Cookie', 'stemina.social=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0', { append: true });
  const fail = (reason: string) => c.redirect(`${WEB_ORIGIN}/sign-in?error=${encodeURIComponent(reason)}`);
  if (error || !code || !raw) return fail('Sign-in did not finish. Please try again.');
  let stored: { verifier: string; state: string; next: string; redirectUri: string };
  try {
    stored = JSON.parse(decodeURIComponent(raw)) as typeof stored;
  } catch {
    return fail('Sign-in did not finish. Please try again.');
  }
  if (stored.state !== state) return fail('Sign-in did not finish. Please try again.');
  try {
    const tokens = await exchangeSocialCode(code, stored.verifier, stored.redirectUri);
    await setLocalSession(c, await provisionFromAccessToken(tokens.access_token, tokens.user?.id));
    const next = stored.next.startsWith('/') ? stored.next : '/home';
    return c.redirect(`${WEB_ORIGIN}${next}`, 302);
  } catch (err) {
    // The web sign-in screen shows its own text for ?code=ACCOUNT_DELETED.
    if (err instanceof SessionError && err.code === ACCOUNT_DELETED) return c.redirect(`${WEB_ORIGIN}/sign-in?error=${encodeURIComponent(err.message)}&code=${ACCOUNT_DELETED}`);
    if (err instanceof SessionError) return fail(err.message);
    return fail('Sign-in did not finish. Please try again.');
  }
});
