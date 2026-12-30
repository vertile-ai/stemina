import { createHash, createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Resend } from 'resend';
import { logEmailSend, resendFailure } from './email-log';
import { sendTestMail, testMailRoute } from './test-mail';

// Verification and password-reset email. Resend when RESEND_API_KEY and EMAIL_FROM are set; otherwise (development
// only, lib/env.ts refuses to start production without them) the link is printed to the server console.
// When a product name is given, it becomes the From display name (the address stays EMAIL_FROM's address).

const resend = process.env.RESEND_API_KEY && process.env.EMAIL_FROM ? new Resend(process.env.RESEND_API_KEY) : null;

// Stemina's products send as Stemina, not as Vertile (Jason's rule: Stemina email goes from no-reply@stemina.com.au, replies to
// hello@stemina.com.au). The issuer's EMAIL_FROM stays for every other product (Macey, noop), so this is per product,
// not a global change. The domain is verified in the Resend account these issuers share with Stemina's own servers.
const STEMINA_FROM_ADDRESS = 'no-reply@stemina.com.au';
const STEMINA_LINKS_BASE = 'https://stemina.com.au/email';
const STEMINA_EMAIL_API = 'https://api.stemina.com.au/api/email';

function isSteminaSender(clientId?: string) {
  return Boolean(clientId && Object.hasOwn(steminaAudience, clientId)) || Boolean(process.env.PRODUCT_ID?.startsWith('stemina-'));
}

export function fromAddress(productName?: string, clientId?: string) {
  const raw = isSteminaSender(clientId) ? (process.env.STEMINA_EMAIL_FROM || STEMINA_FROM_ADDRESS) : process.env.EMAIL_FROM ?? '';
  if (!productName || !raw) return raw;
  const address = raw.includes('<') ? raw.slice(raw.indexOf('<') + 1, raw.indexOf('>')).trim() : raw.trim();
  if (!address) return raw;
  return `${productName} <${address}>`;
}

type Action = 'reset' | 'verify' | 'otp';

const palettes: Record<string, [string, string, string]> = {
  Macey: ['#762957', '#fff4fa', 'Georgia,serif'],
  Noop: ['#252934', '#eff1fa', 'monospace'],
};

const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// Product-owned static templates contain only public copy and the action URL placeholder.
const steminaAudience: Record<string, string> = {
  'stemina-web': 'play',
  'stemina-mobile': 'play',
  'stemina-classes-student': 'student',
  'stemina-classes-teacher': 'teacher',
  'stemina-classes-parent': 'parent',
};

// Where a client's product publishes its own account emails: `<base>/<action>.json` for otp, verify and reset, each
// holding name, subject, text and html (and optionally replyTo). The product owns every word and every pixel of them.
// A client with no entry gets the plain base email at the end of accountMail(). To give a product its own emails,
// publish the three files from the product's site and add its client ids here.
// Macey's files are on www.vertile.ai, where its public pages live (the apex host redirects, and a redirect fails the fetch).
const MACEY_TEMPLATES = 'https://www.vertile.ai/products/macey/account-emails';
const productTemplates: Record<string, string> = {
  ...Object.fromEntries(Object.entries(steminaAudience)
    .map(([clientId, audience]) => [clientId, `https://stemina-classes.vercel.app/account-emails/${audience}`])),
  'macey-patient': `${MACEY_TEMPLATES}/patient`,
  'macey-api': `${MACEY_TEMPLATES}/patient`,
  'macey-clinic': `${MACEY_TEMPLATES}/clinic`,
};

// Placeholders a product template may hold: the action ({{code}} or {{action_url}}), the recipient ({{email}}) and the
// recipient's unsubscribe and preferences pages ({{unsubscribe_url}}, {{preferences_url}}).
const PLACEHOLDER = /\{\{[^{}]*\}\}/g;

const emailHash = (email: string) => createHash('sha256').update(String(email).trim().toLowerCase()).digest('hex');
const maskEmail = (email: string) => {
  const [name = '', domain = ''] = String(email).trim().toLowerCase().split('@');
  return `${name.slice(0, 1)}${'*'.repeat(Math.max(1, Math.min(name.length - 1, 6)))}@${domain}`;
};
/** Stemina's signed email token (apps/classes-server/email-core.mjs signEmailToken): v1.<payload>.<HMAC-SHA256 signature>.
 *  The same EMAIL_PREFS_SECRET as stemina-server, so its unsubscribe, preferences and status pages accept it. */
export function signEmailToken(email: string, category: string, secret: string | undefined, now = Date.now()) {
  if (!secret) return null;
  const payload = Buffer.from(JSON.stringify({ h: emailHash(email), c: category, m: maskEmail(email), i: Math.floor(now / 1000) })).toString('base64url');
  return `v1.${payload}.${createHmac('sha256', secret).update(`v1.${payload}`).digest('base64url')}`;
}

/** Only these headers may come from a product template, one line each. */
const TEMPLATE_HEADERS = ['List-Unsubscribe', 'List-Unsubscribe-Post'];

export type AccountMail = { name: string; subject: string; text: string; html: string; replyTo?: string; headers?: Record<string, string>; optOutCheck?: string };

export async function accountMail(action: Action, link: string, name = 'Vertile', clientId?: string, to?: string, env: Record<string, string | undefined> = process.env): Promise<AccountMail> {
  if (clientId && Object.hasOwn(productTemplates, clientId)) {
    // The unsubscribe and preferences pages are Stemina's own service, so only Stemina's templates get those links.
    const stemina = Object.hasOwn(steminaAudience, clientId);
    let template: { name?: unknown; subject?: unknown; text?: unknown; html?: unknown; replyTo?: unknown; headers?: Record<string, unknown> };
    // Local runs can read Stemina's templates from a folder or another origin instead of the published site.
    if (stemina && env.STEMINA_ACCOUNT_EMAILS_DIR) {
      const raw = await readFile(join(env.STEMINA_ACCOUNT_EMAILS_DIR, steminaAudience[clientId], `${action}.json`), 'utf8');
      template = JSON.parse(raw);
    } else {
      const url = stemina && env.STEMINA_ACCOUNT_EMAILS_URL
        ? `${env.STEMINA_ACCOUNT_EMAILS_URL.replace(/\/$/, '')}/${steminaAudience[clientId]}/${action}.json`
        : `${productTemplates[clientId]}/${action}.json`;
      const response = await fetch(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error(`Account email template unavailable (HTTP ${response.status})`);
      template = await response.json();
    }
    const placeholder = action === 'otp' ? '{{code}}' : '{{action_url}}';
    if (typeof template.name !== 'string' || typeof template.subject !== 'string' ||
      typeof template.text !== 'string' || typeof template.html !== 'string' ||
      !template.text.includes(placeholder) || !template.html.includes(placeholder)) throw new Error('Invalid account email template');
    // {{email}} is the address this mail is delivered to; a template with it needs `to`, so an unfilled tag never reaches a person.
    const address = to ?? '';
    // {{unsubscribe_url}} and {{preferences_url}}: Stemina's signed pages for this address (category security). Without
    // EMAIL_PREFS_SECRET they fall back to emailing hello@ (still a working unsubscribe, no one-click header, no status check).
    const token = stemina && address ? signEmailToken(address, 'security', env.EMAIL_PREFS_SECRET) : null;
    const base = (env.EMAIL_LINKS_BASE || STEMINA_LINKS_BASE).replace(/\/$/, '');
    const mailto = `mailto:hello@stemina.com.au?subject=${encodeURIComponent(`Unsubscribe ${address}`)}`;
    const unsubscribeUrl = token ? `${base}/unsubscribe?t=${token}` : mailto;
    const preferencesUrl = token ? `${base}/preferences?t=${token}` : mailto;
    const fill = (value: string, escapeValue: (v: string) => string) => {
      const filled = value.replaceAll(placeholder, () => escapeValue(link)).replaceAll('{{email}}', () => escapeValue(address));
      return stemina ? filled.replaceAll('{{unsubscribe_url}}', () => escapeValue(unsubscribeUrl))
        .replaceAll('{{preferences_url}}', () => escapeValue(preferencesUrl)) : filled;
    };
    const text = fill(template.text as string, (v) => v);
    const html = fill(template.html as string, escape);
    // The template's List-Unsubscribe headers, placeholders filled, one line each; no other header is accepted.
    const headers: Record<string, string> = {};
    for (const key of stemina ? TEMPLATE_HEADERS : []) {
      const value = template.headers?.[key];
      if (typeof value !== 'string') continue;
      const filled = fill(value, (v) => v);
      if (!/[\r\n]/.test(filled)) headers[key] = filled;
    }
    if (!token) delete headers['List-Unsubscribe-Post'];
    const left = [...new Set(`${text}${html}${Object.values(headers).join(' ')}`.match(PLACEHOLDER) ?? [])];
    if (left.length) console.error(`[email] account email template ${productTemplates[clientId]}/${action}.json has unfilled placeholders: ${left.join(' ')}`);
    // The template names the product's Reply-To (Stemina: hello@stemina.com.au); send it with the mail.
    const replyTo = typeof template.replyTo === 'string' && /^[^\s@<>]+@[^\s@<>]+$/.test(template.replyTo) ? template.replyTo : undefined;
    // Where to ask whether this address has turned these emails off; only a template that offers unsubscribe is checked.
    const optOutCheck = token && (template.html as string).includes('{{unsubscribe_url}}')
      ? `${(env.STEMINA_EMAIL_API || STEMINA_EMAIL_API).replace(/\/$/, '')}/status?t=${token}` : undefined;
    return { name: template.name as string, subject: template.subject as string, text, html,
      ...(replyTo ? { replyTo } : {}), ...(Object.keys(headers).length ? { headers } : {}), ...(optOutCheck ? { optOutCheck } : {}) };
  }
  const [background, foreground, font] = Object.hasOwn(palettes, name) ? palettes[name] : ['#26211f', '#fff4ed', 'Arial,sans-serif'];
  if (action === 'otp') {
    const subject = `Your ${name} verification code`;
    return {
      name,
      subject,
      text: `Use this code to verify your ${name} email address: ${link}\n`,
      html: `<div style="max-width:560px;margin:24px auto;background:#ffffff;border:1px solid #dedee4;color:#24242a;font:16px/1.55 Arial,sans-serif"><div style="padding:18px 24px;background:#ffffff;color:${background};border-bottom:1px solid #dedee4;font-family:${font};font-weight:bold">${escape(name)}</div><div style="padding:24px"><h1 style="margin:0;font-size:24px;font-family:${font}">${escape(subject)}</h1><p>Use this code to verify your ${escape(name)} email address:</p><p style="font:bold 32px/1.2 monospace;letter-spacing:0.18em">${escape(link)}</p></div></div>`,
    };
  }
  const reset = action === 'reset';
  const subject = reset ? `Reset your ${name} password` : `Verify your ${name} email`;
  const label = reset ? 'Choose a new password' : 'Verify email address';
  const message = reset ? `Use the link below to choose a new password for your ${name} account.` :
    `Confirm this email address to finish signing in to ${name}.`;
  const html = `<div style="max-width:560px;margin:24px auto;background:#ffffff;border:1px solid #dedee4;color:#24242a;font:16px/1.55 Arial,sans-serif">
    <div style="padding:18px 24px;background:#ffffff;color:${background};border-bottom:1px solid #dedee4;font-family:${font};font-weight:bold">${escape(name)}</div>
    <div style="padding:24px"><h1 style="margin:0;font-size:24px;font-family:${font}">${escape(subject)}</h1>
    <p>${escape(message)}</p><a href="${escape(link)}" style="display:inline-block;padding:10px 18px;background:${background};color:${foreground};border-radius:6px;text-decoration:none;font-weight:bold">${label}</a></div></div>`;
  return { name, subject, text: `${message}\n\n${link}\n`, html };
}

/** Asks Stemina whether this address turned off account emails. Anything but a clear "no" (an error, a timeout, a bad
 *  answer) sends: a failing lookup must not stop someone signing in. */
export async function optedOut(url: string) {
  try {
    const response = await fetch(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(2500) });
    if (!response.ok) return false;
    return (await response.json())?.send === false;
  } catch {
    return false;
  }
}

export async function sendEmail(to: string, action: Action, link: string, productName?: string, clientId?: string) {
  const { name, optOutCheck, ...mail } = await accountMail(action, link, productName, clientId, to);
  const from = fromAddress(name, clientId);
  // Every attempt is written to email_send_log (lib/email-log.ts; best effort, never blocks or breaks the send).
  const attempt = { to, template: action, category: 'security' };
  // The recipient unsubscribed from account emails: nothing is sent, and the caller sees a normal send (as in Stemina).
  if (optOutCheck && await optedOut(optOutCheck)) {
    await logEmailSend({ ...attempt, provider: 'none', status: 'skipped_unsubscribed' });
    return;
  }
  // Stemina's E2E test inbox goes through its own Gmail SMTP, never Resend's daily quota (lib/test-mail.ts).
  const testRoute = testMailRoute(to);
  if (testRoute) {
    let receipt: { id: string };
    try {
      receipt = await sendTestMail({ from, to, ...mail }, testRoute);
    } catch (error) {
      const e = error as { message?: string; code?: string; responseCode?: number };
      await logEmailSend({ ...attempt, provider: 'gmail_smtp', status: 'failed', errorCode: e?.code || e?.responseCode || 'smtp_error', errorMessage: e?.message });
      throw new Error(`Unable to send email: ${e?.message}`);
    }
    await logEmailSend({ ...attempt, provider: 'gmail_smtp', status: 'sent', messageId: receipt?.id });
    return;
  }
  if (!resend) {
    console.info(`[email] to=${to} subject="${mail.subject}" from="${from}" link=${link}`);
    return;
  }
  let result: Awaited<ReturnType<typeof resend.emails.send>>;
  try {
    result = await resend.emails.send({ from, to, ...mail });
  } catch (error) {
    const e = error as { name?: string; message?: string };
    await logEmailSend({ ...attempt, provider: 'resend', status: 'failed', errorCode: e?.name || 'no_response', errorMessage: e?.message });
    throw error;
  }
  const { data, error } = result;
  if (error) {
    const failure = resendFailure(error as { statusCode?: number | null; name?: string; message?: string });
    if (failure.status === 'rejected_quota') console.error('Resend refused an email: daily/monthly quota reached', failure.errorCode);
    await logEmailSend({ ...attempt, provider: 'resend', ...failure });
    throw new Error(`Unable to send email: ${error.message}`);
  }
  await logEmailSend({ ...attempt, provider: 'resend', status: 'sent', messageId: data?.id });
}
