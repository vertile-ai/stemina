import { Link } from 'react-router';

export default function PrivacyNotice() {
  return (
    <div className="space-y-3 text-center text-13 leading-normal text-ink-2">
      <p>
        By continuing, you agree to the{' '}
        <a href="https://stemina.com.au/terms/" target="_blank" rel="noreferrer">Terms of Use</a>.
      </p>
      <p>
        Stemina needs your email to sign you in and uses your name and learning records to run your account. Our providers may process data in the United States and Japan.
        Mina is an AI tutor. We save your chats and send your questions and attachments to Anthropic in the United States.
      </p>
      <p className="px-12 sm:px-0">
        See the <a href="https://stemina.com.au/privacy/" target="_blank" rel="noreferrer">Privacy Policy</a> for access,
        corrections and complaints. <a href="mailto:hello@stemina.com.au" className="whitespace-nowrap">Contact us</a>
      </p>
      <details>
        <summary className="cursor-pointer underline">How we record activity</summary>
        <p className="mt-2">We log account activity for security. We use clicks, page visits and request timings to improve Stemina. A random request ID helps us trace errors. We link your IP address and browser and device details to this activity when signed in. Click tracking does not capture what you type into a field or what is on your screen. Browser activity data is deleted after 30 days. We skip this tracking if your browser sends Do Not Track or Global Privacy Control.{' '}
          <Link to="/privacy" data-track="auth.privacy">What we keep</Link>
        </p>
      </details>
    </div>
  );
}
