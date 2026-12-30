/**
 * Email templates and sending for Stemina Play (play.stemina.com.au).
 * Uses Resend with the domain stemina.com.au under vertile.ai.
 */

import { canSend, checkMail, emailFooter, type EmailCategory } from '../../../classes-server/email-core.mjs';
import { sendTestMail, testMailRoute } from '../../../classes-server/test-mail.mjs';
import { logEmailSend, resendFailure } from '../../../classes-server/email-log.mjs';

// The wordmark is a hosted image (apps/web/public/assets), as in the account emails. An inline (cid:) attachment shows
// in Gmail's inbox as an attached file.
const LOGO_URL = 'https://play.stemina.com.au/assets/wordmark-light.png';

const escape = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

interface PlayMailOptions {
  inviterName: string;
  inviteUrl: string;
  recipientEmail: string;
}

/**
 * Generate HTML and plain text for a Stemina Play invite email.
 * Uses Play's brand colors and styling from design/play/boards.
 */
export function playInviteMail({ inviterName, inviteUrl, recipientEmail }: PlayMailOptions) {
  const subject = `${inviterName} invited you to Stemina Play`;
  const brandColor = '#ff7a45'; // Play's brand orange
  const textColor = '#17181c';
  const bgColor = '#f6f6f4';
  const cardBg = '#ffffff';

  const footer = emailFooter({
    product: 'play', to: recipientEmail, category: 'invitations',
    reason: `${inviterName} invited ${recipientEmail} to Stemina Play. We haven't added this address to any mailing list. Our email provider handles invitations in Japan and the United States. See the Privacy Policy for access, corrections and complaints.`,
  });

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escape(subject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: ${bgColor}; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: ${bgColor};">
    <tr>
      <td align="center" style="padding: 40px 20px 0;">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 560px; background-color: ${cardBg}; border-radius: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
          <!-- Header with logo -->
          <tr>
            <td style="padding: 32px 32px 24px; border-bottom: 2px solid ${brandColor};">
              <img src="${LOGO_URL}" alt="Stemina Play" width="180" height="37" style="display: block; width: 180px; height: 37px; border: 0;">
            </td>
          </tr>
          
          <!-- Main content -->
          <tr>
            <td style="padding: 32px;">
              <h1 style="margin: 0 0 16px; font-size: 24px; font-weight: 700; color: ${textColor}; line-height: 1.3;">
                You're invited to Stemina Play
              </h1>
              
              <p style="margin: 0 0 24px; font-size: 16px; line-height: 1.5; color: ${textColor};">
                <strong>${escape(inviterName)}</strong> invited you to Stemina Play.
              </p>
              
              <!-- CTA Button -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" style="padding: 8px 0 24px;">
                    <a href="${escape(inviteUrl)}" style="display: inline-block; padding: 14px 32px; background-color: ${brandColor}; color: #ffffff; text-decoration: none; border-radius: 12px; font-weight: 700; font-size: 16px; box-shadow: 0 4px 0 #c2521f;">
                      Accept invitation
                    </a>
                  </td>
                </tr>
              </table>
              
              <p style="margin: 0 0 8px; font-size: 14px; line-height: 1.5; color: #63646e;">
                Or copy and paste this link into your browser:
              </p>
              <p style="margin: 0; font-size: 14px; line-height: 1.5; color: ${brandColor}; word-break: break-all;">
                ${escape(inviteUrl)}
              </p>
            </td>
          </tr>
          
        </table>
      </td>
    </tr>
    <tr>
      <td>${footer.html}</td>
    </tr>
  </table>
</body>
</html>`;

  const text = `${subject}

${inviterName} invited you to Stemina Play.

Accept invitation: ${inviteUrl}

${footer.text}
`;

  return {
    from: 'Stemina Play <no-reply@stemina.com.au>',
    subject,
    html,
    text,
    replyTo: footer.replyTo,
    headers: footer.headers,
    category: 'invitations' as EmailCategory,
  };
}

type MailContent = ReturnType<typeof playInviteMail>;

/**
 * Send an email using Resend. Requires RESEND_API_KEY in environment.
 * Returns true when Resend accepted the email, false when Resend is not configured or rejected it. The Resend SDK
 * reports API errors in its result instead of throwing, so the result's error is checked. An address that bounced or
 * complained (or turned an optional category off) is skipped and reported as sent, so the inviter never learns
 * someone's email preferences.
 */
export async function sendEmail(to: string, content: MailContent): Promise<boolean> {
  checkMail(content);
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn('RESEND_API_KEY not set, email not sent to', to);
    return false;
  }
  if (process.env.STEMINA_E2E_NO_EXTERNAL === '1' && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(process.env.RESEND_BASE_URL ?? '')) {
    throw new Error('[E2E_GUARD_BLOCKED] Refusing Resend send without a loopback RESEND_BASE_URL in E2E no-external mode.');
  }
  const { category, ...mail } = content;
  const { sql } = await import('../db');
  // Every attempt, including a skip, is written to email_send_log (classes-server/email-log.mjs; best effort, never
  // blocks or breaks the send).
  const attempt = { app: 'play', to, category, template: 'play_invite' };
  if (!(await canSend(sql, to, category))) {
    console.log('Email skipped: the recipient bounced, complained or turned off', category);
    await logEmailSend(sql, { ...attempt, provider: 'none', status: 'skipped_unsubscribed' });
    return true;
  }

  // The E2E test inbox goes through its own Gmail SMTP, never Resend's daily quota (classes-server/test-mail.mjs).
  const testRoute = testMailRoute(to);
  if (testRoute) {
    try {
      const receipt = await sendTestMail({ ...mail, to }, testRoute);
      await logEmailSend(sql, { ...attempt, provider: 'gmail_smtp', status: 'sent', messageId: receipt.id });
      return true;
    } catch (error) {
      const err = error as { message?: string; code?: string; responseCode?: number };
      console.error('Test inbox SMTP send failed:', err?.message);
      await logEmailSend(sql, { ...attempt, provider: 'gmail_smtp', status: 'failed', errorCode: err?.code || err?.responseCode || 'smtp_error',
        errorMessage: err?.message });
      return false;
    }
  }

  const { Resend } = await import('resend');
  const resend = new Resend(apiKey);
  let result: Awaited<ReturnType<typeof resend.emails.send>>;
  try {
    result = await resend.emails.send({ ...mail, to });
  } catch (error) {
    const err = error as { name?: string; message?: string };
    await logEmailSend(sql, { ...attempt, provider: 'resend', status: 'failed', errorCode: err?.name || 'no_response', errorMessage: err?.message });
    throw error;
  }
  const { data, error } = result;
  if (error) {
    console.error('Failed to send email to', to, error);
    await logEmailSend(sql, { ...attempt, provider: 'resend', ...resendFailure((error as { statusCode?: number }).statusCode, error) });
    return false;
  }
  await logEmailSend(sql, { ...attempt, provider: 'resend', status: 'sent', messageId: data?.id });
  console.log('Invite email sent to', to);
  return true;
}
