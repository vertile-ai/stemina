'use client';

import { useState, type FormEvent } from 'react';

const MIN = 8;
const MAX = 128;

export function PasswordForm({ hasPassword: initial, signInUrl }: { hasPassword: boolean; signInUrl: string }) {
  const [hasPassword, setHasPassword] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function send(body: { action: 'set'; password: string } | { action: 'remove' }) {
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/account/password', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      if (data.code === 'fresh_auth_required' || data.code === 'invalid_session') { window.location.href = signInUrl; return false; }
      if (!response.ok) throw new Error(data.error || 'Could not update your password.');
      setHasPassword(!!data.hasPassword);
      setNotice(data.hasPassword ? 'Password saved. You can use it the next time you sign in.' : 'Password sign-in is off. You sign in with an email code.');
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get('password') ?? '');
    if (password !== String(data.get('confirm') ?? '')) { setNotice(''); setError('The two passwords do not match.'); return; }
    if (await send({ action: 'set', password })) form.reset();
  }

  return (
    <form className="card" onSubmit={(event) => void submit(event)}>
      <p className="muted">{hasPassword ? 'Password sign-in is on.' : 'Sign in with a password as well as an email code.'}</p>
      <label><span className="field-label">New password</span><input name="password" type="password" autoComplete="new-password" minLength={MIN} maxLength={MAX} required disabled={busy} /><span className="hint">8–128 characters.</span></label>
      <label><span className="field-label">Confirm password</span><input name="confirm" type="password" autoComplete="new-password" minLength={MIN} maxLength={MAX} required disabled={busy} /></label>
      {notice && <p className="notice" role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button disabled={busy}>{hasPassword ? 'Change password' : 'Set password'}</button>
      {hasPassword && <button type="button" className="secondary" disabled={busy} onClick={() => void send({ action: 'remove' })}>Turn off password sign-in</button>}
    </form>
  );
}
