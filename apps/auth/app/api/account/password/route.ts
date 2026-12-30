import { auth } from '../../../../lib/auth';
import { accountSession } from '../../../../lib/account-session';
import { ensureProductDatabase } from '../../../../lib/db';

// Password sign-in for the signed-in identity, from the hosted /account/password page. Setting, changing and turning it
// off need a sign-in within the last ten minutes; the current password is not asked for (an account may have none).

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(req: Request) {
  await ensureProductDatabase();
  if (req.headers.get('origin') !== new URL(req.url).origin) return json({ error: 'Origin is not allowed.', code: 'invalid_origin' }, 403);
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return json({ error: 'JSON is required.', code: 'invalid_request' }, 415);
  const current = await accountSession(req.headers, true);
  if (!current) return json({ error: 'Sign in required.', code: 'invalid_session' }, 401);
  if (current === 'stale') return json({ error: 'Sign in again before changing your password.', code: 'fresh_auth_required' }, 401);
  const body = (await req.json().catch(() => ({}))) as { action?: unknown; password?: unknown };
  const ctx = await auth.$context;
  const userId = current.user.id;
  const credential = (await ctx.internalAdapter.findAccounts(userId)).find((account) => account.providerId === 'credential');
  const hadPassword = !!credential?.password;

  if (body.action === 'set') {
    const password = typeof body.password === 'string' ? body.password : '';
    const { minPasswordLength, maxPasswordLength } = ctx.password.config;
    if (password.length < minPasswordLength || password.length > maxPasswordLength)
      return json({ error: `Use ${minPasswordLength}–${maxPasswordLength} characters.`, code: 'invalid_password' }, 400);
    const hash = await ctx.password.hash(password);
    if (credential) await ctx.internalAdapter.updatePassword(userId, hash);
    else await ctx.internalAdapter.linkAccount({ userId, providerId: 'credential', accountId: userId, password: hash });
  } else if (body.action === 'remove') {
    if (credential) await ctx.internalAdapter.deleteAccount(credential.id);
  } else {
    return json({ error: 'Unknown password action.', code: 'invalid_request' }, 400);
  }

  // A changed or removed password ends every other session of this identity.
  if (hadPassword) {
    const others = (await ctx.internalAdapter.listSessions(userId)).filter((s) => s.id !== current.session.id).map((s) => s.token);
    if (others.length) await ctx.internalAdapter.deleteSessions(others);
  }
  return json({ ok: true, hasPassword: body.action === 'set' });
}
