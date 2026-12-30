import { accountSession } from '../../../../lib/account-session';
import { ensureProductDatabase } from '../../../../lib/db';
import { currentProductId } from '../../../../lib/product';
import { sendEmail } from '../../../../lib/email';
import { listAliases, removeAlias, startAliasVerification, verifyAlias } from '../../../../lib/email-alias';

const json = (data: unknown, status = 200) => Response.json(data, {
  status,
  headers: { 'cache-control': 'no-store' },
});

const sessionOf = (req: Request, fresh = false) => accountSession(req.headers, fresh);

export async function GET(req: Request) {
  await ensureProductDatabase();
  const current = await sessionOf(req);
  if (!current || current === 'stale') return json({ error: 'Sign in required.', code: 'invalid_session' }, 401);
  const emails = await listAliases(current.user.id);
  return json({ emails, has_email: emails.length > 0 });
}

export async function POST(req: Request) {
  await ensureProductDatabase();
  const origin = req.headers.get('origin');
  if (origin !== new URL(req.url).origin) return json({ error: 'Origin is not allowed.', code: 'invalid_origin' }, 403);
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return json({ error: 'JSON is required.', code: 'invalid_request' }, 415);
  const current = await sessionOf(req, true);
  if (!current) return json({ error: 'Sign in required.', code: 'invalid_session' }, 401);
  if (current === 'stale') return json({ error: 'Sign in again before changing email addresses.', code: 'fresh_auth_required' }, 401);
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const action = typeof body.action === 'string' ? body.action : '';
  try {
    if (action === 'request') {
      const email = typeof body.email === 'string' ? body.email : '';
      await startAliasVerification(current.user.id, email, async (code, target) => {
        await sendEmail(target, 'otp', code, currentProductId());
      });
      return json({ ok: true });
    }
    if (action === 'verify') {
      const email = typeof body.email === 'string' ? body.email : '';
      const code = typeof body.code === 'string' ? body.code : '';
      return json({ ok: true, email: await verifyAlias(current.user.id, email, code) });
    }
    if (action === 'remove') {
      const id = typeof body.id === 'string' ? body.id : '';
      if (!id) return json({ error: 'Email address id is required.', code: 'invalid_request' }, 400);
      const emails = await removeAlias(current.user.id, id, { acknowledgeLastEmail: body.acknowledgeLastEmail === true });
      return json({ ok: true, emails, has_email: emails.length > 0 });
    }
    return json({ error: 'Unknown email account action.', code: 'invalid_request' }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to update email addresses.';
    return json({ error: message, code: message.includes('final email') ? 'acknowledge_last_email_required' : 'invalid_request' }, message.includes('final email') ? 403 : 400);
  }
}
