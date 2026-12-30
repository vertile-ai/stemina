import { APIError, betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { genericOAuth } from 'better-auth/plugins';
import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { LEARNER_ORG, LEARNER_ROLE } from '@app/shared';
import { db } from './db';
import { checkEnvironment, isProduction } from './env';
import { ACCOUNT_DELETED, ACCOUNT_DELETED_MESSAGE, isDeleted } from './lib/account';
import { currentRequestInfo, recordAudit } from './lib/audit';
import { ensureProfile } from './lib/progress';
import { vertileTokenVerifier } from './lib/vertile-issuers';
import * as schema from './schema';

checkEnvironment();

/** This server's public origin, also the audience (`resource`) of the phone app's Vertile access tokens. */
export const AUTH_URL = process.env.BETTER_AUTH_URL!;
/** Stemina Play's Vertile issuer. Classes uses three separate product issuers in its own service. */
export const VERTILE_AUTH_URL = new URL(process.env.VERTILE_PLAY_AUTH_URL ?? process.env.VERTILE_AUTH_URL ?? 'http://localhost:4400').origin;
export const verifyVertileToken = vertileTokenVerifier(VERTILE_AUTH_URL, AUTH_URL);
/** Where Vertile sends the browser back. In development the web dev server (WEB_PORT) proxies /api here, so the
 *  session cookie lands on the web origin; in production the web origin is BETTER_AUTH_URL. */
export const WEB_ORIGIN = !isProduction && process.env.WEB_PORT ? `http://localhost:${process.env.WEB_PORT}` : AUTH_URL;
/** Product entry for hosted email management. It starts a fresh browser re-authentication and never exposes a token. */
export const VERTILE_ACCOUNT_EMAILS_URL = new URL('/api/session/account-emails', WEB_ORIGIN).toString();
/** Browser origins allowed to call the API: the app's own origin (BETTER_AUTH_URL) plus CLIENT_ORIGINS (dev servers,
 *  Expo web, preview deployments). */
export const CLIENT_ORIGINS = [...new Set([new URL(AUTH_URL).origin, ...(process.env.CLIENT_ORIGINS ?? '').split(',').map((x) => x.trim()).filter(Boolean)])];

/** Names on sign-up follow the profile rule (1–40 characters). */
export function cleanName(name: unknown): string {
  const n = typeof name === 'string' ? name.trim() : '';
  if (!n || n.length > 40) throw new APIError('BAD_REQUEST', { message: 'Names are 1–40 characters' });
  return n;
}

/** A Vertile profile's name when it follows the profile rule, else the email's local part (first sign-in never fails
 *  on a name). */
export function vertileName(name: unknown, email: string): string {
  try {
    return cleanName(name);
  } catch {
    return email.split('@')[0]!.slice(0, 40);
  }
}

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  // Accounts come from Vertile. Email and password sign-in is kept outside production for the seeded test sign-ins
  // (pnpm test:api, shoot:app, render-audit); nobody signs up with a password.
  emailAndPassword: { enabled: !isProduction, disableSignUp: true, minPasswordLength: 8, maxPasswordLength: 128 },
  // Vertile only issues verified emails, so a first Vertile sign-in links to an existing sign-in with that email
  // (a seeded owner) instead of creating a second person.
  // Direct generic-OAuth callbacks are legacy-only. They must not implicitly bind a new Vertile subject by email;
  // the product session flow provisions sub-first and applies the verified-alias/staff checks below.
  account: { accountLinking: { enabled: true, trustedProviders: ['vertile'], disableImplicitLinking: true } },
  // Per-IP limits on the auth endpoints. better-auth turns them on in production only; RATE_LIMIT=1 forces them on
  // (tests), RATE_LIMIT=0 off. Memory storage: one server instance (docs/deploy.md).
  rateLimit: {
    enabled: process.env.RATE_LIMIT === '1' || (isProduction && process.env.RATE_LIMIT !== '0'),
    window: 60,
    max: 100,
    customRules: {
      '/sign-in/email': { window: 60, max: 5 },
      '/sign-in/oauth2': { window: 60, max: 20 },
    },
  },
  advanced: {
    // Cookies ignore ports: locally Vertile (localhost:4400) would share better-auth's default cookie names with this
    // server and each sign-in would overwrite the other's session.
    cookiePrefix: 'stemina',
    // The client IP for those limits. Behind Vercel's rewrite and the host's proxy, set CLIENT_IP_HEADER to the
    // header your host fills with the real client address (docs/deploy.md); x-forwarded-for by default.
    ipAddress: { ipAddressHeaders: (process.env.CLIENT_IP_HEADER ?? 'x-forwarded-for').split(',').map((x) => x.trim()) },
  },
  databaseHooks: {
    // Every session created, by any sign-in route, is one audit row (who, when, IP, device). Never fails a sign-in.
    session: {
      create: {
        // One gate for every way in (password, email code, Google): a deleted account gets no new session. The routes
        // that create sessions turn this into the message on the sign-in screen (lib/vertile-session.ts).
        before: async (s) => {
          if (await isDeleted(s.userId)) throw new APIError('FORBIDDEN', { message: ACCOUNT_DELETED_MESSAGE, code: ACCOUNT_DELETED });
        },
        after: async (s) => {
          try {
            const [m] = await db.select({ role: schema.members.roleKey }).from(schema.members).where(eq(schema.members.userId, s.userId));
            const req = currentRequestInfo();
            void recordAudit({
              action: 'auth.login', actorId: s.userId, actorRole: m?.role ?? null, targetType: 'session', targetId: s.id, sessionRef: s.id, status: 200,
              ip: s.ipAddress || req?.ip || null, userAgent: (s.userAgent || req?.userAgent || null)?.slice(0, 200) ?? null, requestId: req?.requestId ?? null,
            });
          } catch { /* the audit log must never fail a sign-in */ }
        },
      },
    },
    user: {
      create: {
        before: async (u) => ({ data: { ...u, name: cleanName(u.name) } }),
        // Every new sign-in joins the learner org as a learner and gets a profile; seed.ts upgrades staff roles.
        after: async (u) => {
          await db.insert(schema.members).values({ userId: u.id, orgId: LEARNER_ORG.id, roleKey: LEARNER_ROLE }).onConflictDoNothing();
          await ensureProfile(u.id, u.email);
          // Check if this user was invited and mark the invite as accepted
          await checkInviteAcceptance(u.id, u.email);
        },
      },
    },
  },
  trustedOrigins: CLIENT_ORIGINS,
  // OAuth callback errors that happen before the sign-in's own errorCallbackURL is known (e.g. state_mismatch after
  // Back and a second sign-in) go to the web sign-in screen, which shows "Sign-in did not finish" on ?error=.
  onAPIError: { errorURL: `${WEB_ORIGIN}/sign-in` },
  plugins: [
    // Social completion can still use genericOAuth if a legacy client starts it. The product UI no longer does:
    // web and desktop post email/password to /api/session/*, and social goes through /api/session/social.
    // The phone app sends a Vertile bearer token issued via /api/session (index.ts).
    genericOAuth({
      config: [
        {
          providerId: 'vertile',
          discoveryUrl: `${VERTILE_AUTH_URL}/.well-known/openid-configuration`,
          clientId: 'stemina-web',
          clientSecret: process.env.VERTILE_CLIENT_SECRET ?? '',
          redirectURI: `${WEB_ORIGIN}/api/auth/oauth2/callback/vertile`,
          pkce: true,
          // The web /sign-up screen sends requestSignUp, which opens Vertile's create-account page (prompt=create).
          authorizationUrlParams: (ctx): Record<string, string> => ({
            resource: AUTH_URL,
            ...((ctx.body as { requestSignUp?: boolean } | undefined)?.requestSignUp ? { prompt: 'create' } : {}),
          }),
          scopes: ['openid', 'profile', 'email', 'offline_access'],
          mapProfileToUser: (p) => {
            if ((p as { product_id?: unknown }).product_id !== 'stemina-play') throw new Error('This sign-in belongs to another product.');
            return { name: vertileName(p.name, String(p.email ?? '')) };
          },
        },
      ],
    }),
  ],
});

type VertileEmailClaim = string | { email?: unknown; verifiedAt?: unknown; verified?: unknown; email_verified?: unknown };
export type VertileUserinfo = {
  sub?: unknown;
  product_id?: unknown;
  email?: unknown;
  email_verified?: unknown;
  emails?: unknown;
  email_aliases?: unknown;
  name?: unknown;
};

function normalizedEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (!email || email.length > 320 || email.endsWith('@no-email.invalid')) return null;
  return email;
}

function noEmailSubjectAddress(sub: string): string {
  return `${createHash('sha256').update(sub).digest('hex')}@no-email.invalid`;
}

/** Only aliases returned by the Vertile account service's verified-alias contract may link a local account. */
function verifiedEmails(info: VertileUserinfo): string[] {
  const result: string[] = [];
  const push = (claim: VertileEmailClaim, topLevelVerified = false) => {
    const email = typeof claim === 'string' ? normalizedEmail(claim) : normalizedEmail(claim.email);
    if (!email) return;
    const verified = typeof claim === 'string'
      ? topLevelVerified
      : claim.verifiedAt != null || claim.verified === true || claim.email_verified === true;
    if (verified && !result.includes(email)) result.push(email);
  };
  // The top-level verified email is Vertile's current primary. Keep it first so a stale alias cannot become the
  // product's displayed contact address when the primary is available.
  push({ email: info.email, email_verified: info.email_verified }, info.email_verified === true);
  if (Array.isArray(info.emails)) for (const claim of info.emails) {
    if (typeof claim === 'string' || (claim && typeof claim === 'object')) push(claim as VertileEmailClaim, true);
  }
  if (Array.isArray(info.email_aliases)) for (const claim of info.email_aliases) {
    if (typeof claim === 'string' || (claim && typeof claim === 'object')) push(claim as VertileEmailClaim, true);
  }
  return result;
}

/**
 * Provision a Play user from a Vertile token.
 *
 * The remote subject is the durable identity key: resolve it before reading email, and never move an existing
 * local account's business data just because an email alias changed. A new subject may link only to a verified email
 * and only when that local person has no other Vertile subject. If the verified address is still cached on another
 * subject's local row, the new subject receives a unique internal email instead; the old row is never rewritten.
 * A subject with no email can continue using its already linked local account, while a brand-new no-email subject is
 * rejected until it adds a verified alias.
 */
export async function provisionVertileUser(accessToken: string, sub: string, suppliedInfo?: VertileUserinfo | null): Promise<string | null> {
  if (!sub) return null;
  const ctx = await auth.$context;
  let info = suppliedInfo ?? null;
  if (!info) {
    const res = await fetch(`${VERTILE_AUTH_URL}/api/auth/oauth2/userinfo`, { headers: { authorization: `Bearer ${accessToken}` } });
    if (!res.ok) return null;
    const raw: unknown = await res.json().catch(() => null);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    info = raw as VertileUserinfo;
  }
  // A shared Vertile host can issue the same email to several products, but this local database belongs only to Play.
  // Fail closed if the issuer returns a token/userinfo for another product or an old unscoped response.
  if (info.product_id !== 'stemina-play' || info.sub !== sub) return null;
  const emails = verifiedEmails(info);
  const linked = await ctx.internalAdapter.findAccountByProviderId(sub, 'vertile');
  if (linked) {
    // A linked subject may legitimately have zero verified emails after releasing its last address. Keep the
    // product identity's contact nullable and never fall back to the stale better-auth user.email column.
    await db.update(schema.account).set({ identityEmail: emails[0] ?? null })
      .where(and(eq(schema.account.providerId, 'vertile'), eq(schema.account.accountId, sub)));
    return linked.userId;
  }
  // A brand-new subject still needs a verified address so it has an unambiguous local contact and can be recovered.
  if (!emails.length) return null;

  let existing: Awaited<ReturnType<typeof ctx.internalAdapter.findUserByEmail>> = null;
  let emailConflict = false;
  for (const email of emails) {
    const candidate = await ctx.internalAdapter.findUserByEmail(email, { includeAccounts: true });
    if (!candidate) continue;
    const [membership] = await db.select({ roleKey: schema.members.roleKey }).from(schema.members).where(eq(schema.members.userId, candidate.user.id));
    // Email is an onboarding hint only. Never let a new remote subject inherit a staff account or a person already
    // linked to another Vertile subject. In either case, keep the address on that local row and create this subject
    // with an internal identifier below.
    if ((membership && membership.roleKey !== LEARNER_ROLE) || candidate.accounts.some(account => account.providerId === 'vertile')) {
      emailConflict = true;
      continue;
    }
    if (existing && existing.user.id !== candidate.user.id) {
      // Multiple local records claim the verified aliases. Do not guess which business data belongs to this subject.
      emailConflict = true;
      continue;
    }
    existing = candidate;
  }

  const email = emails[0]!;
  const localEmail = emailConflict ? noEmailSubjectAddress(sub) : email;
  const u = existing && !emailConflict
    ? existing.user
    : await ctx.internalAdapter.createUser({ email: localEmail, name: vertileName(info.name, email), emailVerified: !localEmail.endsWith('@no-email.invalid') });
  try {
    await ctx.internalAdapter.linkAccount({ userId: u.id, providerId: 'vertile', accountId: sub });
  } catch (error) {
    // A concurrent first request may win the unique subject race. Re-read that subject; never fall back to email.
    const raced = await ctx.internalAdapter.findAccountByProviderId(sub, 'vertile');
    if (!raced) throw error;
    await db.update(schema.account).set({ identityEmail: email })
      .where(and(eq(schema.account.providerId, 'vertile'), eq(schema.account.accountId, sub)));
    return raced.userId;
  }
  // Keep the current verified contact address on the product identity, not on the unique better-auth user.email
  // column. This lets a released address create a new local subject without rewriting the old subject's row.
  await db.update(schema.account).set({ identityEmail: email })
    .where(and(eq(schema.account.providerId, 'vertile'), eq(schema.account.accountId, sub)));
  return u.id;
}

/** Create a sign-in for an email and password directly (seed and tests), without the HTTP sign-up flow. */
export async function createLogin(email: string, name: string, password: string) {
  const ctx = await auth.$context;
  const u = await ctx.internalAdapter.createUser({ email: email.toLowerCase(), name, emailVerified: true });
  await ctx.internalAdapter.linkAccount({ userId: u.id, providerId: 'credential', accountId: u.id, password: await ctx.password.hash(password) });
  return u.id;
}

/** Check if a newly created user was invited and mark the invite as accepted */
async function checkInviteAcceptance(userId: string, email: string): Promise<void> {
  if (!email) return;
  
  const normalizedEmail = email.toLowerCase();
  await db
    .update(schema.invites)
    .set({
      inviteeId: userId,
      status: 'accepted',
      acceptedAt: new Date(),
    })
    .where(and(eq(schema.invites.inviteeEmail, normalizedEmail), eq(schema.invites.status, 'pending')));
}
