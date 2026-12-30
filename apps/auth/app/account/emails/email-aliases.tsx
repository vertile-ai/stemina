'use client';

import { useEffect, useState } from 'react';
import { authClient } from '../../../lib/auth-client';

type Alias = { id: string; email: string; primary: boolean; verifiedAt: string };

async function request<T>(init?: RequestInit): Promise<T> {
  const response = await fetch('/api/account/emails', { ...init, credentials: 'same-origin', headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Unable to update email addresses.');
  return data as T;
}

export function EmailAliases({ socialProviders, signInUrl }: { socialProviders: string[]; signInUrl: string }) {
  const [emails, setEmails] = useState<Alias[]>([]);
  const [address, setAddress] = useState('');
  const [code, setCode] = useState('');
  const [pending, setPending] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    setBusy(true);
    try {
      const data = await request<{ emails: Alias[] }>();
      setEmails(data.emails);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => { void load(); }, []);

  async function sendCode() {
    setBusy(true); setError(''); setNotice('');
    try {
      await request({ method: 'POST', body: JSON.stringify({ action: 'request', email: address }) });
      setPending(address.trim().toLowerCase());
      setNotice(`We sent a six-digit code to ${address.trim().toLowerCase()}.`);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  async function verify() {
    setBusy(true); setError('');
    try {
      await request({ method: 'POST', body: JSON.stringify({ action: 'verify', email: pending, code }) });
      setAddress(''); setCode(''); setPending(''); setNotice('Email address verified and linked.');
      await load();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  async function remove(alias: Alias) {
    const final = emails.length === 1;
    const prompt = final
      ? `Remove ${alias.email} as the final sign-in email? Afterward this identity has no email sign-in. Keep this active session if you need to add another address; if you sign out without another provider, you may not be able to recover the identity. Confirm only if you understand this.`
      : `Remove ${alias.email} from this product?`;
    if (!window.confirm(prompt)) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const data = await request<{ emails: Alias[] }>({ method: 'POST', body: JSON.stringify({ action: 'remove', id: alias.id, ...(final ? { acknowledgeLastEmail: true } : {}) }) });
      setEmails(data.emails); setNotice(data.emails.length ? `${alias.email} was removed.` : 'Final email removed. Keep this active session if you need to add another address; signing out without another provider may leave no way back.');
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  async function reauthenticate(provider: string) {
    setBusy(true); setError('');
    const { data, error: authError } = await authClient.signIn.social({ provider, callbackURL: window.location.href, errorCallbackURL: window.location.href });
    if (authError) { setError(authError.message || 'Provider sign-in did not finish.'); setBusy(false); return; }
    const result = data as { url?: string; redirect?: boolean } | null;
    if (result?.url && !result.redirect) window.location.href = result.url;
  }

  return (
    <div className="email-settings card">
      <div className="email-list" aria-live="polite">
        {busy && !emails.length ? <p className="muted">Loading email addresses…</p> : emails.length ? emails.map((alias) => (
          <div className="email-row" key={alias.id}>
            <div>
              <strong className="email">{alias.email}</strong>
              <p className="muted">{alias.primary ? 'Primary sign-in address' : 'Verified sign-in address'}</p>
            </div>
            <button type="button" className="secondary" disabled={busy} onClick={() => void remove(alias)}>Remove</button>
          </div>
        )) : <p className="muted">No email address is attached to this identity.</p>}
      </div>
      <div className="email-add">
        <h2>Add an email address</h2>
        <p className="muted">You can keep up to two verified addresses on this product identity.</p>
        <form onSubmit={(event) => { event.preventDefault(); void sendCode(); }}>
          <label><span className="field-label">Email address</span><input type="email" value={address} onChange={(event) => setAddress(event.target.value)} disabled={busy || !!pending || emails.length >= 2} required /></label>
          <button disabled={busy || !!pending || emails.length >= 2}>{emails.length >= 2 ? 'Limit reached' : 'Send verification code'}</button>
        </form>
        {pending && <form onSubmit={(event) => { event.preventDefault(); void verify(); }}>
          <label><span className="field-label">Six-digit code</span><input inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} required /></label>
          <button disabled={busy || code.length !== 6}>Verify and link</button>
        </form>}
      </div>
      {emails.length === 1 && <div className="reauth-field">
        <p className="muted">Removing the final email needs a fresh sign-in and your explicit confirmation. If this session is stale, sign in again first. Afterward this identity has no email sign-in; keep the active session if you plan to add another address.</p>
        <a className="button account-sign-in-link" href={signInUrl}>Sign in again</a>
        {socialProviders.map((provider) => <button key={provider} type="button" className="secondary" disabled={busy} onClick={() => void reauthenticate(provider)}>Re-authenticate with {provider[0].toUpperCase() + provider.slice(1)}</button>)}
        {!socialProviders.length && <p className="muted">No non-email provider is enabled for this product. You can still remove the final email after the fresh sign-in above.</p>}
      </div>}
      {notice && <p className="notice" role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
