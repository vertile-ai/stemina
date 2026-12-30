import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '../../../lib/auth';
import { accountSession } from '../../../lib/account-session';
import { db } from '../../../lib/db';
import { parsePolicy } from '../../../lib/policy';
import { currentProductId, productAccountClientId, productAllowsClient } from '../../../lib/product';
import { allowedReturnTo } from '../../../lib/return-to';
import { oauthClient } from '../../../lib/schema';
import { param, type SearchParams } from '../../../lib/search';
import { pageTitle } from '../../../lib/theme';
import { Shell } from '../../shell';
import { PasswordForm } from './password-form';

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  return { title: pageTitle(param(await searchParams, 'client_id'), 'Password') };
}

/** Turn password sign-in on, change it or turn it off for a direct Vertile session. Apps open this page with their
 *  client_id and a return_to on one of that client's redirect origins (the "Back to" link). Needs a fresh sign-in. */
export default async function PasswordAccountPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const clientId = param(sp, 'client_id');
  const own = new URLSearchParams();
  if (clientId) own.set('client_id', clientId);
  if (param(sp, 'return_to')) own.set('return_to', param(sp, 'return_to')!);
  const self = `/account/password${own.size ? `?${own}` : ''}`;
  const signIn = (force: boolean) => `/account/sign-in?${new URLSearchParams({ ...(force && { force: '1' }), ...(clientId && { client_id: clientId }), next: self })}`;

  const current = await accountSession(await headers(), true);
  if (!current) redirect(signIn(false));
  if (current === 'stale') redirect(signIn(true));

  const id = clientId ?? productAccountClientId();
  const [client] = productAllowsClient(currentProductId(), id)
    ? await db.select({ metadata: oauthClient.metadata, redirectUris: oauthClient.redirectUris }).from(oauthClient).where(eq(oauthClient.clientId, id)).limit(1)
    : [];
  const policy = client ? parsePolicy(client.metadata) : null;
  const back = (client && allowedReturnTo(param(sp, 'return_to'), client.redirectUris)) ?? policy?.branding.appUrl;
  const ctx = await auth.$context;
  const hasPassword = (await ctx.internalAdapter.findAccounts(current.user.id)).some((a) => a.providerId === 'credential' && !!a.password);
  return (
    <Shell clientId={clientId}>
      <div className="heading">
        <h1>Password</h1>
      </div>
      <PasswordForm hasPassword={hasPassword} signInUrl={signIn(true)} />
      {back && <a href={back}>Back to {policy?.branding.name ?? 'the app'}</a>}
    </Shell>
  );
}
