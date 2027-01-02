import { CLASSES_EMAILS, INVITATION_DAYS, classesMail } from "./email.mjs";
import { log } from "./observability.mjs";
import { classesTemplate, emailHealth, isTestAddress, logEmailSend, resendFailure } from "./email-log.mjs";
import { sendTestMail, testMailRoute } from "./test-mail.mjs";
import { canSend, checkMail } from "./email-core.mjs";
import { requestFamilyLink, confirmFamilyLink, pendingFamilyRequests } from "./family-links.mjs";
import { paperReceipt, watermarkRequest } from "./watermark.mjs";
import { fail, check, field, assessmentSettings, hasAnswer, autoMark, readQuestions, KINDS, readReview, readAnswer } from "./assessment.mjs";
import { cadenceRoute, catchUpCadences, validTimezone } from "./cadences.mjs";
import { classReminderRoute, sendClassReminders } from "./class-reminders.mjs";
import { evaluateLessonUsage, getLessonUsageHours, tuitionView, nextTuitionBalance, validHourlyRateCents } from "./lesson-usage.mjs";
import http from "node:http";
import { embeddedImage } from "./media.mjs";
import { MIME_TYPES } from "./library.mjs";
import { signTicket, verifyTicket } from "./tickets.mjs";
import { database, hashKey } from "./database.mjs";
import { annotate, auditRoutes, parkBody, setActor } from "./audit-routes.mjs";
import { cronAuthorized } from "./cron-auth.mjs";
import { sendInviteReminders } from "./invite-reminders.mjs";
import { sendWindow } from "./quiet-hours.mjs";
import { timeZonePatch } from "./time-zone.mjs";
import { ingestEvents, purgeClientEvents } from "./events-routes.mjs";
import { parseQuestionFile } from "./question-bank.mjs";
import { SUBJECTS, isSubject } from "./subjects.mjs";
import {
  adelaideToday, addDays, answerRevealed, collect, datePattern, dayDiff, enrolledIn, expandSchedule, feedbackOf,
  feedbackQuestionId, isDate, isFileHomework, isOriginal, missingWriteUps, normaliseAccount, normaliseRecord,
  normaliseSlot, publicFile, section, timePattern, unscheduledPrepared, view, visible, weekStart,
  HOMEWORK_SECTION, SECTION_DISPLAYS, SECTION_LIMIT, normaliseSections, sectionsView,
} from "./classes-core.mjs";
import {
  createReadStream,
  existsSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { extname, join, resolve } from "node:path";
import { homedir } from "node:os";
import { createHash, randomBytes, randomUUID } from "node:crypto";

const unavailableInvitation = "This invitation is invalid or expired. Ask your tutor for a new one.";
const port = Number(process.env.CLASSES_PORT || 5188);
const data = resolve(
  process.env.CLASSES_DATA || join(homedir(), ".local/share/stemina-classes"),
);
const web = resolve(import.meta.dirname, "../classes-web/public");
const rosterFile = join(data, "roster.json");
const sql = database(data);
const publicOrigin = process.env.CLASSES_PUBLIC_ORIGIN;
// Hosted Classes answers on its own domain and on the original Vercel address. Links in emails always use the
// primary domain; sign-in stays on whichever of the two the visitor opened, so its cookies and callback match.
const hostedOrigins = ["https://classes.stemina.com.au", "https://stemina-classes.vercel.app"];
const appOrigin = process.env.VERCEL ? publicOrigin || hostedOrigins[0] : publicOrigin || `http://localhost:${port}`;
// Stemina Play for "Practise on Play": production Classes (Vercel production) opens play.stemina.com.au, any other
// hosted Classes deployment opens staging, and local Classes opens this checkout's Play web dev server (WEB_PORT,
// else the STEMINA_SLOT ports of scripts/ports.mjs, else 5173).
const playBase = process.env.VERCEL_ENV === "production" ? "https://play.stemina.com.au"
  : process.env.VERCEL ? "https://beta.stemina.com.au"
    : `http://localhost:${process.env.WEB_PORT || 5173 + 10 * (Number(process.env.STEMINA_SLOT) || 0)}`;
const localVertileAuthUrls = {
  student: "http://localhost:4401",
  teacher: "http://localhost:4402",
  parent: "http://localhost:4403",
};

// Classes has three independent Vertile products. Hosted deployments configure one issuer per role, and local
// development uses three distinct ports by default so role identities cannot silently share an issuer.
function vertileAuthUrl(role) {
  if (process.env.NODE_ENV !== "production")
    return process.env[`VERTILE_CLASSES_${role.toUpperCase()}_AUTH_URL`] || localVertileAuthUrls[role];
  const origins = Object.fromEntries(Object.keys(localVertileAuthUrls).map(key => {
    const name = `VERTILE_CLASSES_${key.toUpperCase()}_AUTH_URL`;
    const url = process.env[name];
    if (!URL.canParse(url) || new URL(url).origin !== url || !url.startsWith("https://"))
      throw new Error(name + " must be an HTTPS issuer origin");
    return [key, url];
  }));
  if (new Set(Object.values(origins)).size !== 3) throw new Error("Classes requires three distinct issuer origins");
  return origins[role];
}

function identityEmails(identity) {
  const values = identity.email_verified === true ? [identity.email] : [];
  const aliases = Array.isArray(identity.emails) ? identity.emails
    : Array.isArray(identity.email_aliases) ? identity.email_aliases
      : Array.isArray(identity.emailAliases) ? identity.emailAliases : [];
  values.push(...aliases.filter((entry) => typeof entry === "string"
    ? identity.email_verified === true
    : entry?.verifiedAt != null || entry?.verified === true || entry?.email_verified === true)
    .map((entry) => typeof entry === "string" ? entry : entry?.email));
  return [...new Set(values.filter((value) => typeof value === "string" && value.trim())
    .map((value) => value.trim().toLowerCase()).filter((value) => !value.endsWith("@no-email.invalid")))];
}

function identityCredential(role, sub) {
  return `vertile:stemina-classes-${role}:${sub}`;
}

function validAccountHandoffUrl(role, issuer, value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.origin !== issuer || url.pathname !== "/account/handoff") return null;
    if (!url.searchParams.get("token") || url.searchParams.get("client_id") !== "stemina-classes-" + role) return null;
    return url.toString();
  } catch {
    return null;
  }
}

// An invitation link is the invitation's own token or the token of one of its reminder emails (invite-reminders.mjs).
// Both are stored only as hashes.
const inviteLink = (hash) => sql`(profile->>'invitationHash' = ${hash} or profile->'invitationReminders'->'hashes' ? ${hash})`;
async function familyAccount(identity, invite, role) {
  if (typeof identity.sub !== "string" || !identity.sub.trim()) fail(401, "Account identity is missing.");
  const credential = identityCredential(role, identity.sub);
  const legacyCredential = "vertile:" + identity.sub;
  const emails = identityEmails(identity);
  const email = emails[0] || null;
  return sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(hashtextextended(${credential}, 0))`;
    const linked = await tx`select id, profile, key_hash from classes_accounts where key_hash = ${credential}
      or key_hash = ${legacyCredential} or profile->>'identityId' = ${identity.sub} for update`;
    const matching = linked.filter((row) => row.profile.role === role || (role === "student" && row.profile.role === "pending"));
    if (matching.length > 1) fail(409, "Contact your tutor to resolve conflicting enrolments.");
    const [current] = matching;
    if (current && current.key_hash !== credential) await tx`update classes_accounts set key_hash = ${credential},
      profile = profile || ${tx.json({ identityId: identity.sub })} where id = ${current.id}`;
    if (current?.profile.disabled) fail(403, "Contact your tutor about this account.");
    if (current && !["pending", role].includes(current.profile.role)) fail(403, "Choose the role on your Classes enrolment.");
    if (!invite) {
      if (current) {
        const patch = email ? { contactEmail: email } : {};
        if (role === "parent") patch.role = "parent";
        if (Object.keys(patch).length) await tx`update classes_accounts set profile = profile || ${tx.json(patch)} where id = ${current.id}`;
        return current;
      }
      if (!email) fail(403, "Add a verified email before opening a new Classes enrolment.");
      const id = randomUUID();
      const profile = { id, role: role === "parent" ? "parent" : "pending", contactEmail: email, name: identity.name || email, identityId: identity.sub, students: [] };
      await tx`insert into classes_accounts values (${id}, ${tx.json(profile)}, ${credential})`;
      return { id };
    }
    check(typeof invite === "string" && /^[0-9a-f]{64}$/.test(invite), "Invalid invitation.");
    check(email, "Use a verified email to accept this invitation.");
    let target;
    for (const candidate of emails) {
      const [row] = await tx`select id, profile from classes_accounts
        where ${inviteLink(hashKey(invite))} and profile->>'invitedEmail' = ${candidate}
          and (profile->>'invitationExpires')::bigint > ${Date.now()} and not (profile ?| array['identityId','playUserId'])
          and profile->>'role' = ${role} and coalesce(profile->>'disabled','false') <> 'true' for update`;
      if (row) { target = row; break; }
    }
    if (!target) {
      const [sent] = await tx`select profile->>'invitedEmail' as "invitedEmail" from classes_accounts
        where ${inviteLink(hashKey(invite))}
          and (profile->>'invitationExpires')::bigint > ${Date.now()} and not (profile ?| array['identityId','playUserId'])
          and profile->>'role' = ${role} and coalesce(profile->>'disabled','false') <> 'true'`;
      if (sent?.invitedEmail && !emails.includes(sent.invitedEmail.toLowerCase()))
        fail(403, `This invitation was sent to ${sent.invitedEmail}, but you signed in to Stemina as ${email}. Choose your role below and sign in with ${sent.invitedEmail}.`);
      fail(410, unavailableInvitation);
    }
    if (current && current.profile.role !== "pending") {
      if (current.profile.role !== "parent" || target.profile.role !== "parent")
        fail(409, "This account already has a Classes enrolment. Contact your tutor.");
      const students = [...new Set([...(current.profile.students || []), ...(target.profile.students || [])])];
      await tx`update classes_accounts set profile = profile || ${tx.json({ students })} where id = ${current.id}`;
      await tx`delete from classes_sessions where user_id = ${target.id}`;
      await tx`delete from classes_accounts where id = ${target.id}`;
      return current;
    }
    if (current) {
      await tx`delete from classes_sessions where user_id = ${current.id}`;
      await tx`delete from classes_accounts where id = ${current.id}`;
    }
    const patch = { identityId: identity.sub, contactEmail: email, joined: true };
    await tx`update classes_accounts set key_hash = ${credential}, profile =
      (profile - 'invitationHash' - 'invitationExpires' - 'invitedEmail' - 'invitationReminders') || ${tx.json(patch)} where id = ${target.id}`;
    await tx`delete from classes_sessions where user_id = ${target.id}`;
    return target;
  });
}
async function teacherAccount(identity, invite) {
  if (typeof identity.sub !== "string" || !identity.sub.trim()) fail(401, "Account identity is missing.");
  const emails = identityEmails(identity);
  const email = emails[0] || null;
  if (invite) {
    check(email, "Use a verified email to accept this invitation.");
    let teacher;
    for (const candidate of emails) {
      const [row] = await sql`update classes_accounts set key_hash = ${identityCredential("teacher", identity.sub)}, profile =
        (profile - 'invitationHash' - 'invitationExpires') || ${sql.json({ joined: true, name: identity.name || candidate, identityId: identity.sub })}
        where profile->>'role' = 'teacher' and profile->>'invitedEmail' = ${candidate}
        and profile->>'invitationHash' = ${hashKey(invite)} and (profile->>'invitationExpires')::bigint > ${Date.now()}
        and coalesce(profile->>'disabled','false') <> 'true' returning id`;
      if (row) { teacher = row; break; }
    }
    if (!teacher) fail(403, "Use an active teacher invitation addressed to your verified email.");
    return teacher;
  }
  const linked = await sql`select id from classes_accounts where profile->>'role' = 'teacher'
    and coalesce(profile->>'disabled','false') <> 'true'
    and profile->>'identityId' = ${identity.sub} limit 2`;
  if (linked.length === 1) return linked[0];
  if (!linked.length && emails.length) {
    const [claimed] = await sql`with eligible as (
      select id from classes_accounts where profile->>'role' = 'teacher'
        and coalesce(profile->>'disabled','false') <> 'true' and not (profile ? 'identityId')
        and (profile->>'loginEmail' in ${sql(emails)}
          or (profile->>'joined' = 'true' and profile->>'invitedEmail' in ${sql(emails)}))
      limit 2 for update
    ) update classes_accounts set key_hash = ${identityCredential("teacher", identity.sub)},
      profile = profile || ${sql.json({ identityId: identity.sub })}
      where id in (select id from eligible) and (select count(*) from eligible) = 1
      returning id`;
    if (claimed) return claimed;
  }
  fail(403, "This account has no active teacher enrolment.");
}
function contactEmail(emailInput) {
  const email = field(emailInput, 254).toLowerCase();
  check(/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email), "Enter one email address.");
  return email;
}
// One live link per account: the account stores a single invitationHash, so issuing a new invitation replaces the
// old hash and every earlier link for that account stops working; revoking deletes it.
function invitation(emailInput, kind) {
  const email = contactEmail(emailInput);
  const key = randomBytes(32).toString("hex");
  return { email, key, patch: { invitationHash: hashKey(key), invitedEmail: email, invitationExpires: Date.now() + INVITATION_DAYS[kind] * 86400000, joined: false, invitationReminders: {} } };
}
async function sendFamilyInvitation(email, role, student, key) {
  const { RESEND_API_KEY } = process.env;
  if (!RESEND_API_KEY) fail(503, "Invitation email is not configured. Contact your Classes administrator.");
  const { subject, message, options } = CLASSES_EMAILS.familyInvitation({ email, role, student, url: `${appOrigin}/#invite=${key}` });
  await deliverMail(email, subject, message, options);
}
// Every Classes email names its category (email-core.mjs CATEGORIES) and why the recipient gets it. An address that
// bounced or complained, or turned an optional category off, is skipped quietly: callers carry on as if sent, so
// an endpoint never reveals someone's email preferences.
async function deliverMail(email, subject, message, options) {
  return sendMail(email, classesMail(email, subject, message, options), options);
}
// Sends one built email (email.mjs) through Resend after the canSend check; class reminders build their own.
// Every attempt, including a skip, is written to email_send_log (email-log.mjs; best effort, never blocks the send).
async function sendMail(email, mail, { deliveryKey, category }) {
  checkMail(mail);
  const attempt = { app: "classes", to: email, category, template: classesTemplate(mail.subject, category) };
  if (!(await canSend(sql, email, category))) {
    await logEmailSend(sql, { ...attempt, provider: "none", status: "skipped_unsubscribed" });
    return false;
  }
  // The E2E test inbox goes through its own Gmail SMTP, never Resend's daily quota (test-mail.mjs; fail closed).
  const testRoute = testMailRoute(email);
  if (testRoute) {
    let smtpError = null;
    const receipt = await sendTestMail({ to: email, ...mail }, testRoute).catch((error) => {
      console.error("Test inbox SMTP send failed:", error?.message);
      smtpError = error;
      return null;
    });
    await logEmailSend(sql, receipt
      ? { ...attempt, provider: "gmail_smtp", status: "sent", messageId: receipt.id }
      : { ...attempt, provider: "gmail_smtp", status: "failed", errorCode: smtpError?.code || smtpError?.responseCode || "smtp_error",
        errorMessage: smtpError?.message });
    if (!receipt) fail(502, "Email delivery was not confirmed. Check the address and try again.");
    return true;
  }
  let networkError = null;
  const resendBase = (process.env.RESEND_BASE_URL || "https://api.resend.com").replace(/\/$/, "");
  const response = await fetch(`${resendBase}/emails`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(12000),
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json",
      ...(deliveryKey ? { "Idempotency-Key": deliveryKey } : {}) },
    body: JSON.stringify({ to: email, ...mail }),
  }).catch((error) => { networkError = error; return null; });
  const receipt = await response?.json().catch(() => null);
  if (!response?.ok || !receipt?.id) {
    log.shared.error(networkError, { message: "Email delivery failed", code: "EMAIL_DELIVERY_FAILED", operation: "email.send" });
    const failure = response ? resendFailure(response.status, receipt)
      : { status: "failed", errorCode: networkError?.name || "no_response", errorMessage: networkError?.message };
    if (failure.status === "rejected_quota") console.error("Resend refused an email: daily/monthly quota reached", failure.errorCode);
    await logEmailSend(sql, { ...attempt, provider: "resend", ...failure });
    fail(502, "Email delivery was not confirmed. Check the address and try again.");
  }
  await logEmailSend(sql, { ...attempt, provider: "resend", status: "sent", messageId: receipt.id });
  return true;
}
// The clock for homework cadences. Only the local E2E server (CLASSES_SCHEDULER_TEST_CLOCK=1, not online) may pin it
// with ?now=; every deployed server uses the real time.
function cadenceClock(url, online) {
  const pinned = process.env.CLASSES_SCHEDULER_TEST_CLOCK === "1" && !online && url.searchParams.get("now");
  return pinned ? new Date(pinned) : new Date();
}
// Lazy publishing: reading homework publishes the latest due cadence set first. A failure never blocks the read.
async function publishCadences(studentIds, url, online) {
  try {
    await catchUpCadences(sql, { studentIds, now: cadenceClock(url, online) });
  } catch (error) {
    console.error("Cadence catch-up failed:", error?.message);
  }
}
// Lazy lesson-usage tally for the balance. A failure never blocks the read: log it and carry on with what is stored.
async function refreshLessonUsage(studentIds) {
  try {
    await evaluateLessonUsage(sql, studentIds);
  } catch (error) {
    console.error("Lesson usage evaluation failed:", error?.message, error?.stack);
  }
}
// A due date includes the entire Adelaide calendar day. Notify once an unsubmitted assessment is overdue. The time is ours,
// not the recipient's, so the email goes out only 07:00-22:00 in their time zone (quiet-hours.mjs): outside that the
// record is left unmarked and a later run inside the window sends it. The five-minute /api/class-reminders call (the
// existing class-reminders timer) runs this too, so no extra timer is needed; a record stays due until the next Adelaide
// midnight. The zone is the account's profile.timeZone (time-zone.mjs); Adelaide when somehow absent.
async function sendDueReminders(now = new Date()) {
  const today = adelaideToday();
  const dueDay = addDays(today, -1);
  const isDue = sql`record->>'status' = 'Assigned' and record->>'due' = ${dueDay}
    and record->>'due' is distinct from record->'reminder'->>'emailedDue'`;
  const rows = await sql`select id, 'classes' as workspace from classes_records where ${isDue}
    and coalesce(record->>'publication', 'published') = 'published'
    union all select id, 'play' as workspace from play_assessments where ${isDue}
      and record->>'due' is distinct from record->'reminder'->>'due'`;
  let sent = 0;
  let failed = 0;
  let deferred = 0;
  for (const { id, workspace } of rows) {
    try {
      await sql.begin(async tx => {
        const play = workspace === "play";
        const [row] = play
          ? await tx`select r.record, jsonb_build_object('loginEmail', u.email) as profile from play_assessments r
              join "user" u on u.id = r.student where r.id = ${id} for update of r`
          : await tx`select r.record, a.profile from classes_records r
          join classes_accounts a on a.id = r.record->>'student' where r.id = ${id} for update of r`;
        if (!row || row.profile.disabled) return;
        const c = row.record;
        if (!play && c.subject && !(row.profile.subjects || []).includes(c.subject)) return;
        if (c.status !== "Assigned" || c.publication === "draft" || c.due !== dueDay || c.reminder?.emailedDue === c.due) return;
        const text = `${c.title} was due on ${c.due}. Please hand in your ${c.assessmentType || "homework"}.`;
        const reminder = { due: c.due, text, date: c.reminder?.due === c.due ? c.reminder.date : today };
        const email = row.profile.contactEmail || row.profile.invitedEmail || row.profile.loginEmail;
        const quiet = !play && email && !sendWindow(row.profile.timeZone, now).allowed;
        if (!play && email && !quiet) {
          try {
            const base = appOrigin + "/#/lesson/";
            // An unsubscribed student is marked as handled (no retry) but not counted as sent.
            const { subject, message, options } = CLASSES_EMAILS.dueReminder({ email, text, url: base + encodeURIComponent(id) });
            const delivered = await deliverMail(email, subject, message, {
              ...options, deliveryKey: "due-" + hashKey(workspace + ":" + id + ":" + c.due) });
            reminder.emailedDue = c.due;
            if (delivered) sent++;
          } catch { failed++; }
        }
        await tx`update ${tx(play ? "play_assessments" : "classes_records")} set record = jsonb_set(record, '{reminder}', ${tx.json(reminder)}::jsonb) where id = ${id}`;
        if (quiet) deferred++;
      });
    } catch { failed++; }
  }
  return { sent, failed, deferred };
}
// Optional lesson fields added after the first records were stored. Old records lack them.
function lessonExtras(b) {
  const minutes = b.minutes === undefined || b.minutes === null || b.minutes === "" ? null : Number(b.minutes);
  check(minutes === null || (Number.isInteger(minutes) && minutes >= 1 && minutes <= 600), "Use 1–600 minutes.");
  return {
    covered: String(b.covered || "").slice(0, 12000),
    minutes,
    topic: String(b.topic || "").slice(0, 160),
    privateNote: String(b.privateNote || "").slice(0, 4000),
  };
}
function readLessonNotes(value, optional) {
  return optional && (value == null || (typeof value === "string" && !value.trim())) ? "" : field(value);
}
function updateNotes(c, b) {
  c.title = field(b.title, 160);
  const unscheduled = unscheduledPrepared(c);
  check(unscheduled || datePattern.test(b.date), "Choose a class date.");
  check(!c.calendarLinked || c.date === b.date, "Move this class in the calendar to change its date.");
  if (!unscheduled) c.date = b.date;
  c.notes = readLessonNotes(b.notes, c.publication === "draft");
  c.next = String(b.next || "").slice(0, 4000);
  Object.assign(c, lessonExtras(b));
  if ("due" in b) c.due = dueDate(b.due);
  if ("homeworkDraft" in b) {
    check(c.status === "Class notes", "Homework has already been assigned.");
    const draft = homeworkDraft(b.homeworkDraft);
    if (draft) c.homeworkDraft = draft;
    else delete c.homeworkDraft;
  }
}
function assignHomework(c, b) {
  check(c.status === "Class notes", "Homework has already been assigned.");
  const questions = readQuestions(b.questions);
  check(questions.length, "Add at least one question.");
  Object.assign(c, assessmentSettings(b));
  c.questions = questions;
  c.answers = questions.map(() => ({ text: "", files: [] }));
  c.due = dueDate(b.due);
  c.status = "Assigned";
  delete c.homeworkDraft;
}
// Teacher-defined lesson sections (classes-core.mjs normaliseSections). The teacher saves the whole ordered list at
// once; a new section gets its id here. Questions are checked like homework questions. A student's answers stay with a
// question through prompt edits, including formula reformatting.
function readSections(c, input) {
  check(Array.isArray(input) && input.length <= SECTION_LIMIT + 1, "Use up to " + SECTION_LIMIT + " sections.");
  const current = new Map(normaliseSections(c).map((s) => [s.id, s]));
  const ids = new Set();
  const out = input.map((s) => {
    check(s && typeof s === "object", "Check the sections.");
    if (s.kind === "homework" || s.id === HOMEWORK_SECTION) {
      check(!ids.has(HOMEWORK_SECTION), "Homework appears once.");
      ids.add(HOMEWORK_SECTION);
      const title = String(s.title ?? "").trim().slice(0, 80);
      return { id: HOMEWORK_SECTION, kind: "homework", ...(title ? { title } : {}) };
    }
    check(s.kind === "questions", "Unknown section type.");
    const id = typeof s.id === "string" && current.get(s.id)?.kind === "questions" ? s.id : randomUUID();
    check(!ids.has(id), "Each section appears once.");
    ids.add(id);
    const title = field(s.title, 80);
    const questions = readQuestions(s.questions ?? []);
    const old = current.get(id);
    // Left out, the display stays as it was (a new section starts as all on one page); a value that is sent must be a known one.
    const display = s.display === undefined || s.display === null ? old?.display ?? "all" : s.display;
    check(SECTION_DISPLAYS.includes(display), "Choose how this section is shown: all questions on one page, or one question per page.");
    // The editor sends the saved question id, or null for a newly added question.
    const used = new Set();
    const answers = questions.map((q, i) => {
      const key = s.questions[i].id;
      const index = key === undefined ? i : old?.questions.findIndex(prev => prev.id === key);
      const prev = old?.questions[index];
      check(!key || prev, "This question changed. Reload the lesson.");
      check(!prev || !used.has(prev.id), "Each question may appear only once.");
      q.id = prev?.id || randomUUID();
      used.add(q.id);
      const answer = old?.answers[index];
      if (hasAnswer(answer)) {
        check(prev.kind === q.kind && prev.parts?.length === q.parts?.length &&
          (!["choice", "multi"].includes(q.kind) || JSON.stringify(prev.options) === JSON.stringify(q.options)),
          "This question has an answer. Add a new question to change its type, parts or choices.");
      }
      return answer || { text: "", files: [] };
    });
    return { id, kind: "questions", title, questions, answers, solutions: s.solutions === true, display };
  });
  check(out.filter((s) => s.kind === "questions").length <= SECTION_LIMIT, "Use up to " + SECTION_LIMIT + " sections.");
  if (!ids.has(HOMEWORK_SECTION)) out.push({ id: HOMEWORK_SECTION, kind: "homework" });
  return out;
}
function dueDate(value) {
  if (value === undefined || value === null || value === "") return null;
  check(isDate(value), "Choose a due date.");
  return value;
}
// Questions written on a lesson, or added from the question bank, but not yet set, with their due date. Tutor only;
// kept loose because a draft may be unfinished. Validation happens when the homework is set.
function homeworkDraft(d) {
  if (d === undefined || d === null) return null;
  check(typeof d === "object" && Array.isArray(d.questions) && d.questions.length <= 60, "Use up to 60 questions.");
  const str = (value, max = 12000) => String(value ?? "").slice(0, max);
  const questions = d.questions.map((q) => ({
    kind: KINDS.includes(q?.kind) ? q.kind : "short",
    prompt: str(q?.prompt),
    marks: str(q?.marks, 8),
    options: (Array.isArray(q?.options) ? q.options : []).slice(0, 12).map((o) => str(o, 500)),
    correct: (Array.isArray(q?.correct) ? q.correct : []).filter(Number.isInteger).slice(0, 12),
    answer: str(q?.answer),
    solution: str(q?.solution),
    ...(q?.kind === "working" && Array.isArray(q.criteria) ? { criteria: q.criteria.slice(0, 12).map(c => ({ prompt: str(c?.prompt, 500), marks: str(c?.marks, 8) })) } : {}),
    // A bank question keeps its parts and where it came from.
    ...(Array.isArray(q?.parts) ? {
      parts: q.parts.slice(0, 12).map((p) => ({
        label: str(p?.label, 8), prompt: str(p?.prompt), marks: str(p?.marks, 8),
        ...(p?.answer ? { answer: str(p.answer) } : {}), ...(p?.solution ? { solution: str(p.solution) } : {}),
      })),
    } : {}),
    ...(q?.bankId ? { bankId: str(q.bankId, 160), subject: str(q.subject, 40), topic: str(q.topic, 160), ...(q.source ? { source: str(q.source) } : {}) } : {}),
  }));
  const due = dueDate(d.due);
  return questions.length || due ? { questions, due, ...assessmentSettings(d) } : null;
}
// ---------- Lesson slots ----------
// Dates are YYYY-MM-DD and times HH:MM, both Adelaide wall-clock. A slot repeats weekly on the weekday of `from`
// (or happens once), up to and including `until`; `changes` maps an original date to a cancel or a move.
const readDate = (x, msg = "Choose a date.") => (check(isDate(x), msg), x);
const readTime = (x) => (check(typeof x === "string" && timePattern.test(x), "Choose a start time."), x);
function readMinutes(x) {
  const minutes = Number(x);
  check(Number.isInteger(minutes) && minutes >= 15 && minutes <= 600, "Use 15–600 minutes.");
  return minutes;
}
// The calendar between `from` and `to` for `user` (classes-core.mjs expandSchedule). A malformed slot is logged and left
// out; it never takes the rest of the calendar, the home page or the reminder run down.
async function schedule(user, from, to) {
  if (!user.students.length) return [];
  const slots = (await sql`select slot from classes_slots where slot->>'student' in ${sql(user.students)}`).map((row) => row.slot);
  if (!slots.length) return [];
  const records = await sql`select record->>'id' as id, record->>'student' as student, record->>'date' as date,
      record->>'calendarLinked' as linked, record->>'teacher' as teacher, record->>'publication' as publication, record->>'subject' as subject,
      record->>'prepared' as prepared
      from classes_records where record->>'student' in ${sql(user.students)}`;
  return expandSchedule({ user, slots, records, from, to, onError: (error, slot) =>
    console.error("Classes slot skipped", JSON.stringify({ user: user.id, slot: slot?.id ?? null }), error?.message) });
}
async function body(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 512000) fail(413, "Form too large.");
    chunks.push(chunk);
  }
  let data;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    data = null;
  }
  check(data && typeof data === "object" && !Array.isArray(data), "We couldn’t submit this form. Refresh the page and try again.");
  parkBody(data); // the audit log reads the parsed body from the request (audit-routes.mjs)
  return data;
}
// Thumbs up / down on a question (table question_feedback, shared with Play). Keep the codes in step with
// QUESTION_FEEDBACK_REASONS in packages/shared/src/api/practice.ts.
const FEEDBACK_REASONS = ["wrong_answer", "unclear", "bad_solution", "display", "difficulty", "other"];
function studentFolder(id, roster) {
  const learner = roster.find(
    (person) => person.role === "student" && person.id === id,
  );
  return learner?.saceFolder;
}
function objectUrl(ticket) {
  return process.env.CLASSES_STORAGE_URL + "/" + signTicket(ticket);
}
async function library(folder) {
  const [row] = await sql`select files from classes_libraries where folder = ${folder}`;
  return row?.files ?? [];
}
async function markdown(file) {
  const response = await fetch(objectUrl({ op: "read", file: { id: file.id, source: file.source, type: file.type, name: file.name } }));
  if (!response.ok) fail(404, "File unavailable.");
  check(Number(response.headers.get("content-length")) <= 2 * 1024 * 1024, "Choose a Markdown document under 2 MB.");
  return response.text();
}
function sendFile(req, res, path, type) {
  if (!existsSync(path)) fail(404, "File unavailable.");
  const size = statSync(path).size;
  res.setHeader("Content-Type", type);
  res.setHeader("Accept-Ranges", "bytes");
  let start = 0,
    end = size - 1;
  if (req.headers.range) {
    const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
    if (!m || Number(m[1]) >= size || (m[2] && Number(m[2]) < Number(m[1]))) {
      res.writeHead(416, { "Content-Range": "bytes */" + size });
      return res.end();
    }
    start = Number(m[1]);
    end = m[2] ? Math.min(Number(m[2]), end) : end;
    res.statusCode = 206;
    res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
  }
  res.setHeader("Content-Length", end - start + 1);
  if (!size || req.method === "HEAD") return res.end();
  createReadStream(path, { start, end })
    .on("error", () => res.destroy())
    .pipe(res);
}
// Cookies share a host across ports. Keep pilot and acceptance sessions independent.
const cookieName = "classes_session_" + port;
const sessionTtlSeconds = 12 * 3600;
async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  const json = (value) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(value));
  };
  try {
    const host = req.headers.host;
    const online = Boolean(process.env.VERCEL || (publicOrigin && "https://" + host === publicOrigin));
    if (!online && !["localhost:" + port, "127.0.0.1:" + port].includes(host))
      fail(403, "Local access only.");
    if (
      req.method !== "GET" &&
      req.headers.origin &&
      req.headers.origin !== ((online ? "https://" : "http://") + host)
    )
      fail(403, "Invalid origin.");
    const url = new URL(req.url, "http://" + host),
      path = url.pathname;
    if (path === "/api/health" && (req.method === "GET" || req.method === "HEAD")) {
      // Public liveness for monitors (e2e/prod smoke, scripts/monitor.sh): proves the function and the
      // database answer. Returns no data and sends no email; a database failure is a 503 with no detail.
      try {
        await sql`select 1`;
      } catch {
        res.statusCode = 503;
        return json({ ok: false, db: "down" });
      }
      // Email counts only (no addresses): failed / quota-rejected sends in the last 30 minutes and Resend sends today,
      // from email_send_log; null until the table exists. prod-smoke.mjs alerts on them.
      return json({ ok: true, db: "up", email: await emailHealth(sql) });
    }
    if (path === "/api/worksheet/verify" && req.method === "GET") {
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      return res.end(await paperReceipt(sql, url.searchParams.get("copy"), "Classes"));
    }
    if (path === "/api/reminders" && req.method === "GET") {
      if (!cronAuthorized(req.headers)) fail(401, "Unauthorized.");
      const outcome = await sendDueReminders(cadenceClock(url, online));
      if (outcome.failed) res.statusCode = 502;
      return json(outcome);
    }
    if (path === "/api/class-reminders" && req.method === "GET") {
      // Run every few minutes by a scheduler with the cron secret (deploy/class-reminders.timer). The same call also
      // sends any overdue-assessment reminder that quiet hours deferred (sendDueReminders is idempotent), so no
      // separate timer is needed to catch up. It runs after the class reminders and never fails them.
      if (!cronAuthorized(req.headers)) fail(401, "Unauthorized.");
      const now = cadenceClock(url, online);
      const outcome = await sendClassReminders(sql, { schedule, send: sendMail, now, appOrigin });
      const dueReminders = await sendDueReminders(now).catch((error) => {
        console.error("Overdue assessment reminders failed:", error?.message);
        return { sent: 0, failed: 1, deferred: 0 };
      });
      // Unclaimed parent invitations: a gentle reminder 3 days after sending and a last-day one (invite-reminders.mjs).
      const inviteReminders = await sendInviteReminders(sql, { send: deliverMail, now, appOrigin }).catch((error) => {
        console.error("Invitation reminders failed:", error?.message);
        return { sent: 0, failed: 1, deferred: 0 };
      });
      if (outcome.failed || dueReminders.failed || inviteReminders.failed) res.statusCode = 502;
      return json({ ...outcome, dueReminders, inviteReminders });
    }
    if (path === "/api/events/purge" && req.method === "GET") {
      // Run daily by a scheduler with the cron secret: client events are kept 30 days (LIMITS.retentionDays, vercel.json crons) (audit_events are not touched).
      if (!cronAuthorized(req.headers)) fail(401, "Unauthorized.");
      return json({ purged: await purgeClientEvents(sql) });
    }
    const staticTypes = {
      "/": "text/html",
      "/sign-in.html": "text/html",
      "/role-entry.js": "text/javascript",
      "/classes-wordmark.svg": "image/svg+xml",
      "/app.js": "text/javascript",
      "/assessment-editor.js": "text/javascript",
      "/sections.js": "text/javascript",
      "/diagram.js": "text/javascript",
      "/diagram-shapes.js": "text/javascript",
      "/diagram.css": "text/css",
      "/periodic-table.js": "text/javascript",
      "/periodic-table.css": "text/css",
      "/worksheet.js": "text/javascript",
      "/markdown.js": "text/javascript",
      "/dates.js": "text/javascript",
      "/empty-notebook.webp": "image/webp",
      "/brand-s.png": "image/png",
      "/classes-icon.svg": "image/svg+xml",
      "/teacher-icon.svg": "image/svg+xml",
      "/topics.js": "text/javascript",
      "/ui.js": "text/javascript",
      "/dates.js": "text/javascript",
      "/track.js": "text/javascript",
      "/family.js": "text/javascript",
      "/formula-answer.js": "text/javascript",
      "/answer-blocks.js": "text/javascript",
      "/homework.js": "text/javascript",
      "/teacher.js": "text/javascript",
      "/calendar.js": "text/javascript",
      "/emails.js": "text/javascript",
      "/styles.css": "text/css",
      "/katex.css": "text/css",
    };
    if (/^\/brands\/stemina-classes-(student|teacher|parent)-(light|dark)\.svg$/.test(path)) staticTypes[path] = "image/svg+xml";
    const figure = /^\/bank-figures\/[a-z0-9-]+\.(svg|png|jpg)$/.exec(path);
    if (figure) staticTypes[path] = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg" }[figure[1]];
    const mathAsset = /^\/math-input\/(?:fonts\/[\w.-]+|[\w.-]+)\.(mjs|js|wasm|onnx|json|woff2)$/.exec(path);
    if (mathAsset) staticTypes[path] = { js: "text/javascript", mjs: "text/javascript", wasm: "application/wasm",
      onnx: "application/octet-stream", json: "application/json", woff2: "font/woff2" }[mathAsset[1]];
    const font = /^\/fonts\/KaTeX_[A-Za-z0-9_-]+\.(woff2?|ttf)$/.exec(path);
    if (
      !process.env.VERCEL && ["GET", "HEAD"].includes(req.method) &&
      (Object.hasOwn(staticTypes, path) || font)
    ) {
      return sendFile(
        req,
        res,
        join(web, path === "/" ? "index.html" : path.slice(1)),
        font ? "font/" + font[1] : staticTypes[path],
      );
    }
    const origin = process.env.VERCEL && hostedOrigins.includes("https://" + host) ? "https://" + host : appOrigin;
    const callback = origin + "/api/vertile/callback";
    const flowCookie = (online ? "__Host-" : "") + "classes_oauth_" + port;
    const cookieOptions = "; HttpOnly; SameSite=Lax; Path=/" + (online ? "; Secure" : "");
    const roles = ["teacher", "student", "parent"];
    function authorize(role, invitationKey = "", profile = null, after = "") {
      const vertile = vertileAuthUrl(role);
      const nonce = randomBytes(32).toString("hex");
      // Vertile's hosted sign-in reserves `profile-` for its legacy phone-link flow. Email-management re-auth has
      // its own state prefix but keeps the signed-in Classes account id in the server-side flow cookie below.
      const state = profile
        ? [after === "account-emails" ? "account-emails" : "profile", nonce,
          after === "account-emails" ? "" : profile.identity ? hashKey(nonce + profile.identity) : ""].join("-")
        : nonce;
      const verifier = randomBytes(32).toString("base64url");
      const challenge = createHash("sha256").update(verifier).digest("base64url");
      const query = new URLSearchParams({ client_id: "stemina-classes-" + role, redirect_uri: callback,
        response_type: "code", scope: "openid email profile", resource: origin, state, code_challenge: challenge, code_challenge_method: "S256" });
      // Account-email re-auth must use the normal credential flow. `prompt=consent` enters Vertile's legacy phone
      // verification screen and cannot complete the hosted email settings handoff.
      if (profile && after !== "account-emails") query.set("prompt", "consent");
      const flow = [role, state, verifier, invitationKey, Buffer.from(profile?.accountId || "").toString("base64url"), after];
      return { url: vertile + "/api/auth/oauth2/authorize?" + query,
        cookie: flowCookie + "=" + flow.join(".") + cookieOptions + "; Max-Age=3600" };
    }
    if (path === "/api/vertile/start" && req.method === "POST") {
      const { role, invitationKey } = await body(req);
      check(roles.includes(role), "Choose a Classes role.");
      check(!invitationKey || /^[a-f0-9]{64}$/.test(invitationKey), "Invalid invitation.");
      const flow = authorize(role, invitationKey);
      res.setHeader("Set-Cookie", flow.cookie);
      return json({ url: flow.url });
    }
    const isCallback = path === "/api/vertile/callback" && req.method === "GET";
    if (isCallback || (["/api/login", "/api/join"].includes(path) && req.method === "POST")) {
      let u, digest, signedInAs, claimedInvite = false;
      const cookies = [];
      if (isCallback) {
        const flow = (req.headers.cookie || "").split(/; */).find(c => c.startsWith(flowCookie + "="));
        const [role, state, verifier, invite, profileAccount, after] = (flow?.slice(flowCookie.length + 1) || "").split(".");
        signedInAs = roles.includes(role) ? role : undefined;
        claimedInvite = /^[0-9a-f]{64}$/.test(invite || "");
        annotate({ role: signedInAs, invited: claimedInvite });
        const vertile = roles.includes(role) ? vertileAuthUrl(role) : "";
        cookies.push(flowCookie + "=" + cookieOptions + "; Max-Age=0");
        res.setHeader("Set-Cookie", cookies);
        try {
          if (!roles.includes(role) || !state || state !== url.searchParams.get("state") || !url.searchParams.get("code"))
            fail(401, "Sign-in expired or was cancelled. If you were invited, open the link in your invitation email again.");
          const tokens = await fetch(vertile + "/api/auth/oauth2/token", { method: "POST", redirect: "error",
            body: new URLSearchParams({ grant_type: "authorization_code", client_id: "stemina-classes-" + role,
              code: url.searchParams.get("code"), redirect_uri: callback, code_verifier: verifier, resource: origin }) });
          if (!tokens.ok) fail(401, "Sign-in expired. Choose your role to try again.");
          const { access_token } = await tokens.json();
          const handoff = await fetch(vertile + "/api/v1/account/handoff", {
            method: "POST", headers: { authorization: "Bearer " + access_token },
            body: "{}",
          }).then(async response => response.ok ? response.json() : null).catch(() => null);
          const handoffUrl = validAccountHandoffUrl(role, vertile, handoff?.url);
          const response = await fetch(vertile + "/api/auth/oauth2/userinfo", { redirect: "error", headers: { authorization: "Bearer " + access_token } });
          if (!response.ok) fail(401, "We could not verify your account. Please try again.");
          const identity = await response.json();
          if (identity.product_id !== "stemina-classes-" + role)
            fail(403, "This sign-in belongs to a different Classes role. Choose your role and try again.");
          const emails = identityEmails(identity);
          if (!identity.sub) fail(401, "We could not verify your account. Please try again.");
          if (after === "account-emails") {
            const accountId = profileAccount ? Buffer.from(profileAccount, "base64url").toString() : "";
            const [bound] = accountId ? await sql`select profile->>'identityId' as "identityId" from classes_accounts where id = ${accountId}` : [];
            if (!bound?.identityId || bound.identityId !== identity.sub)
              fail(403, "Sign in with the same account you already use for Classes.");
          }
          if (after === "account-emails" && !handoffUrl)
            fail(502, "The sign-in service did not return a valid account settings link. Please try again.");
          u = role === "teacher" ? await teacherAccount(identity, invite) : await familyAccount(identity, invite, role);
          if (state.startsWith("profile-") || state.startsWith("account-emails-")) {
            if (profileAccount && u.id !== Buffer.from(profileAccount, "base64url").toString())
              fail(403, "Sign in with the account you use for Classes.");
          }
          u.accountEmailsUrl = after === "account-emails" ? handoffUrl : undefined;
        } catch (error) {
          annotate({ loginFailed: true, failure: error.status || 500 });
          const notice = error.status ? error.message : "Classes could not finish sign-in.";
          if (error.status !== 410 && roles.includes(role) && /^[0-9a-f]{64}$/.test(invite || ""))
            return res.writeHead(303, { Location: "/sign-in.html#" + new URLSearchParams({ notice, role, invite }) }).end();
          return res.writeHead(303, { Location: "/sign-in.html#notice=" + encodeURIComponent(notice) }).end();
        }
      } else {
        const { key } = await body(req);
        if (typeof key !== "string" || key.length < 16 || key.length > 256) fail(401, "Invalid sign-in link.");
        digest = hashKey(key);
        if (path === "/api/join") {
          const [account] = await sql`select profile from classes_accounts where ${inviteLink(digest)}
            and (profile->>'invitationExpires')::bigint > ${Date.now()} and coalesce(profile->>'disabled','false') <> 'true'`;
          if (!account) fail(401, unavailableInvitation);
          return json({role: account.profile.role, email: account.profile.invitedEmail});
        }
        if (online) fail(403, "Choose your role to sign in.");
        [u] = await sql`select id, profile->>'role' as role from classes_accounts where key_hash = ${digest}`;
      }
      if (!u) fail(401, "This private sign-in link is not valid.");
      const token = randomBytes(32).toString("hex");
      await sql`delete from classes_sessions where expires <= ${Date.now()}`;
      await sql.begin(async tx => {
        // Serialize private-link session creation with revocation during a claim.
        const [active] = await tx`select id from classes_accounts where id = ${u.id}
          and (${path !== "/api/login"} or key_hash = ${digest || ""}) for share`;
        if (!active) fail(401, "This private sign-in link is not valid.");
        await tx`insert into classes_sessions values (${hashKey(token)}, ${u.id}, ${Date.now() + sessionTtlSeconds * 1000})`;
      });
      // Login history lives in audit_events (classes_sessions rows are deleted on logout and expiry).
      setActor({ id: u.id, role: u.role ?? signedInAs }, hashKey(token).slice(0, 16));
      if (claimedInvite) audit.record({ action: "invitation.claim", targetType: "account", targetId: u.id, subjectId: u.id, meta: { role: signedInAs } });
      cookies.push(
        cookieName +
          "=" +
          token + (online ? "; Secure" : "") +
          "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
          sessionTtlSeconds,
      );
      res.setHeader("Set-Cookie", cookies);
      if (isCallback) return res.writeHead(303, { Location: u.accountEmailsUrl || "/" }).end();
      return json({ ok: true });
    }
    const cookie = (req.headers.cookie || "")
      .split(/; */)
      .find((x) => x.startsWith(cookieName + "="));
    const token = cookie?.slice(cookieName.length + 1);
    const session = token && (await sql`select user_id from classes_sessions where hash = ${hashKey(token)} and expires > ${Date.now()}`)[0];
    if (path === "/api/events" && req.method === "POST") {
      // The browser's usage events. Open to the sign-in page too; who it was comes from the session, never the body.
      const profile = session && (await sql`select profile->>'role' as role,
        coalesce(profile->>'loginEmail', profile->>'invitedEmail') as email
        from classes_accounts where id = ${session.user_id}`)[0];
      if (isTestAddress(profile?.email)) annotate({ e2e: true });
      const who = session ? { id: session.user_id, sessionRef: hashKey(token).slice(0, 16), role: profile?.role ?? null } : null;
      return ingestEvents({ sql, req, res, who });
    }
    if (!session && path === "/api/profile" && req.method === "GET") {
      const role = url.searchParams.get("role");
      const flow = authorize(roles.includes(role) ? role : "student", "", {});
      return res.writeHead(303, { Location: flow.url, "Set-Cookie": flow.cookie }).end();
    }
    if (!session) fail(401, "Use your private sign-in link.");
    // Every reader gets `students` (and `subjects`) as arrays, whatever an old or hand-edited profile holds.
    const roster = (await sql`select profile from classes_accounts order by id`).map(row => normaliseAccount(row.profile)).filter(Boolean);
    const user =
      session && roster.find((person) => person.id === session.user_id);
    if (!user || user.disabled) fail(401, "Use your private sign-in link.");
    if (isTestAddress(user.loginEmail || user.invitedEmail)) annotate({ e2e: true });
    setActor({ id: user.id, role: user.role }, hashKey(token).slice(0, 16)); // for the audit log
    // Every account has a time zone: a first visit takes the visitor's IP location, else Adelaide stays (time-zone.mjs).
    const zone = timeZonePatch(user, req.headers);
    if (zone) {
      await sql`update classes_accounts set profile = profile || ${sql.json(zone)} where id = ${user.id}`;
      Object.assign(user, zone);
    }
    const accountEmailsUrl = role => `${origin}/api/profile?role=${encodeURIComponent(role)}&next=account-emails`;
    user.subjectsOf = Object.fromEntries(roster.filter((p) => p.role === "student").map((p) => [p.id, p.subjects || []]));
    if (path === "/api/profile" && req.method === "GET") {
      if (url.searchParams.get("next") === "account-emails" && !user.identityId)
        fail(403, "Sign in once with your linked Stemina account before managing sign-in emails.");
      const email = user.role === "teacher" && (user.loginEmail || (user.joined && user.invitedEmail));
      const identity = user.identityId ? "sub:" + user.identityId : email ? "email:" + email.toLowerCase() : undefined;
      const flow = authorize(roles.includes(user.role) ? user.role : "student", "", { accountId: user.id, identity }, url.searchParams.get("next") === "account-emails" ? "account-emails" : "");
      return res.writeHead(303, { Location: flow.url, "Set-Cookie": flow.cookie }).end();
    }
    if (path === "/api/logout" && req.method === "POST") {
      await sql`delete from classes_sessions where hash = ${hashKey(token)}`;
      res.setHeader(
        "Set-Cookie",
        cookieName + "=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
      );
      return json({ ok: true });
    }
    if (user.role === "pending") {
      if (path === "/api/home" && req.method === "GET")
        return json({ user: { id: user.id, name: user.name, role: "pending" }, accountEmailsUrl: accountEmailsUrl("student"), catalogue: [], students: [], classes: [], schedule: [] });
      fail(403, "Accept your tutor’s invitation to access Classes.");
    }
    if (req.method === "POST" && path === "/api/family/request") {
      await requestFamilyLink(sql, user, await body(req), deliverMail, appOrigin);
      return json({ ok: true });
    }
    if (req.method === "POST" && ["/api/family/verify", "/api/family/approve"].includes(path)) {
      await confirmFamilyLink(sql, user, await body(req), path.endsWith("/verify") ? "details" : "email");
      return json({ ok: true });
    }
    if (path === "/api/product-tour" && req.method === "POST") {
      if (!["student", "parent"].includes(user.role)) fail(403, "Family account required.");
      const { outcome } = await body(req);
      check(["completed", "skipped"].includes(outcome), "Choose a tour outcome.");
      await sql`update classes_accounts set profile = profile || ${sql.json({ productTour: outcome })} where id = ${user.id}`;
      return json({ ok: true });
    }
    if (path === "/api/time-zone" && req.method === "POST") {
      // The caller's own time zone: class reminder emails show class times in it, and quiet hours follow it. A chosen
      // zone is final: the IP location never replaces it.
      const { timeZone } = await body(req);
      check(validTimezone(timeZone), "Choose a time zone.");
      await sql`update classes_accounts set profile = profile || ${sql.json({ timeZone, timeZoneSource: "user" })} where id = ${user.id}`;
      return json({ ok: true });
    }
    if (path === "/api/play-link" && req.method === "POST") {
      // A one-time code that links this student to the Stemina Play account they sign in with (Play's POST
      // /api/classes/link). Only its SHA-256 and a 10-minute expiry are stored; the code travels in the URL fragment,
      // which browsers never send to a server.
      if (user.role !== "student") fail(403, "Student account required.");
      const code = randomBytes(32).toString("base64url");
      await sql`update classes_accounts set profile = profile || ${sql.json({ playLink: { hash: hashKey(code), expires: Date.now() + 10 * 60 * 1000 } })}
        where id = ${user.id}`;
      return json({ url: `${playBase}/link/classes#code=${code}` });
    }
    const admin = user.role === "teacher" && user.manageTeachers === true;
    const isAdmin = user.role === "teacher" && user.isAdmin === true;
    const claimState = student => student.identityId || student.playUserId ? "Claimed"
      : student.invitationExpires > Date.now() ? "Invited" : "Unclaimed";
    // An unclaimed account with an unexpired invitation has one live link; it is revoked before another is sent.
    const pendingInvitation = account => claimState(account) === "Invited"
      ? { email: account.invitedEmail || "", expires: account.invitationExpires } : null;
    if (path === "/api/students/directory" && req.method === "GET") {
      if (user.role !== "teacher") fail(403, "Teacher access required.");
      const query = (url.searchParams.get("q") || "").trim().toLowerCase();
      const matches = roster.filter(s => s.role === "student" && !s.disabled && (
        [s.name, [s.firstName, s.lastName].filter(Boolean).join(" ")].some(name => name?.toLowerCase().includes(query)) ||
        [s.contactEmail, s.invitedEmail].some(email => email?.toLowerCase() === query)
      )).map(s => ({ id: s.id, name: s.name, year: s.year || null, subjects: s.subjects || [],
        claimState: claimState(s), assigned: user.students.includes(s.id) }));
      return json({ students: matches });
    }
    if (req.method === "POST" && path === "/api/students/identity") {
      const b = await body(req);
      if (!admin || !user.students.includes(b.student)) fail(403, "Family management access required.");
      const details = { firstName: field(b.firstName, 100), lastName: field(b.lastName, 100), dob: readDate(b.dob) };
      check(details.dob <= adelaideToday(), "Choose a birth date in the past.");
      await sql`update classes_accounts set profile = profile || ${sql.json(details)} where id = ${b.student} and profile->>'role' = 'student'`;
      return json({ ok: true });
    }
    if (path === "/api/worksheet/watermark" && req.method === "POST")
      return json(await watermarkRequest(sql, "Classes", user.id, await body(req)));
    if (path === "/api/home" && req.method === "GET") {
      // A student's own homework list, a parent's view of their students and a tutor's view of theirs. Each section is
      // isolated: a section that fails is sent empty and named in `warnings`, and one bad row is left out of its list,
      // so a single malformed lesson, slot or account can never take the whole page down (the 503 incident of Dec 2026).
      await publishCadences(user.students, url, online);
      annotate({ students: user.students.length }); // for the audit log
      const warnings = [];
      const context = { user: user.id, role: user.role };
      const teacherNames = new Map(roster.filter(p => p.role === "teacher").map(p => [p.id, p.name]));
      const today = adelaideToday();
      const now = new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Adelaide", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
      const missing = user.role === "teacher"
        ? await section("missingWriteUps", warnings, [], async () => missingWriteUps(await schedule(user, null, today), today, now), context)
        : null;
      const votes = user.role === "student" ? await section("feedback", warnings, new Map(), async () =>
        new Map((await sql`select question_id, vote from question_feedback
          where app = 'classes' and user_id = ${user.id}`).map((row) => [row.question_id, row.vote])), context) : null;
      // Lazily evaluate lesson usage for balance calculation (never throws; see refreshLessonUsage).
      await refreshLessonUsage(user.students);
      const lessonUsageByStudent = await section("lessonUsage", warnings, {}, () => getLessonUsageHours(sql, user.students), context);
      const teachers = admin ? await section("teachers", warnings, [], () =>
        collect("teachers", warnings, roster.filter(p => p.role === "teacher" && p.invitedBy === user.id && !p.disabled),
          ({ id, name, invitedEmail, students, joined }) => ({ id, name, email: invitedEmail, students, joined }), context), context) : null;
      const familyRequests = user.role === "student"
        ? await section("familyRequests", warnings, [], () => pendingFamilyRequests(roster, user), context) : null;
      const students = await section("students", warnings, [], () => collect("students", warnings,
        roster.filter((x) => x.role === "student" && user.students.includes(x.id)),
        ({ id, name, year = null, subjects = [], topicOrder = {}, tuitionBalance, firstName, lastName, dob, contactEmail, invitedEmail, identityId, playUserId, invitationExpires }) => ({
          id, name: user.role === "parent" && /\S+@\S+/.test(name) ? "Student" : name, year, subjects, topicOrder,
          ...tuitionView({ role: user.role, admin }, tuitionBalance, lessonUsageByStudent[id]),
          ...(user.role === "teacher" ? { claimState: claimState({identityId, playUserId, invitationExpires}) } : {}),
          ...(admin ? { firstName, lastName, dob, contactEmail: contactEmail || invitedEmail || "",
            invitation: pendingInvitation({identityId, playUserId, invitationExpires, invitedEmail}),
            parents: roster.filter(p => p.role === "parent" && !p.disabled && p.students.includes(id))
              .map(p => ({ id: p.id, name: p.name, email: p.contactEmail || p.invitedEmail || "", phone: p.phone || "", state: claimState(p),
                invitation: pendingInvitation(p) })) } : {}) }), context), context);
      const classes = await section("classes", warnings, [], async () => collect("classes", warnings,
        (await sql`select record from classes_records where record->>'student' in ${sql(user.students.length ? user.students : [""])} order by id`)
          .map((row) => row.record),
        (c) => visible(user, c) && !unscheduledPrepared(c)
          ? { ...view(c, user, teacherNames.get(c.teacher), today), ...(votes ? { feedback: feedbackOf(c, votes) } : {}) }
          : undefined, context)
        .sort((a, b) => b.date.localeCompare(a.date)), context);
      // Lessons prepared ahead and not yet on a timetable. Only their teacher sees them.
      const prepared = user.role === "teacher" ? await section("prepared", warnings, [], async () => collect("prepared", warnings,
        (await sql`select record from classes_records
          where record->>'prepared' = 'true' and record->>'teacher' = ${user.id} and record->>'calendarLinked' is null order by record->>'title', id`)
          .map((row) => row.record),
        (c) => visible(user, c) ? view(c, user, teacherNames.get(c.teacher), today) : undefined, context), context) : null;
      // This week and the next six, for "next lesson" and the parent's "attended".
      const upcoming = await section("schedule", warnings, [], () => schedule(user, weekStart(today), addDays(today, 42)), context);
      return json({
        user: { id: user.id, role: user.role, name: user.name, managesFamily: admin, isAdmin, productTour: user.productTour || null, timeZone: user.timeZone || null },
        accountEmailsUrl: accountEmailsUrl(user.role),
        ...(teachers ? { teachers } : {}),
        ...(familyRequests ? { familyRequests } : {}),
        ...(user.role === "parent" && user.familyRequest?.expires > Date.now() ? { lookupMethod: user.familyRequest.method } : {}),
        ...(missing ? { missingWriteUps: missing } : {}),
        catalogue: SUBJECTS,
        students,
        classes,
        ...(prepared ? { prepared } : {}),
        schedule: upcoming,
        ...(warnings.length ? { warnings: [...new Set(warnings)] } : {}),
      });
    }
    if (path === "/api/calendar" && req.method === "GET") {
      const from = readDate(url.searchParams.get("from"), "Choose a date range.");
      const to = readDate(url.searchParams.get("to"), "Choose a date range.");
      check(from <= to && dayDiff(from, to) <= 92, "Choose a date range.");
      await refreshLessonUsage(user.students);
      const warnings = [];
      const occurrences = await section("schedule", warnings, [], () => schedule(user, from, to), { user: user.id, role: user.role, from, to });
      return json({ occurrences, ...(warnings.length ? { warnings } : {}) });
    }
    // A student's year and enrolled subjects; only their tutor sets them.
    const enrolled = (id) => roster.find((p) => p.id === id)?.subjects || [];
    if (path === "/api/topic-order" && req.method === "POST") {
      const { student, subject, name, move } = await body(req);
      if (user.role !== "teacher" || !user.students.includes(student)) fail(403, "Choose a student you teach.");
      const topic = field(name, 160);
      check(isSubject(subject) && [undefined, -1, 1].includes(move), "Check the subject and move.");
      await sql.begin(async tx => {
        const [row] = await tx`select profile from classes_accounts where id = ${student} for update`;
        check(row?.profile.role === "student" && row.profile.subjects?.includes(subject), "Choose an enrolled subject.");
        const orders = row.profile.topicOrder || {};
        const list = orders[subject] || [];
        if (move === undefined) {
          check(!list.some(t => t.toLowerCase() === topic.toLowerCase()), "This topic already exists.");
          list.push(topic);
        } else {
          const i = list.indexOf(topic);
          check(i >= 0 && i + move >= 0 && i + move < list.length, "This topic cannot move further.");
          [list[i], list[i + move]] = [list[i + move], list[i]];
        }
        await tx`update classes_accounts set profile = jsonb_set(profile, '{topicOrder}',
          ${tx.json({ ...orders, [subject]: list })}) where id = ${student}`;
      });
      return json({ ok: true });
    }
    if (path.startsWith("/api/teachers") && req.method === "POST") {
      if (user.role !== "teacher" || user.manageTeachers !== true) fail(403, "Teacher management access required.");
      const b = await body(req);
      if (path === "/api/teachers/invitations") {
        const { email, key, patch } = invitation(b.email, "teacher");
        const id = "teacher-invite-" + hashKey(JSON.stringify([user.id, email]));
        const profile = { id, name: "Invited teacher", role: "teacher", students: [], invitedBy: user.id, ...patch };
        await sql.begin(async tx => {
          await tx`insert into classes_accounts values (${id}, ${tx.json(profile)}, ${hashKey(randomBytes(32))})
            on conflict (id) do update set profile = classes_accounts.profile || ${tx.json({ ...patch, disabled: false })}`;
          const mail = CLASSES_EMAILS.teacherInvitation({ email, url: appOrigin + "/#invite=" + key });
          await deliverMail(email, mail.subject, mail.message, mail.options);
        });
        return json({ ok: true });
      }
      const edit = /^\/api\/teachers\/([^/]+)\/(students|disable)$/.exec(path);
      const teacher = edit && roster.find(p => p.id === edit[1] && p.role === "teacher" && p.invitedBy === user.id && !p.disabled);
      if (!teacher) fail(404, "Teacher not found.");
      if (edit[2] === "disable") {
        await sql.begin(async tx => {
          await tx`update classes_accounts set profile = (profile - 'invitationHash') || ${tx.json({ disabled: true, students: [] })} where id = ${teacher.id}`;
          await tx`delete from classes_sessions where user_id = ${teacher.id}`;
        });
      } else {
        check(Array.isArray(b.students) && b.students.every(id => user.students.includes(id)), "Choose students from your roster.");
        await sql`update classes_accounts set profile = profile || ${sql.json({ students: [...new Set(b.students)] })}
          where id = ${teacher.id} and coalesce(profile->>'disabled', 'false') <> 'true'`;
      }
      return json({ ok: true });
    }
    if (path === "/api/students" && req.method === "POST") {
      if (!admin) fail(403, "Family management access required.");
      const b = await body(req);
      const id = randomUUID();
      // lessonUsageCutover: lessons that end from now on count towards tuition automatically (lesson-usage.mjs). Without
      // it the cutover is "now" on every read, so a student added after the Nov 2026 backfill never had a lesson counted.
      const profile = { id, role: "student", students: [id], name: field(b.name, 100), lessonUsageCutover: new Date().toISOString(),
        ...(b.email ? { contactEmail: contactEmail(b.email) } : {}) };
      await sql.begin(async tx => {
        await tx`insert into classes_accounts values (${id}, ${tx.json(profile)}, ${hashKey(randomBytes(32))})`;
        // coalesce: jsonb_set with a null value returns null, which would wipe the whole profile of an account with no list.
        await tx`update classes_accounts set profile = jsonb_set(profile, '{students}',
          (case when jsonb_typeof(profile->'students') = 'array' then profile->'students' else '[]'::jsonb end) || ${tx.json([id])}::jsonb) where id = ${user.id}`;
      });
      annotate({ created: id });
      return json({ id });
    }
    const contact = /^\/api\/students\/([^/]+)\/contact$/.exec(path);
    if (contact && req.method === "POST") {
      if (!admin || !user.students.includes(contact[1])) fail(403, "Family management access required.");
      const b = await body(req);
      // Empty or null clears the address; anything else must be one email address.
      const email = b.email === "" || b.email == null ? "" : contactEmail(b.email);
      const [saved] = await sql`update classes_accounts set profile =
        (case when profile->>'invitedEmail' = ${email} then profile
          else profile - 'invitedEmail' - 'invitationHash' - 'invitationExpires' - 'invitationReminders' end) || ${sql.json({ contactEmail: email })}
        where id = ${contact[1]} and profile->>'role' = 'student' and not (profile ?| array['identityId','playUserId']) returning id`;
      if (!saved) fail(409, "This student's identity is already claimed.");
      return json({ ok: true });
    }
    // A parent email or phone identifies one Classes Parent profile. Other Classes products may use the same address.
    const uniqueParent = (learner, email, phone, self) => {
      const digits = (value) => value.trim().replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
      const byEmail = (p) => email && [p.contactEmail, p.invitedEmail, p.loginEmail].some(e => e?.toLowerCase() === email);
      // Product identities are independent. Parent de-duplication is only a Classes Parent concern, so a parent may
      // use the same email as a Student or Teacher identity while still being unique among parent profiles.
      const match = roster.find(p => p.id !== self && !p.disabled && p.role === "parent" && (byEmail(p) ||
        (phone && typeof p.phone === "string" && digits(p.phone) === digits(phone))));
      if (!match) return;
      if (match.students?.includes(learner.id)) fail(409, `${match.name} is already a parent of ${learner.name}.`);
      throw Object.assign(new Error(`A parent with this ${byEmail(match) ? "email" : "phone number"} already exists: ${match.name}. Link them to ${learner.name} instead.`),
        { status: 409, existing: { id: match.id, name: match.name } });
    };
    const parents = /^\/api\/students\/([^/]+)\/parents$/.exec(path);
    if (parents && req.method === "POST") {
      if (!admin || !user.students.includes(parents[1])) fail(403, "Family management access required.");
      const learner = roster.find(p => p.role === "student" && p.id === parents[1]);
      if (!learner) fail(404, "Student not found.");
      const b = await body(req);
      if (b.link !== undefined) {
        const parent = roster.find(p => p.role === "parent" && p.id === b.link && !p.disabled);
        if (!parent) fail(404, "Parent not found.");
        const students = [...new Set([...(parent.students || []), learner.id])];
        await sql`update classes_accounts set profile = profile || ${sql.json({ students })} where id = ${parent.id}`;
        return json({ id: parent.id });
      }
      const id = randomUUID();
      const profile = { id, role: "parent", name: field(b.name, 100), students: [learner.id],
        ...(b.email ? { contactEmail: contactEmail(b.email) } : {}), ...(b.phone ? { phone: field(b.phone, 40) } : {}) };
      uniqueParent(learner, profile.contactEmail, profile.phone);
      await sql`insert into classes_accounts values (${id}, ${sql.json(profile)}, ${hashKey(randomBytes(32))})`;
      return json({ id });
    }
    const invite = /^\/api\/students\/([^/]+)\/invitations(\/revoke)?$/.exec(path);
    if (invite && req.method === "POST") {
      if (!admin) fail(403, "Family management access required.");
      const learner = roster.find(p => p.role === "student" && p.id === invite[1] && user.students.includes(p.id));
      if (!learner) fail(404, "Student not found.");
      const { role, email: rawEmail, parent } = await body(req);
      check(["student", "parent"].includes(role), "Choose a student or parent invitation.");
      const target = role === "student" ? learner
        : roster.find(p => p.role === "parent" && p.id === parent && !p.disabled && p.students?.includes(learner.id));
      if (!target) fail(404, "Parent not found.");
      if (invite[2]) {
        // Revoking drops the link's hash, so the emailed link stops working at once.
        const [revoked] = await sql`update classes_accounts set profile = profile - 'invitedEmail' - 'invitationHash' - 'invitationExpires' - 'invitationReminders'
          where id = ${target.id} and not (profile ?| array['identityId','playUserId'])
          and coalesce((profile->>'invitationExpires')::bigint, 0) > ${Date.now()} returning id`;
        if (!revoked) fail(409, "There is no pending invitation to revoke.");
        return json({ ok: true });
      }
      const { email, key, patch } = invitation(rawEmail, "family");
      if (role === "parent") uniqueParent(learner, email, undefined, target.id);
      await sql.begin(async tx => {
        // A pending invitation blocks a second one so two live links never compete; an expired one can be replaced.
        const [updated] = await tx`update classes_accounts set profile = profile || ${tx.json({ ...patch, contactEmail: email })}
          where id = ${target.id} and not (profile ?| array['identityId','playUserId'])
          and coalesce((profile->>'invitationExpires')::bigint, 0) <= ${Date.now()} returning id`;
        if (!updated) {
          const [current] = await tx`select profile from classes_accounts where id = ${target.id}`;
          const pending = pendingInvitation(current.profile);
          if (!pending) fail(409, "This account is already claimed.");
          const until = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Adelaide", day: "numeric", month: "short", year: "numeric" }).format(pending.expires);
          fail(409, `An invitation to ${pending.email || "this account"} is already pending until ${until}. Revoke it before sending another.`);
        }
        await sendFamilyInvitation(email, role, learner.name, key);
      });
      return json({ ok: true });
    }
    const tuition = /^\/api\/students\/([^/]+)\/tuition-balance$/.exec(path);
    if (tuition) {
      if (!admin || !user.students.includes(tuition[1])) fail(403, "Family management access required.");
      if (req.method !== "POST") fail(405, "Method not allowed.");
      const payload = await body(req);
      const { purchasedHours, completedHours, paidCents } = payload;
      const validHours = n => Number.isFinite(n) && n >= 0 && Number.isSafeInteger(Math.round(n * 100)) && Number(n.toFixed(2)) === n;
      check(validHours(purchasedHours) && validHours(completedHours), "Enter non-negative hours with up to two decimal places.");
      check(paidCents === null || (Number.isSafeInteger(paidCents) && paidCents >= 0), "Enter a valid total payment.");
      // hourlyRateCents: omitted keeps the stored rate, null (blank) returns to the default, otherwise whole cents per hour.
      const rate = "hourlyRateCents" in payload ? payload.hourlyRateCents : undefined;
      check(rate === undefined || rate === null || validHourlyRateCents(rate), "Enter an hourly rate above $0 with up to two decimal places.");
      // After migration, completedHours from the form is the manual adjustment
      const saved = await sql.begin(async tx => {
        const [row] = await tx`select profile->'tuitionBalance' as balance from classes_accounts
          where id = ${tuition[1]} and profile->>'role' = 'student' for update`;
        if (!row) return null;
        const next = nextTuitionBalance(row.balance, { purchasedHours, manualAdjustmentHours: completedHours, paidCents }, rate);
        return (await tx`update classes_accounts set profile = profile || ${tx.json({ tuitionBalance: next })}
          where id = ${tuition[1]} returning id`)[0];
      });
      if (!saved) fail(404, "Student not found.");
      return json({ ok: true });
    }
    const enrolment = /^\/api\/students\/([^/]+)\/enrolment$/.exec(path);
    if (enrolment) {
      if (req.method !== "POST") fail(405, "Method not allowed.");
      if (!admin) fail(403, "Family management access required.");
      const learner = roster.find((p) => p.role === "student" && p.id === enrolment[1] && user.students.includes(p.id));
      if (!learner) fail(404, "Student not found.");
      const b = await body(req);
      const year = Number(b.year);
      check(Number.isInteger(year) && year >= 1 && year <= 12, "Choose a year from 1 to 12.");
      check(
        Array.isArray(b.subjects) && b.subjects.length >= 1 && new Set(b.subjects).size === b.subjects.length &&
          b.subjects.every(isSubject),
        "Choose at least one subject.",
      );
      const subjects = SUBJECTS.map((s) => s.key).filter((key) => b.subjects.includes(key));
      await sql`update classes_accounts set profile = profile || ${sql.json({ year, subjects })} where id = ${learner.id}`;
      return json({ ok: true });
    }
    // Lesson usage management (for admins to view/edit automatic hour tracking)
    const lessonUsageList = /^\/api\/students\/([^/]+)\/lesson-usage$/.exec(path);
    if (lessonUsageList) {
      if (req.method !== "GET") fail(405, "Method not allowed.");
      if (!isAdmin || !user.students.includes(lessonUsageList[1])) fail(403, "Admin access required.");
      await refreshLessonUsage([lessonUsageList[1]]);
      const records = await sql`
        select id, slot_id as "slotId", lesson_date as "lessonDate", lesson_end_time as "lessonEndTime",
          duration_minutes as "durationMinutes", status, created_at as "createdAt", updated_at as "updatedAt"
        from classes_lesson_usage
        where student_id = ${lessonUsageList[1]}
        order by lesson_date desc, lesson_end_time desc
      `;
      return json({ records });
    }
    const lessonUsageEdit = /^\/api\/lesson-usage\/([^/]+)$/.exec(path);
    if (lessonUsageEdit) {
      // Lesson usage is what a family's tuition hours are charged from: only their teachers ever change it (a student
      // or parent could once confirm or shorten their own pending lessons).
      if (user.role !== "teacher") fail(403, "Teacher access required.");
      const usageId = lessonUsageEdit[1];
      const [record] = await sql`select student_id, status from classes_lesson_usage where id = ${usageId}`;
      if (!record) fail(404, "Lesson usage record not found.");
      if (!user.students.includes(record.student_id)) fail(403, "Access denied.");
      
      if (req.method === "POST") {
        const { durationMinutes, status } = await body(req);
        // Only admins can edit completed records; any of the student's teachers can edit pending ones
        if (record.status === "completed" && !isAdmin) fail(403, "Only admins can edit completed lesson records.");
        const validMinutes = m => Number.isInteger(m) && m >= 15 && m <= 600;
        check(validMinutes(durationMinutes), "Use 15–600 minutes.");
        check(["pending", "completed"].includes(status), "Status must be pending or completed.");
        await sql`update classes_lesson_usage set duration_minutes = ${durationMinutes}, status = ${status},
          updated_at = now() where id = ${usageId}`;
        return json({ ok: true });
      }
      
      if (req.method === "DELETE") {
        if (!isAdmin) fail(403, "Only admins can delete lesson usage records.");
        await sql`delete from classes_lesson_usage where id = ${usageId}`;
        return json({ ok: true });
      }
      
      fail(405, "Method not allowed.");
    }
    if (path.startsWith("/api/slots")) {
      if (req.method !== "POST") fail(405, "Method not allowed.");
      if (user.role !== "teacher") fail(403, "Teacher access required.");
      const b = await body(req);
      if (path === "/api/slots") {
        check(user.students.includes(b.student), "Choose your student.");
        const courses = enrolled(b.student);
        const subject = b.subject === "" ? null : b.subject;
        check(courses.length && (subject === null || (isSubject(subject) && courses.includes(subject))),
          "Choose a subject this student is enrolled in.");
        const from = readDate(b.date);
        const weekly = Boolean(b.weekly);
        const untimed = !weekly && from < adelaideToday() && (b.time === "" || b.time === null);
        const s = {
          id: randomUUID(), teacher: user.id, student: b.student, subject,
          weekly, from, until: null,
          time: untimed ? null : readTime(b.time), minutes: readMinutes(b.minutes), changes: {},
        };
        await sql`insert into classes_slots values (${s.id}, ${sql.json(s)})`;
        return json({ id: s.id });
      }
      const [, slotId, op] = /^\/api\/slots\/([^/]+)\/(occurrence|change|end)$/.exec(path) || [];
      const [row] = slotId ? await sql`select slot, xmin::text as version from classes_slots where id = ${slotId}` : [];
      // Normalised, so the writes below store the consistent shape (changes object, time HH:MM or null).
      const s = normaliseSlot(row?.slot);
      if (!s || s.teacher !== user.id || !user.students.includes(s.student)) fail(404, "Lesson not found.");
      const update = async (tx, slot) => {
        const result = await tx`update classes_slots set slot = ${sql.json(slot)} where id = ${slotId} and xmin::text = ${row.version}`;
        if (!result.count) fail(409, "Calendar changed. Reload and try again.");
      };
      if (op === "occurrence") {
        // Change one lesson: cancel it, or move it to a new date and time. Moving back to the slot's own date and
        // time removes the change. Other weeks are untouched.
        check(isDate(b.key) && isOriginal(s, b.key), "Choose a lesson of this slot.");
        if (!s.records?.[b.key]) {
          const date = s.changes[b.key]?.date || b.key;
          const old = (await schedule(user, date, date)).find(o => o.slot === slotId && o.key === b.key)?.record;
          if (old) (s.records ??= {})[b.key] = old.id;
        }
        // Cancelling a class that holds an unstarted prepared lesson sends the lesson back to Prepared lessons.
        let released;
        if (b.action === "cancel" && s.records?.[b.key]) {
          const [held] = await sql`select record from classes_records where id = ${s.records[b.key]}`;
          const r = normaliseRecord(held?.record);
          if (r?.prepared && r.scheduled && ["Class notes", "Assigned"].includes(r.status) && !r.answers.some(hasAnswer) && !r.paper?.length) {
            delete s.records[b.key];
            released = r;
          }
        }
        if (b.action === "cancel") s.changes[b.key] = { cancelled: true };
        else {
          check(b.action === "move", "Choose move or cancel.");
          const date = readDate(b.date);
          const time = b.time === null && s.time === null && date === b.key ? null : readTime(b.time);
          if (date === b.key && time === s.time) delete s.changes[b.key];
          else s.changes[b.key] = { date, time };
        }
        await sql.begin(async tx => {
          await update(tx, s);
          if (released) {
            const { calendarLinked, scheduled, ...rest } = released;
            await tx`update classes_records set record = ${tx.json({ ...rest, date: "", publication: "draft" })} where id = ${released.id}`;
          }
          if (s.records?.[b.key]) {
            const fields = b.action === "move" ? { date: b.date, calendarLinked: true } : { calendarLinked: true };
            await tx`update classes_records set record = record || ${tx.json(fields)}
              where id = ${s.records[b.key]}`;
          }
        });
        return json({ ok: true });
      }
      // End the slot before `from`, and for a change start a new slot on `from` with the new time and length.
      check(s.weekly, "Only a weekly slot can be changed or ended.");
      const from = readDate(b.from);
      if (op === "end" && from === s.from) {
        // Ending from the first lesson removes a mistaken slot entirely, but only while no lesson of it has a record.
        const dates = (await sql`select record->>'date' as date from classes_records
            where record->>'student' = ${s.student} and record->>'teacher' = ${user.id} and record->>'calendarLinked' is null
              and (record->>'subject' is null or record->>'subject' = ${s.subject})`).map((r) => r.date);
        check(!Object.keys(s.records || {}).length && !dates.some((d) => isOriginal(s, d) || Object.values(s.changes).some((ch) => ch.date === d)),
          "A lesson of this slot has a write-up. Choose a date after the first lesson.");
        const result = await sql`delete from classes_slots where id = ${slotId} and xmin::text = ${row.version}`;
        if (!result.count) fail(409, "Calendar changed. Reload and try again.");
        return json({ id: s.id, removed: true });
      }
      check(from > s.from && (!s.until || from <= s.until), "Choose a date after the first lesson and before the slot ends.");
      const next = op === "change"
        ? { ...s, id: randomUUID(), from, time: readTime(b.time), minutes: readMinutes(b.minutes),
            records: Object.fromEntries(Object.entries(s.records || {}).filter(([d]) => d >= from)),
            changes: Object.fromEntries(Object.entries(s.changes).filter(([d]) => d >= from)) }
        : null;
      check(next || !Object.keys(s.records || {}).some(d => d >= from), "A lesson after this date has a write-up.");
      s.records = Object.fromEntries(Object.entries(s.records || {}).filter(([d]) => d < from));
      s.until = addDays(from, -1);
      s.changes = Object.fromEntries(Object.entries(s.changes).filter(([d]) => d < from));
      await sql.begin(async (tx) => {
        await update(tx, s);
        if (next) await tx`insert into classes_slots values (${next.id}, ${sql.json(next)})`;
      });
      return json({ id: next?.id ?? s.id });
    }
    const libraryFile = /^\/api\/library\/([^/]+)\/files\/([^/]+)(\/asset)?$/.exec(path);
    if ((path === "/api/library" || libraryFile) && req.method === "GET") {
      if (user.role !== "teacher") fail(403, "Teacher access required.");
      const student = roster.find(
        (p) =>
          p.role === "student" &&
          p.id === (libraryFile ? decodeURIComponent(libraryFile[1]) : url.searchParams.get("student")) &&
          user.students.includes(p.id),
      );
      if (!student) fail(404, "Student not found.");
      const files = student.saceFolder ? await library(student.saceFolder) : [];
      if (!libraryFile) return json({ files });
      const item = files.find(file => file.id === libraryFile[2]);
      if (!item) fail(404, "File unavailable.");
      let file = { source: item.path, type: item.mime, name: item.name };
      if (libraryFile[3]) {
        const image = embeddedImage(item.path, url.searchParams.get("src"), await markdown(file), files);
        if (!image) fail(404, "Figure unavailable.");
        file = { source: image.source, type: image.type, name: "figure" };
      }
      return res.writeHead(307, { Location: objectUrl({ op: "read", file }) }).end();
    }
    // The question bank, for the tutor's homework picker: questions in the given subjects, of one year or all years,
    // with the years and topics that exist. Answers and solutions are included, so students and parents get 403.
    if (path === "/api/question-bank/import" && req.method === "POST") {
      if (user.role !== "teacher") fail(403, "Teacher access required.");
      const b = await body(req);
      const file = field(b.file, 160);
      check(/^[^/\\]+\.md$/i.test(file), "Choose a Markdown file.");
      const parsed = parseQuestionFile(field(b.source, 300000));
      if (parsed.errors.length) {
        const first = parsed.errors[0];
        fail(400, file + ":" + first.line + ": " + first.message);
      }
      const { subject, year, topic, title } = parsed.meta;
      check(topic.length <= 160, "Use a topic up to 160 characters.");
      check(new Set(parsed.questions.map(q => q.id)).size === parsed.questions.length, "Give each question a different id.");
      const questions = readQuestions(parsed.questions);
      await sql.begin(async tx => {
        await tx`select id from classes_accounts where id = ${user.id} for update`;
        await tx`delete from classes_questions where question->>'owner' = ${user.id} and question->>'file' = ${file}`;
        for (const [order, q] of questions.entries()) {
          const id = "teacher:" + hashKey(JSON.stringify([user.id, file, parsed.questions[order].id]));
          const row = { ...q, id, owner: user.id, subject, year: Number(year), topic: q.topic || topic, title: title || topic, ...(parsed.meta.source ? {source: parsed.meta.source} : {}), file, order };
          await tx`insert into classes_questions values (${id}, ${tx.json(row)})`;
        }
      });
      return json({ count: questions.length, subject, year: Number(year), topic });
    }
    const figureMatch = /^\/api\/gamsat-figures\/([a-f0-9]{64}\.(png|svg))$/.exec(path);
    if (figureMatch && req.method === "GET") {
      if (user.role !== "teacher") {
        // Only a figure in a question this reader can see can authorise a download.
        // A reference in a student's answer or a hidden solution must not grant access.
        const records = await sql`select record from classes_records
          where record->>'student' in ${sql(user.students.length ? user.students : [""])}
          and coalesce(record->>'publication', 'published') = 'published'
          and (position(${path} in (record->'questions')::text) > 0
            or position(${path} in (record->'sections')::text) > 0)`;
        const allowed = records.some(({ record }) => {
          if (!visible(user, record)) return false;
          const lesson = view(record, user);
          return [lesson, ...lesson.sections].some(section =>
            section.questions?.some(q => JSON.stringify(q).includes(path)));
        });
        if (!allowed) fail(404, "Figure unavailable.");
      }
      const location = objectUrl({ op: "read", file: { source: "gamsat/" + figureMatch[1], name: figureMatch[1],
        type: figureMatch[2] === "svg" ? "image/svg+xml" : "image/png" } });
      res.writeHead(302, { Location: location });
      return res.end();
    }
    const cadences = await cadenceRoute(sql, { path, method: req.method, url, user, body: () => body(req), today: adelaideToday(), now: cadenceClock(url, online) });
    if (cadences) return json(cadences);
    const emails = await classReminderRoute(sql, { path, method: req.method, user, roster, body: () => body(req), schedule,
      send: sendMail, now: cadenceClock(url, online), appOrigin });
    if (emails) return json(emails);
    if (path === "/api/question-bank" && req.method === "GET") {
      if (user.role !== "teacher") fail(403, "Teacher access required.");
      const wanted = url.searchParams.getAll("subject").filter(isSubject);
      const year = url.searchParams.get("year") ? Number(url.searchParams.get("year")) : null;
      const set = url.searchParams.get("set") || "";
      const sets = wanted.includes("gamsat") ? await sql`select distinct question->>'file' as file,
        question->>'topic' as topic, question->>'title' as title from classes_questions where id like 'gamsat:%' order by topic, title` : [];
      const all = wanted.length
        ? (await sql`select question from classes_questions where question->>'subject' in ${sql(wanted)} and (id not like 'gamsat:%' or question->>'file' = ${set}) and (question->>'owner' is null or question->>'owner' = ${user.id})`)
          .map((row) => row.question).filter((q) => q && typeof q === "object")
        : [];
      const schoolSample = q => /^School (?:paper|samples) · /.test(q.title || "");
      const unique = (values) => [...new Set(values)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      return json({
        sets,
        questions: all
          .filter((q) => year === null || q.subject === "gamsat" || q.year === year)
          .sort((a, b) => String(a.topic ?? "").localeCompare(String(b.topic ?? "")) || Number(schoolSample(b)) - Number(schoolSample(a)) ||
            String(a.file ?? "").localeCompare(String(b.file ?? "")) || (Number(a.order) || 0) - (Number(b.order) || 0)),
        years: unique(all.map((q) => q.year)),
        topics: unique(all.map((q) => q.topic)),
      });
    }
    if (!path.startsWith("/api/classes")) fail(404, "Not found.");
    if (path === "/api/classes" && req.method === "POST") {
      if (user.role !== "teacher") fail(403, "Teacher access required.");
      const b = await body(req);
      // A prepared lesson is written ahead of time: no date, optionally no student, never shared until it is scheduled.
      const prepared = b.prepared === true;
      const student = prepared && !b.student ? "" : b.student;
      check(prepared && !student || user.students.includes(student), "Choose your student.");
      check(prepared || datePattern.test(b.date), "Choose a class date.");
      const questions = prepared ? [] : readQuestions(b.questions);
      const extras = lessonExtras(b);
      const due = dueDate(b.due);
      // A write-up started from a calendar lesson carries that lesson's subject.
      check(isSubject(b.subject), "Choose a subject.");
      check(!student || enrolled(student).includes(b.subject), "Choose a subject this student is enrolled in.");
      const c = {
        id: randomUUID(),
        teacher: user.id,
        student,
        subject: b.subject,
        title: field(b.title, 160),
        date: prepared ? "" : b.date,
        ...(prepared ? { prepared: true, ...(homeworkDraft(b.homeworkDraft) ? { homeworkDraft: homeworkDraft(b.homeworkDraft) } : {}) } : {}),
        notes: readLessonNotes(b.notes, true),
        next: String(b.next || "").slice(0, 4000),
        ...extras,
        ...assessmentSettings(b),
        due,
        questions,
        publication: "draft",
        status: questions.length ? "Assigned" : "Class notes",
        materials: [],
        paper: [],
        answers: questions.map(() => ({ text: "", files: [] })),
        review: null,
      };
      await sql.begin(async tx => {
        if (b.slot && !prepared) {
          const [row] = await tx`select slot from classes_slots where id = ${field(b.slot, 100)} for update`;
          const slot = normaliseSlot(row?.slot);
          check(slot && slot.teacher === user.id && slot.student === c.student && (!slot.subject || slot.subject === c.subject) &&
            isDate(b.key) && isOriginal(slot, b.key), "Choose the scheduled class.");
          const change = slot.changes[b.key];
          check(!change?.cancelled && (change?.date || b.key) === c.date, "The class date changed. Reopen the calendar.");
          slot.records ??= {};
          check(!slot.records[b.key], "This class already has a record. Reopen it from the calendar.");
          slot.records[b.key] = c.id;
          c.calendarLinked = true;
          await tx`update classes_slots set slot = ${tx.json(slot)} where id = ${slot.id}`;
        }
        await tx`insert into classes_records values (${c.id}, ${tx.json(c)})`;
      });
      annotate({ created: c.id });
      return json({ id: c.id });
    }
    const [, id, op, arg, asset] =
      /^\/api\/classes\/([^/]+)\/(files|source|materials|assignment|answer|check-answer|feedback|paper|submit|review|review-draft|publish|notes|withdraw|schedule|unschedule|sections|section-answer|diagram)(?:\/([^/]+))?(\/(?:asset|position))?$/.exec(
        path,
      ) || [];
    let version;
    const load = async () => {
      const [row] = id ? await sql`select record, xmin::text as version from classes_records where id = ${id}` : [];
      if (!row) fail(404, "Class not found.");
      version = row.version;
      // Normalised, so every handler below can rely on the arrays and save() stores the consistent shape back.
      const c = normaliseRecord(row.record);
      if (!c || !visible(user, c)) fail(404, "Class not found.");
      annotate({ subject: c.student || undefined, questions: c.questions?.length }); // for the audit log
      return c;
    };
    const save = async (record) => {
      const result = await sql`update classes_records set record = ${sql.json(record)} where id = ${id} and xmin::text = ${version}`;
      if (!result.count) fail(409, "Record changed. Reload and try again.");
    };
    // Scheduling links a prepared lesson to a calendar slot occurrence for a student and publishes it; unscheduling
    // undoes both. A new one-off slot made by scheduling is removed again when the lesson is unscheduled.
    const scheduleLesson = async (c, b) => {
      check(c.prepared && !c.calendarLinked, "This lesson is already scheduled.");
      const student = c.student || b.student;
      check(typeof student === "string" && user.students.includes(student), "Choose a student for this lesson.");
      check(isSubject(c.subject) && enrolled(student).includes(c.subject), "Choose a subject this student is enrolled in.");
      check(c.notes?.trim(), "Add teacher notes before scheduling, so the family sees what the class covers.");
      if (c.status === "Class notes" && c.homeworkDraft?.questions?.length) assignHomework(c, c.homeworkDraft);
      delete c.homeworkDraft;
      const shared = Array.isArray(b.materialIds) ? b.materialIds : [];
      check(shared.every((id) => c.materials.some((f) => f.id === id)), "Choose materials from this class.");
      const reviewed = new Set(Array.isArray(b.reviewMaterialIds) ? b.reviewMaterialIds : []);
      check(c.materials.every((m) => !shared.includes(m.id) || !m.staffOnly ||
        !["teacher-or-answer-material", "teacher-review-material"].includes(m.reviewReason) || reviewed.has(m.id)),
        "Confirm sharing the selected teacher-review materials.");
      await sql.begin(async (tx) => {
        let slot, key, created = false;
        if (b.slot) {
          const [row] = await tx`select slot from classes_slots where id = ${field(b.slot, 100)} for update`;
          slot = normaliseSlot(row?.slot);
          check(slot && slot.teacher === user.id && slot.student === student && (!slot.subject || slot.subject === c.subject) &&
            isDate(b.key) && isOriginal(slot, b.key), "Choose a scheduled class for this student and subject.");
          check(!slot.changes[b.key]?.cancelled, "That class was cancelled.");
          check(!slot.records?.[b.key], "That class already has a lesson attached.");
          key = b.key;
        } else {
          const date = readDate(b.date);
          key = date;
          slot = { id: randomUUID(), teacher: user.id, student, subject: c.subject, weekly: false, from: date, until: null,
            time: readTime(b.time), minutes: readMinutes(b.minutes ?? c.minutes ?? 60), changes: {}, records: {} };
          created = true;
        }
        const change = slot.changes[key];
        const date = change?.date || key;
        const time = change?.time || slot.time;
        check(time, "Choose a start time for this class.");
        check(date >= adelaideToday(), "Choose today or a later date.");
        (slot.records ??= {})[key] = c.id;
        c.student = student;
        c.date = date;
        c.calendarLinked = true;
        c.scheduled = { slot: slot.id, key, time, created };
        for (const m of c.materials) m.staffOnly = !shared.includes(m.id);
        c.publication = "published";
        if (created) await tx`insert into classes_slots values (${slot.id}, ${tx.json(slot)})`;
        else await tx`update classes_slots set slot = ${tx.json(slot)} where id = ${slot.id}`;
        const result = await tx`update classes_records set record = ${tx.json(c)} where id = ${c.id} and xmin::text = ${version}`;
        if (!result.count) fail(409, "Record changed. Reload and try again.");
      });
    };
    const unscheduleLesson = async (c) => {
      check(c.prepared && c.calendarLinked && c.scheduled, "This lesson is not scheduled from Prepared lessons.");
      check(["Class notes", "Assigned"].includes(c.status) && !c.answers.some(hasAnswer) && !c.paper?.length,
        "This class already contains student work.");
      await sql.begin(async (tx) => {
        const [row] = await tx`select slot from classes_slots where id = ${c.scheduled.slot} for update`;
        const slot = normaliseSlot(row?.slot);
        if (slot) {
          delete slot.records?.[c.scheduled.key];
          if (c.scheduled.created && !Object.keys(slot.records || {}).length) await tx`delete from classes_slots where id = ${slot.id}`;
          else await tx`update classes_slots set slot = ${tx.json(slot)} where id = ${slot.id}`;
        }
        delete c.calendarLinked;
        delete c.scheduled;
        c.date = "";
        c.publication = "draft";
        const result = await tx`update classes_records set record = ${tx.json(c)} where id = ${c.id} and xmin::text = ${version}`;
        if (!result.count) fail(409, "Record changed. Reload and try again.");
      });
    };
    let c = await load();
    if (op === "files" && (["GET", "HEAD"].includes(req.method) || (asset === "/position" && req.method === "POST"))) {
      const f = [
        ...c.materials.filter((f) => user.role === "teacher" || !f.staffOnly),
        ...normaliseSections(c).filter(s => s.kind === "questions" && (user.role !== "parent" || s.solutions))
          .flatMap(s => s.answers.flatMap(a => a.files)),
        ...(user.role === "student" ||
        c.status === "Reviewed" ||
        (user.role === "teacher" && c.status === "Submitted")
          ? [...(c.paper || []), ...c.answers.flatMap((a) => a.files)]
          : []),
      ].find((f) => f.id === arg);
      if (!f) fail(404, "File not found.");
      if (asset === "/position") {
        if (!/\.(md|markdown|txt)$/i.test(f.name) && f.type !== "text/markdown") fail(404, "Handout not found.");
        const key = id + "/" + arg;
        if (req.method === "POST") {
          const { block, title, section } = await body(req);
          check(Number.isSafeInteger(block) && block >= 0 && block < 1000000, "Invalid reading position.");
          const position = { block, title: String(title || "").slice(0, 300), section: String(section || "").slice(0, 300), readAt: Date.now() };
          await sql`update classes_accounts set profile = jsonb_set(profile, '{handoutPositions}',
            coalesce(profile->'handoutPositions', '{}'::jsonb) || ${sql.json({ [key]: position })}) where id = ${user.id}`;
          return json(position);
        }
        const position = user.handoutPositions?.[key];
        return json({ block: position?.block ?? position ?? null });
      }
      if (asset) {
        if (!f.source) fail(404, "Figure unavailable.");

        const image =
          /\.md(?:own|arkdown)?$/i.test(f.name) || f.type === "text/markdown"
            ? embeddedImage(f.source, url.searchParams.get("src"), await markdown(f), await library(studentFolder(c.student, roster)))
            : null;
        if (!image) fail(404, "Figure unavailable.");
        if (user.role !== "teacher" && !image.shareable &&
            !c.materials.some((material) => !material.staffOnly && material.source === image.source))
          fail(404, "Figure unavailable.");
        return res.writeHead(307, { Location: objectUrl({ op: "read", file: { source: image.source, type: image.type, name: "figure" } }) }).end();
      }
      const file = { id: f.id, source: f.source, name: f.name, type: f.type };
      return res.writeHead(307, { Location: objectUrl({ op: "read", file }) }).end();
    }
    if (asset) fail(404, "Not found.");
    if (req.method !== "POST" && !(op === "diagram" && req.method === "GET")) fail(405, "Method not allowed.");
    if (op === "sections") {
      // Only the lesson's own teacher (load() checks visibility) edits its sections; no email is sent.
      if (user.role !== "teacher") fail(403, "Teacher access required.");
      const b = await body(req);
      c = await load();
      c.sections = readSections(c, b.sections);
      annotate({ sections: c.sections.length });
      await save(c);
      return json({ sections: sectionsView(c, user) });
    }
    const sectionUpload = op === "section-answer" && url.searchParams.has("name");
    if (op === "section-answer" && !sectionUpload) {
      // The student answers their own lesson's section questions; parents and teachers read only.
      if (user.role !== "student" || c.student !== user.id) fail(403, "Read only.");
      const b = await body(req);
      c = await load();
      const sections = normaliseSections(c);
      const s = sections.find((x) => x.id === arg && x.kind === "questions");
      check(s, "Unknown section.");
      const index = Number(b.index);
      check(Number.isInteger(index) && !!s.questions[index], "Unknown question.");
      check(!b.questionId || s.questions[index].id === b.questionId, "Question order changed. Reload the lesson.");
      readAnswer(s.questions[index], s.answers[index], b);
      c.sections = sections;
      await save(c);
      return json({ ok: true });
    }
    if (op === "feedback") {
      if (user.role !== "student" || c.student !== user.id) fail(403, "Read only.");
      const index = Number(arg);
      check(arg != null && Number.isInteger(index) && !!c.questions[index], "Unknown question.");
      check(answerRevealed(c, index), "Rate a question once its answer is shown.");
      const { vote, reasons = [], comment = "" } = await body(req);
      check(vote === "up" || vote === "down", "Choose thumbs up or down.");
      check(Array.isArray(reasons) && reasons.every((r) => FEEDBACK_REASONS.includes(r)), "Choose reasons from the list.");
      check(typeof comment === "string" && comment.trim().length <= 1000, "Keep the comment under 1000 characters.");
      const q = c.questions[index];
      const values = {
        reasons: vote === "down" ? [...new Set(reasons)] : [],
        comment: vote === "down" ? comment.trim() || null : null,
        context: { recordId: c.id, index, ...(q.subject ? { subject: q.subject } : {}), ...(q.topic ? { topic: q.topic } : {}) },
      };
      await sql`insert into question_feedback (id, app, question_id, user_id, vote, reasons, comment, context)
        values (${randomUUID()}, 'classes', ${feedbackQuestionId(c, index)}, ${user.id}, ${vote}, ${sql.json(values.reasons)}, ${values.comment}, ${sql.json(values.context)})
        on conflict (app, user_id, question_id) do update set vote = excluded.vote, reasons = excluded.reasons,
          comment = excluded.comment, context = excluded.context, updated_at = now()`;
      return json({ index, vote });
    }
    const teacher = [
      "materials",
      "source",
      "assignment",
      "review",
      "review-draft",
      "publish",
      "notes",
      "withdraw",
      "schedule",
      "unschedule",
    ].includes(op);
    if (user.role !== (teacher ? "teacher" : "student"))
      fail(403, "Read only.");
    const index = Number(arg);
    const questionId = url.searchParams.get("question");
    const writable = () => {
      if (sectionUpload || (op === "diagram" && questionId !== null)) {
        if (user.role !== "student" || c.student !== user.id) fail(403, "Read only.");
        c.sections = normaliseSections(c);
        const section = c.sections.find(s => s.id === arg && s.kind === "questions");
        const i = section?.questions.findIndex(q => q.id === questionId);
        check(i >= 0, "Unknown section question.");
        return section.answers[i];
      }
      if (!teacher) {
        check(c.status === "Assigned", "Already submitted.");
        if (op === "answer" || op === "check-answer" || op === "diagram") {
          check(
            arg != null && Number.isInteger(index) && !!c.questions[index],
            "Unknown question.",
          );
          check(!c.answers[index].locked, "This answer has been submitted.");
          return c.answers[index];
        }
      }
    };
    const answer = writable();
    if (op === "diagram") {
      // Only the student can load the editable scene. A separate, explicit PNG upload shares a snapshot.
      if (c.student !== user.id) fail(403, "Read only.");
      if (req.method === "GET") return json({
        drafts: answer.diagramDrafts || [],
        attached: answer.files.map(f => f.diagramId).filter(Boolean),
      });
      const b = await body(req);
      c = await load();
      const target = writable();
      check(typeof b.id === "string" && /^[a-z0-9-]{1,64}$/.test(b.id), "Invalid diagram.");
      const others = (target.diagramDrafts || []).filter(d => d.id !== b.id);
      if (b.remove === true) {
        target.diagramDrafts = others;
        target.files = target.files.filter(f => f.diagramId !== b.id);
      } else {
        check(others.length < 20, "Keep up to 20 diagrams per question.");
        check(Array.isArray(b.items) && b.items.length <= 1000, "Keep up to 1,000 objects per diagram.");
        const { cx, cy, zoom } = b.view || {};
        const view = [cx, cy, zoom].every(Number.isFinite) && zoom >= .05 && zoom <= 4 ? { cx, cy, zoom } : null;
        target.diagramDrafts = [{ id: b.id, title: field(b.title, 80), items: b.items, ...(view && { view }) }, ...others];
      }
      await save(c);
      return json({ ok: true });
    }
    if (
      op === "materials" ||
      op === "paper" || sectionUpload ||
      (op === "answer" && url.searchParams.has("name"))
    ) {
      const name = field(url.searchParams.get("name"), 180);
      const extension = extname(name).toLowerCase();
      const type = MIME_TYPES[extension];
      check(type, "Unsupported file format.");
      if (!teacher)
        check(
          [".pdf", ".jpg", ".jpeg", ".png", ".webp", ".docx", ".xlsx", ".pptx", ".txt", ".csv"].includes(extension),
          "Use a PDF, image, Word document, spreadsheet, presentation or text file.",
        );
      const diagramId = url.searchParams.get("diagram");
      if (diagramId !== null) check(type === "image/png" && answer?.diagramDrafts?.some(d => d.id === diagramId), "Unknown diagram.");
      const f = {
        id: randomUUID(),
        name,
        type,
        ...(diagramId && { diagramId }),
        ...(teacher ? { staffOnly: true } : {}),
        caption: (url.searchParams.get("caption") || "").slice(0, 500),
      };
      const payload = await body(req);
      const binding = JSON.stringify([user.id, id, op, arg, name, ...(sectionUpload ? [questionId] : []), ...(diagramId ? [diagramId] : [])]);
      if (!payload.receipt) {
        const limit = (teacher ? 256 : 20) * 1024 * 1024;
        check(Number.isSafeInteger(payload.size) && payload.size > 0 && payload.size <= limit, "Invalid file size.");
        return json({ url: objectUrl({ op: "write", file: f, size: payload.size, binding }) });
      }
      const receipt = verifyTicket(payload.receipt);
      check(receipt.op === "stored" && receipt.binding === binding, "Invalid upload receipt.");
      annotate({ fileId: receipt.file.id });
      c = await load();
      const target = writable();
      const files = target?.files ?? (teacher ? c.materials : (c.paper ??= []));
      if (!files.some(item => item.id === receipt.file.id)) {
        if (diagramId) check(target.diagramDrafts?.some(d => d.id === diagramId), "Unknown diagram.");
        const replace = diagramId ? files.findIndex(f => f.diagramId === diagramId) : -1;
        if (replace < 0) files.push(receipt.file);
        else files[replace] = receipt.file;
        await save(c);
      }
      return json(publicFile(receipt.file));
    }
    const b = await body(req);
    c = await load();
    writable();
    if (op === "notes") {
      updateNotes(c, b);
      if (unscheduledPrepared(c)) {
        // Who the lesson is for can still change until it is scheduled.
        if ("student" in b) {
          const student = b.student || "";
          check(!student || user.students.includes(student), "Choose your student.");
          c.student = student;
        }
        if ("subject" in b) c.subject = isSubject(b.subject) ? b.subject : fail(400, "Choose a subject.");
        check(!c.student || enrolled(c.student).includes(c.subject), "Choose a subject this student is enrolled in.");
      }
    } else if (op === "schedule") {
      await scheduleLesson(c, b);
      return json({ ok: true });
    } else if (op === "unschedule") {
      await unscheduleLesson(c);
      return json({ ok: true });
    } else if (op === "withdraw") {
      check(
        ["Class notes", "Assigned"].includes(c.status) &&
          !c.answers.some(hasAnswer) &&
          !c.paper?.length,
        "This class already contains student work.",
      );
      c.publication = "draft";
    } else if (op === "publish") {
      check(!unscheduledPrepared(c), "Schedule this prepared lesson on a student's timetable to share it with the family.");
      if (b.lesson) updateNotes(c, b.lesson);
      const fileHomework = b.fileHomework === true;
      check(c.notes?.trim(), "Add teacher notes before publishing.");
      check(!c.notes?.trim().startsWith("Imported from the local SACE class folder."), "Replace the imported placeholder in Teacher notes before publishing.");
      if (b.assignment) assignHomework(c, b.assignment);
      check(
        Array.isArray(b.materialIds) &&
          b.materialIds.every((id) => c.materials.some((f) => f.id === id)),
        "Choose materials from this class.",
      );
      const selected = new Set(b.materialIds);
      if (fileHomework) {
        check(c.status === "Class notes" && !c.questions.length, "This lesson already has homework.");
        check(enrolled(c.student).includes(c.subject), "Choose a subject this student is enrolled in.");
        check(!c.homeworkDraft?.questions?.length, "Remove the draft questions before publishing file homework.");
        c.due = dueDate(b.due);
        c.status = "Assigned";
        c.assessmentType = "homework";
        c.reviewMode = "final";
        delete c.homeworkDraft;
      }
      // A lesson with a question section has something for the family to open, so it needs no file.
      const hasSection = normaliseSections(c).some((s) => s.kind === "questions" && s.questions.length);
      check(selected.size || hasSection, "Share at least one class material, or add a section with questions, before publishing.");
      const reviewed = new Set(Array.isArray(b.reviewMaterialIds) ? b.reviewMaterialIds : []);
      check(c.materials.every((m) =>
        !selected.has(m.id) || !m.staffOnly ||
        !["teacher-or-answer-material", "teacher-review-material"].includes(m.reviewReason) ||
        reviewed.has(m.id)), "Confirm sharing the selected teacher-review materials.");
      for (const material of c.materials)
        material.staffOnly = !selected.has(material.id);
      c.publication = "published";
    } else if (op === "assignment") {
      assignHomework(c, b);
    } else if (op === "source") {
      const src = field(b.path, 1200);
      check(!src.startsWith("/"), "Use a relative SACE path.");
      const folder = studentFolder(c.student, roster);
      check(folder && src.startsWith(folder + "/"), "Choose a file in this student's library.");
      const candidates = await library(folder);
      const candidate = candidates.find(file => file.path === src);
      check(
        candidate,
        "Choose a file in this student's material library.",
      );
      const type = MIME_TYPES[extname(src).toLowerCase()];
      check(type, "Unsupported file format.");
      c.materials.push({
        id: randomUUID(),
        name: src.split("/").pop(),
        caption: String(b.caption || "").slice(0, 500),
        type,
        source: src,
        reviewReason: candidate.reason,
        staffOnly: true,
      });
    } else if (op === "answer") {
      readAnswer(c.questions[index], c.answers[index], b);
    } else if (op === "check-answer") {
      check(c.reviewMode === "immediate", "Answers are reviewed after hand-in.");
      check(hasAnswer(c.answers[index]), "Answer the question first.");
      c.answers[index].locked = true;
    } else if (op === "submit") {
      if (isFileHomework(c)) check(c.paper?.length, "Attach your answer files before handing in.");
      const missing = c.answers
        .map((a, i) => (hasAnswer(a) ? 0 : i + 1))
        .filter(Boolean);
      check(
        c.paper?.length || !missing.length,
        `Answer question${missing.length === 1 ? "" : "s"} ${missing.join(", ")} before handing in, or hand in a whole paper.`,
      );
      c.status = "Submitted";
      c.submittedAt = new Date().toISOString();
      // Single and multiple answer questions are marked now. When every question was, the result is released at
      // once; otherwise the automatic marks wait in the tutor's marking draft.
      const auto = c.questions.map((q, i) => autoMark(q, c.answers[i]));
      if (auto.length && auto.every((mark) => mark !== null)) {
        c.review = auto.map((mark) => ({ mark, feedback: "", auto: true }));
        c.status = "Reviewed";
        c.reviewedAt = c.submittedAt;
      } else if (auto.some((mark) => mark !== null)) {
        c.reviewDraft = c.questions.map((q, i) =>
          q.parts?.length
            ? { mark: null, feedback: "", parts: q.parts.map(() => ({ mark: null, feedback: "" })) }
            : { mark: auto[i], feedback: "", ...(auto[i] !== null ? { auto: true } : {}) });
      }
    } else if (op === "review") {
      check(c.status === "Submitted", "A submitted assignment is required.");
      if (isFileHomework(c)) c.fileFeedback = field(b.feedback, 4000);
      else c.review = readReview(c, b.review, false);
      c.status = "Reviewed";
      c.reviewedAt = new Date().toISOString();
      delete c.reviewDraft;
    } else if (op === "review-draft") {
      // Partial marking saved by the tutor; never sent to the student or parent and replaced on release.
      check(c.status === "Submitted", "A submitted assignment is required.");
      c.reviewDraft = readReview(c, b.review, true);
    } else fail(404, "Not found.");
    try {
      await save(c);
    } catch (error) {
      if (!error?.status || error.status >= 500) {
        if (op === "submit") log.student.error(error, { message: "Could not save homework submission", code: "HOMEWORK_SUBMISSION_FAILED", operation: "homework.submit" });
        if (op === "review") log.teacher.error(error, { message: "Could not save homework review", code: "HOMEWORK_REVIEW_FAILED", operation: "homework.review" });
      }
      throw error;
    }
    return json({ ok: true });
  } catch (e) {
    // An unexpected error keeps its message private but gives the visitor a reference that matches the log line.
    const requestId = e.status ? null : res.getHeader("X-Request-Id") || randomUUID();
    if (requestId) annotate({ requestError: e });
    if (!res.headersSent && !res.destroyed) {
      res.statusCode = e.status || 500;
      if (requestId) res.setHeader("X-Request-Id", requestId);
      json({ error: e.status ? e.message : `Class service unavailable. Reference ${requestId.slice(0, 8)}.`,
        ...(requestId ? { requestId } : {}), ...(e.status && e.existing ? { existing: e.existing } : {}) });
    }
  }
}
// Auditable routes are declared in audit-routes.mjs; this wraps the handler so they are recorded in audit_events.
const audit = auditRoutes(sql, handler);
export default audit.handler;
const escapeHtml = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
if (!process.env.VERCEL && import.meta.url === `file://${process.argv[1]}`) http.createServer(audit.handler).listen(port, "127.0.0.1", () => {
  const links = JSON.parse(readFileSync(rosterFile, "utf8"))
    .map(
      (u) =>
        `<li><a href="${escapeHtml(publicOrigin || `http://localhost:${port}`)}/#key=${encodeURIComponent(u.key)}">${escapeHtml(u.name)} · ${escapeHtml(u.role)}</a></li>`,
    )
    .join("");
  writeFileSync(
    join(data, "open-classes.html"),
    `<!doctype html><meta charset="utf-8"><title>Classes local pilot</title><h1>Open Classes</h1><ul>${links}</ul>`,
    { mode: 0o600 },
  );
  console.log(
    "Classes is listening on http://localhost:" +
      port +
      ". Open " +
      join(data, "open-classes.html") +
      " to sign in.",
  );
});
