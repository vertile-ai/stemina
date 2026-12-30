// Durable record of every email send attempt by Classes (server.mjs sendMail) and Play (apps/server/src/lib/email.ts),
// in the email_send_log table (Play migration 0035). It answers "did a real person fail to get an email?" even after
// Resend's own list and Vercel's one-hour logs are gone: a Resend rejection (daily quota, bad address) never shows up
// in Resend's sent list. docs/email.md "Send log"; read it with `pnpm email:failures`.
//
// Privacy: like email_preferences and email_suppressions, no plain address is stored. A row keeps sha256(lower(trim))
// of the recipient (the same emailHash, so it joins with preferences and suppressions), a masked form for people to
// read (a*****@gmail.com) and, when the address belongs to a Classes account or Play user, that id. Error messages are
// truncated and have addresses masked.
//
// Best effort: logEmailSend never throws and gives up after a short timeout, so a missing table (Classes deploying
// before Play's migration), a slow database or a bad row can never block or break the send path.
import { currentRequest } from "./audit-core.mjs";
import { emailHash, maskEmail } from "./email-core.mjs";
import { TEST_MAILBOXES } from "./test-mail.mjs";

export const SEND_STATUSES = ["sent", "failed", "rejected_quota", "skipped_unsubscribed", "blocked_test_guard"];
export const SEND_PROVIDERS = ["resend", "gmail_smtp", "none"];
export const PROBLEM_STATUSES = ["failed", "rejected_quota"];

/** Plus addresses of the E2E test mailbox and the QA addresses: rows for them are flagged is_test so reports can hide them. */
const QA_PREFIXES = ["exampleqa+classes-qa-", "exampleqa+e2e"];
export function isTestAddress(email) {
  const value = String(email || "").trim().toLowerCase();
  const at = value.lastIndexOf("@");
  if (at < 1) return false;
  const local = value.slice(0, at), domain = value.slice(at + 1);
  const plus = local.indexOf("+");
  if (plus > 0 && TEST_MAILBOXES.includes(`${local.slice(0, plus)}@${domain}`)) return true;
  return domain === "gmail.com" && QA_PREFIXES.some((prefix) => value.startsWith(prefix));
}

const EMAILS_IN_TEXT = /[^\s@<>"',;:()]+@[^\s@<>"',;:()]+\.[a-z]{2,}/gi;
/** An error message safe to keep: addresses masked, one line, at most 300 characters. */
export const cleanError = (message) =>
  message == null ? null : String(message).replace(EMAILS_IN_TEXT, (m) => maskEmail(m)).replace(/\s+/g, " ").trim().slice(0, 300) || null;

/** Classifies a failed Resend call from its HTTP status and JSON body ({ statusCode, name, message }, or the SDK's error
 *  object). Resend answers 429 for both its per-second rate limit and the daily/monthly quota; only the quota names
 *  (or a message about the quota) count as rejected_quota. */
export function resendFailure(httpStatus, body) {
  const name = body?.name ?? body?.error?.name ?? null;
  const message = body?.message ?? body?.error?.message ?? null;
  const status = Number(httpStatus ?? body?.statusCode ?? body?.error?.statusCode) || null;
  const quota = /quota/i.test(String(name || "")) || (status === 429 && /quota/i.test(String(message || "")));
  return {
    status: quota ? "rejected_quota" : "failed",
    errorCode: [status, name].filter(Boolean).join(" ") || "no_response",
    errorMessage: cleanError(message),
  };
}

// Fixed subjects of CLASSES_EMAILS (email.mjs) and their names; email-log.test.mjs keeps this in step with email.mjs.
export const CLASSES_SUBJECTS = {
  "Your Stemina Classes invitation": "family_invitation",
  "Your Stemina Classes teacher invitation": "teacher_invitation",
  "Reminder: your Stemina Classes invitation": "family_invite_reminder",
  "Last day to accept your Stemina Classes invitation": "family_invite_last_day",
  "Assessment due reminder": "due_reminder",
  "Approve parent access to Stemina Classes": "family_request",
};
/** The template name of a Classes email: a fixed CLASSES_EMAILS subject, or a tutor's class reminder (test or real). */
export function classesTemplate(subject, category) {
  const text = String(subject || "");
  if (Object.hasOwn(CLASSES_SUBJECTS, text)) return CLASSES_SUBJECTS[text];
  if (category === "reminders") return text.startsWith("[Test] ") ? "class_reminder_test" : "class_reminder";
  return null;
}

/** The row for one attempt (pure; exported for tests). */
export function sendLogRow({ app, category = null, template = null, to, accountId = null, provider, status, messageId = null,
  errorCode = null, errorMessage = null, requestId }) {
  if (!SEND_STATUSES.includes(status)) throw new Error("unknown email send status " + status);
  if (!SEND_PROVIDERS.includes(provider)) throw new Error("unknown email provider " + provider);
  return {
    app: String(app).slice(0, 20),
    category: category ? String(category).slice(0, 40) : null,
    template: template ? String(template).slice(0, 60) : null,
    recipient_hash: emailHash(to),
    recipient_masked: maskEmail(to),
    is_test: isTestAddress(to),
    account_id: accountId ? String(accountId).slice(0, 200) : null,
    provider,
    status,
    provider_message_id: messageId ? String(messageId).slice(0, 200) : null,
    error_code: errorCode ? String(errorCode).slice(0, 80) : null,
    error_message: cleanError(errorMessage),
    request_id: (requestId === undefined ? currentRequest()?.requestId : requestId)?.slice?.(0, 120) ?? null,
  };
}

/** Writes one row; never throws. `to` is used only to hash, mask and look up the owner's account id (Classes account
 *  by login/contact/invited email, Play user by email); it is not stored. */
export async function logEmailSend(sql, entry, { timeoutMs = 2000 } = {}) {
  let timer;
  try {
    const row = sendLogRow(entry);
    const email = String(entry.to || "").trim().toLowerCase();
    const owner = row.account_id ? sql`${row.account_id}::text`
      : entry.app === "play" ? sql`(select id from "user" where lower(email) = ${email} limit 1)`
      : sql`(select id from classes_accounts where lower(profile->>'loginEmail') = ${email}
          or lower(profile->>'contactEmail') = ${email} or lower(profile->>'invitedEmail') = ${email} order by id limit 1)`;
    const write = sql`insert into email_send_log (app, category, template, recipient_hash, recipient_masked, is_test,
        account_id, provider, status, provider_message_id, error_code, error_message, request_id)
      values (${row.app}, ${row.category}, ${row.template}, ${row.recipient_hash}, ${row.recipient_masked}, ${row.is_test},
        ${owner}, ${row.provider}, ${row.status}, ${row.provider_message_id}, ${row.error_code}, ${row.error_message},
        ${row.request_id})`;
    await Promise.race([write, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timed out")), timeoutMs); })]);
    return true;
  } catch (error) {
    console.warn("email_send_log write failed:", error?.code || error?.name || "Error", cleanError(error?.message));
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Counts for monitors (Classes /api/health): problem sends to real people (not the test inbox) in the last `minutes`, and Resend sends since UTC midnight
 *  (Resend's free daily quota of 100 resets then; Vertile's sign-in codes use the same quota but are not in this table,
 *  so this is a lower bound). Null when the table is missing or the query fails. */
export async function emailHealth(sql, { minutes = 30 } = {}) {
  try {
    const [row] = await sql`select
        count(*) filter (where status = 'failed' and not is_test and created_at > now() - make_interval(mins => ${minutes}))::int as failed,
        count(*) filter (where status = 'rejected_quota' and not is_test and created_at > now() - make_interval(mins => ${minutes}))::int as "rejectedQuota",
        count(*) filter (where status = 'sent' and provider = 'resend' and created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC')::int as "resendSentToday"
      from email_send_log where created_at >= least(now() - make_interval(mins => ${minutes}), date_trunc('day', now() at time zone 'UTC') at time zone 'UTC')`;
    return { windowMinutes: minutes, ...row };
  } catch {
    return null;
  }
}
