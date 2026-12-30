import { eq } from 'drizzle-orm';
import { db } from './db';
import { PRODUCT_IDS, currentProductId, type ProductId } from './product';
import { oauthClient } from './schema';
import type { SignInFlowId } from './sign-in-flow';

// The Vertile client policy, stored as JSON in oauth_client.metadata and enforced in lib/auth.ts.

export type SsoMode = 'shared' | 'confirm' | 'isolated';

export type ClientPolicy = {
  /** Product owning this client. It must match the process PRODUCT_ID. */
  productId: ProductId;
  /** Sign-in methods offered to this client: 'email' and/or social provider ids (google, github, apple, microsoft). */
  providers: string[];
  /** Kept for registered metadata. Every client is treated as isolated: no silent or one-click reuse of a Vertile
   *  session across products (docs/plan.md). */
  sso: SsoMode;
  /** 'open': password sign-up and first-time social sign-in may create an account. 'closed': no new accounts.
   *  'otp': a new account may be created only by verifying an emailed code (with signInFlow 'otp-first');
   *  password and social sign-up stay closed. */
  signup: 'open' | 'closed' | 'otp';
  /** How the email step continues (lib/sign-in-flow.ts). Missing: 'standard'. 'otp-first': an email code is the
   *  default, and a new address becomes an account on its first verified code when sign-up is 'open' or 'otp'. */
  signInFlow?: SignInFlowId;
  /** appUrl: the app's own sign-in entry. verifyUrl / resetUrl: where email links land on the product. Set per
   *  environment by clients:sync from ClientDef. */
  branding: { name: string; appUrl?: string; verifyUrl?: string; resetUrl?: string; termsUrl?: string; privacyUrl?: string };
};

export function parsePolicy(metadata: unknown): ClientPolicy | null {
  let value: unknown;
  try {
    value = typeof metadata === 'string' ? JSON.parse(metadata) : metadata;
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object' || !Array.isArray((value as ClientPolicy).providers)) return null;
  const productId = (value as { productId?: unknown }).productId;
  if (typeof productId !== 'string' || !(PRODUCT_IDS as readonly string[]).includes(productId)) return null;
  return value as ClientPolicy;
}

/** The policy of a registered client, or null when the client does not exist. For the hosted pages' display only. */
export async function getClientPolicy(clientId: string | undefined): Promise<ClientPolicy | null> {
  if (!clientId) return null;
  const [row] = await db.select({ metadata: oauthClient.metadata }).from(oauthClient).where(eq(oauthClient.clientId, clientId));
  const policy = row ? parsePolicy(row.metadata) : null;
  return policy?.productId === currentProductId() ? policy : null;
}
