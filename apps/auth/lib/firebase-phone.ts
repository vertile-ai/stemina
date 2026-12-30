import {
  APIError,
  createAuthEndpoint,
  freshSessionMiddleware,
} from 'better-auth/api';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './db';
import { account } from './schema';

export function firebaseConfig() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const apiKey = process.env.FIREBASE_WEB_API_KEY;
  const appId = process.env.FIREBASE_WEB_APP_ID;
  return projectId && apiKey && appId
    ? { projectId, apiKey, appId, authDomain: projectId + '.firebaseapp.com' }
    : null;
}

const keys = createRemoteJWKSet(
  new URL(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
  ),
);
const providerId = 'firebase-phone';
const body = z.object({ userId: z.string().min(1), idToken: z.string().min(1).max(8192) });

async function verifiedAccountId(token: string) {
  const config = firebaseConfig();
  if (!config)
    throw new APIError('SERVICE_UNAVAILABLE', {
      message: 'Mobile verification is unavailable.',
    });
  try {
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ['RS256'],
      issuer: 'https://securetoken.google.com/' + config.projectId,
      audience: config.projectId,
      requiredClaims: ['sub', 'exp', 'iat', 'auth_time'],
      maxTokenAge: '5m',
    });
    const firebase = payload.firebase as
      | { sign_in_provider?: string; tenant?: string }
      | undefined;
    const age = Date.now() / 1000 - Number(payload.auth_time);
    if (
      firebase?.sign_in_provider !== 'phone' ||
      firebase.tenant ||
      typeof payload.auth_time !== 'number' ||
      age < -5 ||
      age > 300 ||
      typeof payload.phone_number !== 'string' ||
      !/^\+61\d{9}$/.test(payload.phone_number)
    )
      throw Error('Invalid phone verification');
    return payload.sub + ':' + payload.phone_number;
  } catch {
    throw new APIError('UNAUTHORIZED', {
      message: 'Verify your mobile number again.',
    });
  }
}
const linkedAccount = (id: string) =>
  and(eq(account.providerId, providerId), eq(account.accountId, id));

/**
 * Verify a fresh phone assertion for a destructive account operation. Linking a phone is not enough: the caller
 * must present a newly issued Firebase token and it must already belong to this Vertile identity.
 */
export async function verifyFreshPhoneProof(idToken: string, userId: string): Promise<void> {
  const id = await verifiedAccountId(idToken);
  const [linked] = await db.select({ userId: account.userId }).from(account).where(linkedAccount(id));
  if (linked?.userId !== userId)
    throw new APIError('FORBIDDEN', { message: 'This mobile number is not linked to this account.' });
}

export const firebasePhone = {
  id: 'firebase-phone',
  endpoints: {
    linkVerifiedMobile: createAuthEndpoint(
      '/mobile/link',
      { method: 'POST', body, use: [freshSessionMiddleware] },
      async (ctx) => {
        const user = ctx.context.session.user;
        if (ctx.body.userId !== user.id)
          throw new APIError('FORBIDDEN', { message: 'Your account changed. Open your profile from Classes again.' });
        if (!user.emailVerified)
          throw new APIError('FORBIDDEN', {
            message: 'Verify your email before linking a mobile number.',
          });
        const id = await verifiedAccountId(ctx.body.idToken);
        await db
          .insert(account)
          .values({
            id: crypto.randomUUID(),
            providerId,
            accountId: id,
            userId: user.id,
          })
          .onConflictDoNothing();
        const [linked] = await db
          .select({ userId: account.userId })
          .from(account)
          .where(linkedAccount(id));
        if (linked?.userId !== user.id)
          throw new APIError('CONFLICT', {
            message: 'This mobile number is already linked.',
          });
        return ctx.json({ ok: true });
      },
    ),
  },
};
