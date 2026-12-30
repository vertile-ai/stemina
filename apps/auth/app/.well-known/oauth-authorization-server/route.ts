import { oauthProviderAuthServerMetadata } from '@better-auth/oauth-provider';
import { auth } from '../../../lib/auth';
import { ensureProductDatabase } from '../../../lib/db';

// RFC 8414 metadata at the issuer root. Public, no credentials.
const metadata = oauthProviderAuthServerMetadata(auth, { headers: { 'Access-Control-Allow-Origin': '*' } });
export const GET = async (req: Request) => {
  await ensureProductDatabase();
  return metadata(req);
};
