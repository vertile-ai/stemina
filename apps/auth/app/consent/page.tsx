import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { auth } from '../../lib/auth';
import { getClientPolicy } from '../../lib/policy';
import { isExpiredQuery, param, validHostedQuery, type SearchParams } from '../../lib/search';
import { classesMobileForm } from '../classes-mobile-form';
import { isClasses, pageTitle, themeFor } from '../../lib/theme';
import { Expired } from '../expired';
import { Shell } from '../shell';
import { Chooser } from './chooser';

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  return { title: pageTitle(param(await searchParams, 'client_id'), 'Choose account') };
}

// Account chooser for `confirm` clients (prompt=select_account), and the consent step if a client ever needs one.
export default async function ConsentPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const clientId = param(sp, 'client_id');
  if (!clientId || !await validHostedQuery(sp, (await auth.$context).secret)) redirect('https://vertile.ai/');
  return <Shell clientId={clientId}>{await content(sp, clientId)}</Shell>;
}

async function content(sp: Awaited<SearchParams>, clientId: string | undefined) {
  const policy = await getClientPolicy(clientId);
  const appName = policy?.branding.name ?? 'this app';
  if (isExpiredQuery(sp)) return <Expired appName={appName} appUrl={policy?.branding.appUrl} verified={false} />;
  const state = param(sp, 'state');
  if (isClasses(themeFor(clientId)) && state?.startsWith('profile-') && policy?.branding.appUrl) {
    return await classesMobileForm(state, policy.branding.appUrl, true) ?? <>
      <h1>Use your Classes account</h1>
      <p className="muted">Return to Classes and sign in with the account used for this profile.</p>
      <a href={policy.branding.appUrl}>Back to Classes</a>
    </>;
  }
  const session = await auth.api.getSession({ headers: await headers() });
  return (
    <Chooser
      heading={<h1>Continue to {appName}</h1>}
      email={session?.user.email ?? null}
      appName={appName}
      appUrl={policy?.branding.appUrl}
      mode={(param(sp, 'prompt') ?? '').includes('select_account') ? 'select' : 'consent'}
      vertileNote={themeFor(clientId) === 'vertile'}
    />
  );
}
