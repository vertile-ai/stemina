import { oauthProvider } from '@better-auth/oauth-provider';
import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { eq } from 'drizzle-orm';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthEndpoint, createAuthMiddleware } from 'better-auth/api';
import { emailOTP, jwt } from 'better-auth/plugins';
import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';
import { db, ensureProductDatabase } from './db';
import { firebasePhone } from './firebase-phone';
import { sendEmail } from './email';
import { checkEnvironment, isProduction, list } from './env';
import { getClientPolicy, parsePolicy, type ClientPolicy } from './policy';
import { currentProductId, productAccountClientId, productAllowsClient } from './product';
import { currentFlowClientId, currentRequestClient } from './request-client';
import { aliasDeliveryEmail, ensureAliases, isNoEmail, resolveLoginEmail } from './email-alias';
import { listAliases } from './email-alias';
import { takeRateLimit } from './rate-limit';
import { signInFlowFor, type IdentityFacts } from './sign-in-flow';
import * as schema from './schema';

// `next build` imports this module with NODE_ENV=production but without runtime secrets; check at runtime only.
if (process.env.NEXT_PHASE !== 'phase-production-build') checkEnvironment();

/** The OIDC issuer: the origin of BETTER_AUTH_URL, no trailing slash. Discovery, access tokens and ID tokens all
 *  carry exactly this value as `iss`. */
export const ISSUER = new URL(process.env.BETTER_AUTH_URL ?? 'http://localhost:4400').origin;
const env = process.env;

const EMAIL_VERIFICATION_TOKEN_TTL_SECONDS = 60 * 60;

async function createBoundEmailVerificationToken(userId: string, email: string, extra?: { updateTo?: string; requestType?: string }) {
  return new SignJWT({
    email: email.toLowerCase(),
    sub: userId,
    product_id: currentProductId(),
    purpose: 'email-verification',
    ...(extra?.updateTo ? { updateTo: extra.updateTo.toLowerCase() } : {}),
    ...(extra?.requestType ? { requestType: extra.requestType } : {}),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${EMAIL_VERIFICATION_TOKEN_TTL_SECONDS}s`)
    .sign(new TextEncoder().encode(env.BETTER_AUTH_SECRET));
}

async function originalVerificationPayload(token: string) {
  const { payload } = await jwtVerify(token, new TextEncoder().encode(env.BETTER_AUTH_SECRET), { algorithms: ['HS256'] });
  return {
    email: typeof payload.email === 'string' ? payload.email : undefined,
    updateTo: typeof payload.updateTo === 'string' ? payload.updateTo : undefined,
    requestType: typeof payload.requestType === 'string' ? payload.requestType : undefined,
  };
}

function verificationLink(url: string, token: string, verifyUrl?: string) {
  const original = new URL(url);
  const target = new URL(verifyUrl ?? url);
  target.searchParams.set('token', token);
  const callbackURL = original.searchParams.get('callbackURL');
  if (callbackURL) target.searchParams.set('callbackURL', callbackURL);
  return target.toString();
}

async function assertBoundEmailVerificationToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(env.BETTER_AUTH_SECRET), { algorithms: ['HS256'] });
    if (payload.purpose !== 'email-verification' || payload.product_id !== currentProductId()) throw new Error('invalid verification purpose');
    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') throw new Error('unbound verification token');
    const [owner] = await db.select({ id: schema.user.id, email: schema.user.email, emailVerified: schema.user.emailVerified }).from(schema.user).where(eq(schema.user.id, payload.sub)).limit(1);
    if (!owner || owner.emailVerified || owner.email.toLowerCase() !== payload.email.toLowerCase()) throw new Error('verification owner changed');
  } catch {
    throw forbidden('This verification link is invalid or has expired.');
  }
}

/** Social providers that have credentials in this environment. A client offers one only when its policy also lists
 *  it, so adding a provider is: set its env vars, then add its id to the client's policy (lib/clients.ts). */
const socialProviders = {
  ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && { google: { disableSignUp: currentProductId() === 'vertile-flags', clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } }),
  ...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && { github: { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET } }),
  ...(env.APPLE_CLIENT_ID &&
    env.APPLE_CLIENT_SECRET && {
      apple: { clientId: env.APPLE_CLIENT_ID, clientSecret: env.APPLE_CLIENT_SECRET, appBundleIdentifier: env.APPLE_APP_BUNDLE_IDENTIFIER || undefined },
    }),
  ...(env.MICROSOFT_CLIENT_ID &&
    env.MICROSOFT_CLIENT_SECRET && {
      microsoft: { clientId: env.MICROSOFT_CLIENT_ID, clientSecret: env.MICROSOFT_CLIENT_SECRET, tenantId: env.MICROSOFT_TENANT_ID || 'common' },
    }),
};
export const enabledSocialProviders = Object.keys(socialProviders);

type HookCtx = { context: { adapter: { findOne: <T>(q: { model: string; where: { field: string; value: string }[] }) => Promise<T | null> } } };

async function loadClient(ctx: HookCtx, clientId: string | null | undefined) {
  if (!clientId) return null;
  const client = await ctx.context.adapter.findOne<{ clientId: string; redirectUris: string[]; metadata: unknown }>({
    model: 'oauthClient',
    where: [{ field: 'clientId', value: clientId }],
  });
  if (!client || !productAllowsClient(currentProductId(), clientId)) return null;
  const policy = parsePolicy(client.metadata);
  return policy?.productId === currentProductId() ? client : null;
}

const forbidden = (message: string) => new APIError('FORBIDDEN', { message });

const otpSend = '/email-otp/send-verification-otp';
const otpLogin = '/sign-in/email-otp';
const emailIntent = '/email-intent';

/** Sign-in codes one address may receive per hour, across the hosted page and the headless API. Codes now also go to
 *  addresses without an account (otp-first), so this keeps the service from being used to flood someone's inbox. */
const OTP_SENDS_PER_EMAIL_PER_HOUR = 6;

type FoundIdentity = { user: { emailVerified: boolean }; accounts?: { providerId: string; password?: string | null }[] } | null;

function identityFacts(identity: FoundIdentity): IdentityFacts {
  if (!identity) return null;
  const linked = identity.accounts ?? [];
  return {
    emailVerified: !!identity.user.emailVerified,
    hasPassword: linked.some((account) => account.providerId === 'credential' && !!account.password),
    linkedProviders: linked.map((account) => account.providerId),
  };
}

async function currentProductPolicy(direct = false) {
  const flowId = await currentFlowClientId();
  // `direct`: without an OAuth flow, an email code for the hosted account pages' own sign-in (/account/sign-in), for an
  // existing identity under the product's account policy. It never creates an account.
  const id = flowId ?? (direct ? productAccountClientId() : null);
  if (!id) throw forbidden('Open sign-in from the product.');
  const productId = currentProductId();
  if (!productAllowsClient(productId, id))
    throw forbidden('Open sign-in from the product.');
  const policy = await getClientPolicy(id);
  if (!policy || policy.productId !== productId) throw forbidden('Unknown app.');
  return flowId ? policy : { ...policy, signup: 'closed' as const };
}

/**
 * Server-side enforcement of the Vertile client policy. Listed after oauthProvider so its hooks run after the
 * plugin has verified the signed `oauth_query`.
 */
const vertilePolicy = () =>
  ({
    id: 'vertile-policy',
    endpoints: {
      emailIntent: createAuthEndpoint(emailIntent, { method: 'POST', body: z.object({ email: z.string().trim().email().max(320), oauth_query: z.string().optional() }) }, async ctx => {
        const policy = await currentProductPolicy();
        if (isNoEmail(ctx.body.email.toLowerCase())) throw forbidden('This identity has no verified email address.');
        const email = (await resolveLoginEmail(ctx.body.email)) ?? ctx.body.email.toLowerCase();
        const identity = await ctx.context.internalAdapter.findUserByEmail(email, { includeAccounts: true });
        // The client's sign-in flow decides the methods (lib/sign-in-flow.ts). Under otp-first an address with no
        // account gets ['email-otp'], the same answer as an account that only uses email codes.
        const methods = signInFlowFor(policy).methods(identityFacts(identity), policy, enabledSocialProviders);
        return ctx.json({ methods });
      }),
    },
    hooks: {
      before: [
        {
          matcher: ctx => ctx.path === '/verify-email',
          handler: createAuthMiddleware(async ctx => {
            const token = typeof ctx.query?.token === 'string' ? ctx.query.token : '';
            await assertBoundEmailVerificationToken(token);
          }),
        },
        {
          matcher: ctx => ctx.path === otpSend || ctx.path === otpLogin,
          handler: createAuthMiddleware(async ctx => {
            const policy = await currentProductPolicy(true);
            if (!policy.providers.includes('email') || (ctx.path === otpSend && ctx.body.type !== 'sign-in'))
              throw forbidden('Email code sign-in is unavailable.');
            const email = String(ctx.body.email).toLowerCase();
            if (isNoEmail(email)) throw forbidden('This identity has no verified email address.');
            const canonical = await resolveLoginEmail(email);
            if (canonical) (ctx.body as { email: string }).email = canonical;
            const identity = await ctx.context.internalAdapter.findUserByEmail(canonical ?? email);
            const decision = signInFlowFor(policy).otp(identityFacts(identity), policy);
            if (!decision.allowed) throw forbidden(decision.reason);
            if (ctx.path === otpSend && !(await takeRateLimit(`otp-send:email:${canonical ?? email}`, 60 * 60, OTP_SENDS_PER_EMAIL_PER_HOUR)))
              throw new APIError('TOO_MANY_REQUESTS', { message: 'Too many codes were sent to this email. Try again later.' });
          }),
        },
        {
          matcher: ctx => ctx.path === '/request-password-reset' || ctx.path === '/send-verification-email',
          handler: createAuthMiddleware(async ctx => {
            const body = ctx.body as { email?: unknown };
            if (typeof body.email !== 'string') return;
            const canonical = await resolveLoginEmail(body.email);
            if (canonical) body.email = canonical;
          }),
        },
        {
          // Only the browser's own authorize request. The plugin re-enters /oauth2/authorize internally after a
          // sign-in, account choice or consent (with `authorizeSettings` set); those must not be rewritten again,
          // or `isolated` would loop back to the sign-in page forever.
          matcher: (ctx) => ctx.path === '/oauth2/authorize' && !(ctx as { authorizeSettings?: unknown }).authorizeSettings,
          handler: createAuthMiddleware(async (ctx) => {
            const query = ctx.query as Record<string, string | undefined>;
            const client = await loadClient(ctx as never, query.client_id);
            const policy = client && parsePolicy(client.metadata);
            if (!client || !policy) return;
            const prompts = new Set((query.prompt ?? '').split(' ').filter(Boolean));
            if (prompts.has('none')) {
              // Silent authentication is never possible. Only redirect back to a registered URI; otherwise let the
              // plugin reject the request.
              if (!query.redirect_uri || !client.redirectUris.includes(query.redirect_uri)) return;
              const back = new URL(query.redirect_uri);
              back.searchParams.set('error', 'login_required');
              if (query.state) back.searchParams.set('state', query.state);
              back.searchParams.set('iss', ISSUER);
              throw ctx.redirect(back.toString());
            }
            const consent = prompts.has('consent') ? ' consent' : '';
            // Every client is isolated: this request is prompt=login, so a live Vertile session is never reused
            // across products. The plugin sends the browser to /sign-in and only issues a code after a sign-in
            // newer than this request. prompt=create still opens /sign-up, then requires that new sign-in.
            const prompt = prompts.has('create') ? `create${consent}` : `login${consent}`;
            return { context: { query: { ...query, prompt } } };
          }),
        },
        {
          // Sign-in methods and sign-up allowed for the client whose flow this is.
          matcher: (ctx) => ctx.path === '/sign-in/email' || ctx.path === '/sign-up/email' || ctx.path === '/sign-in/social',
          handler: createAuthMiddleware(async (ctx) => {
            const clientId = await currentFlowClientId();
            const isSignUp = ctx.path === '/sign-up/email';
            // The standalone account page signs in existing users under this product's normal provider policy.
            if (!clientId && isSignUp) throw forbidden('Create your Vertile account from the app you want to use.');
            const client = await loadClient(ctx as never, clientId ?? productAccountClientId());
            const policy = client && parsePolicy(client.metadata);
            if (!policy) throw forbidden('Unknown app.');
            const provider = ctx.path === '/sign-in/social' ? String((ctx.body as { provider?: string })?.provider) : 'email';
            if (!policy.providers.includes(provider)) throw forbidden(`${provider} sign-in is not available for ${policy.branding.name}.`);
            if (isSignUp && policy.signup !== 'open') throw forbidden(`${policy.branding.name} does not accept new accounts.`);
            if (!isSignUp && provider === 'email') {
              const body = ctx.body as { email?: string };
              const email = typeof body.email === 'string' ? body.email.toLowerCase() : '';
              if (isNoEmail(email)) throw forbidden('This identity has no verified email address.');
              const canonical = email ? await resolveLoginEmail(email) : null;
              if (canonical) body.email = canonical;
            }
          }),
        },
      ],
    },
  }) satisfies BetterAuthPlugin;

/** Applies the client's sign-up policy to every user creation inside a request (email sign-up, the implicit
 *  sign-up of a first social sign-in, or a first email code). `signup: 'otp'` allows only the email code sign-in.
 *  Scripts (no request) are not affected. */
async function assertSignupAllowed(path: string | undefined) {
  const clientId = await currentFlowClientId();
  if (!clientId) throw forbidden('Create your Vertile account from the app you want to use.');
  const [row] = await db.select({ metadata: schema.oauthClient.metadata }).from(schema.oauthClient).where(eq(schema.oauthClient.clientId, clientId));
  const policy: ClientPolicy | null = row ? parsePolicy(row.metadata) : null;
  const allowed = policy?.signup === 'open' || (policy?.signup === 'otp' && path === otpLogin);
  if (!allowed) throw forbidden('This app does not accept new accounts.');
}


async function currentBranding() {
  const bound = currentRequestClient();
  if (bound) return { ...bound.policy.branding, clientId: bound.clientId };
  const clientId = await currentFlowClientId();
  if (!clientId) return null;
  const [row] = await db.select({ metadata: schema.oauthClient.metadata }).from(schema.oauthClient).where(eq(schema.oauthClient.clientId, clientId));
  const branding = row && parsePolicy(row.metadata)?.branding;
  return branding ? { ...branding, clientId } : null;
}

export const auth = betterAuth({
  baseURL: ISSUER,
  basePath: '/api/auth',
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  // The jwt plugin signs OAuth tokens; its own session-to-JWT /token endpoint is not offered.
  disabledPaths: ['/token', '/email-otp/check-verification-otp', '/email-otp/verify-email', '/email-otp/request-password-reset',
    '/forget-password/email-otp', '/email-otp/reset-password', '/email-otp/request-email-change', '/email-otp/change-email'],
  trustedOrigins: [ISSUER, ...(socialProviders.apple ? ['https://appleid.apple.com'] : [])],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    // An unverified password account cannot sign in, so nobody can pre-register someone else's email and wait for
    // the real owner's Google or GitHub sign-in to link to it.
    requireEmailVerification: true,
    sendResetPassword: async ({ user, url, token }) => {
      const branding = await currentBranding();
      const link = branding?.resetUrl ? `${branding.resetUrl}?token=${encodeURIComponent(token)}` : url;
      await sendEmail(aliasDeliveryEmail() ?? user.email, 'reset', link, branding?.name, branding?.clientId);
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    // After verifying, the browser goes to the product's verify page (or the hosted sign-in page) to continue.
    autoSignInAfterVerification: false,
    sendVerificationEmail: async ({ user, url, token }) => {
      const branding = await currentBranding();
      const original = await originalVerificationPayload(token);
      const email = original.email ?? user.email;
      const boundToken = await createBoundEmailVerificationToken(user.id, email, original);
      const link = verificationLink(url, boundToken, branding?.verifyUrl);
      await sendEmail(original.updateTo ?? user.email, 'verify', link, branding?.name, branding?.clientId);
    },
  },
  socialProviders,
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ['google', 'github', 'apple', 'microsoft'],
      allowDifferentEmails: false,
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user, ctx) => {
          if (ctx) await assertSignupAllowed(ctx.path);
          if (isNoEmail(user.email.toLowerCase())) throw forbidden('Use a real email address.');
          const canonical = await resolveLoginEmail(user.email);
          if (canonical && canonical.toLowerCase() !== user.email.toLowerCase()) throw forbidden('This email is already linked to an account in this product.');
          return { data: { ...user, email: user.email.toLowerCase() } };
        },
        after: async (user) => {
          await ensureAliases(user.id);
        },
      },
    },
  },
  // Per-IP limits. On in production; RATE_LIMIT=1 forces them on locally, RATE_LIMIT=0 off. Counters live in the
  // database because Vercel runs several instances and a memory store would not be shared.
  rateLimit: {
    enabled: env.RATE_LIMIT === '1' || (isProduction && env.RATE_LIMIT !== '0'),
    storage: 'database',
    window: 60,
    max: 100,
    customRules: {
      '/email-intent': { window: 60, max: 60 },
      '/sign-in/email': { window: 60, max: 5 },
      // A class signs in with email codes from one school address; the per-email limits in lib/headless.ts guard each account.
      '/sign-in/email-otp': { window: 60, max: 30 },
      '/email-otp/send-verification-otp': { window: 60, max: 30 },
      // better-auth's default for sign-in paths is 3 per 10 s per address; a class behind one school address needs more.
      '/sign-in/social': { window: 60, max: 30 },
      '/sign-up/email': { window: 60 * 60, max: 10 },
      '/request-password-reset': { window: 60 * 60, max: 5 },
      '/oauth2/token': { window: 60, max: 20 },
    },
  },
  advanced: {
    // Browser cookies ignore the port. Product instances may therefore share a host during local runs;
    // keep their authorization state and session cookies disjoint even when their origins differ only by port.
    cookiePrefix: `vertile-${currentProductId()}`,
    // The header carrying the real client IP for the limits; Vercel sets x-forwarded-for.
    ipAddress: { ipAddressHeaders: list(env.CLIENT_IP_HEADER || 'x-forwarded-for') },
  },
  plugins: [
    jwt({ disableSettingJwtHeader: true, jwt: { issuer: ISSUER } }),
    oauthProvider({
      loginPage: '/sign-in',
      consentPage: '/consent',
      signup: { page: '/sign-up' },
      // Users only: no machine-to-machine client_credentials grant.
      grantTypes: ['authorization_code', 'refresh_token'],
      // prompt=select_account (set for `confirm` clients by vertilePolicy) shows /consent as an account chooser.
      selectAccount: { page: '/consent', shouldRedirect: () => false },
      // Product APIs that may be requested as `resource`, so access tokens carry aud = that API.
      validAudiences: list(env.VALID_AUDIENCES).length ? list(env.VALID_AUDIENCES) : undefined,
      customAccessTokenClaims: async () => ({ product_id: currentProductId() }),
      // Email aliases are an email-scope claim only.  The placeholder used internally for a zero-email identity
      // must never leak through OIDC userinfo or an ID token.
      customUserInfoClaims: async ({ user, scopes }) => {
        if (!scopes.includes('email')) return { product_id: currentProductId() };
        const aliases = await listAliases(user.id);
        return {
          product_id: currentProductId(),
          ...(aliases.length ? {} : { email: undefined, email_verified: undefined }),
          email_aliases: aliases,
        };
      },
      customIdTokenClaims: async ({ user, scopes }) => {
        if (!scopes.includes('email')) return { product_id: currentProductId() };
        const aliases = await listAliases(user.id);
        return {
          product_id: currentProductId(),
          ...(aliases.length ? {} : { email: undefined, email_verified: undefined }),
          email_aliases: aliases,
        };
      },
      // app/.well-known/* serves both documents at the issuer root.
      silenceWarnings: { oauthAuthServerConfig: true, openidConfig: true },
    }),
    // Sign-up through an email code is allowed here and decided per client in vertilePolicy's OTP hook: only an
    // otp-first client with 'open' or 'otp' sign-up accepts an address without an account; every other client gets
    // "Verify your account email first." The user.create hook below also re-checks the client's sign-up policy.
    emailOTP({ disableSignUp: false, storeOTP: 'hashed', expiresIn: 300, allowedAttempts: 3,
      async sendVerificationOTP({ email, otp }) {
        const branding = await currentBranding();
        await sendEmail(aliasDeliveryEmail() ?? email, 'otp', otp, branding?.name, branding?.clientId);
      },
    }),
    vertilePolicy(),
    firebasePhone,
  ],
});

/** Create a verified email + password user directly (pnpm user:create and the e2e test), without the HTTP flow. */
export async function createLogin(email: string, name: string, password: string) {
  await ensureProductDatabase();
  const ctx = await auth.$context;
  const u = await ctx.internalAdapter.createUser({ email: email.toLowerCase(), name, emailVerified: true });
  await ctx.internalAdapter.linkAccount({ userId: u.id, providerId: 'credential', accountId: u.id, password: await ctx.password.hash(password) });
  return u.id;
}
