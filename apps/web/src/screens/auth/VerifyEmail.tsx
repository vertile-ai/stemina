import { Wordmark } from '../../ui/Wordmark';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { verifyEmail } from '../../lib/api';

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('This verification link is missing a token.');
      return;
    }
    verifyEmail(token)
      .then(() => setDone(true))
      .catch((err: Error) => setError(err.message));
  }, [token]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[400px] flex-col justify-center gap-6 px-4 py-10">
      <Link to="/" aria-label="Stemina home" className="self-center">
        <Wordmark />
      </Link>
      <h1 className="text-center text-28 font-bold">{done ? 'Email verified' : error ? 'Unable to verify' : 'Verifying…'}</h1>
      {error && (
        <p role="alert" className="text-center text-14 font-semibold text-weak">
          {error}
        </p>
      )}
      {done && <p className="text-center text-16 text-ink-2">Your email is verified. Sign in to continue.</p>}
      <p className="text-center text-14">
        <Link to="/sign-in?verified=1">Sign in</Link>
      </p>
    </main>
  );
}
