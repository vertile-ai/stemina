'use client';
import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';

/** Shown instead of a form when the page's signed OAuth query has expired (10 minutes). The link goes to the app's
 *  registered appUrl from lib/clients.ts, never to a URL taken from the query. */
export function Expired(props: { appName: string; appUrl?: string; verified: boolean }) {
  const clientId = useSearchParams().get('client_id');
  const role = /^stemina-classes-(student|teacher|parent)$/.exec(clientId ?? '')?.[1];
  const restart = role && props.appUrl ? new URL('/sign-in.html#role=' + role + '&restart=1', props.appUrl).href : props.appUrl;
  // Also shown client-side when a form's request is rejected as expired; the pages set it server-side.
  useEffect(() => {
    // The page's Shell names the brand of a themed client (app/shell.tsx); the plain look is Vertile's.
    document.title = `Link expired · ${document.querySelector<HTMLElement>('[data-brand]')?.dataset.brand ?? 'Vertile'}`;
  }, []);
  return (
    <>
      <h1>This sign-in link has expired</h1>
      <div className="card">
        <p className="muted">
          {props.verified
            ? `For your security, sign-in links last 10 minutes. Your account is ready. Go back to ${props.appName} and sign in again.`
            : `For your security, sign-in links last 10 minutes. Go back to ${props.appName} and start again.`}
        </p>
        {props.appUrl && (
          <a className="button" href={restart}>
            Back to {props.appName}
          </a>
        )}
      </div>
    </>
  );
}
