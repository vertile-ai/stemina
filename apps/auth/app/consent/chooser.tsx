'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { authClient, follow, isInvalidSignature } from '../../lib/auth-client';
import { Expired } from '../expired';

/** select: account chooser (prompt=select_account). consent: the plugin's consent step. created: prompt=create with a
 *  session, on the sign-up page.
 *  auto: continue on load without showing the buttons (a session that was just created on this flow). */
export function Chooser(props: {
  heading: ReactNode;
  email: string | null;
  appName: string;
  appUrl?: string;
  mode: 'select' | 'consent' | 'created';
  auto?: boolean;
  /** "You're signed in to Vertile." Off for themed clients (lib/theme.ts), whose pages do not mention Vertile. */
  vertileNote: boolean;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(!!props.auto);
  const [expired, setExpired] = useState(false);

  // Once only: React dev mode runs effects twice, and a second continue would race the first.
  const started = useRef(false);
  useEffect(() => {
    if (!props.auto || started.current) return;
    started.current = true;
    void onContinue();
  }, []);

  async function onContinue() {
    setBusy(true);
    setError('');
    // The signed OAuth query is added by oauthProviderClient.
    const { data, error } =
      props.mode === 'consent'
        ? await authClient.$fetch('/oauth2/consent', { method: 'POST', body: { accept: true } })
        : await authClient.$fetch('/oauth2/continue', { method: 'POST', body: props.mode === 'created' ? { created: true } : { selected: true } });
    if (error) {
      if (isInvalidSignature(error)) return setExpired(true);
      setError(error.message || 'Could not continue. Go back to the app and try again.');
      setBusy(false);
      return;
    }
    follow(data, '/');
  }

  async function onOther() {
    setBusy(true);
    await authClient.signOut();
    window.location.href = `${props.mode === 'created' ? '/sign-up' : '/sign-in'}${window.location.search}`;
  }

  if (expired) return <Expired appName={props.appName} appUrl={props.appUrl} verified={false} />;
  if (!props.email) {
    return (
      <>
        {props.heading}
        <div className="card">
          <a href={`/sign-in`}>Sign in</a>
        </div>
      </>
    );
  }
  return (
    <>
      {props.heading}
      <div className="card">
        {props.vertileNote && <p className="muted">You're signed in to Vertile.</p>}
        {(!props.auto || error) && (
          <>
            <button disabled={busy} onClick={onContinue}>
              Continue as <span className="email">{props.email}</span>
            </button>
            <button className="secondary" disabled={busy} onClick={onOther}>
              Use another account
            </button>
          </>
        )}
        <p className="error" role="alert">
          {error}
        </p>
      </div>
    </>
  );
}
