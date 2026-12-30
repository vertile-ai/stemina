export function SteminaNotice({ termsUrl, privacyUrl }: { termsUrl?: string; privacyUrl?: string }) {
  return (
    <p className="muted legal">
      By continuing, you agree to the <a href={termsUrl} target="_blank" rel="noreferrer">Terms of Use</a>.{' '}
      Stemina needs your email to sign you in. Our providers may handle your details in the United States and Japan.
      See the <a href={privacyUrl} target="_blank" rel="noreferrer">Privacy Policy</a> for access, corrections and
      complaints. <a href="mailto:hello@stemina.com.au">Contact us</a>
    </p>
  );
}
