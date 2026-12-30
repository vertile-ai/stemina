import { createHash } from 'node:crypto';
import type { Sql as PgSql } from 'postgres';
import { currentProductId } from './product';
import { TEST_MAILBOXES } from './test-mail';

// Durable record of every account email send attempt (sign-in code, verification, reset) in this product database's
// email_send_log (migration 0003). The same shape and rules as Stemina's apps/classes-server/email-log.mjs: the
// recipient is kept as sha256(lower(trim(email))) (the Stemina emailHash, so the two logs can be matched), a masked form
// (a*****@gmail.com) and the user id when the address belongs to one here; never the plain address. Error messages are
// truncated with addresses masked.
//
// Best effort: logEmailSend never throws and gives up after a short timeout, so a missing table (a database the
// migration has not reached yet), a slow database or a bad row can never block or break a send.

export const SEND_STATUSES = ['sent', 'failed', 'rejected_quota', 'skipped_unsubscribed', 'blocked_test_guard'] as const;
export const SEND_PROVIDERS = ['resend', 'gmail_smtp', 'none'] as const;
export type SendStatus = (typeof SEND_STATUSES)[number];
export type SendProvider = (typeof SEND_PROVIDERS)[number];

export const emailHash = (email: string) => createHash('sha256').update(String(email).trim().toLowerCase()).digest('hex');
export function maskEmail(email: string) {
  const [name = '', domain = ''] = String(email).trim().toLowerCase().split('@');
  return `${name.slice(0, 1)}${'*'.repeat(Math.max(1, Math.min(name.length - 1, 6)))}@${domain}`;
}

const QA_PREFIXES = ['exampleqa+classes-qa-', 'exampleqa+e2e'];
/** Plus addresses of the Stemina E2E test mailbox and the QA addresses, flagged is_test so reports can hide them. */
export function isTestAddress(email: unknown) {
  const value = String(email ?? '').trim().toLowerCase();
  const at = value.lastIndexOf('@');
  if (at < 1) return false;
  const local = value.slice(0, at), domain = value.slice(at + 1);
  const plus = local.indexOf('+');
  if (plus > 0 && TEST_MAILBOXES.includes(`${local.slice(0, plus)}@${domain}`)) return true;
  return domain === 'gmail.com' && QA_PREFIXES.some((prefix) => value.startsWith(prefix));
}

const EMAILS_IN_TEXT = /[^\s@<>"',;:()]+@[^\s@<>"',;:()]+\.[a-z]{2,}/gi;
/** An error message safe to keep: addresses masked, one line, at most 300 characters. */
export const cleanError = (message: unknown) =>
  message == null ? null : String(message).replace(EMAILS_IN_TEXT, (m) => maskEmail(m)).replace(/\s+/g, ' ').trim().slice(0, 300) || null;

type ResendError = { statusCode?: number | null; name?: string; message?: string } | null | undefined;
/** Classifies a failed Resend call. Resend answers 429 for both its per-second rate limit and the daily/monthly quota;
 *  only the quota (by name, or a 429 whose message is about the quota) counts as rejected_quota. */
export function resendFailure(error: ResendError) {
  const name = error?.name ?? null;
  const message = error?.message ?? null;
  const status = Number(error?.statusCode) || null;
  const quota = /quota/i.test(String(name ?? '')) || (status === 429 && /quota/i.test(String(message ?? '')));
  return {
    status: (quota ? 'rejected_quota' : 'failed') as SendStatus,
    errorCode: [status, name].filter(Boolean).join(' ') || 'no_response',
    errorMessage: cleanError(message),
  };
}

export type SendLogEntry = {
  to: string;
  template?: string | null;
  category?: string | null;
  provider: SendProvider;
  status: SendStatus;
  messageId?: string | null;
  errorCode?: string | number | null;
  errorMessage?: string | null;
  requestId?: string | null;
  app?: string;
};

/** The row for one attempt (pure; exported for tests). */
export function sendLogRow(entry: SendLogEntry) {
  if (!(SEND_STATUSES as readonly string[]).includes(entry.status)) throw new Error('unknown email send status ' + entry.status);
  if (!(SEND_PROVIDERS as readonly string[]).includes(entry.provider)) throw new Error('unknown email provider ' + entry.provider);
  return {
    app: String(entry.app ?? `vertile:${currentProductId()}`).slice(0, 60),
    category: entry.category ? String(entry.category).slice(0, 40) : null,
    template: entry.template ? String(entry.template).slice(0, 60) : null,
    recipient_hash: emailHash(entry.to),
    recipient_masked: maskEmail(entry.to),
    is_test: isTestAddress(entry.to),
    provider: entry.provider,
    status: entry.status,
    provider_message_id: entry.messageId ? String(entry.messageId).slice(0, 200) : null,
    error_code: entry.errorCode ? String(entry.errorCode).slice(0, 80) : null,
    error_message: cleanError(entry.errorMessage),
    request_id: entry.requestId ? String(entry.requestId).slice(0, 120) : null,
  };
}

/** The current request's x-vercel-id, when there is a request (better-auth hooks and route handlers run inside one). */
async function currentRequestId() {
  try {
    const { headers } = await import('next/headers');
    return (await headers()).get('x-vercel-id');
  } catch {
    return null;
  }
}

type Sql = PgSql;
// The product database, loaded on first use so importing this module (e.g. from lib/email.ts in unit tests) opens nothing.
const productSql = async (): Promise<Sql> => (await import('./db')).sql;
/** Writes one row; never throws. `to` is used only to hash, mask and look up the user id; it is not stored. */
export async function logEmailSend(entry: SendLogEntry, { sql: given, timeoutMs = 2000 }: { sql?: Sql; timeoutMs?: number } = {}) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const sql = given ?? (await productSql());
    const row = sendLogRow({ ...entry, requestId: entry.requestId === undefined ? await currentRequestId() : entry.requestId });
    const email = String(entry.to ?? '').trim().toLowerCase();
    const write = sql`insert into email_send_log (app, category, template, recipient_hash, recipient_masked, is_test,
        account_id, provider, status, provider_message_id, error_code, error_message, request_id)
      values (${row.app}, ${row.category}, ${row.template}, ${row.recipient_hash}, ${row.recipient_masked}, ${row.is_test},
        (select id from "user" where lower(email) = ${email} limit 1), ${row.provider}, ${row.status},
        ${row.provider_message_id}, ${row.error_code}, ${row.error_message}, ${row.request_id})`;
    await Promise.race([write, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timed out')), timeoutMs); })]);
    return true;
  } catch (error) {
    const e = error as { code?: string; name?: string; message?: string };
    console.warn('email_send_log write failed:', e?.code || e?.name || 'Error', cleanError(e?.message));
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Counts only (no addresses), for monitors (GET /api/health): problem sends to real people in the last `minutes` and
 *  Resend sends since UTC midnight (Resend's daily quota resets then). Null when the table is missing or the query fails. */
export async function emailHealth({ sql: given, minutes = 30 }: { sql?: Sql; minutes?: number } = {}) {
  try {
    const sql = given ?? (await productSql());
    const [row] = await sql<{ failed: number; rejectedQuota: number; resendSentToday: number }[]>`select
        count(*) filter (where status = 'failed' and not is_test and created_at > now() - make_interval(mins => ${minutes}))::int as failed,
        count(*) filter (where status = 'rejected_quota' and not is_test and created_at > now() - make_interval(mins => ${minutes}))::int as "rejectedQuota",
        count(*) filter (where status = 'sent' and provider = 'resend' and created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC')::int as "resendSentToday"
      from email_send_log where created_at >= least(now() - make_interval(mins => ${minutes}), date_trunc('day', now() at time zone 'UTC') at time zone 'UTC')`;
    return { windowMinutes: minutes, ...row };
  } catch {
    return null;
  }
}
