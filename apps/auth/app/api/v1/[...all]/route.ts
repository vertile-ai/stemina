import {
  headlessAccountHandoff,
  errorResponse,
  headlessDeleteAccount,
  headlessEmailStep,
  headlessListEmailAliases,
  headlessRemoveEmailAlias,
  headlessRequestPasswordReset,
  headlessRequestEmailAlias,
  headlessRequestVerification,
  headlessResetPassword,
  headlessSignIn,
  headlessSignUp,
  headlessSocialAuthorize,
  headlessVerifyEmailAlias,
  headlessVerifyEmail,
  ok,
} from '../../../../lib/headless';
import { ensureProductDatabase } from '../../../../lib/db';

// Headless, per-app API for product backends. See lib/headless.ts and README.md.

const routes: Record<string, Record<string, (req: Request) => Promise<unknown>>> = {
  'email-intent': { POST: headlessEmailStep },
  'send-code': { POST: headlessEmailStep },
  'sign-in': { POST: headlessSignIn },
  'sign-up': { POST: headlessSignUp },
  'request-verification': { POST: headlessRequestVerification },
  'verify-email': { GET: headlessVerifyEmail, POST: headlessVerifyEmail },
  'request-password-reset': { POST: headlessRequestPasswordReset },
  'reset-password': { POST: headlessResetPassword },
  'account/emails': { GET: headlessListEmailAliases },
  'account/emails/request': { POST: headlessRequestEmailAlias },
  'account/emails/verify': { POST: headlessVerifyEmailAlias },
  'account/emails/remove': { POST: headlessRemoveEmailAlias },
  'account/handoff': { POST: headlessAccountHandoff },
  'delete-account': { POST: headlessDeleteAccount },
  'social/authorize': { GET: headlessSocialAuthorize },
};

function actionOf(req: Request) {
  const path = new URL(req.url).pathname.replace(/^\/api\/v1\/?/, '');
  return path.replace(/\/$/, '');
}

async function handle(req: Request) {
  try {
    await ensureProductDatabase();
    const action = actionOf(req);
    const handler = routes[action]?.[req.method];
    if (!handler) return Response.json({ error: 'Not found', code: 'not_found' }, { status: 404 });
    const result = await handler(req);
    if (result instanceof Response) return result;
    return ok(result);
  } catch (err) {
    return errorResponse(err);
  }
}

export const GET = handle;
export const POST = handle;
