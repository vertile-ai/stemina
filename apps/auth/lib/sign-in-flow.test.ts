import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_NEW_ACCOUNTS, OTP_UNAVAILABLE, VERIFY_FIRST, signInFlowFor, type FlowPolicy, type IdentityFacts } from './sign-in-flow';

const social = ['google', 'github'];
const policy = (extra: Partial<FlowPolicy> = {}): FlowPolicy => ({ providers: ['email', 'google'], signup: 'open', ...extra });
const otpFirst = policy({ signInFlow: 'otp-first' });

const none: IdentityFacts = null;
const unverifiedPassword: IdentityFacts = { emailVerified: false, hasPassword: true, linkedProviders: ['credential'] };
const verifiedPassword: IdentityFacts = { emailVerified: true, hasPassword: true, linkedProviders: ['credential'] };
const otpOnly: IdentityFacts = { emailVerified: true, hasPassword: false, linkedProviders: [] };
const googleUser: IdentityFacts = { emailVerified: true, hasPassword: false, linkedProviders: ['google', 'github'] };

test('missing or unknown signInFlow uses the standard flow', () => {
  assert.equal(signInFlowFor(undefined).id, 'standard');
  assert.equal(signInFlowFor(policy()).id, 'standard');
  assert.equal(signInFlowFor({ signInFlow: 'nope' as never }).id, 'standard');
  assert.equal(signInFlowFor(otpFirst).id, 'otp-first');
});

test('standard flow keeps today\'s behaviour', () => {
  const flow = signInFlowFor(policy());
  assert.deepEqual(flow.methods(none, policy(), social), []);
  assert.deepEqual(flow.otp(none, policy()), { allowed: false, reason: VERIFY_FIRST });
  assert.deepEqual(flow.methods(unverifiedPassword, policy(), social), ['password']);
  assert.deepEqual(flow.otp(unverifiedPassword, policy()), { allowed: false, reason: VERIFY_FIRST });
  assert.deepEqual(flow.methods(verifiedPassword, policy(), social), ['email-otp', 'password']);
  assert.deepEqual(flow.otp(verifiedPassword, policy()), { allowed: true, createsAccount: false });
  // github is linked but not in this client's providers.
  assert.deepEqual(flow.methods(googleUser, policy(), social), ['email-otp', 'google']);
});

test('otp-first: a new address gets an email code that creates the account', () => {
  const flow = signInFlowFor(otpFirst);
  assert.deepEqual(flow.methods(none, otpFirst, social), ['email-otp']);
  assert.deepEqual(flow.otp(none, otpFirst), { allowed: true, createsAccount: true });
});

test('otp-first: a new address and a code-only account look the same at the email step', () => {
  const flow = signInFlowFor(otpFirst);
  assert.deepEqual(flow.methods(none, otpFirst, social), flow.methods(otpOnly, otpFirst, social));
});

test('otp-first: existing accounts keep their methods, with the code first', () => {
  const flow = signInFlowFor(otpFirst);
  assert.deepEqual(flow.methods(verifiedPassword, otpFirst, social), ['email-otp', 'password']);
  assert.deepEqual(flow.methods(googleUser, otpFirst, social), ['email-otp', 'google']);
  assert.deepEqual(flow.otp(verifiedPassword, otpFirst), { allowed: true, createsAccount: false });
});

test('otp-first: an unverified password sign-up can prove the address with a code', () => {
  const flow = signInFlowFor(otpFirst);
  assert.deepEqual(flow.methods(unverifiedPassword, otpFirst, social), ['email-otp', 'password']);
  assert.deepEqual(flow.otp(unverifiedPassword, otpFirst), { allowed: true, createsAccount: false });
});

test('otp-first with closed sign-up never creates accounts', () => {
  const closed = policy({ signInFlow: 'otp-first', signup: 'closed' });
  const flow = signInFlowFor(closed);
  assert.deepEqual(flow.methods(none, closed, social), []);
  assert.deepEqual(flow.otp(none, closed), { allowed: false, reason: NO_NEW_ACCOUNTS });
  assert.deepEqual(flow.otp(otpOnly, closed), { allowed: true, createsAccount: false });
});

test('otp-first with otp sign-up: a new address gets a code that creates the account', () => {
  const otpSignup = policy({ signInFlow: 'otp-first', signup: 'otp' });
  const flow = signInFlowFor(otpSignup);
  assert.deepEqual(flow.methods(none, otpSignup, social), ['email-otp']);
  assert.deepEqual(flow.otp(none, otpSignup), { allowed: true, createsAccount: true });
  // Existing accounts behave as with open sign-up.
  assert.deepEqual(flow.methods(verifiedPassword, otpSignup, social), ['email-otp', 'password']);
  assert.deepEqual(flow.otp(verifiedPassword, otpSignup), { allowed: true, createsAccount: false });
  assert.deepEqual(flow.methods(unverifiedPassword, otpSignup, social), ['email-otp', 'password']);
  assert.deepEqual(flow.otp(otpOnly, otpSignup), { allowed: true, createsAccount: false });
  assert.deepEqual(flow.methods(googleUser, otpSignup, social), ['email-otp', 'google']);
});

test('standard flow with otp sign-up still sends no code to a new address', () => {
  const standardOtp = policy({ signup: 'otp' });
  const flow = signInFlowFor(standardOtp);
  assert.deepEqual(flow.methods(none, standardOtp, social), []);
  assert.deepEqual(flow.otp(none, standardOtp), { allowed: false, reason: VERIFY_FIRST });
});

test('no email provider: no codes under any flow', () => {
  const googleOnly = policy({ providers: ['google'], signInFlow: 'otp-first' });
  const flow = signInFlowFor(googleOnly);
  assert.deepEqual(flow.methods(none, googleOnly, social), []);
  assert.deepEqual(flow.otp(none, googleOnly), { allowed: false, reason: OTP_UNAVAILABLE });
  assert.deepEqual(flow.methods(googleUser, googleOnly, social), ['google']);
});
