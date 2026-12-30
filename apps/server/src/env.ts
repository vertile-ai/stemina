// Startup checks for the server's environment. In production (NODE_ENV=production) a missing or unsafe value stops
// the server before it serves anything; in development the .env from .env.example is fine as it is.
// Every variable is documented in apps/server/.env.example and docs/deploy.md.

export const DEV_SECRET = 'dev-only-secret-change-me-in-every-real-environment';

/** Problems with this environment for production; empty when it is fine. Pure, for tests. */
export function productionProblems(env: Record<string, string | undefined>): string[] {
  const out: string[] = [];
  if (!env.DATABASE_URL) out.push('DATABASE_URL is required');
  const url = env.BETTER_AUTH_URL ?? '';
  if (!/^https:\/\/[^/]+$/.test(url)) out.push('BETTER_AUTH_URL must be the public https origin of the app, with no path (https://play.stemina.com.au)');
  const secret = env.BETTER_AUTH_SECRET ?? '';
  if (secret.length < 32 || secret === DEV_SECRET) out.push('BETTER_AUTH_SECRET must be a random value of at least 32 characters (openssl rand -base64 32)');
  const vertilePlayUrl = env.VERTILE_PLAY_AUTH_URL;
  if (!/^https:\/\/[^/]+$/.test(vertilePlayUrl ?? '')) out.push('VERTILE_PLAY_AUTH_URL must be the https origin of Stemina Play Vertile');
  if (!env.VERTILE_CLIENT_SECRET) out.push('VERTILE_CLIENT_SECRET is required (the stemina-web client secret registered at Vertile)');
  for (const o of (env.CLIENT_ORIGINS ?? '').split(',').filter(Boolean))
    if (!/^https?:\/\/[^/]+$/.test(o)) out.push(`CLIENT_ORIGINS entry "${o}" must be an origin like https://example.com`);
  return out;
}

export const isProduction = process.env.NODE_ENV === 'production';

export function checkEnvironment() {
  if (!isProduction) {
    if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_URL) throw new Error('DATABASE_URL and BETTER_AUTH_URL are required (copy apps/server/.env.example to .env, or run pnpm dev)');
    return;
  }
  const problems = productionProblems(process.env);
  if (problems.length) throw new Error(`Refusing to start in production:\n- ${problems.join('\n- ')}`);
}
