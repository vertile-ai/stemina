// Web and desktop talk to the server from its own origin (or the Vite proxy), so the session cookie goes along.
// Server data goes through TanStack Query: `useQuery({ queryKey: ['home'], queryFn: () => api('/api/home') })`.
// Query keys are the API path without /api, split on '/', so invalidating ['arena'] refreshes every Arena query.

export class SignedOut extends Error {}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const form = init?.body instanceof FormData ? init.body : undefined;
  const res = await fetch(path, {
    method: init?.method ?? (init?.body !== undefined ? 'POST' : 'GET'),
    headers: form ? { 'X-Mina-Upload': '1' } : init?.body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: form ?? (init?.body !== undefined ? JSON.stringify(init.body) : undefined),
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  // A 401 is a missing session everywhere except the sign-in form, where the server's message says why (wrong password).
  if (res.status === 401) throw new SignedOut(data.error ?? data.message ?? 'Signed out');
  if (!res.ok) throw new ApiError(data.error ?? data.message ?? `Request failed (${res.status})`, res.status);
  return data as T;
}

/** Ids contain '/' ('chemistry/C2.2b'): encode them for a path segment. */
export const enc = (id: string) => encodeURIComponent(id);

export const signIn = (body: { email: string; password: string }) => api('/api/session/sign-in', { body });
export const verifyEmail = (token: string) => api('/api/session/verify-email', { body: { token } });
export const requestPasswordReset = (email: string) => api('/api/session/request-password-reset', { body: { email } });
export const resetPassword = (token: string, password: string) => api('/api/session/reset-password', { body: { token, new_password: password } });
export const startSocial = (next: string) => {
  window.location.assign(`/api/session/social/google?next=${encodeURIComponent(next)}`);
};
export const signOut = () => api('/api/auth/sign-out', { body: {} });
