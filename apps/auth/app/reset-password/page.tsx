import type { Metadata } from 'next';
import { getClientPolicy } from '../../lib/policy';
import { Expired } from '../expired';
import { isExpiredQuery, param, queryWithout, type SearchParams } from '../../lib/search';
import { pageTitle } from '../../lib/theme';
import { Shell } from '../shell';
import { ResetForm } from './reset-form';

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  return { title: pageTitle(param(await searchParams, 'client_id'), 'Reset password') };
}

// Without a token: ask for the email to send a reset link to. With one (from that link): choose a new password.
// The app's OAuth query rides along (through the email link too) so the user can continue signing in afterwards;
// if it has expired by then, the sign-in page sends them back to the app. Its client_id picks the look.
export default async function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const clientId = param(sp, 'client_id');
  const policy = await getClientPolicy(clientId);
  const branding = { appName: policy?.branding.name ?? 'Vertile', appUrl: policy?.branding.appUrl };
  if (!param(sp, 'token') && isExpiredQuery(sp)) return <Shell clientId={clientId}><Expired {...branding} verified={false} /></Shell>;
  return (
    <Shell clientId={clientId}>
      <h1>Reset your password</h1>
      <ResetForm {...branding} token={param(sp, 'token')} error={param(sp, 'error')} query={queryWithout(sp, ['token', 'error'])} />
    </Shell>
  );
}
