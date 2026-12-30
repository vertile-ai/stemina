'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import { authClient, follow, isInvalidSignature } from '../../lib/auth-client';
import { providerLabels } from '../../lib/providers';
import { isClasses, type Theme } from '../../lib/theme';
import { EmailFirst } from './email-first';
import { Expired } from '../expired';
import { SteminaNotice } from '../stemina-notice';

const GENERIC_ERROR = 'Something went wrong. Please try again.';

export function SignInForm(props: {
  /** Replaced by the expired notice when the server rejects the signed query. */
  heading: ReactNode;
  theme: Theme;
  email: boolean;
  socialProviders: string[];
  canSignUp: boolean;
  error?: string;
  verified: boolean;
  /** Prefill after email verification (an unsigned param; oauthProviderClient sends only the signed ones). */
  defaultEmail?: string;
  /** The signed OAuth query without our notice params, as `?...` or ''. */
  query: string;
  appName: string;
  appUrl?: string;
  /** Direct account re-authentication does not have an OAuth authorize query. */
  direct?: boolean;
  /** The client's sign-in flow (lib/sign-in-flow.ts) is otp-first. */
  otpFirst?: boolean;
  termsUrl?: string;
  privacyUrl?: string;
}) {
  const [error, setError] = useState(props.error ? GENERIC_ERROR : '');
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);

  async function onEmail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    const { data, error } = await authClient.signIn.email({ email: String(f.get('email')), password: String(f.get('password')) });
    if (error) {
      if (isInvalidSignature(error)) return setExpired(true);
      setError(error.code === 'EMAIL_NOT_VERIFIED' ? 'Verify your email first. We sent you a new link.' : error.message || GENERIC_ERROR);
      setBusy(false);
      return;
    }
    follow(data, props.appUrl || '/');
  }

  async function onSocial(provider: string) {
    setBusy(true);
    setError('');
    const back = props.direct ? '/account/sign-in' : `/sign-in${props.query}`;
    const { data, error } = await authClient.signIn.social({ provider, callbackURL: props.direct ? '/account/emails' : '/', errorCallbackURL: back });
    if (error) {
      if (isInvalidSignature(error)) return setExpired(true);
      setError(error.message || GENERIC_ERROR);
      setBusy(false);
      return;
    }
    follow(data, props.appUrl || '/');
  }

  const classes = isClasses(props.theme);
  const patient = props.theme === 'macey-patient';
  // Stemina's own screen puts "Forgot your password?" inside the form and "New here?" below the card.
  const stemina = props.theme === 'stemina';
  // Both Stemina Classes looks use the same arrangement as Stemina's screen.
  const below = stemina || classes;
  // The email-first step (email, then a code or the account's own methods). An otp-first client always uses it, so a
  // new address is never offered a password field or password reset.
  // Direct account re-authentication uses it only for an otp-first product, and then asks for an emailed code only.
  const emailFirst = props.direct ? !!props.otpFirst : classes || stemina || !!props.otpFirst;
  if (expired) return <Expired appName={props.appName} appUrl={props.appUrl} verified={props.verified} />;
  const links = (
    <div className="links">
      {props.email && !below && !emailFirst && <a href={`/reset-password${props.query}`}>Forgot password?</a>}
      {props.canSignUp &&
        (patient || below ? (
          <span>
            New here? <a href={`/sign-up${props.query}`}>{stemina ? 'Create a free account' : 'Create account'}</a>
          </span>
        ) : (
          <a href={`/sign-up${props.query}`}>Create account</a>
        ))}
    </div>
  );
  const emailForm = (
    <form method="post" onSubmit={onEmail}>
      <label>
        <span className="field-label">Email</span>
        <input placeholder={classes ? "Email" : undefined} aria-label={classes ? "Email" : undefined} name="email" type="email" autoComplete="username" required defaultValue={props.defaultEmail} />
      </label>
      <label>
        <span className="field-label">Password</span>
        <input placeholder={classes ? "Password" : undefined} aria-label={classes ? "Password" : undefined} name="password" type="password" autoComplete="current-password" required />
      </label>
      {below && (
        <p className="forgot">
          <a href={`/reset-password${props.query}`}>{stemina ? 'Forgot your password?' : 'Forgot password?'}</a>
        </p>
      )}
      <button disabled={busy}>Sign in</button>
    </form>
  );
  return (
    <>
      {props.heading}
      <div className="card">
        {props.verified && <p className="notice">Email verified. Sign in to continue.</p>}
        {emailFirst ? <EmailFirst query={props.query} appUrl={props.appUrl} initialEmail={props.defaultEmail}
          otpFirst={props.otpFirst} codeOnly={props.direct} emailOnly={props.socialProviders.length === 0} /> : <>
        {props.socialProviders.map((p) => (
          <button key={p} type="button" className="secondary" disabled={busy} onClick={() => onSocial(p)}>
            {(patient || below) && p === 'google' && <GoogleG />}
            Continue with {providerLabels[p] ?? p}
          </button>
        ))}
        {props.email && props.socialProviders.length > 0 && <p className="divider">or</p>}
        {props.email && emailForm}
        </>}
        <p className="error" role="alert">
          {error}
        </p>
        {below && !props.direct && <SteminaNotice termsUrl={props.termsUrl} privacyUrl={props.privacyUrl} />}
        {!below && links}
      </div>
      {classes ? (
        <div className="classes-login-footer">
          {props.appUrl && <a className="change-role" aria-label="Back to role selection" href={props.appUrl + '/sign-in.html'}>
            <span aria-hidden="true">← </span><span className="desktop-role-label">Choose another role</span><span className="mobile-back-label">Back</span>
          </a>}
          {links}
        </div>
      ) : below && links}
    </>
  );
}

// Google's "G" mark, as its sign-in branding guidelines ask for on a "Continue with Google" button.
function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
