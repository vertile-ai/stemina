import type { Metadata } from 'next';
import { param, queryWithout, type SearchParams } from '../../lib/search';
import { pageTitle } from '../../lib/theme';
import { Shell } from '../shell';

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  return { title: pageTitle(param(await searchParams, 'client_id'), 'Check your email') };
}

// Reached after sign-up with the app's OAuth query plus `email`. The same text shows whether or not the email already
// had an account, so this page does not reveal which emails are registered.
export default async function VerifyEmailPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const email = param(sp, 'email');
  return (
    <Shell clientId={param(sp, 'client_id')}>
      <h1>Check your email</h1>
      <div className="card">
        <p className="muted">
          We sent a verification link{email ? <> to <span className="email">{email}</span></> : ''}. Open it, then sign in to continue.
        </p>
        <p className="muted">
          Didn't get it? Check your spam folder. Already have an account? Sign in instead. Signing in also sends a new link if your email isn't verified yet.
        </p>
        <a href={`/sign-in${queryWithout(sp, ['email'])}`}>Back to sign in</a>
      </div>
    </Shell>
  );
}
