import type { ClientPolicy } from './policy';
import type { ProductId } from './product';

// Registered OAuth clients per environment. `pnpm clients:sync` upserts the rows for APP_ENV into oauth_client.
// Add a client: add an entry here, set its secret env var (confidential clients), run clients:sync in each env.

export type AppEnv = 'local' | 'production';

export type ClientDef = {
  clientId: string;
  /** The product database and issuer that may serve this client. */
  /** Local test clients use null and are stamped with the current product during clients:sync. */
  productId: ProductId | null;
  name: string;
  /** confidential: a backend with a secret (+ PKCE). public: native or browser app, PKCE only. */
  type: 'confidential' | 'public';
  /** Env var holding the confidential client's secret. Never generated or printed here. */
  secretEnv?: string;
  /** Policy without branding.appUrl; clients:sync adds this environment's appUrl. */
  policy: Omit<ClientPolicy, 'productId'>;
  /** The app's own sign-in entry point per environment, shown as "Back to <app>" when a sign-in link has expired. */
  appUrl?: Partial<Record<AppEnv, string>>;
  /** Product pages that consume verification and password-reset tokens from branded email. */
  verifyUrl?: Partial<Record<AppEnv, string>>;
  resetUrl?: Partial<Record<AppEnv, string>>;
  /** Redirect URIs per environment; a client with none for an environment is not registered there. */
  redirectUris: Partial<Record<AppEnv, string[]>>;
};

const steminaLegal = { termsUrl: 'https://stemina.com.au/terms/', privacyUrl: 'https://stemina.com.au/privacy/' };
const steminaAppUrl = { local: 'http://localhost:5173/sign-in', production: 'https://play.stemina.com.au/sign-in' };
const steminaVerifyUrl = { local: 'http://localhost:5173/verify-email', production: 'https://play.stemina.com.au/verify-email' };
const steminaResetUrl = { local: 'http://localhost:5173/reset-password', production: 'https://play.stemina.com.au/reset-password' };
const maceyAppUrl = { local: 'https://m-macey.vertile.ai', production: 'https://m-macey.vertile.ai' };
const maceyVerifyUrl = { local: 'http://localhost:4330/m/verify-email', production: 'https://m-macey.vertile.ai/verify-email' };
const maceyResetUrl = { local: 'http://localhost:4330/m/reset-password', production: 'https://m-macey.vertile.ai/reset-password' };
// TODO: Noop's Vertile callback is not built yet (docs/plan.md Phase 4). Placeholder only.
const NOOP_WEB_CALLBACK_TODO = 'https://noop-web.invalid/api/auth/oauth2/callback/vertile';
const steminaMobileRedirects = ['stemina://auth/callback', 'exp://localhost:8081/--/auth/callback', 'http://localhost:8081/auth/callback'];
// Macey: the installed app, the same app in Expo Go during development, and the phone website, at the root of
// m-macey.vertile.ai and under /m on the clinic server (production VM on localhost:4340, local test server on 4330).
const maceyPatientRedirects = ['macey://auth/callback', 'exp://localhost:8081/--/auth/callback', 'https://m-macey.vertile.ai/auth/callback', 'http://localhost:4340/m/auth/callback'];
const maceyPatientLocalRedirects = ['http://patient.e2e.localhost:4350/m/auth/callback', 'macey://auth/callback', 'exp://localhost:8081/--/auth/callback', 'http://localhost:4330/m/auth/callback', 'http://localhost:4340/m/auth/callback'];

export const clients: ClientDef[] = [
  {
    clientId: 'stemina-web',
    productId: 'stemina-play',
    name: 'Stemina',
    type: 'confidential',
    secretEnv: 'CLIENT_SECRET_STEMINA_WEB',
    policy: { providers: ['email', 'google'], sso: 'isolated', signup: 'open', signInFlow: 'otp-first', branding: { name: 'Stemina', ...steminaLegal } },
    appUrl: steminaAppUrl,
    verifyUrl: steminaVerifyUrl,
    resetUrl: steminaResetUrl,
    // Stemina's server is a confidential client of this API. Locally the web dev server (5183) proxies /api to the
    // server; 3101 is Stemina worktree slot 1. Redirect URIs remain registered for social sign-in and token issuance.
    redirectUris: {
      local: [
        'http://localhost:5173/api/session/social/callback',
        'http://localhost:5183/api/session/social/callback',
        'http://localhost:5173/api/auth/oauth2/callback/vertile',
        'http://localhost:5183/api/auth/oauth2/callback/vertile',
        'http://localhost:3101/api/auth/oauth2/callback/vertile',
        'http://localhost:5173/api/session/account-emails/callback',
        'http://localhost:5183/api/session/account-emails/callback',
      ],
      production: [
        'https://play.stemina.com.au/api/auth/oauth2/callback/vertile',
        'https://play.stemina.com.au/api/session/social/callback',
        'https://play.stemina.com.au/api/session/account-emails/callback',
        'https://play.stemina.guru/api/auth/oauth2/callback/vertile',
        'https://play.stemina.guru/api/session/social/callback',
        'https://play.stemina.guru/api/session/account-emails/callback',
      ],
    },
  },
  {
    clientId: 'stemina-mobile',
    productId: 'stemina-play',
    name: 'Stemina',
    type: 'public',
    policy: { providers: ['email', 'google'], sso: 'isolated', signup: 'open', signInFlow: 'otp-first', branding: { name: 'Stemina', ...steminaLegal } },
    appUrl: steminaAppUrl,
    verifyUrl: steminaVerifyUrl,
    resetUrl: steminaResetUrl,
    redirectUris: { local: steminaMobileRedirects, production: steminaMobileRedirects },
  },
  {
    clientId: 'macey-patient',
    productId: 'macey-patient',
    name: 'Macey',
    type: 'public',
    policy: {
      providers: ['email', 'google'],
      sso: 'isolated',
      signup: 'open',
      branding: { name: 'Macey', termsUrl: 'https://vertile.ai/products/macey/terms/', privacyUrl: 'https://vertile.ai/products/macey/privacy/' },
    },
    appUrl: maceyAppUrl,
    verifyUrl: maceyVerifyUrl,
    resetUrl: maceyResetUrl,
    redirectUris: { local: maceyPatientLocalRedirects, production: maceyPatientRedirects },
  },
  // The Macey clinic desktop app (Electron). Staff are added by their clinic in Macey; anyone may prove an email here
  // with an emailed code (the first code creates the Vertile account), and Macey decides access by that verified email.
  // No password or social sign-up. Email only because Google blocks its sign-in inside an Electron window. The app
  // bundles its UI and talks to the production API (api-macey.vertile.ai), which finishes sign-in at its own callback;
  // localhost:4340 is the VM's own address. business-macey.vertile.ai is the same clinic UI as a public web app.
  {
    clientId: 'macey-clinic',
    productId: 'macey-clinic',
    name: 'Macey',
    type: 'public',
    policy: { providers: ['email'], sso: 'isolated', signup: 'otp', signInFlow: 'otp-first', branding: { name: 'Macey' } },
    appUrl: { local: 'http://localhost:4330', production: 'http://localhost:4340' },
    redirectUris: {
      // The last two are Macey's e2e run (e2e/run.mjs), which serves staff and patient on their own host names.
      local: ['http://localhost:4330', 'http://localhost:5173', 'http://localhost:4340', 'http://staff.e2e.localhost:4350', 'http://patient.e2e.localhost:4350'].map(
        (o) => `${o}/api/auth/oauth2/callback/vertile`,
      ),
      production: ['http://localhost:4340', 'https://api-macey.vertile.ai', 'https://business-macey.vertile.ai'].map((o) => `${o}/api/auth/oauth2/callback/vertile`),
    },
  },
  // Confidential client for Macey's API server (patient email/password goes through the API, not the public app).
  // Local only until the production cutover; do not register this in production until Jason approves.
  {
    clientId: 'macey-api',
    productId: 'macey-patient',
    name: 'Macey',
    type: 'confidential',
    secretEnv: 'CLIENT_SECRET_MACEY_API',
    policy: { providers: ['email', 'google'], sso: 'isolated', signup: 'open', branding: { name: 'Macey' } },
    appUrl: maceyAppUrl,
    verifyUrl: maceyVerifyUrl,
    resetUrl: maceyResetUrl,
    redirectUris: { local: ['http://localhost:4330/api/vertile/callback'] },
  },
  // Stemina Classes (tutoring): one client per sign-in look, otherwise identical. Classes' front end picks the client by
  // its entry point. The Classes server checks the account enrolment after the callback.
  ...(['stemina-classes-student', 'stemina-classes-teacher', 'stemina-classes-parent'] as const).map(
    (clientId): ClientDef => ({
      clientId,
      productId: clientId,
      name: 'Stemina',
      type: 'public',
      // otp-first: a parent or student with no account yet signs in with an email code; the first code creates it.
      policy: { providers: ['email', 'google'], sso: 'isolated', signup: 'open', signInFlow: 'otp-first', branding: { name: 'Stemina Classes', ...steminaLegal } },
      // Classes is served at classes.stemina.com.au; the original Vercel address keeps working, so both callbacks stay
      // registered (the Classes server calls back to whichever of the two the visitor opened).
      appUrl: { local: 'http://localhost:5188', production: 'https://classes.stemina.com.au' },
      redirectUris: {
        local: ['http://localhost:5188/api/vertile/callback'],
        production: ['https://stemina-classes.vercel.app/api/vertile/callback', 'https://classes.stemina.com.au/api/vertile/callback'],
      },
    }),
  ),
  {
    clientId: 'noop-web',
    productId: 'noop',
    name: 'Noop',
    type: 'confidential',
    secretEnv: 'CLIENT_SECRET_NOOP_WEB',
    policy: { providers: ['email', 'google', 'github'], sso: 'isolated', signup: 'open', branding: { name: 'Noop' } },
    redirectUris: { local: [NOOP_WEB_CALLBACK_TODO], production: [NOOP_WEB_CALLBACK_TODO] },
  },
  {
    clientId: 'vertile-flags',
    productId: 'vertile-flags',
    name: 'Vertile Flags',
    type: 'confidential',
    secretEnv: 'CLIENT_SECRET_FLAGS',
    policy: { providers: ['google'], sso: 'isolated', signup: 'closed', branding: { name: 'Vertile Flags' } },
    appUrl: { production: 'https://flags.vertile.ai' },
    redirectUris: { production: ['https://flags.vertile.ai/auth/callback'] },
  },
  // Local-only clients for scripts/e2e.ts.
  {
    clientId: 'local-test',
    productId: null,
    name: 'Local test',
    type: 'confidential',
    secretEnv: 'CLIENT_SECRET_LOCAL_TEST',
    policy: { providers: ['email', 'google', 'github'], sso: 'isolated', signup: 'open', branding: { name: 'Local test' } },
    redirectUris: { local: ['http://localhost:4499/callback'] },
  },
  {
    clientId: 'local-test-closed',
    productId: null,
    name: 'Local test (closed sign-up)',
    type: 'public',
    policy: { providers: ['email'], sso: 'isolated', signup: 'closed', branding: { name: 'Local test closed' } },
    redirectUris: { local: ['http://localhost:4499/callback'] },
  },
];
