import { ACCOUNT_DELETED, ACCOUNT_DELETED_MESSAGE } from '@app/shared';
import * as Browser from 'expo-web-browser';
import { AuthRequest, TokenResponse, exchangeCodeAsync, makeRedirectUri, revokeAsync } from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Sign-in happens on a Stemina screen. The server talks to Vertile and returns tokens issued for this API
// (aud = API_URL). The app keeps only the tokens: in the device keychain, or in local storage on Expo web.
const WEB = Platform.OS === 'web';
/** The server's API, also the audience of the tokens. On a real phone, set EXPO_PUBLIC_API_URL to an address the
 *  phone can reach (localhost is the phone itself). */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3100';

Browser.maybeCompleteAuthSession();
const authOrigin = process.env.EXPO_PUBLIC_AUTH_URL ?? (API_URL.startsWith('https:') ? 'https://auth.stemina.com.au' : 'http://localhost:4400');
const discovery = { authorizationEndpoint: authOrigin + '/api/v1/social/authorize', tokenEndpoint: authOrigin + '/api/auth/oauth2/token', revocationEndpoint: authOrigin + '/api/auth/oauth2/revoke' };
const mobileClient = 'stemina-mobile';
let publicClient = false;

const KEY = 'stemina.tokens';
const saved = WEB
  ? { get: async () => localStorage.getItem(KEY), set: async (v: string) => localStorage.setItem(KEY, v), clear: async () => localStorage.removeItem(KEY) }
  : { get: () => SecureStore.getItemAsync(KEY), set: (v: string) => SecureStore.setItemAsync(KEY, v), clear: () => SecureStore.deleteItemAsync(KEY) };

let tokens: TokenResponse | null = null;

// Development only: the server refuses tokens to seeded test accounts, so a __DEV__ password sign-in keeps the
// platform's session cookie (RN fetch stores it) and sends requests without a bearer. Production keeps tokens only.
const COOKIE = 'stemina.devcookie';
const cookieFlag = WEB
  ? { get: async () => localStorage.getItem(COOKIE), set: async () => localStorage.setItem(COOKIE, '1'), clear: async () => localStorage.removeItem(COOKIE) }
  : { get: () => SecureStore.getItemAsync(COOKIE), set: () => SecureStore.setItemAsync(COOKIE, '1'), clear: () => SecureStore.deleteItemAsync(COOKIE) };
let cookieSession = false;

export async function loadTokens() {
  cookieSession = __DEV__ && (await cookieFlag.get()) === '1';
  const t = await saved.get();
  const stored = t ? JSON.parse(t) : null;
  publicClient = stored?.clientId === mobileClient;
  tokens = stored ? new TokenResponse(stored) : null;
  return !!tokens;
}

async function save(t: TokenResponse | null) {
  tokens = t;
  if (t) await saved.set(JSON.stringify({ ...t.getRequestConfig(), clientId: publicClient ? mobileClient : undefined }));
  else await saved.clear();
}

type TokenBody = { access_token: string; refresh_token?: string; expires_in?: number; token_type?: string; error?: string };

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

// The platform's network error ("fetch failed: Could not connect to the server.") is not for learners.
const offline = () => { throw new Error("Can't reach Stemina. Check your connection and try again."); };

async function session<T = TokenBody>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_URL}/api/session/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'include',
  }).catch(offline);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status);
  return data;
}

function asTokenResponse(data: TokenBody) {
  return new TokenResponse({
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
    tokenType: 'bearer',
  });
}

/** Email and password sign-in through the Stemina API. Resolves true once tokens are stored. */
export async function signIn(email: string, credential: string, method = 'password') {
  const field = method === 'email-otp' ? 'otp' : 'password';
  if (__DEV__ && field === 'password') {
    // Seeded test accounts get no tokens by design: sign in for a session cookie instead (see COOKIE above).
    await session('sign-in', { email, password: credential });
    cookieSession = true;
    await cookieFlag.set();
    return true;
  }
  const data = await session('sign-in?tokens=1', { email, [field]: credential, tokens: true });
  if (!data.access_token) return false;
  publicClient = false;
  await save(asTokenResponse(data));
  return true;
}

export const loginMethods = (email: string) => session<{ methods: string[]; resource: string }>('email-intent', { email });
export const sendCode = (email: string) => session('send-code', { email });

export async function signInSocial(provider: string, resource: string) {
  const redirectUri = makeRedirectUri({ scheme: 'stemina', path: 'auth/callback' });
  const request = new AuthRequest({ clientId: mobileClient, redirectUri, scopes: ['openid', 'email', 'profile', 'offline_access'],
    extraParams: { provider, resource } });
  await request.makeAuthUrlAsync(discovery);
  const result = await request.promptAsync(discovery);
  if (result.type !== 'success' || !request.codeVerifier || !result.params.code) throw Error('Sign-in did not finish.');
  const token = await exchangeCodeAsync({ clientId: mobileClient, code: result.params.code, redirectUri,
    extraParams: { code_verifier: request.codeVerifier, resource } }, discovery);
  publicClient = true;
  await save(token);
}

export async function signUp(name: string, email: string, password: string) {
  await session('sign-up', { name, email, password });
}

/** A current access token, refreshed when it is about to expire; null when signed out. */
async function accessToken(): Promise<string | null> {
  if (!tokens) return null;
  if (!tokens.shouldRefresh()) return tokens.accessToken;
  if (!tokens.refreshToken) return null;
  try {
    if (publicClient) {
      await save(await tokens.refreshAsync({ clientId: mobileClient, extraParams: { resource: API_URL } }, discovery));
      return tokens!.accessToken;
    }
    const data = await session('refresh', { refresh_token: tokens.refreshToken });
    await save(asTokenResponse(data));
    return tokens!.accessToken;
  } catch {
    await save(null);
    return null;
  }
}

export async function signOut() {
  if (cookieSession) {
    cookieSession = false;
    await cookieFlag.clear();
    await fetch(`${API_URL}/api/auth/sign-out`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: '{}' }).catch(() => {});
  }
  const refreshToken = tokens?.refreshToken;
  await save(null);
  if (refreshToken && publicClient) await revokeAsync({ clientId: mobileClient, token: refreshToken }, discovery).catch(() => {});
  else if (refreshToken) await session('revoke', { refresh_token: refreshToken }).catch(() => {});
}

export class SignedOut extends Error {}

// Why the app last signed the learner out, for the sign-in screen to show once (a deleted account).
let notice = '';
export const signInNotice = () => notice;
export const clearSignInNotice = () => { notice = ''; };

/** Forget this device's sign-in: tokens and the dev cookie flag. */
async function forget() {
  if (cookieSession) {
    cookieSession = false;
    await cookieFlag.clear();
  }
  await save(null);
}

/** How api() authenticates a request (bearer, or the dev cookie), for the Arena's live stream. */
export async function authInit(): Promise<{ headers: Record<string, string>; credentials: 'include' | 'omit' }> {
  const token = cookieSession ? null : await accessToken();
  if (!token && !cookieSession) throw new SignedOut();
  return { headers: token ? { authorization: `Bearer ${token}` } : {}, credentials: cookieSession ? 'include' : 'omit' };
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const token = cookieSession ? null : await accessToken();
  if (!token && !cookieSession) throw new SignedOut();
  const res = await fetch(`${API_URL}${path}`, {
    method: init?.method ?? (init?.body ? 'POST' : 'GET'),
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init?.body ? { 'content-type': 'application/json' } : {}) },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    credentials: cookieSession ? 'include' : 'omit',
  }).catch(offline);
  // A 401 from /api/session/* (e.g. account emails without a bearer in a dev cookie session) is that action's error,
  // not the end of the session.
  if (res.status === 401 && !path.startsWith('/api/session/')) {
    await forget();
    throw new SignedOut();
  }
  const data = await res.json().catch(() => ({}));
  // A deleted account: its phone token still verifies, so the server says so here (GET /api/me, or any request).
  if (res.status === 403 && data.code === ACCOUNT_DELETED) {
    notice = data.error ?? ACCOUNT_DELETED_MESSAGE;
    await forget();
    throw new SignedOut();
  }
  if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status);
  return data as T;
}
