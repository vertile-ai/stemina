import { AsyncLocalStorage } from 'node:async_hooks';
import { getOAuthProviderState } from '@better-auth/oauth-provider';
import { getOAuthState } from 'better-auth/api';
import type { ClientPolicy } from './policy';

// The client of the current request: a headless call (AsyncLocalStorage) or the signed OAuth query of a hosted /
// social flow. Verification and reset emails use this to brand the message and point the link back at the product.

type Entry = { clientId: string; policy: ClientPolicy };

const store = new AsyncLocalStorage<Entry>();

export function withClient<T>(clientId: string, policy: ClientPolicy, fn: () => Promise<T>) {
  return store.run({ clientId, policy }, fn);
}

export function currentRequestClient(): Entry | null {
  return store.getStore() ?? null;
}

/** The client of the OAuth flow this request belongs to, or null outside a flow. */
export async function currentFlowClientId(): Promise<string | null> {
  const fromStore = store.getStore()?.clientId;
  if (fromStore) return fromStore;
  const query = (await getOAuthProviderState())?.query ?? ((await getOAuthState()) as { query?: string } | null)?.query;
  return query ? new URLSearchParams(query).get('client_id') : null;
}
