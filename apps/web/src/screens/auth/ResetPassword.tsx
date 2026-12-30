import { Wordmark } from '../../ui/Wordmark';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { requestPasswordReset, resetPassword } from '../../lib/api';
import { Button, Field, Input } from '../../ui';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (token) {
        await resetPassword(token, String(f.get('password') ?? ''));
        setNotice('Your password is updated. Sign in with the new one.');
      } else {
        await requestPasswordReset(String(f.get('email') ?? '').trim());
        setNotice('If that email has an account, we sent a reset link.');
      }
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[400px] flex-col justify-center gap-6 px-4 py-10">
      <Link to="/" aria-label="Stemina home" className="self-center">
        <Wordmark />
      </Link>
      <h1 className="text-center text-28 font-bold">{token ? 'Choose a new password' : 'Reset your password'}</h1>
      <form className="flex flex-col gap-5 rounded-16 border border-line bg-surface p-6" onSubmit={onSubmit}>
        {notice && <p className="text-14 font-semibold text-ink-2">{notice}</p>}
        {error && (
          <p role="alert" className="text-14 font-semibold text-weak">
            {error}
          </p>
        )}
        {token ? (
          <Field label="New password">
            <Input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
          </Field>
        ) : (
          <Field label="Email">
            <Input name="email" type="email" autoComplete="username" required />
          </Field>
        )}
        <Button data-track="auth.reset_submit" type="submit" disabled={busy}>
          {token ? 'Update password' : 'Send reset link'}
        </Button>
      </form>
      <p className="text-center text-14">
        <Link to="/sign-in">Back to sign in</Link>
      </p>
    </main>
  );
}
