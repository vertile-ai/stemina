'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  ConfirmationResult,
  RecaptchaVerifier,
  Auth,
} from 'firebase/auth';
import { authClient, follow } from '../lib/auth-client';

export type MobileConfig = {
  projectId: string;
  apiKey: string;
  appId: string;
  authDomain: string;
};

export function MobileMethod({
  config, userId, returnUrl, afterLogin,
}: {
  config: MobileConfig;
  userId: string;
  returnUrl: string;
  afterLogin: boolean;
}) {
  const captchaNode = useRef<HTMLDivElement>(null);
  const verifier = useRef<RecaptchaVerifier | null>(null);
  const auth = useRef<Auth | null>(null);
  const [confirmation, setConfirmation] = useState<ConfirmationResult>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    return () => verifier.current?.clear();
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setMessage('');
    try {
      const sdk = await import('firebase/auth');
      if (!confirmation) {
        const number = String(data.get('phone'))
          .replace(/[\s()-]/g, '')
          .replace(/^0/, '+61');
        if (!/^\+614\d{8}$/.test(number))
          throw Error('Enter an Australian mobile number.');
        const { getApps, initializeApp } = await import('firebase/app');
        const app =
          getApps().find((a) => a.name === 'vertile-phone') ??
          initializeApp(config, 'vertile-phone');
        auth.current = sdk.initializeAuth(app, {
          persistence: sdk.inMemoryPersistence,
        });
        verifier.current?.clear();
        verifier.current = new sdk.RecaptchaVerifier(
          auth.current,
          captchaNode.current!,
          { size: 'invisible' },
        );
        setConfirmation(
          await sdk.signInWithPhoneNumber(
            auth.current,
            number,
            verifier.current,
          ),
        );
      } else {
        const result = await confirmation.confirm(
          String(data.get('code')).trim(),
        );
        try {
          const idToken = await result.user.getIdToken();
          const response = await authClient.$fetch(
            '/mobile/link',
            { method: 'POST', body: { idToken, userId } },
          );
          if (response.error)
            throw Error(
              response.error.message || 'Mobile verification failed.',
            );
          if (afterLogin) {
            const consent = await authClient.$fetch('/oauth2/consent', { method: 'POST', body: { accept: true } });
            if (consent.error) throw Error('Your number was linked. Return to Classes to continue.');
            follow(consent.data, returnUrl);
          } else {
            window.location.replace(returnUrl);
          }
        } finally {
          await sdk.signOut(auth.current!);
          setConfirmation(undefined);
        }
      }
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : 'Could not verify your number.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form method="post" onSubmit={submit}>
      {confirmation ? (
        <label>
          SMS verification code
          <input
            key="code"
            name="code"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            required
          />
        </label>
      ) : (
        <label>
          Australian mobile number
          <input
            key="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="04xx xxx xxx"
            required
          />
        </label>
      )}
      {!confirmation && (
        <small>
          This step is optional. By selecting Send SMS code, you consent to Google receiving your number in the
          United States to send a text and storing it to prevent spam and abuse across its services. This happens
          even if you never enter the code. Message rates may apply. Read the{' '}
          <a href="https://stemina.com.au/terms/" target="_blank" rel="noopener noreferrer">Terms of Use</a> and{' '}
          <a href="https://stemina.com.au/privacy/#if-you-link-a-mobile-number-in-classes" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.
        </small>
      )}
      <div ref={captchaNode} />
      <button disabled={!ready || busy}>
        {confirmation ? 'Verify code' : 'Send SMS code'}
      </button>
      {confirmation && (
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() => setConfirmation(undefined)}
        >
          Change number or resend
        </button>
      )}
      {message && <p role="alert">{message}</p>}
    </form>
  );
}
