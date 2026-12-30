import { constantTimeEqual, makeSignature } from 'better-auth/crypto';

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** First value of a search param. */
export const param = (sp: Record<string, string | string[] | undefined>, key: string) => {
  const v = sp[key];
  return Array.isArray(v) ? v[0] : v;
};

/** The page's query without `omit` (our own notice params), as `?...` or ''. Keeps the signed OAuth query intact for
 *  links between the hosted pages. */
export function queryWithout(sp: Record<string, string | string[] | undefined>, omit: string[]) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (omit.includes(k) || v === undefined) continue;
    for (const x of Array.isArray(v) ? v : [v]) q.append(k, x);
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** True when the page carries a signed OAuth query whose `exp` (unix seconds, set by @better-auth/oauth-provider)
 *  has passed. The server would reject it with invalid_signature. */
export function isExpiredQuery(sp: Record<string, string | string[] | undefined>) {
  const exp = Number(param(sp, 'exp'));
  return !!param(sp, 'sig') && Number.isFinite(exp) && exp * 1000 < Date.now();
}

/** Authenticate the hosted page's product and state before rendering account-specific controls.
 * The provider signs the sorted query pairs named by ba_param; notices added by email links are unsigned. */
export async function validHostedQuery(sp: Awaited<SearchParams>, secret: string) {
  const params = new URLSearchParams(queryWithout(sp, []));
  const names = new Set(params.getAll('ba_param'));
  const sig = params.get('sig');
  if (!sig || params.getAll('sig').length !== 1 || !names.has('client_id') || !names.has('exp')) return false;
  if (params.has('state') && !names.has('state')) return false;
  const signed = [...params].filter(([key]) => key === 'ba_param' || names.has(key));
  signed.sort(([a, x], [b, y]) => a < b ? -1 : a > b ? 1 : x < y ? -1 : x > y ? 1 : 0);
  return constantTimeEqual(sig, await makeSignature(new URLSearchParams(signed).toString(), secret));
}
