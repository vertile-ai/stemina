// Upsert the oauth_client rows for APP_ENV from lib/clients.ts. Confidential secrets come from env vars and are
// stored the way @better-auth/oauth-provider stores them by default ("hashed": SHA-256, base64url, no padding).
import { createHash, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { clients, type AppEnv } from '../lib/clients';
import { db, ensureProductDatabase, sql } from '../lib/db';
import { oauthClient } from '../lib/schema';
import { currentProductId } from '../lib/product';

const appEnv = (process.env.APP_ENV ?? 'local') as AppEnv;
if (!['local', 'production'].includes(appEnv)) throw new Error(`APP_ENV must be local or production (got ${appEnv})`);
await ensureProductDatabase();
const productId = currentProductId();
const allowed = clients.filter((client) =>
  (client.productId === productId || client.productId === null) && Boolean(client.redirectUris[appEnv]?.length),
);
const allowedIds = new Set(allowed.map((client) => client.clientId));
const registered = await db.select({ clientId: oauthClient.clientId }).from(oauthClient);
for (const row of registered) {
  if (!allowedIds.has(row.clientId)) {
    await db.update(oauthClient).set({ disabled: true, updatedAt: new Date() }).where(eq(oauthClient.clientId, row.clientId));
  }
}

const hashSecret = (secret: string) => createHash('sha256').update(secret).digest('base64url');

for (const c of allowed) {
  const redirectUris = c.redirectUris[appEnv];
  if (!redirectUris?.length) continue;
  const secret = c.secretEnv ? process.env[c.secretEnv] : undefined;
  if (c.type === 'confidential' && !secret) throw new Error(`${c.secretEnv} is required for confidential client ${c.clientId}`);
  // The local confidential fixture can authenticate seeded clinic staff, but it must not open password or code
  // sign-up on the clinic product. Other products keep the fixture's open signup policy for local e2e setup.
  const policy = productId === 'macey-clinic' && c.clientId === 'local-test' ? { ...c.policy, signup: 'closed' as const } : c.policy;
  const now = new Date();
  const values = {
    clientId: c.clientId,
    name: c.name,
    clientSecret: secret ? hashSecret(secret) : null,
    public: c.type === 'public',
    type: c.type === 'public' ? 'native' : 'web',
    tokenEndpointAuthMethod: c.type === 'public' ? 'none' : 'client_secret_basic',
    grantTypes: ['authorization_code', 'refresh_token'],
    responseTypes: ['code'],
    scopes: ['openid', 'profile', 'email', 'offline_access'],
    redirectUris,
    requirePKCE: true,
    // The plugin's consent screen is never shown; `confirm` uses the account chooser instead (lib/auth.ts).
    skipConsent: true,
    enableEndSession: true,
    disabled: false,
    metadata: { productId, ...policy, branding: { ...policy.branding, appUrl: c.appUrl?.[appEnv], verifyUrl: c.verifyUrl?.[appEnv], resetUrl: c.resetUrl?.[appEnv] } },
    updatedAt: now,
  };
  await db
    .insert(oauthClient)
    .values({ id: randomUUID(), createdAt: now, ...values })
    .onConflictDoUpdate({ target: oauthClient.clientId, set: values });
  console.log(`synced ${c.clientId} (${c.type}, sso=${c.policy.sso}) redirects=${redirectUris.join(' ')}`);
}
await sql.end();
