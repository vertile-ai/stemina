import nodemailer, { type Transporter } from 'nodemailer';

// Mail to Stemina's production E2E test inbox goes through that Gmail account's SMTP instead of Resend, so test runs
// never use Resend's daily quota (shared with real users' sign-in codes). A copy of stemina
// apps/classes-server/test-mail.mjs; keep the two in step.
//
// Fail closed: only an exact plus address of the configured test mailbox (TEST_MAIL_SMTP_USER, which must be one of
// TEST_MAILBOXES) is routed here; everything else, and everything when the credentials are missing, stays on Resend.
// Gmail rewrites the From address to the Gmail account (the display name is kept); the intended From is in X-Stemina-From.

export const TEST_MAILBOXES = ['jexample01@example.invalid'];
const PLUS = /^([a-z0-9.]+)\+([a-z0-9][a-z0-9._-]{0,63})@(gmail\.com)$/;

export type TestMailRoute = { user: string; pass: string };

export function isTestRecipient(to: unknown, mailbox: unknown): boolean {
  if (typeof to !== 'string' || typeof mailbox !== 'string' || to !== to.trim() || /[\s,<>"';]/.test(to)) return false;
  const m = PLUS.exec(to.toLowerCase());
  const box = mailbox.trim().toLowerCase();
  return Boolean(m) && TEST_MAILBOXES.includes(box) && `${m![1]}@${m![3]}` === box;
}

export function testMailRoute(to: unknown, env: Record<string, string | undefined> = process.env): TestMailRoute | null {
  const user = env.TEST_MAIL_SMTP_USER, pass = env.TEST_MAIL_SMTP_PASS;
  if (env.STEMINA_E2E_NO_EXTERNAL === '1' && (user || pass)) {
    throw new Error('[E2E_GUARD_BLOCKED] Refusing Gmail SMTP routing in E2E no-external mode.');
  }
  if (!user || !pass || !isTestRecipient(to, user)) return null;
  return { user, pass };
}

type Mail = { from: string; to: string; subject: string; html: string; text: string; replyTo?: string; headers?: Record<string, string> };

export function smtpMessage(mail: Mail, route: TestMailRoute) {
  const name = /^\s*"?([^"<]*?)"?\s*</.exec(mail.from || '')?.[1]?.trim();
  return {
    from: name ? { name, address: route.user } : route.user,
    to: mail.to, subject: mail.subject, html: mail.html, text: mail.text, replyTo: mail.replyTo,
    headers: { ...(mail.headers ?? {}), 'X-Stemina-From': mail.from || '', 'X-Stemina-Transport': 'test-smtp' },
  };
}

let transport: Transporter | undefined;
let transportKey = '';

/** Sends through the test SMTP route. Throws on failure: a test email never falls back to Resend. */
export async function sendTestMail(mail: Mail, route: TestMailRoute,
  send?: (message: ReturnType<typeof smtpMessage>) => Promise<{ messageId?: string }>) {
  const transportSend = send ?? ((message) => {
    if (process.env.STEMINA_E2E_NO_EXTERNAL === '1') {
      throw new Error('[E2E_GUARD_BLOCKED] Refusing Gmail SMTP send in E2E no-external mode.');
    }
    const key = route.user + '\0' + route.pass;
    if (!transport || transportKey !== key) {
      transport = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: route,
        connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 });
      transportKey = key;
    }
    return transport.sendMail(message);
  });
  const info = await transportSend(smtpMessage(mail, route));
  return { id: info?.messageId || 'smtp' };
}
