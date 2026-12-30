import { ISSUER } from './auth';

/** True when this Set-Cookie name is a better-auth session cookie. */
const isSessionCookie = (setCookie: string) => /session_token/i.test(setCookie.split('=', 1)[0] ?? '');

function isOffIssuer(value: string) {
  try {
    return new URL(value, ISSUER).origin !== new URL(ISSUER).origin;
  } catch {
    return false;
  }
}

/**
 * When better-auth is sending the user back to a product (an authorization code, either as a Location or as a
 * JSON `url`), drop any Vertile session cookie so a sign-in in one product cannot be reused in another.
 * Cookies for redirects that stay on this issuer (the hosted pages) are left alone.
 */
export async function stripSessionCookieOnExit(res: Response): Promise<Response> {
  let leaving = false;
  const location = res.headers.get('location');
  if (location) leaving = isOffIssuer(location);
  if (!leaving && res.headers.get('content-type')?.includes('application/json')) {
    try {
      const url = ((await res.clone().json()) as { url?: string }).url;
      if (url) leaving = isOffIssuer(url);
    } catch {
      // Not JSON, or no url field.
    }
  }
  if (!leaving) return res;
  const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  if (!cookies.some(isSessionCookie)) return res;
  const headers = new Headers(res.headers);
  headers.delete('set-cookie');
  for (const c of cookies) {
    if (isSessionCookie(c)) {
      const name = c.split('=', 1)[0]!.trim();
      const secure = new URL(ISSUER).protocol === 'https:' ? '; Secure' : '';
      headers.append('set-cookie', `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`);
    } else {
      headers.append('set-cookie', c);
    }
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
