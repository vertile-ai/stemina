import { redirect } from 'next/navigation';
import { classesMobileForm } from '../classes-mobile-form';
import type { Metadata } from 'next';
import { auth, enabledSocialProviders } from '../../lib/auth';
import { getClientPolicy } from '../../lib/policy';
import { signInFlowFor } from '../../lib/sign-in-flow';
import { isExpiredQuery, param, queryWithout, validHostedQuery, type SearchParams } from '../../lib/search';
import { isClasses, pageTitle, themeFor } from '../../lib/theme';
import { Expired } from '../expired';
import { Shell } from '../shell';
import { SignInForm } from './sign-in-form';

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const sp = await searchParams;
  return { title: pageTitle(param(sp, 'client_id'), isExpiredQuery(sp) ? 'Link expired' : 'Sign in') };
}

// The oauth-provider plugin sends the browser here with the app's signed authorize query. The display filters use
// the client's policy; lib/auth.ts enforces the same policy on the server.
export default async function SignInPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const clientId = param(sp, 'client_id');
  if (!clientId || !await validHostedQuery(sp, (await auth.$context).secret)) redirect('https://vertile.ai/');
  const policy = await getClientPolicy(clientId);
  if (!policy) redirect('https://vertile.ai/');
  const theme = themeFor(clientId);
  const profile = isClasses(theme) && param(sp, 'state')?.startsWith('profile-');
  if (profile && policy.branding.appUrl && !isExpiredQuery(sp)) {
    const mobile = await classesMobileForm(param(sp, 'state')!, policy.branding.appUrl, false);
    if (mobile) return <Shell clientId={clientId}>{mobile}</Shell>;
  }
  const role = theme.slice('stemina-classes-'.length);
  const verified = param(sp, 'verified') === '1';
  const appName = policy.branding.name;
  if (isExpiredQuery(sp)) return <Shell clientId={clientId}><Expired appName={appName} appUrl={policy.branding.appUrl} verified={verified} /></Shell>;
  const allowed = policy.providers;
  return (
    <Shell clientId={clientId} classesLogin><SignInForm
      heading={
        theme === 'macey-patient' ? (
          <div className="heading">
            <h1>Welcome back</h1>
            <p className="muted">Sign in to your Macey account</p>
          </div>
        ) : theme === 'macey-clinic' ? (
          <h1>Sign in</h1>
        ) : theme === 'stemina' ? (
          <h1>Welcome back</h1>
        ) : isClasses(theme) ? (
          <div className="heading">
            <h1>{role.charAt(0).toUpperCase() + role.slice(1)} sign-in</h1>
            <p className="muted">Sign in to Stemina Classes.</p>
          </div>
        ) : (
          <h1>Sign in to {policy.branding.name}</h1>
        )
      }
      theme={theme}
      email={allowed.includes('email')}
      socialProviders={allowed.filter((p) => enabledSocialProviders.includes(p))}
      canSignUp={!profile && policy.signup === 'open'}
      error={param(sp, 'error')}
      verified={verified}
      defaultEmail={param(sp, 'email')}
      query={queryWithout(sp, ['verified', 'error', 'email'])}
      appName={appName}
      appUrl={policy.branding.appUrl}
      otpFirst={signInFlowFor(policy).id === 'otp-first' && (policy.signup === 'open' || policy.signup === 'otp')}
      termsUrl={policy.branding.termsUrl}
      privacyUrl={policy.branding.privacyUrl}
    /></Shell>
  );
}
