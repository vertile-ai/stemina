// Class reminder template and timing rules: run with `pnpm classes:test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_TEMPLATE, DEFAULT_RULE, classVariables, readRule, readTemplate, reminderDue, renderTemplate } from "./email-template.mjs";
import { markReminded, recipientsFor } from "./class-reminders.mjs";

const vars = (overrides = {}) => classVariables({
  occurrence: { date: "2026-12-07", time: "16:00", minutes: 90 }, student: { name: "Aaron <Lee> & Co" },
  teacherName: "Ms Chen", recipientName: "Aaron", subjectLabel: "Math", timeZone: "Australia/Adelaide",
  now: new Date("2026-12-06T00:00:00Z"), appOrigin: "https://classes.example",
  ...overrides,
});

test("the default template is valid and renders every variable", () => {
  assert.deepEqual(readTemplate(DEFAULT_TEMPLATE), DEFAULT_TEMPLATE);
  const mail = renderTemplate(DEFAULT_TEMPLATE, vars());
  assert.equal(mail.subject, "Reminder: Math class tomorrow at 4:00 pm ACDT");
  for (const body of [mail.html, mail.text]) {
    assert.doesNotMatch(body, /\{\{|\}\}/);
    assert.ok(body.includes("https://classes.example/#/calendar"));
  }
  assert.ok(mail.text.includes("Hi Aaron,\n\nThis is a reminder about the Math class with Ms Chen tomorrow at 4:00 pm ACDT."));
  assert.ok(mail.text.includes("When: Monday 7 December, 4:00 pm ACDT\nLength: 1 hour 30 minutes\nSubject: Math\nTutor: Ms Chen"));
});

test("a class with no subject reads as 'class' with no Subject row or stray spaces", () => {
  const mail = renderTemplate(DEFAULT_TEMPLATE, vars({ subjectLabel: "" }));
  assert.equal(mail.subject, "Reminder: class tomorrow at 4:00 pm ACDT");
  assert.ok(mail.text.includes("about the class with Ms Chen tomorrow"));
  assert.doesNotMatch(mail.text + mail.html, /Subject:|>Subject<|null|undefined| {2}/);
});

test("the subject and headings start with a capital, nothing else is changed", () => {
  const mail = renderTemplate({ subject: "{{class_name}} {{class_when}}", blocks: [{ id: "h", type: "heading", text: "{{class_name}} soon" },
    { id: "t", type: "text", text: "{{class_name}} soon" }] }, vars({ subjectLabel: "" }));
  assert.equal(mail.subject, "Class tomorrow at 4:00 pm ACDT");
  assert.equal(mail.text, "Class soon\n\nclass soon");
});

test("names are escaped in HTML and kept as written in text", () => {
  const mail = renderTemplate({ subject: "{{student_name}}", blocks: [{ id: "a", type: "text", text: "**{{student_name}}**" }] }, vars());
  assert.ok(mail.html.includes("<strong>Aaron &lt;Lee&gt; &amp; Co</strong>"));
  assert.doesNotMatch(mail.html, /<Lee>/);
  assert.equal(mail.text, "Aaron <Lee> & Co");
});

test("class_when is today, tomorrow or a dated day relative to the send date", () => {
  const when = (date) => vars({ occurrence: { date, time: "09:05", minutes: 45 } }).class_when;
  assert.equal(when("2026-12-06"), "today at 9:05 am ACDT");
  assert.equal(when("2026-12-07"), "tomorrow at 9:05 am ACDT");
  assert.equal(when("2026-12-13"), "on Sunday 13 December at 9:05 am ACDT");
  assert.equal(vars({ occurrence: { date: "2026-12-06", time: "12:00", minutes: 60 } }).class_duration, "1 hour");
  assert.equal(vars({ occurrence: { date: "2026-12-06", time: "12:00", minutes: 45 } }).class_duration, "45 minutes");
});

test("the class time is shown in the recipient's time zone, with the zone named", () => {
  const at = (date, time, timeZone, now = "2026-12-06T00:00:00Z") =>
    vars({ occurrence: { date, time, minutes: 60 }, timeZone, now: new Date(now) });
  // 16:30 Adelaide in summer.
  assert.equal(at("2026-12-07", "16:30", "Australia/Melbourne").class_time, "5:00 pm AEDT");
  assert.equal(at("2026-12-07", "16:30", "Australia/Adelaide").class_time, "4:30 pm ACDT");
  const mail = renderTemplate(DEFAULT_TEMPLATE, at("2026-12-07", "16:30", "Australia/Melbourne"));
  assert.ok(mail.text.includes("When: Monday 7 December, 5:00 pm AEDT"));
  assert.equal(mail.subject, "Reminder: Math class tomorrow at 5:00 pm AEDT");
  // Winter: no daylight saving.
  assert.equal(at("2026-07-06", "16:30", "Australia/Melbourne").class_time, "5:00 pm AEST");
  assert.equal(at("2026-07-06", "16:30", "Australia/Adelaide").class_time, "4:30 pm ACST");
  // 00:30 Tuesday in Adelaide is still Monday evening in Perth; sent Monday morning, it is "today" there.
  const perth = at("2026-12-08", "00:30", "Australia/Perth", "2026-12-07T01:00:00Z");
  assert.equal(perth.class_date, "Monday 7 December");
  assert.equal(perth.class_when, "today at 10:00 pm AWST");
  assert.equal(at("2026-12-08", "00:30", "Australia/Adelaide", "2026-12-07T01:00:00Z").class_when, "tomorrow at 12:30 am ACDT");
});

test("unknown variables, bad links and empty templates are refused with the editor's messages", () => {
  const block = (b) => ({ subject: "S", blocks: [b] });
  assert.throws(() => readTemplate(block({ type: "text", text: "Hi {{ nickname }}" })), { status: 400, message: "Unknown variable {{nickname}}. Pick one from Insert." });
  assert.throws(() => readTemplate(block({ type: "button", label: "Go", url: "http://example.com" })), { message: "Use an https link or {{class_link}}." });
  assert.throws(() => readTemplate(block({ type: "button", label: "Go", url: "https://x.com/{{class_link}}" })), { message: "Use an https link or {{class_link}}." });
  assert.equal(readTemplate(block({ type: "button", label: "Go", url: "{{ class_link }}" })).blocks[0].url, "{{class_link}}");
  assert.throws(() => readTemplate({ subject: " ", blocks: [{ type: "divider" }] }), { message: "Write a subject." });
  assert.throws(() => readTemplate({ subject: "S", blocks: [] }), { message: "Add at least one block." });
  assert.throws(() => readTemplate(block({ type: "image" })), { message: "Check the email." });
  for (const hoursBefore of [73, 0, "1e1", "2.5", 2.5, ""])
    assert.throws(() => readRule({ ...DEFAULT_RULE, hoursBefore }, { students: [], slotIds: [] }), { message: "Use 1–72 hours." }, String(hoursBefore));
  assert.equal(readRule({ ...DEFAULT_RULE, hoursBefore: "12" }, { students: [], slotIds: [] }).hoursBefore, 12);
  assert.throws(() => readRule({ ...DEFAULT_RULE, toStudent: false, toParents: false }, { students: [], slotIds: [] }), { message: "Choose student, parents or both." });
  assert.deepEqual(readRule({ ...DEFAULT_RULE, skipStudents: ["a", "gone"], skipSlots: ["gone"] }, { students: ["a"], slotIds: ["s"] }),
    { ...DEFAULT_RULE, skipStudents: ["a"], skipSlots: [] });
});

test("a reminder is due inside the window, once per start, and never for skipped or cancelled classes", () => {
  const rule = { ...DEFAULT_RULE, enabled: true, hoursBefore: 24 };
  const o = { slot: "s1", key: "2026-12-07", student: "aaron", date: "2026-12-07", time: "16:00", cancelled: false };
  assert.equal(reminderDue(o, rule, "2026-12-06T15:59"), false, "just before the window");
  assert.equal(reminderDue(o, rule, "2026-12-06T16:00"), true, "24 hours before");
  assert.equal(reminderDue(o, rule, "2026-12-07T15:59"), true);
  assert.equal(reminderDue(o, rule, "2026-12-07T16:00"), false, "started");
  assert.equal(reminderDue(o, rule, "2026-12-06T18:00", { "2026-12-07": "2026-12-07T16:00" }), false, "already sent");
  assert.equal(reminderDue({ ...o, time: "17:00" }, rule, "2026-12-06T18:00", { "2026-12-07": "2026-12-07T16:00" }), true, "moved: sent again");
  assert.equal(reminderDue({ ...o, cancelled: true }, rule, "2026-12-06T18:00"), false);
  assert.equal(reminderDue({ ...o, time: null }, rule, "2026-12-06T18:00"), false);
  assert.equal(reminderDue(o, { ...rule, skipStudents: ["aaron"] }, "2026-12-06T18:00"), false);
  assert.equal(reminderDue(o, { ...rule, skipSlots: ["s1"] }, "2026-12-06T18:00"), false);
});

test("recipients: the student and each linked parent with an address, one email per address", () => {
  const student = { id: "aaron", name: "Aaron Lee", contactEmail: "a@x.com", timeZone: "Australia/Melbourne" };
  const roster = [student, { id: "p1", role: "parent", name: "Pat", students: ["aaron"], contactEmail: "A@x.com" },
    { id: "p2", role: "parent", name: "Kim", students: ["aaron"], invitedEmail: "kim@x.com", timeZone: "Australia/Perth" },
    { id: "p3", role: "parent", name: "Gone", students: ["aaron"], contactEmail: "gone@x.com", disabled: true }];
  assert.deepEqual(recipientsFor(DEFAULT_RULE, student, roster).map((r) => [r.email, r.role, r.name]),
    [["a@x.com", "student", "Aaron"], ["kim@x.com", "parent", "Kim"]]);
  assert.deepEqual(recipientsFor(DEFAULT_RULE, student, roster).map((r) => r.timeZone), ["Australia/Melbourne", "Australia/Perth"]);
  assert.deepEqual(recipientsFor({ ...DEFAULT_RULE, toStudent: false }, student, roster).map((r) => r.timeZone), ["Australia/Adelaide", "Australia/Perth"],
    "no time zone means Adelaide");
  assert.deepEqual(recipientsFor({ ...DEFAULT_RULE, toStudent: false }, student, roster).map((r) => r.email), ["A@x.com", "kim@x.com"]);
});

test("a class is marked reminded unless every recipient failed, so the next run never re-sends to the others", () => {
  assert.equal(markReminded(2, 0), true);
  assert.equal(markReminded(1, 1), true, "partly delivered");
  assert.equal(markReminded(0, 0), true, "no one to email");
  assert.equal(markReminded(0, 2), false, "every recipient failed: retried");
});

// ---------- Null safety (hardening, Dec 2026) ----------
import { clock, longDate } from "./email-template.mjs";

test("clock and longDate render empty text for a missing or malformed value instead of throwing", () => {
  assert.equal(clock("16:30"), "4:30 pm");
  assert.equal(clock("00:05"), "12:05 am");
  for (const bad of [null, undefined, "", "4pm", 1630]) assert.equal(clock(bad), "", String(bad));
  assert.equal(longDate("2026-12-07"), "Monday 7 December");
  for (const bad of [null, undefined, "", "garbage"]) assert.equal(longDate(bad), "", String(bad));
});
