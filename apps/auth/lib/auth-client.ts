'use client';
import { oauthProviderClient } from '@better-auth/oauth-provider/client';
import { createAuthClient } from 'better-auth/react';

// Browser client for the hosted pages. oauthProviderClient adds the page's signed OAuth query (`oauth_query`) to
// every POST, so a sign-in, sign-up or account choice continues the app's authorize request.
export const authClient = createAuthClient({ plugins: [oauthProviderClient()] });

/**
 * Navigate to the URL the server returned (the app's redirect_uri with a code), or to `fallback`.
 * A `{ url, redirect: true }` response is already navigated by better-auth's default redirect fetch plugin;
 * navigating again would hit the app callback twice and the single-use code would fail on the second request.
 */
export function follow(data: unknown, fallback: string) {
  const d = data as { url?: string; redirect?: boolean } | null;
  if (d?.redirect && d.url) return;
  window.location.href = d?.url || fallback;
}

/** The server rejects an expired signed OAuth query with `{ error: 'invalid_signature' }`. */
export const isInvalidSignature = (error: unknown) => (error as { error?: string } | null)?.error === 'invalid_signature';
