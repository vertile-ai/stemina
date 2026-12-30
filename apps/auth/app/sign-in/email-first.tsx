'use client';

import { useId, useState, type FormEvent } from 'react';
import { authClient, follow } from '../../lib/auth-client';
import { providerLabels } from '../../lib/providers';

const CODE_ERRORS: Record<string, string> = {
  INVALID_OTP: 'That code is incorrect.',
  OTP_EXPIRED: 'That code has expired. Send a new code.',
  TOO_MANY_ATTEMPTS: 'Too many attempts. Send a new code to try again.',
};

export function EmailFirst({ initialEmail, query, appUrl, otpFirst, codeOnly, emailOnly }: {
  initialEmail?: string; query: string; appUrl?: string;
  /** The client's sign-in flow is otp-first: when an email code is the only method, send it straight away. */
  otpFirst?: boolean;
  /** Re-authentication on the hosted account pages: always send a code, offer no other method. */
  codeOnly?: boolean;
  /** The client offers no other sign-in method than email. */
  emailOnly?: boolean;
}) {
  const [email, setEmail] = useState(initialEmail ?? '');
  const [methods, setMethods] = useState<string[] | null>(null);
  const [method, setMethod] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Too many wrong codes used up this code: better-auth then answers INVALID_OTP even for the right one.
  const [locked, setLocked] = useState(false);
  // Bumped on every code sent, so the code input starts empty (and focused) again.
  const [sent, setSent] = useState(0);
  const errorId = useId();

  async function sendCode(address: string) {
    const result = await authClient.$fetch('/email-otp/send-verification-otp', { method: 'POST', body: { email: address, type: 'sign-in' } });
    if (result.error) throw Error(result.error.message || 'Could not send the code.');
    setLocked(false);
    setSent((n) => n + 1);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to sign in.'); }
    finally { setBusy(false); }
  }

  async function select(id: string) {
    if (id === 'email-otp') {
      await sendCode(email);
    } else if (id !== 'password') {
      const result = await authClient.signIn.social({ provider: id, loginHint: email, callbackURL: '/', errorCallbackURL: '/sign-in' + query });
      if (result.error) throw Error(result.error.message || 'Could not start sign-in.');
      follow(result.data, appUrl || '/');
      return;
    }
    setMethod(id);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get('credential') ?? '');
    void run(async () => {
      if (!methods && codeOnly) {
        const address = email.trim().toLowerCase();
        setEmail(address);
        await sendCode(address);
        setMethods(['email-otp']);
        setMethod('email-otp');
      } else if (!methods) {
        const address = email.trim().toLowerCase();
        const result = await authClient.$fetch<{ methods: string[] }>('/email-intent', { method: 'POST', body: { email: address } });
        if (!result.data) throw Error(result.error?.message || 'Could not check sign-in options.');
        setEmail(address);
        setMethods(result.data.methods);
        // otp-first: a new address (or one that only uses codes) goes straight to the code, no extra choice.
        if (otpFirst && result.data.methods.length === 1 && result.data.methods[0] === 'email-otp') {
          await sendCode(address);
          setMethod('email-otp');
        }
      } else if (method) {
        const result = method === 'password' ? await authClient.signIn.email({ email, password: value })
          : await authClient.$fetch('/sign-in/email-otp', { method: 'POST', body: { email, otp: value } });
        if (result.error) {
          const code = method === 'email-otp' ? (result.error as { code?: string }).code ?? '' : '';
          if (code === 'TOO_MANY_ATTEMPTS') setLocked(true);
          const known = locked && code === 'INVALID_OTP' ? CODE_ERRORS.TOO_MANY_ATTEMPTS : CODE_ERRORS[code];
          throw Error(known || result.error.message || 'Sign-in failed. Check your details.');
        }
        follow(result.data, appUrl || '/');
      }
    });
  }

  return <form onSubmit={submit}>
    <input type="email" aria-label="Email" placeholder="Email" autoComplete="username" required value={email} readOnly={!!methods} onChange={e => setEmail(e.target.value)} />
    {!methods && <button disabled={busy}>Continue</button>}
    {methods && !method && (methods.length ? methods.map(id => <button type="button" key={id} disabled={busy} onClick={() => void run(() => select(id))}>
      {id === 'password' ? 'Use password' : id === 'email-otp' ? 'Email me a code' : 'Continue with ' + (providerLabels[id] || id)}
    </button>) : <p>No sign-in method is available for this email. Check the address or create an account.</p>)}
    {method && <>
      {method === 'password' ? <><input key="password" type="password" name="credential" placeholder="Password" aria-label="Password" required autoComplete="current-password" />
        <a href={'/reset-password' + query}>Forgot password?</a></> :
        <><p>Enter the 6-digit code sent to {email}.</p>
        {otpFirst && <p className="muted legal">If you are new, signing in with this code creates your account.</p>}
        <input key={`otp-${sent}`} name="credential" aria-label="Email code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code"
          autoFocus aria-invalid={!!error} aria-describedby={error ? errorId : undefined} /></>}
      <button disabled={busy}>Sign in</button>
      {method === 'email-otp' && <button className="secondary" type="button" disabled={busy} onClick={() => void run(() => sendCode(email))}>Send a new code</button>}
    </>}
    {methods && <button className="secondary" type="button" disabled={busy} onClick={() => { setMethods(null); setMethod(''); setError(''); setLocked(false); }}>
      {emailOnly ? 'Use a different email' : 'Use a different email or method'}</button>}
    {error && <p className="error" role="alert" id={errorId}>{error}</p>}
  </form>;
}
