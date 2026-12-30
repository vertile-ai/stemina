'use client';
import { useState, type FormEvent } from 'react';
import { authClient, isInvalidSignature } from '../../lib/auth-client';
import { Expired } from '../expired';
import { createAuthClient } from 'better-auth/react';

// Without oauthProviderClient: a reset does not continue the app's authorize request, so it must work even after the
// page's signed OAuth query has expired.
const resetClient = createAuthClient();

export function ResetForm(props: { token?: string; error?: string; /** The app's OAuth query, as `?...` or ''. */ query: string; appName: string; appUrl?: string }) {
  const [error, setError] = useState(props.error ? 'This reset link is invalid or has expired. Request a new one.' : '');
  const [expired, setExpired] = useState(false);
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    const request = { email: String(f.get('email')), redirectTo: `/reset-password${props.query}` };
    const { error } = props.token
      ? await resetClient.resetPassword({ newPassword: String(f.get('password')), token: props.token })
      : await (props.query ? authClient : resetClient).requestPasswordReset(request);
    if (!props.token && props.query && isInvalidSignature(error)) {
      setExpired(true);
      return;
    }
    setBusy(false);
    if (error) return setError(error.message || 'Something went wrong.');
    setDone(props.token ? 'Your password has been changed.' : 'If that email has an account, we sent a reset link.');
  }

  if (expired) return <Expired appName={props.appName} appUrl={props.appUrl} verified={false} />;
  if (done)
    return (
      <div className="card">
        <p className="notice">{done}</p>
        {props.token ? (
          <a className="button" href={`/sign-in${props.query}`}>
            {props.query ? 'Continue signing in' : 'Sign in'}
          </a>
        ) : (
          <a href={`/sign-in${props.query}`}>Back to sign in</a>
        )}
      </div>
    );
  return (
    <div className="card">
      <form method="post" onSubmit={onSubmit}>
        {props.token ? (
          <label>
            New password
            <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
          </label>
        ) : (
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
        )}
        <button disabled={busy}>{props.token ? 'Set new password' : 'Send reset link'}</button>
      </form>
      <p className="error" role="alert">
        {error}
      </p>
      {!props.token && <a href={`/sign-in${props.query}`}>Back to sign in</a>}
    </div>
  );
}
