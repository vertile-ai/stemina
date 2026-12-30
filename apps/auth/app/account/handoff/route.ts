import { NextResponse } from 'next/server';
import { auth } from '../../../lib/auth';
import { consumeAccountHandoff } from '../../../lib/account-handoff';
import { ensureProductDatabase } from '../../../lib/db';

async function sign(value: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return encodeURIComponent(`${value}.${Buffer.from(signature).toString('base64')}`);
}

export async function GET(req: Request) {
  await ensureProductDatabase();
  const url = new URL(req.url);
  const userId = await consumeAccountHandoff(url.searchParams.get('token') ?? '');
  if (!userId) return NextResponse.redirect(new URL('/sign-in?error=This%20account%20link%20has%20expired.', req.url));
  const ctx = await auth.$context;
  const created = await ctx.internalAdapter.createSession(userId);
  if (!created) return NextResponse.redirect(new URL('/sign-in?error=This%20account%20link%20is%20invalid.', req.url));
  const cookie = ctx.authCookies.sessionToken;
  const value = await sign(created.token, ctx.secret);
  const parts = [`${cookie.name}=${value}`, 'Path=/', 'HttpOnly', `SameSite=${cookie.attributes.sameSite ?? 'Lax'}`];
  if (cookie.attributes.secure) parts.push('Secure');
  if (ctx.sessionConfig.expiresIn) parts.push(`Max-Age=${ctx.sessionConfig.expiresIn}`);
  const back = new URL('/account/emails', req.url);
  const clientId = url.searchParams.get('client_id');
  if (clientId) back.searchParams.set('client_id', clientId);
  const response = NextResponse.redirect(back);
  response.headers.set('Set-Cookie', parts.join('; '));
  return response;
}
