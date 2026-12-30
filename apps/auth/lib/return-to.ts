/** `returnTo` when its origin is the origin of one of the client's registered redirect URIs, otherwise null. The hosted
 *  account pages link back to the app only through this check, so they cannot be used to send someone elsewhere. */
export function allowedReturnTo(returnTo: string | null | undefined, redirectUris: readonly string[]): string | null {
  if (!returnTo) return null;
  let url: URL;
  try {
    url = new URL(returnTo);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const origins = redirectUris.flatMap((uri) => {
    try {
      return [new URL(uri).origin];
    } catch {
      return [];
    }
  });
  return origins.includes(url.origin) ? url.toString() : null;
}
