// Class reminders: a teacher's editable reminder email (email-template.mjs), sent to a student and/or their parents a
// set number of hours before each class. The template and sending rule live on the teacher's account
// (profile.emails.class_reminder = { subject, blocks, rule }); absent means the default template with the rule off.
// A sent reminder is marked on its slot (slot.reminded[occurrence key] = the start it was for), so a moved class is
// reminded again. server.mjs owns schedule(), mail delivery and the app origin and passes them in.
import { createHash } from "node:crypto";
import { check, fail } from "./assessment.mjs";
import { localParts } from "./cadences.mjs";
import { ACCENTS, templateMail } from "./email.mjs";
import {
  CLASS_TIME_ZONE, DEFAULT_RULE, DEFAULT_TEMPLATE, VARIABLES, addHours, classVariables, readRule, readTemplate, reminderDue, renderTemplate, sampleVariables,
} from "./email-template.mjs";
import { SUBJECTS } from "./subjects.mjs";

const KEY = "class_reminder";
const NAME = "Class reminder";
const addDays = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const subjectLabel = (key) => SUBJECTS.find((s) => s.key === key)?.label || "";
const addressOf = (p) => p.contactEmail || p.invitedEmail || p.loginEmail || "";
const zoneOf = (p) => p?.timeZone || CLASS_TIME_ZONE;
const firstName = (s) => s.firstName || String(s.name || "").trim().split(/\s+/)[0] || "";
const stored = (teacher) => teacher.emails?.[KEY] || null;
// A stored rule may predate a field or hold null for it: the lists are always arrays.
const ruleOf = (teacher) => {
  const rule = { ...DEFAULT_RULE, ...(stored(teacher)?.rule && typeof stored(teacher).rule === "object" ? stored(teacher).rule : {}) };
  return { ...rule, skipStudents: Array.isArray(rule.skipStudents) ? rule.skipStudents : [],
    skipSlots: Array.isArray(rule.skipSlots) ? rule.skipSlots : [] };
};
const templateOf = (teacher) => stored(teacher)?.subject ? { subject: stored(teacher).subject, blocks: stored(teacher).blocks } : DEFAULT_TEMPLATE;
const SAMPLE_PARENT = "Alex Lee";
const reason = (email) => `You're receiving this reminder because a tutor on Stemina Classes sends class reminders to ${email}.`;

/** Who gets a reminder about this student under the rule: the student and/or each linked parent with an address,
 *  one email per address, each with their own time zone. */
export function recipientsFor(rule, student, roster) {
  const list = [];
  if (rule.toStudent && addressOf(student)) list.push({ email: addressOf(student), role: "student", name: firstName(student), timeZone: zoneOf(student) });
  if (rule.toParents)
    for (const p of roster.filter((p) => p.role === "parent" && !p.disabled && listOf(p.students).includes(student.id)))
      if (addressOf(p)) list.push({ email: addressOf(p), role: "parent", name: p.name || "", timeZone: zoneOf(p) });
  const seen = new Set();
  return list.filter((r) => !seen.has(r.email.toLowerCase()) && seen.add(r.email.toLowerCase()));
}

// The teacher's occurrences a reminder can be about: timed, not cancelled, for a student still on their roster and
// active, in a subject the student is still enrolled in (or none), and not skipped by the rule.
export function covered(occurrences, rule, roster) {
  const students = new Map(roster.filter((p) => p.role === "student").map((p) => [p.id, p]));
  return occurrences.filter((o) => {
    const s = students.get(o.student);
    return s && !s.disabled && !o.cancelled && o.time && (!o.subject || (s.subjects || []).includes(o.subject)) &&
      !rule.skipStudents.includes(o.student) && !rule.skipSlots.includes(o.slot);
  }).map((o) => ({ ...o, studentProfile: students.get(o.student) }));
}

const listOf = (x) => (Array.isArray(x) ? x : []);
const teacherUser = (teacher, roster) => ({ ...teacher, role: "teacher", students: listOf(teacher.students),
  subjectsOf: Object.fromEntries(roster.filter((p) => p.role === "student").map((p) => [p.id, p.subjects || []])) });

async function remindedOf(sql, slotIds) {
  if (!slotIds.length) return new Map();
  const rows = await sql`select id, slot->'reminded' as reminded from classes_slots where id in ${sql([...new Set(slotIds)])}`;
  return new Map(rows.map((r) => [r.id, r.reminded || {}]));
}

// One rendered email for an occurrence and recipient, in the recipient's time zone.
function render(template, { occurrence, student, teacher, recipient, now, appOrigin }) {
  const variables = classVariables({ occurrence, student, teacherName: teacher.name, recipientName: recipient.name,
    subjectLabel: subjectLabel(occurrence.subject), timeZone: recipient.timeZone, now, appOrigin });
  return renderTemplate(template, variables, { accent: ACCENTS[recipient.role] });
}

// The email a preview or a test shows: the teacher's next covered class in the next two weeks, else sample data.
async function draftEmail(template, { teacher, roster, schedule, now, appOrigin, as, to, reasonText }) {
  const { date: today, time } = localParts(now, CLASS_TIME_ZONE);
  const wall = `${today}T${time}`;
  const rule = ruleOf(teacher);
  const next = covered(await schedule(teacherUser(teacher, roster), today, addDays(today, 14)), rule, roster)
    .find((o) => `${o.date}T${o.time}` > wall);
  let rendered;
  if (next) {
    const parent = roster.find((p) => p.role === "parent" && !p.disabled && listOf(p.students).includes(next.student));
    const recipient = as === "parent" ? { role: "parent", name: parent?.name || SAMPLE_PARENT, timeZone: zoneOf(parent) }
      : { role: "student", name: firstName(next.studentProfile), timeZone: zoneOf(next.studentProfile) };
    rendered = render(template, { occurrence: next, student: next.studentProfile, teacher, recipient, now, appOrigin });
  } else {
    rendered = renderTemplate(template, { ...sampleVariables(), ...(as === "parent" ? { recipient_name: SAMPLE_PARENT } : {}), teacher_name: teacher.name || VARIABLES[3].sample,
      class_link: `${appOrigin}/#/calendar` }, { accent: ACCENTS[as] });
  }
  return templateMail(to, rendered, { role: as, category: "reminders", reason: reasonText });
}

// Teacher routes under /api/emails. Returns undefined for other paths.
export async function classReminderRoute(sql, { path, method, user, roster, body, schedule, send, now, appOrigin }) {
  if (path !== "/api/emails" && !path.startsWith("/api/emails/")) return undefined;
  if (user.role !== "teacher") fail(403, "Teacher access required.");
  const rule = ruleOf(user);
  if (path === "/api/emails" && method === "GET")
    return { templates: [{ key: KEY, name: NAME, enabled: rule.enabled, hoursBefore: rule.hoursBefore }] };
  if (path === `/api/emails/${KEY}` && method === "GET") {
    const { date: today, time } = localParts(now, CLASS_TIME_ZONE);
    const wall = `${today}T${time}`;
    const mine = roster.filter((p) => p.role === "student" && (user.students || []).includes(p.id));
    const slots = (user.students?.length ? await sql`select slot from classes_slots where slot->>'teacher' = ${user.id}
        and slot->>'student' in ${sql(user.students)}` : []).map((r) => r.slot)
      .filter((s) => s.time && (s.weekly ? !s.until || s.until >= today : s.from >= today))
      .sort((a, b) => (a.from + a.time).localeCompare(b.from + b.time))
      .map(({ id, student, subject, weekly, from, until, time, minutes }) => ({ id, student, subject: subject || null, weekly, from, until, time, minutes }));
    let upcoming = [];
    if (rule.enabled) {
      const week = covered(await schedule(teacherUser(user, roster), today, addDays(today, 7)), rule, roster)
        .filter((o) => `${o.date}T${o.time}` > wall && `${o.date}T${o.time}` <= addHours(wall, 7 * 24));
      const reminded = await remindedOf(sql, week.map((o) => o.slot));
      upcoming = week.map((o) => {
        const start = `${o.date}T${o.time}`;
        return { slot: o.slot, key: o.key, student: o.student, subject: o.subject || null, date: o.date, time: o.time,
          sendAt: addHours(start, -rule.hoursBefore), sent: reminded.get(o.slot)?.[o.key] === start,
          recipients: recipientsFor(rule, o.studentProfile, roster).length };
      });
    }
    return {
      template: templateOf(user), rule, isDefault: !stored(user)?.subject, defaults: DEFAULT_TEMPLATE, variables: VARIABLES,
      students: mine.map((s) => ({ id: s.id, name: s.name, hasEmail: Boolean(addressOf(s)),
        parents: roster.filter((p) => p.role === "parent" && !p.disabled && listOf(p.students).includes(s.id) && addressOf(p)).length })),
      slots, upcoming,
    };
  }
  if (path === `/api/emails/${KEY}` && method === "POST") {
    const b = await body();
    const template = readTemplate(b);
    const slotIds = user.students?.length ? (await sql`select id from classes_slots where slot->>'teacher' = ${user.id}`).map((r) => r.id) : [];
    const saved = { ...template, rule: readRule(b.rule, { students: user.students || [], slotIds }) };
    await sql`update classes_accounts set profile = jsonb_set(profile, '{emails}',
      coalesce(profile->'emails', '{}'::jsonb) || ${sql.json({ [KEY]: saved })}) where id = ${user.id}`;
    return { ok: true };
  }
  if (path === `/api/emails/${KEY}/preview` && method === "POST") {
    const b = await body();
    const as = b.as === "parent" ? "parent" : "student";
    const mail = await draftEmail(readTemplate(b), { teacher: user, roster, schedule, now, appOrigin, as,
      to: `${as}@example.com`, reasonText: reason(`${as}@example.com`) });
    return { subject: mail.subject, html: mail.html };
  }
  if (path === `/api/emails/${KEY}/test` && method === "POST") {
    const b = await body();
    const template = readTemplate(b);
    const email = user.loginEmail || user.invitedEmail;
    check(email, "Add an email to your account first.");
    const mail = await draftEmail(template, { teacher: user, roster, schedule, now, appOrigin, as: "student", to: email,
      reasonText: `You're receiving this test because you sent it from Stemina Classes.` });
    await send(email, { ...mail, subject: "[Test] " + mail.subject }, { category: "reminders" });
    return { email };
  }
  fail(404, "Not found.");
}

/** Whether a class counts as reminded after a run: unless every recipient tried failed. */
export const markReminded = (delivered, missed) => missed === 0 || delivered > 0;

/** The scheduler's run: send every enabled teacher's reminders now due. Returns { sent, failed }. */
export async function sendClassReminders(sql, { schedule, send, now, appOrigin }) {
  const { date: today, time } = localParts(now, CLASS_TIME_ZONE);
  const wall = `${today}T${time}`;
  const roster = (await sql`select profile from classes_accounts order by id`).map((r) => r.profile).filter((p) => p && typeof p === "object");
  let sent = 0, failed = 0;
  // Each teacher is isolated: one teacher's bad slot or template is logged and counted, and the others still send.
  for (const teacher of roster.filter((p) => p?.role === "teacher" && !p.disabled && stored(p)?.rule?.enabled === true)) {
    try {
      const rule = ruleOf(teacher);
      const template = templateOf(teacher);
      const occurrences = covered(await schedule(teacherUser(teacher, roster), today, addDays(today, Math.ceil(rule.hoursBefore / 24) + 1)), rule, roster);
      const reminded = await remindedOf(sql, occurrences.map((o) => o.slot));
      for (const o of occurrences) {
        if (!reminderDue(o, rule, wall, reminded.get(o.slot))) continue;
        const start = `${o.date}T${o.time}`;
        let delivered = 0, missed = 0;
        for (const recipient of recipientsFor(rule, o.studentProfile, roster)) {
          try {
            const mail = templateMail(recipient.email, render(template, { occurrence: o, student: o.studentProfile, teacher, recipient, now, appOrigin }),
              { role: recipient.role, category: "reminders", reason: reason(recipient.email) });
            const deliveryKey = "class-" + createHash("sha256").update([o.slot, o.key, start, recipient.email.toLowerCase()].join(":")).digest("hex");
            if (await send(recipient.email, mail, { category: "reminders", deliveryKey })) sent++;
            delivered++;
          } catch (error) {
            missed++;
            failed++;
            console.error("Class reminder", o.slot, o.key, "was not delivered:", error?.message);
          }
        }
        // Marked once anyone got it (or nobody failed): a bad address must not make the next runs re-send to the others,
        // since Resend's idempotency keys last only 24 hours. Only a class whose every recipient failed is retried.
        // A quietly skipped address (unsubscribed or suppressed) counts as delivered.
        if (markReminded(delivered, missed)) await sql`update classes_slots set slot = jsonb_set(slot, '{reminded}',
          coalesce(slot->'reminded', '{}'::jsonb) || ${sql.json({ [o.key]: start })}) where id = ${o.slot}`;
      }
    } catch (error) {
      failed++;
      console.error("Class reminders for teacher", teacher.id, "failed:", error?.message, error?.stack);
    }
  }
  return { sent, failed };
}
