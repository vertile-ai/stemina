import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth, enabledSocialProviders } from '../../../lib/auth';
import { productAccountClientId } from '../../../lib/product';
import { getClientPolicy } from '../../../lib/policy';
import { signInFlowFor } from '../../../lib/sign-in-flow';
import { param, type SearchParams } from '../../../lib/search';
import { pageTitle, themeFor } from '../../../lib/theme';
import { Shell } from '../../shell';
import { SignInForm } from '../../sign-in/sign-in-form';

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  return { title: pageTitle(param(await searchParams, 'client_id'), 'Sign in') };
}

/**
 * Standalone sign-in used by the hosted account page. It intentionally has no OAuth query: the browser is
 * authenticating an already-existing product identity, not starting an app authorization request.
 */
export default async function AccountSignInPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const force = param(sp, 'force') === '1';
  // Where to go after signing in: another hosted account page (only a path under /account/), else the email page.
  const requested = param(sp, 'next');
  const next = requested && /^\/account\/[^/\\]/.test(requested) ? requested : '/account/emails';
  if (!force && await auth.api.getSession({ headers: await headers() })) redirect(next);
  const clientId = param(sp, 'client_id');
  const policy = await getClientPolicy(clientId ?? productAccountClientId());
  const theme = themeFor(clientId);
  const allowed = policy?.providers ?? ['email', ...enabledSocialProviders];
  return (
    <Shell clientId={clientId}>
      <div className="heading">
        <h1>Sign in to manage your account</h1>
        <p className="muted">Use an existing sign-in method for this product.</p>
      </div>
      <SignInForm
        heading={null}
        theme={theme}
        email={allowed.includes('email')}
        socialProviders={allowed.filter((provider) => enabledSocialProviders.includes(provider))}
        canSignUp={false}
        verified={false}
        query=""
        appName={policy?.branding.name ?? 'Vertile'}
        appUrl={next}
        direct
        /* An otp-first product signs in here with an emailed code only, so this is always a fresh code sign-in. */
        otpFirst={signInFlowFor(policy).id === 'otp-first'}
      />
    </Shell>
  );
}
