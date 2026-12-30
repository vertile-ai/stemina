import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { cache } from 'react';
import { auth } from '../../lib/auth';
import { getClientPolicy } from '../../lib/policy';
import { isExpiredQuery, param, queryWithout, type SearchParams } from '../../lib/search';
import { classesAudience, isClasses, pageTitle, themeFor } from '../../lib/theme';
import { Chooser } from '../consent/chooser';
import { Expired } from '../expired';
import { Shell } from '../shell';
import { SignUpForm } from './sign-up-form';

// A session created this recently was made by signing in on this flow (after verifying the new account), so the
// page continues to the app without asking which account to use.
const JUST_SIGNED_IN_MS = 2 * 60 * 1000;

const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));
const isCreatePrompt = (sp: Awaited<SearchParams>) => (param(sp, 'prompt') ?? '').split(' ').includes('create');

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const sp = await searchParams;
  const clientId = param(sp, 'client_id');
  if (isExpiredQuery(sp)) return { title: pageTitle(clientId, 'Link expired') };
  if (isCreatePrompt(sp) && (await getSession())) return { title: pageTitle(clientId, 'Choose account') };
  return { title: pageTitle(clientId, 'Create account') };
}

// Accounts are created from an app's OAuth flow whose policy has signup: 'open' (enforced in lib/auth.ts).
// An app's prompt=create lands here (oauthProvider `signup.page`).
export default async function SignUpPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const clientId = param(sp, 'client_id');
  return <Shell clientId={clientId}>{await content(sp, clientId)}</Shell>;
}

async function content(sp: Awaited<SearchParams>, clientId: string | undefined) {
  const policy = await getClientPolicy(clientId);
  const theme = themeFor(clientId);
  if (isExpiredQuery(sp)) return <Expired appName={policy?.branding.name ?? 'the app'} appUrl={policy?.branding.appUrl} verified={false} />;
  if (!policy || policy.signup !== 'open' || !policy.providers.includes('email')) {
    return (
      <>
        <h1>Sign-up is not available here</h1>
        <p className="muted">{policy ? `${policy.branding.name} does not accept new accounts.` : 'Create your Vertile account from the app you want to use.'}</p>
      </>
    );
  }
  // prompt=create with a session: the user signed in (e.g. after verifying their email, or via "Sign in"), and the
  // plugin sent them back here. Continuing ends the create prompt and returns to the app.
  if (isCreatePrompt(sp)) {
    const session = await getSession();
    if (session) {
      // isolated clients never get prompt=create (lib/auth.ts); never skip the chooser for them regardless.
      const auto = policy.sso !== 'isolated' && Date.now() - new Date(session.session.createdAt).getTime() <= JUST_SIGNED_IN_MS;
      return (
        <Chooser
          heading={<h1>Continue to {policy.branding.name}</h1>}
          email={session.user.email}
          appName={policy.branding.name}
          appUrl={policy.branding.appUrl}
          mode="created"
          auto={auto}
          vertileNote={theme === 'vertile'}
        />
      );
    }
  }
  return (
    <SignUpForm
      heading={
        theme === 'vertile' ? (
          <div className="heading">
            <h1>Create your Vertile account</h1>
            <p className="muted">You'll use it to sign in to {policy.branding.name}.</p>
          </div>
        ) : theme === 'stemina' ? (
          <h1>Start your quest</h1>
        ) : isClasses(theme) ? (
          <div className="heading">
            <h1>Create your account</h1>
            <p className="muted">{classesAudience(theme)}</p>
          </div>
        ) : (
          <div className="heading">
            <h1>Create your account</h1>
            <p className="muted">Book appointments and fill in forms before you arrive</p>
          </div>
        )
      }
      theme={theme}
      termsUrl={policy.branding.termsUrl}
      privacyUrl={policy.branding.privacyUrl}
      query={queryWithout(sp, [])}
      appName={policy.branding.name}
      appUrl={policy.branding.appUrl}
    />
  );
}
