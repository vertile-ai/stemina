// One page to sign in or create an account, built from the boards' tokens. The visitor enters an email; the server
// says which methods it has (a new email gets an emailed code, which creates the account). The form posts to
// Stemina; Stemina talks to Vertile auth and sets Stemina's own session cookie.
import { Wordmark } from '../../ui/Wordmark';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { meQuery } from '../../app/session';
import { ACCOUNT_DELETED, ACCOUNT_DELETED_MESSAGE, type InviteInfo } from '@app/shared';
import { api, signIn, startSocial } from '../../lib/api';
import { rememberAskFromHash } from '../../lib/ask';
import { rememberInvite, validInviteCode } from '../../lib/invite';
import { Button, Field, Icon, Input, Loading } from '../../ui';
import PrivacyNotice from './PrivacyNotice';

export default function Auth() {
  const [params] = useSearchParams();
  useEffect(rememberAskFromHash, []);
  const next = params.get('next') || '/home';
  // A Google sign-in to a deleted account comes back with ?code=ACCOUNT_DELETED.
  const [error, setError] = useState(params.get('code') === ACCOUNT_DELETED ? ACCOUNT_DELETED_MESSAGE : params.get('error') ? 'Sign-in did not finish. Please try again.' : '');
  const [notice, setNotice] = useState(params.get('verified') ? 'Email verified. Sign in to continue.' : '');
  const [busy, setBusy] = useState(false);
  const [methods, setMethods] = useState<string[] | null>(null);
  const [method, setMethod] = useState('');
  const [address, setAddress] = useState(params.get('email') ?? '');
  const me = useQuery(meQuery);
  const inviteParam = params.get('invite');
  const inviteCode = validInviteCode(inviteParam) ? inviteParam : null;
  const invite = useQuery({ queryKey: ['invites', inviteCode, 'info'], queryFn: () => api<InviteInfo>(`/api/invites/${inviteCode}/info`), enabled: !!inviteCode, retry: false });
  // Remember only a code the server confirmed is open, so an unknown, expired or used one never reaches accept.
  useLayoutEffect(() => { if (inviteCode && invite.data?.status === 'valid') rememberInvite(inviteCode); }, [inviteCode, invite.data]);
  const inviteProblem = inviteParam === null ? ''
    : !inviteCode || (invite.error as { status?: number } | null)?.status === 404 ? 'This invite link is not valid.'
    : invite.data?.status === 'expired' ? 'This invite has expired.'
    : invite.data?.status === 'used' ? 'This invite has already been used.'
    : '';

  // Enter a method: an email code is sent first, social sign-in leaves the page.
  async function enter(id: string, email: string) {
    if (id === 'google') { startSocial(next); return; }
    if (id === 'email-otp') await api('/api/session/send-code', { body: { email } });
    setMethod(id);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (methods && !method) return;
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email') ?? '').trim();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (!methods) {
        const result = await api<{ methods: string[] }>('/api/session/email-intent', { body: { email } });
        setMethods(result.methods);
        // One method: go straight into it.
        if (result.methods.length === 1) await enter(result.methods[0]!, email);
      } else {
        if (method === 'email-otp') await api('/api/session/sign-in', { body: { email, otp: String(f.get('otp')) } });
        else await signIn({ email, password: String(f.get('password') ?? '') });
        window.location.assign(next);
        return;
      }
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  async function select(id: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await enter(id, address); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function resend() {
    setBusy(true);
    setError('');
    setNotice('');
    try { await api('/api/session/send-code', { body: { email: address } }); setNotice('We sent a new code.'); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  if (me.isPending || (inviteCode && invite.isPending)) return <Loading />;
  if (me.data) return <Navigate to={next} replace />;

  return (
    <main className="mx-auto flex min-h-dvh max-w-[400px] flex-col justify-center gap-6 px-4 py-10">
      <Link to="/" aria-label="Stemina home" className="self-center">
        <Wordmark />
      </Link>
      <h1 className="text-center text-28 font-bold">Sign in or create your account</h1>
      {invite.data?.status === 'valid' && (
        <p className="-mt-2 text-center text-14 font-semibold text-ink-2">{invite.data.inviterName} invited you to Stemina Play.</p>
      )}
      {inviteProblem && (
        <p role="status" className="-mt-2 flex items-center justify-center gap-2 text-center text-14 font-semibold text-weak">
          <Icon name="link_off" className="text-18" />
          {inviteProblem}
        </p>
      )}
      <form className="flex flex-col gap-5 rounded-16 border border-line bg-surface p-6" onSubmit={onSubmit}>
        {notice && <p className="text-14 font-semibold text-ink-2">{notice}</p>}
        {error && (
          <p role="alert" className="text-14 font-semibold text-weak">
            {error}
          </p>
        )}
        {!methods && <>
          <Button data-track="auth.social:google" type="button" variant="secondary" disabled={busy} onClick={() => startSocial(next)}>
            Continue with Google
          </Button>
          <p className="text-14 text-ink-2 text-center">or continue with email</p>
        </>}
        <Field label="Email">
          <Input name="email" type="email" autoComplete="username" required value={address} readOnly={!!methods} onChange={e => setAddress(e.target.value)} />
        </Field>
        {method === 'password' && <>
          <Field label="Password">
            <Input name="password" type="password" autoFocus autoComplete="current-password" required minLength={8} maxLength={128} />
          </Field>
          <p className="text-14">
            <Link to="/reset-password">Forgot your password?</Link>
          </p>
        </>}
        {methods && !method && (methods.length ? methods.map(id => <Button data-track={`auth.method:${id}`} key={id} type="button" disabled={busy} onClick={() => void select(id)}>
          {id === 'password' ? 'Use password' : id === 'email-otp' ? 'Email me a code' : 'Continue with Google'}
        </Button>) : <p>No sign-in method is available. Check the email.</p>)}
        {method === 'email-otp' && <>
          <p className="text-14 text-ink-2">Enter the 6-digit code we sent to {address}.</p>
          <Field label="Code from your email"><Input name="otp" autoFocus autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required /></Field>
        </>}
        {(!methods || method) && <Button data-track={method ? 'auth.sign_in' : 'auth.continue'} type="submit" disabled={busy}>
          {method ? 'Sign in' : 'Next'}
        </Button>}
        {method === 'email-otp' && <Button data-track="auth.resend_code" type="button" variant="secondary" disabled={busy} onClick={() => void resend()}>Send a new code</Button>}
        {methods && <Button data-track="auth.change_method" type="button" variant="secondary" disabled={busy} onClick={() => { setMethods(null); setMethod(''); setError(''); setNotice(''); }}>Use a different email or method</Button>}
      </form>
      <PrivacyNotice />
    </main>
  );
}
