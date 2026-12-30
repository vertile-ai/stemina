// Environment for the identity provider. In production (NODE_ENV=production) a missing or unsafe value stops the
// server before it serves anything. Every variable is documented in .env.example.
import { currentProductId } from './product';

export const isProduction = process.env.NODE_ENV === 'production';

/** Production builds can still be run against local fixture databases for acceptance tests. */
function isLocalFixture() {
  return process.env.AUTH_LOCAL_FIXTURE === '1' && process.env.APP_ENV === 'local' && /^http:\/\/localhost(?::\d+)?$/.test(process.env.BETTER_AUTH_URL ?? '');
}

/** Problems with this environment for production; empty when it is fine. */
export function productionProblems(env: Record<string, string | undefined>): string[] {
  const out: string[] = [];
  if (!env.PRODUCT_ID) out.push('PRODUCT_ID is required (one physical issuer/database per product)');
  if (!env.DATABASE_URL) out.push('DATABASE_URL is required');
  if (!env.VALID_AUDIENCES) out.push('VALID_AUDIENCES is required and must contain only this product API origins');
  if (!/^https:\/\/[^/]+$/.test(env.BETTER_AUTH_URL ?? '')) out.push('BETTER_AUTH_URL must be the public https origin, with no path (https://auth.stemina.com.au)');
  if ((env.BETTER_AUTH_SECRET ?? '').length < 32) out.push('BETTER_AUTH_SECRET must be a random value of at least 32 characters (openssl rand -base64 32)');
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) out.push('RESEND_API_KEY and EMAIL_FROM are required to send verification and password-reset email');
  return out;
}

export function checkEnvironment() {
  if (process.env.NEXT_PHASE !== 'phase-production-build') currentProductId();
  if (!isProduction || isLocalFixture()) {
    if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_URL) throw new Error('DATABASE_URL and BETTER_AUTH_URL are required (copy .env.example to .env)');
    return;
  }
  const problems = productionProblems(process.env);
  if (problems.length) throw new Error(`Refusing to start in production:\n- ${problems.join('\n- ')}`);
}

/** Comma-separated env value as a trimmed list. */
export const list = (value: string | undefined) => (value ?? '').split(',').map((x) => x.trim()).filter(Boolean);
