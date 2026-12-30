import { createHash } from 'node:crypto';
import { headers } from 'next/headers';
import { auth } from '../lib/auth';
import { firebaseConfig } from '../lib/firebase-phone';
import { MobileMethod } from './mobile-method';

export async function classesMobileForm(state: string, returnUrl: string, afterLogin: boolean) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) return null;
  const { sessionConfig } = await auth.$context;
  if (sessionConfig.freshAge && Date.now() - session.session.createdAt.getTime() >= sessionConfig.freshAge * 1000) return null;
  const [, nonce, hint] = state.split('-');
  const matches = (identity: string) => createHash('sha256').update(nonce + identity).digest('hex') === hint;
  const sameAccount = matches('sub:' + session.user.id) || matches('email:' + session.user.email.toLowerCase());
  if (hint && !sameAccount) return null;
  if (!hint && !afterLogin) return null;
  const config = firebaseConfig();
  return <>
    <h1>Link a mobile number</h1>
    <div className="card">
      <p className="muted">Signed in as <strong className="email">{session.user.email}</strong></p>
      {config ? <MobileMethod config={config} userId={session.user.id} returnUrl={returnUrl} afterLogin={afterLogin} />
        : <p role="status">Mobile verification is currently unavailable.</p>}
      <a href={returnUrl}>Back to Classes</a>
    </div>
  </>;
}
