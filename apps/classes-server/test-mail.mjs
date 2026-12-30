// Mail to the production E2E test inbox goes through the test Gmail account's SMTP instead of Resend, so test runs never
// use Resend's daily quota (100 emails for everything Stemina sends). Real people always go through Resend.
// Used by Classes (server.mjs sendMail) and Play (apps/server/src/lib/email.ts); Vertile auth has a copy
// (vertile-auth lib/test-mail.ts). docs/email.md "Test inbox transport".
//
// Fail closed: only an exact plus address of the configured test mailbox (TEST_MAIL_SMTP_USER, which must itself be one
// of TEST_MAILBOXES) is routed here; everything else, and everything when the credentials are missing, stays on Resend.
// Gmail rewrites the From address to the Gmail account (display name kept); the intended From is in X-Stemina-From.
import nodemailer from "nodemailer";

/** Test mailboxes whose plus addresses may be routed to SMTP. Never a real person's or teacher's mailbox. */
export const TEST_MAILBOXES = ["jexample01@example.invalid"];
const PLUS = /^([a-z0-9.]+)\+([a-z0-9][a-z0-9._-]{0,63})@(gmail\.com)$/;

/** True only for "<mailbox>+<tag>@gmail.com" of a test mailbox: one string, no display name, no list, no whitespace. */
export function isTestRecipient(to, mailbox) {
  if (typeof to !== "string" || typeof mailbox !== "string" || to !== to.trim() || /[\s,<>"';]/.test(to)) return false;
  const m = PLUS.exec(to.toLowerCase());
  const box = mailbox.trim().toLowerCase();
  return Boolean(m) && TEST_MAILBOXES.includes(box) && `${m[1]}@${m[3]}` === box;
}

/** The SMTP route for `to`, or null (send through Resend). */
export function testMailRoute(to, env = process.env) {
  const user = env.TEST_MAIL_SMTP_USER, pass = env.TEST_MAIL_SMTP_PASS;
  if (env.STEMINA_E2E_NO_EXTERNAL === "1" && (user || pass)) {
    throw new Error("[E2E_GUARD_BLOCKED] Refusing Gmail SMTP routing in E2E no-external mode.");
  }
  if (!user || !pass || !isTestRecipient(to, user)) return null;
  return { user, pass };
}

let transport, transportKey;
function transportFor({ user, pass }) {
  const key = user + "\0" + pass;
  if (!transport || transportKey !== key) {
    transport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass },
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 });
    transportKey = key;
  }
  return transport;
}

/** Converts a Resend payload ({ from, to, subject, html, text, reply_to | replyTo, headers, attachments }) into a
 *  nodemailer message. Exported for tests. */
export function smtpMessage(mail, route) {
  const name = /^\s*"?([^"<]*?)"?\s*</.exec(mail.from || "")?.[1]?.trim();
  return {
    from: name ? { name, address: route.user } : route.user,
    to: mail.to,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    replyTo: mail.reply_to || mail.replyTo,
    headers: { ...(mail.headers || {}), "X-Stemina-From": mail.from || "", "X-Stemina-Transport": "test-smtp" },
    attachments: (mail.attachments || []).map((a) => ({ filename: a.filename, content: a.content, ...(a.contentId ? { cid: a.contentId } : {}) })),
  };
}

/** Sends `mail` (a Resend payload) through the test SMTP route. Returns { id }. Throws on failure (never falls back
 *  to Resend: a test email must not use the quota). */
export async function sendTestMail(mail, route, send) {
  const transportSend = send ?? ((message) => {
    if (process.env.STEMINA_E2E_NO_EXTERNAL === "1") {
      throw new Error("[E2E_GUARD_BLOCKED] Refusing Gmail SMTP send in E2E no-external mode.");
    }
    return transportFor(route).sendMail(message);
  });
  const info = await transportSend(smtpMessage(mail, route));
  return { id: info?.messageId || "smtp" };
}
