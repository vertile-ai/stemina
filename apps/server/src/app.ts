import { paperReceipt, watermarkRequest } from "../../classes-server/watermark.mjs";
import { jsonBody } from "./context";
import { assessments } from './routes/assessments';
import { and, eq } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { CLIENT_ORIGINS, auth, verifyVertileToken } from './auth';
import type { AppEnv } from './context';
import { db, sql } from './db';
import { annotate, audited, auditRequest, bearerRef, setActor } from './lib/audit';
import { isTestAddress } from '../../classes-server/email-log.mjs';
import { eventsRoute } from './lib/events';
import { rateLimit } from './lib/rate-limit';
import { provisionFromAccessToken, SessionError } from './lib/vertile-session';
import { ACCOUNT_DELETED, ACCOUNT_DELETED_MESSAGE } from './lib/account';
import { accountRoute } from './routes/account';
import { arena } from './routes/arena';
import { catalog } from './routes/catalog';
import { companions } from './routes/companions';
import { classes } from './routes/classes';
import { learn } from './routes/learn';
import { mina } from './routes/mina';
import { practice } from './routes/practice';
import { profile } from './routes/profile';
import { tutoring } from './routes/tutoring';
import { dev } from './routes/dev';
import { session } from './routes/session';
import { invitesRoute } from './routes/invites';
import { emailRoute } from './routes/email';
import { isProduction } from './env';
import { account, clientEvents, members, orgs, roles, user } from './schema';

const app = new Hono<AppEnv>();

// Baseline security headers on everything this server sends (API and, when it serves it, the built web app). The CSP stays off: the web app is served by Vercel in production (apps/web/vercel.json).
app.use('*', secureHeaders({ contentSecurityPolicy: undefined, crossOriginEmbedderPolicy: false }));

// Expo web runs on its own origin and calls the API with a Vertile bearer token.
app.use('/api/*', cors({ origin: CLIENT_ORIGINS, allowHeaders: ['authorization', 'content-type', 'x-mina-upload'], credentials: true }));

// Every /api request carries its IP, user agent and request id for the audit log (lib/audit.ts).
app.use('/api/*', auditRequest());

app.route('/api/session', session);
// Signing out is audited: the person is read from the session before better-auth ends it.
app.post('/api/auth/sign-out', audited({
  action: 'auth.logout',
  actor: async (ctx) => {
    const current = await auth.api.getSession({ headers: (ctx.args as [Context])[0].req.raw.headers }).catch(() => null);
    if (current) setActor({ id: current.user.id }, current.session.id);
    return current ? { id: current.user.id } : null;
  },
}, (c) => auth.handler(c.req.raw)));
app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));
// Health check for the host and uptime monitors: 200 when the server can reach the database, 503 when it cannot.
app.get('/api/health', async (c) => {
  try {
    await sql`select 1`;
    return c.json({ ok: true, db: 'up' });
  } catch {
    return c.json({ ok: false, db: 'down' }, 503);
  }
});

// Public routes: registered before the sign-in middleware, so they answer without a session.
app.route('/api', catalog);
// Unsubscribe and email preferences from any Stemina email footer (no sign-in, signed link), and the Resend webhook.
app.route('/api/email', emailRoute);
// The browser's usage events (clicks, page views, errors). Public: the sign-in page reports too; who it was comes from the
// session when there is one, never from the request body.
app.route('/api', eventsRoute({
  write: (rows) => db.insert(clientEvents).values(rows),
  actor: async (headers) => {
    const s = await auth.api.getSession({ headers });
    if (!s) return null;
    if (isTestAddress(s.user.email)) annotate({ e2e: true });
    const [m] = await db.select({ role: members.roleKey }).from(members).where(eq(members.userId, s.user.id));
    return { id: s.user.id, role: m?.role ?? null, sessionRef: s.session.id };
  },
}));
app.get('/api/worksheet/verify', async c => {
  c.header('Cache-Control', 'private, no-store');
  try { return c.text(await paperReceipt(sql, c.req.query('copy'), 'Play')); }
  catch { return c.text('Could not verify this copy.', 400); }
});

/** The user behind a Vertile access token from the phone app (issued for this API), or null when the request has
 *  none or it does not verify. A person's first token provisions them. */
async function bearerUser(req: Request): Promise<string | null> {
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  const verified = await verifyVertileToken(token);
  if (!verified?.payload.sub || verified.payload.product_id !== 'stemina-play') return null;
  const sub = verified.payload.sub;
  const [linked] = await db.select({ userId: account.userId }).from(account).where(and(eq(account.providerId, 'vertile'), eq(account.accountId, sub)));
  // `/api/me` is the mobile app's post-login boundary: refresh the product identity's current verified contact there
  // so released addresses (including zero-email identities) are reflected without userinfo network calls on every
  // ordinary business request.
  if (linked && new URL(req.url).pathname === '/api/me') return await provisionFromAccessToken(token, sub);
  return linked?.userId ?? (await provisionFromAccessToken(token, sub));
}

// Web and desktop send the session cookie; the phone app sends a Vertile access token. Either way the request gets
// the person's org and role. Learner data is scoped by user id in each handler; staff screens check permissions.
app.use('/api/*', async (c, next) => {
  if (c.req.path.startsWith('/api/session/')) return next();
  // The invite page is read before the invitee has an account: who invited them, and whether the link still works.
  if (c.req.method === 'GET' && /^\/api\/invites\/[^/]+\/info$/.test(c.req.path)) return next();
  const bearerId = await bearerUser(c.req.raw);
  const cookieSession = bearerId ? null : await auth.api.getSession({ headers: c.req.raw.headers });
  const userId = bearerId ?? cookieSession?.user.id;
  if (!userId) return c.json({ error: 'Signed out' }, 401);
  const [row] = await db
    .select({ user, org: orgs, role: roles })
    .from(members)
    .innerJoin(user, eq(user.id, members.userId))
    .innerJoin(orgs, eq(orgs.id, members.orgId))
    .innerJoin(roles, and(eq(roles.orgId, members.orgId), eq(roles.key, members.roleKey)))
    .where(eq(members.userId, userId));
  if (!row) return c.json({ error: 'This sign-in is not a member of any org' }, 403);
  // A deleted account (DELETE /api/account). Phone tokens stay valid until they expire, so this is where they stop.
  if (row.user.deletedAt) return c.json({ error: ACCOUNT_DELETED_MESSAGE, code: ACCOUNT_DELETED }, 403);
  const { id, name, email } = row.user;
  if (isTestAddress(email)) annotate({ e2e: true });
  c.set('member', { user: { id, name, email }, org: row.org, role: { key: row.role.key, name: row.role.name, permissions: row.role.permissions }, orgId: row.org.id });
  // Who this request is, for the audit log: the session row for a cookie, a hash of the token for the phone app.
  setActor({ id, role: row.role.key }, cookieSession?.session.id ?? bearerRef(c.req.header('authorization') ?? ''));
  await next();
});
app.use('/api/*', rateLimit());

// One sub-app per workstream (docs/build-plan.md). Each owns its file in routes/.
app.route('/api', profile); // A: me, onboarding, profile, home
app.route('/api', accountRoute); // closing the account, reminder emails
app.route('/api', assessments);
app.post('/api/worksheet/watermark', async c => {
  const body = await jsonBody(c);
  try { return c.json(await watermarkRequest(sql, 'Play', c.get('member').user.id, body)); }
  catch (error) {
    if (error instanceof Error && 'status' in error && error.status === 400) return c.json({ error: error.message }, 400);
    throw error;
  }
});
app.route('/api', tutoring); // A: tutoring requests
app.route('/api/invites', invitesRoute); // Invite feature
app.route('/api', learn); // B: mastery map, concepts, lessons
app.route('/api', practice); // C: practice sets, marking, Mina asides
app.route('/api', mina); // Ask Mina: the full-page tutor chat
app.route('/api', arena); // D: arena, friends, league
app.route('/api', companions); // D: companions
app.route('/api', classes); // linking a Classes student account (recommender Classes signals)
// Development only: content in screen shapes for the render audit (scripts/render-audit.mjs, /dev/render).
if (!isProduction) app.route('/api', dev);

app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404));

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  if (err instanceof SessionError) return c.json({ error: err.message, code: err.code }, err.status as 400);
  return c.json({ error: 'Server error' }, 500);
});

export default app;
