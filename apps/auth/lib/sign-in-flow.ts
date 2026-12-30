import type { ClientPolicy } from './policy';

// Sign-in flows: what a client offers after the email step, and when an email code may be sent or accepted.
// A client picks one with `signInFlow` in its policy (lib/clients.ts, stored in oauth_client.metadata). Both the
// hosted page (/api/auth/email-intent) and the headless API (/api/v1/email-intent, /send-code, /sign-in) go through
// the same better-auth endpoints, so lib/auth.ts applies the flow in one place for both.
//
// - standard (default): an email code is only for an account whose email is already verified. A new user registers
//   with email + password and confirms the address from a link first.
// - otp-first: an email code is the default way in. An unknown address gets the code too, and the first verified
//   code creates the account with a verified email (only where the client's sign-up is 'open' or 'otp'). A verified
//   email is what makes the email code a method of the account, so later email steps keep offering it.

export const SIGN_IN_FLOWS = ['standard', 'otp-first'] as const;
export type SignInFlowId = (typeof SIGN_IN_FLOWS)[number];

/** What the email step knows about the address in this product. null: no account uses it. */
export type IdentityFacts = {
  emailVerified: boolean;
  hasPassword: boolean;
  /** provider ids of linked accounts (google, github, ...). */
  linkedProviders: readonly string[];
} | null;

export type FlowPolicy = Pick<ClientPolicy, 'providers' | 'signup' | 'signInFlow'>;

export type OtpDecision =
  | { allowed: true; createsAccount: boolean }
  | { allowed: false; reason: string };

export type SignInFlow = {
  id: SignInFlowId;
  /** Methods to offer after the email step, in display order: 'email-otp', 'password', then social provider ids. */
  methods(identity: IdentityFacts, policy: FlowPolicy, socialProviders: readonly string[]): string[];
  /** Whether an email sign-in code may be sent to, and accepted for, this address. */
  otp(identity: IdentityFacts, policy: FlowPolicy): OtpDecision;
};

export const OTP_UNAVAILABLE = 'Email code sign-in is unavailable.';
export const VERIFY_FIRST = 'Verify your account email first.';
export const NO_NEW_ACCOUNTS = 'This app does not accept new accounts.';

function linkedSocial(identity: IdentityFacts, policy: FlowPolicy, socialProviders: readonly string[]) {
  return socialProviders.filter((p) => policy.providers.includes(p) && !!identity?.linkedProviders.includes(p));
}

const standard: SignInFlow = {
  id: 'standard',
  methods(identity, policy, socialProviders) {
    const out: string[] = [];
    if (policy.providers.includes('email')) {
      if (identity?.emailVerified) out.push('email-otp');
      if (identity?.hasPassword) out.push('password');
    }
    return [...out, ...linkedSocial(identity, policy, socialProviders)];
  },
  otp(identity, policy) {
    if (!policy.providers.includes('email')) return { allowed: false, reason: OTP_UNAVAILABLE };
    if (!identity?.emailVerified) return { allowed: false, reason: VERIFY_FIRST };
    return { allowed: true, createsAccount: false };
  },
};

const otpFirst: SignInFlow = {
  id: 'otp-first',
  methods(identity, policy, socialProviders) {
    const decision = this.otp(identity, policy);
    const out: string[] = decision.allowed ? ['email-otp'] : [];
    if (policy.providers.includes('email') && identity?.hasPassword) out.push('password');
    return [...out, ...linkedSocial(identity, policy, socialProviders)];
  },
  otp(identity, policy) {
    if (!policy.providers.includes('email')) return { allowed: false, reason: OTP_UNAVAILABLE };
    if (!identity) return policy.signup === 'open' || policy.signup === 'otp' ? { allowed: true, createsAccount: true } : { allowed: false, reason: NO_NEW_ACCOUNTS };
    // An existing but unverified account (password sign-up whose link was never opened) may prove the address with a
    // code. better-auth then removes the unproven password and its sessions before marking the email verified, so a
    // password someone else set for this address cannot be used afterwards.
    return { allowed: true, createsAccount: false };
  },
};

const flows: Record<SignInFlowId, SignInFlow> = { standard, 'otp-first': otpFirst };

/** The flow of a client policy. Unknown or missing values use the standard flow. */
export function signInFlowFor(policy: Pick<ClientPolicy, 'signInFlow'> | null | undefined): SignInFlow {
  const id = policy?.signInFlow;
  return id && Object.hasOwn(flows, id) ? flows[id] : standard;
}
