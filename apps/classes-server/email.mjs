import { emailFooter } from "./email-core.mjs";

const escape = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const brand = "Stemina Classes";
export const ACCENTS = { student: "#3346c8", teacher: "#21594e", parent: "#131722" };

// The branded card: header image and accent for the role, `body` (trusted HTML) inside, then the footer.
function frame(subject, body, text, { role, footer }) {
  const accent = ACCENTS[role];
  const audience = role.charAt(0).toUpperCase() + role.slice(1);
  const html = `<div style="max-width:560px;margin:24px auto;border:1px solid #dedee4;background:white;color:#20212a;font:16px/1.55 Arial,sans-serif">
    <div style="padding:18px 24px;font-weight:bold;color:${accent};border-bottom:2px solid ${accent}"><img src="https://classes.stemina.com.au/brands/stemina-classes-${role}-light.png" width="200" alt="${brand}" style="display:block;max-width:100%;height:auto;margin-bottom:10px">${audience}</div>
    <div style="padding:24px">${body}</div></div>${footer ? footer.html : ""}`;
  return { from: `${brand} <no-reply@stemina.com.au>`, subject, html, text,
    ...(footer ? { reply_to: footer.replyTo, headers: footer.headers } : {}) };
}

// `footer` is the shared Stemina footer for this recipient (email-core.mjs emailFooter, or a placeholder footer for the
// build-time account emails). Every email sent by Classes has one.
export function workspaceMail(subject, message, { role = "student", url, action, note, footer } = {}) {
  const accent = ACCENTS[role];
  const body = `<h1 style="font-size:24px;margin:0 0 16px">${escape(subject)}</h1>
    <p>${escape(message).replaceAll("\n", "<br>")}</p>
    ${url ? `<p><a href="${escape(url)}" style="display:inline-block;padding:10px 18px;text-decoration:none;border-radius:6px;font-weight:bold;background:${accent};color:white">${escape(action)}</a></p>` : ""}
    ${note ? `<p style="font-size:14px">${escape(note)}</p>` : ""}`;
  const text = [message, url && `${action}: ${url}`, note, footer?.text].filter(Boolean).join("\n\n");
  return frame(subject, body, text, { role, footer });
}

/** A Classes email to one recipient, with the footer, Reply-To and unsubscribe headers for its category. */
export function classesMail(to, subject, message, { category, reason, ...options }) {
  return workspaceMail(subject, message, { ...options, footer: emailFooter({ product: "classes", to, category, reason }) });
}

/** A teacher's template email (email-template.mjs renderTemplate output) to one recipient, in the same card and
 *  footer as every Classes email, with no automatic heading. */
export function templateMail(to, { subject, html, text }, { role = "student", category, reason }) {
  const footer = emailFooter({ product: "classes", to, category, reason });
  return frame(subject, html, [text, footer.text].filter(Boolean).join("\n\n"), { role, footer });
}

// How long an invitation link works, in days. Fixed when the link is issued (server.mjs invitation() stores the
// expiry on the account), so changing it does not extend links already sent. Sign-in codes and links are separate.
export const INVITATION_DAYS = { family: 30, teacher: 7 };

// The content of each Classes email (subject, message and options for classesMail), kept here so the server sends
// exactly what email-compliance.test.mjs renders. Class reminders are the tutor's template (class-reminders.mjs).
export const CLASSES_EMAILS = {
  familyInvitation: ({ email, role, student, url }) => ({
    subject: "Your Stemina Classes invitation",
    message: (role === "student"
      ? `Your tutor has invited you to Stemina Classes, where your lessons, homework and marks are kept.`
      : `${student}’s tutor has invited you to Stemina Classes to follow ${student}’s lessons, homework and marks.`) +
      `\n\nYour tutor gave us this address to invite you. They may already have set up student and family records. We use these details to match your account to the right classes. Our email provider handles messages in Japan and the United States. See the Privacy Policy below for access, corrections and complaints.` +
      `\n\nOpen the invitation within ${INVITATION_DAYS.family} days and sign in with ${email}. If you need an account, create one on the sign-in page. If sign-in is interrupted, open this invitation again.`,
    options: { category: "invitations", reason: `You're receiving this because your tutor invited ${email} to Stemina Classes.`,
      role, url, action: "Open invitation", note: "Please keep this link private. If you did not expect this invitation, contact your tutor." },
  }),
  // Parent-invitation reminders (invite-reminders.mjs): day 3 after the invitation was sent, and its last day. `student` is
  // one first name or "your children"; `expires` is the expiry in the parent's own words and time zone. Same link style, role
  // and card as the invitation; category "reminders" so, unlike the invitation, the parent can turn them off.
  familyInviteReminder: ({ email, student, expires, url }) => ({
    subject: "Reminder: your Stemina Classes invitation",
    message: `${student}’s tutor invited you to Stemina Classes a few days ago, and the invitation has not been opened yet. Classes keeps ${student}’s lessons, homework and marks in one place.` +
      `\n\nYour invitation is open until ${expires}. Open it and sign in with ${email}. If you do not have a Vertile account for this address yet, you can create one on the sign-in page.`,
    options: { category: "reminders", reason: `You're receiving this reminder because ${student}’s tutor invited ${email} to Stemina Classes and the invitation has not been accepted yet.`,
      role: "parent", url, action: "Open invitation", note: "Please keep this link private. If you were not expecting this invitation, you can ignore this email or contact your tutor." },
  }),
  familyInviteLastDay: ({ email, student, expires, url }) => ({
    subject: "Last day to accept your Stemina Classes invitation",
    message: `This is the last reminder. ${student}’s tutor invited you to Stemina Classes, and your invitation expires ${expires}.` +
      `\n\nAfter that the link stops working and your tutor will need to send you a new invitation. Open it now and sign in with ${email}. If you do not have a Vertile account for this address yet, you can create one on the sign-in page.`,
    options: { category: "reminders", reason: `You're receiving this reminder because ${student}’s tutor invited ${email} to Stemina Classes and the invitation has not been accepted yet.`,
      role: "parent", url, action: "Open invitation", note: "Please keep this link private. If you were not expecting this invitation, you can ignore this email or contact your tutor." },
  }),
  teacherInvitation: ({ email, url }) => ({
    subject: "Your Stemina Classes teacher invitation",
    message: `A Stemina Classes administrator gave us your email to invite you to teach. Open this invitation within ${INVITATION_DAYS.teacher} days and sign in with this email. Before you start, read Teachers and tutors in the Terms of Use below, including the rules on student confidentiality and child safety.`,
    options: { category: "invitations", reason: `You're receiving this because a Stemina Classes administrator invited ${email} to teach.`,
      role: "teacher", url, action: "Accept teacher invitation", note: "On later visits choose Teacher on the Classes sign-in page. Please keep this link private." },
  }),
  dueReminder: ({ email, text, url }) => ({
    subject: "Assessment due reminder",
    message: text,
    options: { category: "reminders", reason: `You're receiving this reminder because ${email} is enrolled in Stemina Classes.`,
      url, action: "Open assessment" },
  }),
  familyRequest: ({ method, requester, studentEmail, code, url }) => ({
    subject: "Approve parent access to Stemina Classes",
    message: requester + " has requested access to your Classes records. If you approve, they can see your shared lessons, homework and marks. " +
      (method === "email" ? "Sign in to your student account to approve the request." : "Give this code to the parent only if you approve: " + code),
    options: { category: "family_requests",
      reason: `You're receiving this because a parent asked to link to the Stemina Classes student account for ${studentEmail}.`,
      ...(method === "email" ? { url, action: "Review request" } : {}),
      note: "This request expires in 10 minutes. Ignore it if you do not recognise the parent." },
  }),
};
