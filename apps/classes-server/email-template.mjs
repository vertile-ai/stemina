// Teacher-editable email templates (the class reminder): blocks with {{variable}} merge tags, validated here and
// rendered to email-safe HTML and plain text. Pure: no I/O. Classes are Adelaide wall-clock, like slots; an email shows
// the class in the recipient's time zone.
import { randomBytes } from "node:crypto";
import { check, fail } from "./assessment.mjs";
import { localParts } from "./cadences.mjs";

/** The zone slots and the scheduler use, and an account's time zone when it has none. */
export const CLASS_TIME_ZONE = "Australia/Adelaide";

/** The merge tags a template can use, in the order the editor's Insert row shows them. */
export const VARIABLES = [
  { name: "recipient_name", label: "Recipient name", sample: "Sam" },
  { name: "student_name", label: "Student name", sample: "Sam Lee" },
  { name: "student_first_name", label: "Student first name", sample: "Sam" },
  { name: "teacher_name", label: "Tutor name", sample: "Jordan Smith" },
  { name: "class_name", label: "Class name", sample: "Math class" },
  { name: "class_subject", label: "Subject", sample: "Math" },
  { name: "class_when", label: "When", sample: "tomorrow at 4:00 pm ACDT" },
  { name: "class_date", label: "Date", sample: "Monday 7 December" },
  { name: "class_time", label: "Start time", sample: "4:00 pm ACDT" },
  { name: "class_duration", label: "Length", sample: "1 hour" },
  { name: "class_link", label: "Calendar link", sample: "https://classes.stemina.com.au/#/calendar" },
];
const NAMES = new Set(VARIABLES.map((v) => v.name));
export const BLOCK_TYPES = ["heading", "text", "details", "button", "divider"];

export const DEFAULT_TEMPLATE = {
  subject: "Reminder: {{class_name}} {{class_when}}",
  blocks: [
    { id: "heading", type: "heading", text: "Class reminder" },
    { id: "intro", type: "text", text: "Hi {{recipient_name}},\n\nThis is a reminder about the {{class_name}} with {{teacher_name}} {{class_when}}." },
    { id: "details", type: "details" },
    { id: "button", type: "button", label: "Open calendar", url: "{{class_link}}" },
    { id: "signoff", type: "text", text: "See you then,\n{{teacher_name}}" },
  ],
};

export const DEFAULT_RULE = { enabled: false, hoursBefore: 24, toStudent: true, toParents: true, skipStudents: [], skipSlots: [] };

const TAG = /\{\{\s*([^{}]*?)\s*\}\}/g;
const text = (value, max) => {
  check(typeof value === "string" && value.length <= max, "Check the email.");
  return value;
};
function knownVariables(value) {
  for (const [, name] of value.matchAll(TAG)) if (!NAMES.has(name)) fail(400, `Unknown variable {{${name}}}. Pick one from Insert.`);
  return value;
}
const isClassLink = (url) => /^\{\{\s*class_link\s*\}\}$/.test(url);

/** A template from the editor, validated and normalised. Throws a 400 with a message the tutor can act on. */
export function readTemplate(body) {
  check(body && typeof body === "object", "Check the email.");
  check(typeof body.subject === "string", "Check the email.");
  const subject = body.subject.trim();
  check(subject, "Write a subject.");
  check(subject.length <= 150, "Check the email.");
  knownVariables(subject);
  check(Array.isArray(body.blocks) && body.blocks.length <= 20, "Check the email.");
  check(body.blocks.length, "Add at least one block.");
  const ids = new Set();
  const blocks = body.blocks.map((b) => {
    check(b && typeof b === "object" && BLOCK_TYPES.includes(b.type), "Check the email.");
    let id = typeof b.id === "string" && /^[\w-]{1,24}$/.test(b.id) && !ids.has(b.id) ? b.id : randomBytes(4).toString("hex");
    ids.add(id);
    if (b.type === "heading") return { id, type: "heading", text: knownVariables(text(b.text ?? "", 150)) };
    if (b.type === "text") return { id, type: "text", text: knownVariables(text(b.text ?? "", 2000)) };
    if (b.type === "button") {
      const label = knownVariables(text(b.label ?? "", 60));
      const url = text(b.url ?? "", 500).trim();
      check(isClassLink(url) || (/^https:\/\/\S+$/.test(url) && !url.includes("{{") && URL.canParse(url)), "Use an https link or {{class_link}}.");
      return { id, type: "button", label, url: isClassLink(url) ? "{{class_link}}" : url };
    }
    return { id, type: b.type };
  });
  return { subject, blocks };
}

/** The sending settings. Skipped students and classes that no longer exist are dropped. */
export function readRule(body, { students, slotIds }) {
  check(body && typeof body === "object", "Check the email.");
  // A whole number or its digits: "1e1" or "2.5" are refused.
  const raw = body.hoursBefore;
  const hoursBefore = Number.isInteger(raw) ? raw : typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : NaN;
  check(Number.isInteger(hoursBefore) && hoursBefore >= 1 && hoursBefore <= 72, "Use 1–72 hours.");
  const toStudent = body.toStudent === true, toParents = body.toParents === true;
  check(toStudent || toParents, "Choose student, parents or both.");
  const ids = (list, known) => Array.isArray(list) ? [...new Set(list.filter((id) => typeof id === "string" && known.includes(id)))] : [];
  return { enabled: body.enabled === true, hoursBefore, toStudent, toParents,
    skipStudents: ids(body.skipStudents, students), skipSlots: ids(body.skipSlots, slotIds) };
}

// ---------- Dates ----------
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// Null-safe: a missing or malformed date or time renders as empty text instead of throwing into the email run.
const utcDate = (iso) => new Date((typeof iso === "string" ? iso.slice(0, 10) : "") + "T00:00:00Z");
const addDays = (iso, n) => new Date(utcDate(iso).getTime() + n * 86400000).toISOString().slice(0, 10);
export const longDate = (iso) => {
  const d = utcDate(iso);
  return Number.isNaN(d.getTime()) ? "" : `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};
export const clock = (time) => {
  if (typeof time !== "string" || !/^\d{1,2}:\d{2}/.test(time)) return "";
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
export function duration(minutes) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h ? plural(h, "hour") : "", m ? plural(m, "minute") : ""].filter(Boolean).join(" ");
}
/** Wall-clock "YYYY-MM-DDTHH:MM" moved by whole hours (no timezone: Adelaide wall clock throughout). */
export const addHours = (wall, hours) => new Date(Date.parse(wall + ":00Z") + hours * 3600000).toISOString().slice(0, 16);

/** The instant of a wall-clock date and time ("2026-12-07", "16:30") in a time zone, daylight saving included. */
export function wallInstant(date, time, timeZone) {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const offset = (at) => {
    const { date: d, time: t } = localParts(new Date(at), timeZone);
    return Date.parse(`${d}T${t}:00Z`) - Math.floor(at / 60000) * 60000;
  };
  const first = guess - offset(guess);
  return new Date(guess - offset(first));
}
const zoneName = (instant, timeZone) =>
  new Intl.DateTimeFormat("en-AU", { timeZone, timeZoneName: "short" }).formatToParts(instant).find((p) => p.type === "timeZoneName").value;

/** The variable map for one class and one recipient. The class is Adelaide wall clock; its date and time are shown in
 *  the recipient's `timeZone`, and today/tomorrow are relative to the send instant `now` there. */
export function classVariables({ occurrence, student, teacherName, recipientName, subjectLabel, timeZone, now, appOrigin }) {
  const { minutes } = occurrence;
  const start = wallInstant(occurrence.date, occurrence.time, CLASS_TIME_ZONE);
  const { date, time } = localParts(start, timeZone);
  const today = localParts(now, timeZone).date;
  const at = `${clock(time)} ${zoneName(start, timeZone)}`;
  const day = date === today ? "today" : date === addDays(today, 1) ? "tomorrow" : `on ${longDate(date)}`;
  const studentName = student.name || "";
  const first = student.firstName || studentName.trim().split(/\s+/)[0] || "";
  return {
    recipient_name: recipientName || "",
    student_name: studentName,
    student_first_name: first,
    teacher_name: teacherName || "",
    class_name: subjectLabel ? `${subjectLabel} class` : "class",
    class_subject: subjectLabel || "",
    class_when: `${day} at ${at}`,
    class_date: longDate(date),
    class_time: at,
    class_duration: duration(minutes),
    class_link: `${appOrigin}/#/calendar`,
  };
}
/** The editor's sample values, for a preview with no real class. */
export const sampleVariables = () => Object.fromEntries(VARIABLES.map((v) => [v.name, v.sample]));

// ---------- Rendering ----------
const escape = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
// Variables can be empty (no subject), so runs of spaces left behind collapse to one; line breaks stay.
const fill = (value, variables) => value.replace(TAG, (_, name) => variables[name] ?? "").replace(/[ \t]{2,}/g, " ").replace(/ +$/gm, "").trim();
const unbold = (value) => value.replace(/\*\*(.+?)\*\*/g, "$1");
// The subject and headings start with a capital ("{{class_name}} …" with no subject reads "Class …").
const capital = (value) => value.charAt(0).toUpperCase() + value.slice(1);

/** `{ subject, html, text }` for one recipient. `html` is the card body only: email.mjs templateMail frames it. */
export function renderTemplate(template, variables, { accent = "#3346c8" } = {}) {
  const html = [], plain = [];
  for (const b of template.blocks) {
    if (b.type === "heading") {
      const value = capital(fill(b.text, variables));
      if (!value) continue;
      html.push(`<h1 style="font-size:24px;line-height:1.3;margin:0 0 16px">${escape(value)}</h1>`);
      plain.push(value);
    } else if (b.type === "text") {
      const value = fill(b.text, variables);
      if (!value) continue;
      html.push(`<p style="margin:0 0 16px">${escape(value).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replaceAll("\n", "<br>")}</p>`);
      plain.push(unbold(value));
    } else if (b.type === "details") {
      const rows = [["When", `${variables.class_date}, ${variables.class_time}`], ["Length", variables.class_duration],
        ["Subject", variables.class_subject], ["Tutor", variables.teacher_name]].filter(([, value]) => value);
      html.push(`<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:0 0 16px;background:#f6f6f8">` +
        rows.map(([label, value]) => `<tr><td style="padding:8px 12px;width:96px;color:#5f6170;font-size:14px;vertical-align:top">${label}</td>` +
          `<td style="padding:8px 12px;font-weight:bold">${escape(value)}</td></tr>`).join("") + `</table>`);
      plain.push(rows.map(([label, value]) => `${label}: ${value}`).join("\n"));
    } else if (b.type === "button") {
      const label = fill(b.label, variables), url = fill(b.url, variables);
      if (!label || !url) continue;
      html.push(`<p style="margin:0 0 16px"><a href="${escape(url)}" style="display:inline-block;padding:10px 18px;text-decoration:none;border-radius:6px;font-weight:bold;background:${accent};color:white">${escape(label)}</a></p>`);
      plain.push(`${label}: ${url}`);
    } else if (b.type === "divider") {
      html.push(`<hr style="border:0;border-top:1px solid #dedee4;margin:24px 0">`);
      plain.push("—");
    }
  }
  return { subject: capital(fill(template.subject, variables).replace(/\s+/g, " ")), html: html.join("\n"), text: plain.join("\n\n") };
}

// ---------- When to send ----------
/** Whether a class reminder is due now for one occurrence. `now` is the Adelaide wall clock "YYYY-MM-DDTHH:MM";
 *  `reminded` is the slot's map of occurrence key to the start already reminded (a moved class is reminded again). */
export function reminderDue(occurrence, rule, now, reminded = {}) {
  if (occurrence.cancelled || !occurrence.time) return false;
  if (rule.skipStudents.includes(occurrence.student) || rule.skipSlots.includes(occurrence.slot)) return false;
  const start = `${occurrence.date}T${occurrence.time}`;
  return start > now && start <= addHours(now, rule.hoursBefore) && reminded[occurrence.key] !== start;
}
