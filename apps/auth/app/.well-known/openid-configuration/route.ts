import { oauthProviderOpenIdConfigMetadata } from '@better-auth/oauth-provider';
import { auth } from '../../../lib/auth';
import { ensureProductDatabase } from '../../../lib/db';

// OIDC discovery at the issuer root (the issuer is the bare origin). Public, no credentials.
const metadata = oauthProviderOpenIdConfigMetadata(auth, { headers: { 'Access-Control-Allow-Origin': '*' } });
export const GET = async (req: Request) => {
  await ensureProductDatabase();
  return metadata(req);
};
