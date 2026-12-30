'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import { authClient, isInvalidSignature } from '../../lib/auth-client';
import { isClasses, type Theme } from '../../lib/theme';
import { Expired } from '../expired';
import { SteminaNotice } from '../stemina-notice';

export function SignUpForm(props: {
  heading: ReactNode;
  theme: Theme;
  termsUrl?: string;
  privacyUrl?: string;
  /** The signed OAuth query, as `?...` or ''. */
  query: string;
  appName: string;
  appUrl?: string;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email'));
    setBusy(true);
    setError('');
    // The verification link brings the browser back to sign-in with this app's OAuth query. That query expires
    // after 10 minutes; if it has, the sign-in page sends the user back to the app.
    const { error } = await authClient.signUp.email({
      name: String(f.get('name')),
      email,
      password: String(f.get('password')),
      callbackURL: `/sign-in${props.query}${props.query ? '&' : '?'}verified=1&email=${encodeURIComponent(email)}`,
    });
    if (error) {
      if (isInvalidSignature(error)) return setExpired(true);
      setError(error.message || 'Something went wrong. Please try again.');
      setBusy(false);
      return;
    }
    window.location.href = `/verify-email${props.query}${props.query ? '&' : '?'}email=${encodeURIComponent(email)}`;
  }

  if (expired) return <Expired appName={props.appName} appUrl={props.appUrl} verified={false} />;
  // Stemina's own screen has its "Already playing?" line below the card.
  const stemina = props.theme === 'stemina';
  const below = stemina || isClasses(props.theme);
  const signIn = (
    <p className="muted">
      {stemina ? 'Already playing?' : 'Already have an account?'} <a href={`/sign-in${props.query}`}>Sign in</a>
    </p>
  );
  return (
    <>
      {props.heading}
      <div className="card">
        <form method="post" onSubmit={onSubmit}>
          <label>
            Name
            <input name="name" autoComplete="name" required maxLength={80} />
          </label>
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
            <span className="hint">At least 8 characters</span>
          </label>
          <button disabled={busy}>Create account</button>
        </form>
        <p className="error" role="alert">
          {error}
        </p>
        {!below && signIn}
        {below ? <SteminaNotice termsUrl={props.termsUrl} privacyUrl={props.privacyUrl} /> : (props.termsUrl || props.privacyUrl) && (
          <p className="muted">
            {props.termsUrl && <a href={props.termsUrl}>Terms</a>} {props.privacyUrl && <a href={props.privacyUrl}>Privacy</a>}
          </p>
        )}
      </div>
      {below && signIn}
    </>
  );
}
