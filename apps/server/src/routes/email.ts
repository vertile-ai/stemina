// The no-login email pages behind every Stemina email footer (Play and Classes) and the Resend delivery webhook.
// Public: registered before the sign-in middleware. stemina.com.au/email/* rewrites here (apps/landing/vercel.json).
//   GET  /api/email/unsubscribe?t=   confirm page          POST: confirm form, or RFC 8058 one-click (blank 200)
//   GET  /api/email/preferences?t=   per-category choices  POST: save
//   GET  /api/email/status?t=       {"send": boolean}: may this address still get this category? (Vertile auth asks before a sign-in code)
//   POST /api/email/resend           Resend webhook (Svix-signed): hard bounces and complaints suppress the address
import { Hono, type Context } from 'hono';
import { applyResendEvent, handleEmailPage, handleEmailStatus, verifyResendWebhook } from '../../../classes-server/email-core.mjs';
import type { AppEnv } from '../context';
import { sql } from '../db';

export const emailRoute = new Hono<AppEnv>();

async function form(c: Context<AppEnv>): Promise<Record<string, string>> {
  const type = c.req.header('content-type') ?? '';
  if (!type.includes('application/x-www-form-urlencoded') && !type.includes('multipart/form-data')) return {};
  const body = await c.req.parseBody().catch(() => ({}));
  return Object.fromEntries(Object.entries(body).filter((e): e is [string, string] => typeof e[1] === 'string'));
}

for (const page of ['unsubscribe', 'preferences'] as const) {
  emailRoute.on(['GET', 'POST'], `/${page}`, async (c) => {
    const result = await handleEmailPage(sql, {
      page, method: c.req.method, token: c.req.query('t'), form: c.req.method === 'POST' ? await form(c) : {},
    });
    c.header('Cache-Control', 'no-store');
    c.header('Referrer-Policy', 'no-referrer');
    return c.body(result.body, result.status, { 'Content-Type': result.type });
  });
}

emailRoute.get('/status', async (c) => {
  const result = await handleEmailStatus(sql, { token: c.req.query('t') });
  c.header('Cache-Control', 'no-store');
  return c.body(result.body, result.status, { 'Content-Type': result.type });
});

emailRoute.post('/resend', async (c) => {
  const body = await c.req.text();
  const headers = { 'svix-id': c.req.header('svix-id'), 'svix-timestamp': c.req.header('svix-timestamp'), 'svix-signature': c.req.header('svix-signature') };
  if (!verifyResendWebhook(body, headers)) return c.json({ error: 'Invalid signature' }, 401);
  let event: unknown;
  try { event = JSON.parse(body); } catch { return c.json({ error: 'Invalid JSON' }, 400); }
  return c.json(await applyResendEvent(sql, event));
});
