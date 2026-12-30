import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '../../../lib/auth';
import { enabledSocialProviders } from '../../../lib/auth';
import { productAccountClientId } from '../../../lib/product';
import { getClientPolicy } from '../../../lib/policy';
import { param, type SearchParams } from '../../../lib/search';
import { pageTitle } from '../../../lib/theme';
import { Shell } from '../../shell';
import { SignOut } from '../../sign-out';
import { EmailAliases } from './email-aliases';

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  return { title: pageTitle(param(await searchParams, 'client_id'), 'Email addresses') };
}

/** Hosted account settings for a direct Vertile session. Apps may open this page after their own re-auth redirect. */
export default async function EmailAccountPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const current = await auth.api.getSession({ headers: await headers() });
  if (!current) redirect(`/account/sign-in${param(sp, 'client_id') ? `?client_id=${encodeURIComponent(param(sp, 'client_id')!)}` : ''}`);
  const policy = await getClientPolicy(param(sp, 'client_id') ?? productAccountClientId());
  const socialProviders = (policy?.providers ?? enabledSocialProviders).filter((provider) => enabledSocialProviders.includes(provider));
  return (
    <Shell clientId={param(sp, 'client_id')}>
      <div className="account-heading">
        <div>
          <p className="wordmark">ACCOUNT</p>
          <h1>Email addresses</h1>
        </div>
        <SignOut />
      </div>
      <p className="muted">Manage the verified addresses that can sign in to this product. Addresses are isolated per product.</p>
      <EmailAliases
        socialProviders={socialProviders}
        signInUrl={`/account/sign-in?force=1${param(sp, 'client_id') ? `&client_id=${encodeURIComponent(param(sp, 'client_id')!)}` : ''}`}
      />
    </Shell>
  );
}
