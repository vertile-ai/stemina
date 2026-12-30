import { assessmentFields, createQuestionEditor, previewQuestion, readQuestions, renderCorrect } from "./assessment-editor.js";
// Tutor screens: Today (what is waiting), Students, Lessons, the lesson write-up (report with a live family preview,
// files to share, homework), marking, and a read-only browse of the SACE library.
import {
  api, classRecordHref, clearFileUpload, daysLate, draftChip, emptyState, enrolmentFacts, esc, fileList, hcount, fileRow, fileUpload, materialLabel, hydrateRichText, iconButton, kindIcons, kinds,
  lessonWhen, lessonWhenLong, localDay, longDate, markdownField, meta, ms, nextLesson, nowTime, panel, plural, renderMarkdown, richText, root, scored, shortDate,
  stateChip, lessonSubject, subjectOf, subjects, today, dateField, totalMarks, clock, topicMeta, hourlyRate, dollars, hoursLeftText, rateFact,
} from "./ui.js";
import { homeworkResult, mistakesOf, mistakesView, questionResult } from "./homework.js";
import { mountSections, sectionsPanel } from "./sections.js";

const qs = (sel) => root.querySelector(sel);
const chevron = () => ms("chevron_right").replace('class="ms', 'class="ms go');
const nameOf = (home, id) => home.students.find((s) => s.id === id)?.name || id;
// Loading and error notes; emptiness uses emptyState.
const status = (icon, text) => `<p class="hint">${ms(icon)}<span>${esc(text)}</span></p>`;
// Answer keys and teacher-only files are never shared unless the tutor ticks them and confirms.
const reviewReasons = { "teacher-or-answer-material": "Answer material", "teacher-review-material": "Teacher review material" };
const isReview = (reason) => Object.hasOwn(reviewReasons, reason || "");


// ---------- Today ----------
// How long a hand-in has waited; nothing for old records without a hand-in time.
const waited = (c) => {
  if (!c.submittedAt) return "";
  const days = daysLate(localDay(c.submittedAt));
  return days < 1 ? "today" : plural(days, "day");
};
function markRow(home, c) {
  const name = nameOf(home, c.student);
  const handed = c.submittedAt ? localDay(c.submittedAt) : "";
  const work = c.questions.length ? meta("quiz", c.questions.length, plural(c.questions.length, "question")) : meta("attach_file", "File homework");
  return `<a class="row" href="#/mark/${esc(c.id)}" data-record="${esc(c.id)}"><div><b>${esc(c.title)}</b><small>${meta("person", name, name)}${handed ? meta("outbox", shortDate(handed), `Handed in ${longDate(handed)}`) : ""}${waited(c) ? meta("hourglass_top", waited(c), `Waiting ${waited(c)}`) : ""}${work}</small></div><span class="btn ghost ib sm" aria-hidden="true">${ms("grading")}</span></a>`;
}
function publishRow(home, c) {
  const name = nameOf(home, c.student);
  const homework = c.questions.length ? meta("quiz", c.questions.length, plural(c.questions.length, "question")) : c.state !== "none" ? meta("attach_file", "File homework") : meta("remove", "", "No homework set");
  return `<a class="row" href="#/write/${esc(c.id)}" data-record="${esc(c.id)}"><div><b>${esc(c.title)}</b><small>${meta("person", name, name)}${meta("event", shortDate(c.date), `Lesson ${longDate(c.date)}`)}${homework}</small></div>${draftChip()}<span class="btn ghost ib sm" aria-hidden="true">${ms("edit")}</span></a>`;
}

function countChip(cls, icon, n, label) {
  return `<span class="st ${cls}" role="img" aria-label="${n} ${esc(label)}" title="${n} ${esc(label)}">${ms(icon)}${n}</span>`;
}
function studentsTable(home, directory = null) {
  if (!(directory || home.students).length) return emptyState({ art: "people", icon: "group", title: "No students yet", body: "Students appear here once they are assigned to you.",
    action: home.user.managesFamily ? '<a class="btn ghost sm" href="#/students">Add a student</a>' : "" });
  // Next lesson shows only for learners with lesson slots; the column only when anyone has one.
  const withSlots = home.schedule.some((o) => home.students.some((s) => s.id === o.student));
  const rows = (directory || home.students).map((s) => {
    const next = nextLesson(home.schedule, s.id);
    const nextCell = withSlots
      ? `<td data-next-lesson>${next ? `<span class="num" title="${esc(`${lessonSubject(next).label}, ${lessonWhenLong(next)}`)}">${esc(lessonWhen(next))}</span>` : ""}</td>`
      : "";
    const mine = home.classes.filter((c) => c.student === s.id);
    const count = (state) => mine.filter((c) => c.state === state).length;
    const chips = [
      count("overdue") && countChip("over", "error", count("overdue"), "overdue"),
      count("todo") && countChip("", "radio_button_unchecked", count("todo"), "to do"),
      count("handed_in") && countChip("in", "outbox", count("handed_in"), "to mark"),
    ].filter(Boolean).join("") || `<span class="st" role="img" aria-label="No open homework" title="No open homework">${ms("remove")}</span>`;
    const last = mine.filter((c) => c.state === "marked" && c.questions.length).sort((a, b) => (b.reviewedAt || "").localeCompare(a.reviewedAt || ""))[0];
    const mark = last
      ? `<span class="num" title="${esc(last.title)}, ${scored(last)} out of ${totalMarks(last)}">${scored(last)} / ${totalMarks(last)}</span>`
      : `<span class="muted" title="No marks yet">${ms("remove")}<span class="sr">No marks yet</span></span>`;
    const accessible = !directory || s.assigned;
    const name = accessible ? `<a href="#/students/${esc(s.id)}"><b>${esc(s.name)}</b></a>` : esc(s.name);
    const enrolment = s.year || (accessible && home.user.managesFamily) ? enrolmentCell(s) : "";
    const directoryCells = directory ? `<td>${esc(s.claimState)}</td><td>${s.assigned ? "My student" : "Outside my roster"}</td>` : "";
    return `<tr data-student="${esc(s.id)}"><td>${name}${enrolment}</td>${directoryCells}${nextCell}<td>${accessible ? `<span class="chips">${chips}</span>` : "—"}</td><td>${accessible ? mark : "—"}</td></tr>`;
  });
  return `<table class="tt"><thead><tr><th>Student</th>${directory ? "<th>Account status</th><th>Roster</th>" : ""}${withSlots ? "<th>Next lesson</th>" : ""}<th>Homework</th><th>Last mark</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
}

// Year and subjects under a student's name, or a prompt to set them.
const enrolmentCell = (s) =>
  s.year
    ? `<small class="enrol" data-enrolment>${enrolmentFacts(s)}</small>`
    : `<small class="enrol"><a href="#/students/${esc(s.id)}" data-enrol-prompt>${ms("edit")}Set year and subjects</a></small>`;

const needsUpdate = c => c.publication !== "draft" && (!c.notes?.trim() || !c.materials.some(m => !m.staffOnly));
// The next lessons across the tutor's students, from now on.
function upcomingLessons(home) {
  const now = `${today()}T${nowTime()}`;
  return (home.schedule || [])
    .filter((o) => !o.cancelled && home.students.some((s) => s.id === o.student) && `${o.date}T${o.time || "99:99"}` > now)
    .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`))
    .slice(0, 5);
}
const upcomingRow = (home, o) =>
  `<a class="row agenda-row" href="#/calendar"><span class="agenda-icon">${ms(lessonSubject(o).icon)}</span><div><b>${esc(nameOf(home, o.student))} · ${esc(lessonSubject(o).label)}</b><small>${esc(lessonWhen(o))}</small></div>${chevron()}</a>`;
export function todayPage(home) {
  const toMark = home.classes.filter((c) => c.state === "handed_in").sort((a, b) => (a.submittedAt || "").localeCompare(b.submittedAt || ""));
  const toPublish = home.classes.filter((c) => c.publication === "draft").sort((a, b) => a.date.localeCompare(b.date));
  const incomplete = home.classes.filter(needsUpdate);
  const upcoming = upcomingLessons(home);
  const tasks = [
    ["notes", "Class notes to write", home.missingWriteUps, missingRow],
    ["mark", "To mark", toMark, markRow],
    ["publish", "To publish", toPublish, publishRow],
    ["incomplete", "Published classes missing notes or materials", incomplete, lessonRow],
  ];
  const groups = tasks.filter(([, , items]) => items.length).map(([key, title, items, row]) =>
    `<section data-queue="${key}" aria-labelledby="queue-${key}"><h3 class="queue-label" id="queue-${key}">${title} ${hcount(items.length)}</h3>
      <div class="rows">${items.map(item => row(home, item)).join("")}</div></section>`).join("");
  const clear = [!toMark.length && ["mark", "Nothing to mark"], !toPublish.length && ["publish", "Nothing to publish"]]
    .filter(Boolean).map(([key, label]) => `<span data-queue="${key}">${ms("check_circle")}${label}</span>`).join("");
  root.innerHTML = `<div class="home teacher-home"><div class="sec-h title-row"><div><h1>Dashboard</h1><p class="sub">${esc(longDate(today()))}</p></div>${iconButton("add", "Write up a lesson", { href: "#/new", primary: true, small: false, attrs: 'data-new="true"' })}</div>
    <div class="home-grid">
      <div class="home-main">
        ${panel(`${ms("checklist")} To do ${hcount(waitingCount(home))}`, groups + (clear ? `<div class="queue-clear">${clear}</div>` : ""), { id: "teacher-tasks", cls: "teacher-tasks" })}
      </div>
      <div class="home-side">
        ${panel("Upcoming lessons", upcoming.length ? `<div class="rows">${upcoming.map((o) => upcomingRow(home, o)).join("")}</div>`
          : emptyState({ title: "No lessons booked", body: "Add lessons from the calendar.", compact: true }), { id: "upcoming-lessons", head: '<a href="#/calendar">Calendar</a>' })}
      </div>
    </div>
    ${panel(`${ms("group")} My students ${hcount(home.students.length)}`, studentsTable(home), { id: "my-students", cls: "home-wide teacher-roster", head: '<a href="#/students">View all</a>' })}</div>`;
}
const missingRow = (home, o) => `<a class="row" href="${esc(classRecordHref(o))}"><div><b>${esc(nameOf(home, o.student))} · ${esc(lessonSubject(o).label)}</b><small>${esc(shortDate(o.date))} · ${esc(o.time || "Time not recorded")}</small></div><span class="write-notes">${ms("edit_note")}Write notes</span></a>`;
export const waitingCount = (home) =>
  home.classes.filter((c) => c.state === "handed_in" || c.publication === "draft" || needsUpdate(c)).length + home.missingWriteUps.length;

// ---------- Students and Lessons ----------
const lessonRow = (home, c, { student = true } = {}) =>
  `<a class="row" href="#/write/${esc(c.id)}" data-record="${esc(c.id)}"><div><b>${esc(c.title)}</b><small>${student ? meta("person", nameOf(home, c.student), nameOf(home, c.student)) : ""}${meta("event", shortDate(c.date), longDate(c.date))}${topicMeta(c.topic, c.title)}${c.questions.length ? meta("quiz", c.questions.length, plural(c.questions.length, "question")) : ""}${meta("attach_file", c.materials.length, plural(c.materials.length, "file"))}</small></div><span class="chips">${c.publication === "draft" ? draftChip() : ""}${stateChip(c)}</span>${chevron()}</a>`;

export function studentsPage(home) {
  const select = (name, label, choices) => `<label>${label}<select name="${name}">${choices.map(([value,text]) => `<option value="${esc(value)}">${esc(text)}</option>`).join("")}</select></label>`;
  root.innerHTML = `<div class="sec-h"><h1>Students</h1>${home.teachers ? iconButton("manage_accounts", "Manage teachers", { href: "#/teachers", small: false }) : ""}</div>
    <form class="box form" id="student-directory">
      <label>Find a student<input type="search" name="q" placeholder="Name or exact email address"></label>
      <div class="grid2">
      ${select("roster","Roster",[["all","All students"],["mine","My students"],["other","Outside my roster"]])}
      ${select("state","Account status",["", "Unclaimed", "Invited", "Claimed"].map(v => [v,v || "All statuses"]))}
      ${select("year","Year",[["","All years"],["none","Year not set"],...Array.from({length:12},(_,i)=>[i+1,`Year ${i+1}`])])}
      ${select("subject","Subject",[["","All subjects"],["none","No subjects"],...Object.entries(subjects).map(([k,v])=>[k,v.label])])}</div>
      <button class="btn" type="submit" data-track="teacher.directory_search">Search</button></form>
    <div id="directory-results" aria-live="polite"></div>
    ${home.user.managesFamily ? `<form id="add-student" class="box form"><p class="sub">Administrator</p><h2>Add a student</h2>
    <label>Student name<input name="name" maxlength="100" required></label>
    <label>Student email (optional)<input name="email" type="email" maxlength="254"></label>
    ${iconButton("person_add", "Create student profile", { type: "submit", primary: true, small: false })}</form>` : ""}`;
  const form = qs("#student-directory"), results = qs("#directory-results");
  let revision = 0;
  async function search() {
    const current = ++revision;
    const values = new FormData(form);
    try {
      const response = await api("students/directory?q=" + encodeURIComponent(values.get("q")));
      if (current !== revision) return;
      const rows = response.students.filter(s =>
        (values.get("roster") === "all" || s.assigned === (values.get("roster") === "mine")) &&
        (!values.get("state") || s.claimState === values.get("state")) &&
        (!values.get("year") || String(s.year || "none") === values.get("year")) &&
        (!values.get("subject") || (values.get("subject") === "none" ? !s.subjects.length : s.subjects.includes(values.get("subject")))));
      results.innerHTML = rows.length ? `<p>${plural(rows.length,"student")}</p>${studentsTable(home, rows)}` : emptyState({ art: "search", icon: "search_off", title: "No matches", body: "No students match this search." });
    } catch (error) { if (current === revision) results.textContent = error.message; }
  }
  form.onsubmit = event => { event.preventDefault(); search(); };
  form.onchange = event => { if (event.target.tagName === "SELECT") search(); };
  form.onsearch = search;
  search();
}
export function teachersPage(home) {
  root.innerHTML = `<div class="crumb"><a href="#/students">Students</a></div><h1>Teachers</h1>
    <form id="invite-teacher" class="sec form"><h2>Invite a teacher</h2>
      <label>Email address<input name="email" type="email" required maxlength="254"></label>
      <p class="hint-text">New teachers start with an empty roster. Assign students below.</p>
      <button class="btn" type="submit" data-track="teacher.invite_send">Send invitation</button>
    </form>${home.teachers.map(t => `<form class="sec form" data-teacher="${esc(t.id)}">
      <h2>${esc(t.name)}</h2><p>${esc(t.email)} · ${t.joined ? "Registered" : "Invited"}</p>
      <fieldset><legend>Assigned students</legend>${home.students.map(s => `<label class="check"><input type="checkbox" name="students" value="${esc(s.id)}" ${t.students.includes(s.id) ? "checked" : ""}>${esc(s.name)}</label>`).join("")}</fieldset>
      <div class="row-actions">${iconButton("save", "Save roster", { type: "submit", primary: true, small: false, attrs: 'value="students"' })}
      <button class="btn ghost" type="submit" value="disable" data-track="teacher.disable">Disable access</button></div></form>`).join("")}`;
}
// The student page reads as one column: a Details list of read-only rows, each with a pencil that opens a modal
// dialog holding that row's edit form (app.js opens it and shows a failed save inside it).
const editSheet = (id, title, body) => `<dialog id="${id}" class="edit-sheet" aria-labelledby="${id}-title" closedby="any">
  <header><h2 id="${id}-title">${esc(title)}</h2>${iconButton("close", "Close", { attrs: "data-close-dialog" })}</header>
  ${body}<p class="sheet-error" role="alert" data-sheet-error></p></dialog>`;
const detailRow = (label, value, sheet = "") =>
  `<div><dt>${esc(label)}</dt><dd><span class="prop-v">${value}</span>${sheet ? iconButton("edit", `Edit ${label.toLowerCase()}`, { attrs: `data-open-dialog="${sheet}"` }) : ""}</dd></div>`;
const notSet = (text = "Not set") => `<span class="muted">${esc(text)}</span>`;
// One line of icon facts: hours left, hours used, pending, paid (and, for the admin, the hourly rate).
function tuitionLine(balance, rate = "") {
  if (!balance) return `${notSet("No balance")} ${rate}`;
  const { purchasedHours, completedHours, paidCents, pendingHours = 0 } = balance;
  const remaining = Math.round((purchasedHours - completedHours) * 100) / 100;
  const status = remaining < 0 ? ["error", `${Math.abs(remaining)} h over`] : [remaining === 0 ? "warning" : "hourglass_top", `${remaining} h left`];
  return [
    meta(status[0], status[1], hoursLeftText(remaining)),
    meta("data_usage", `${completedHours} / ${purchasedHours} h`, `${completedHours} of ${plural(purchasedHours, "hour")} used`),
    pendingHours > 0 ? meta("pending_actions", `${pendingHours.toFixed(2)} h`, `${pendingHours.toFixed(2)} hours pending`) : "",
    paidCents == null ? "" : meta("payments", dollars(paidCents), `Total paid ${dollars(paidCents)}`),
    rate,
  ].join("");
}
const rateText = (s) => s.hourlyRateCents == null ? ""
  : s.hourlyRateIsDefault ? `${rateFact(s.hourlyRateCents, `Hourly rate ${hourlyRate(s.hourlyRateCents)} (default)`)}<small class="muted" aria-hidden="true">default</small>`
  : rateFact(s.hourlyRateCents);
const accountLine = (s) =>
  s.claimState === "Invited" && s.invitation ? esc(`Invited · invitation sent to ${s.invitation.email}`)
  : esc(`${s.claimState} · `) + (s.contactEmail ? esc(s.contactEmail) : notSet("No email"));
const dobText = (dob) => new Date(dob).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function studentPage(home, s) {
  const mine = home.classes.filter((c) => c.student === s.id);
  const mistakes = mistakesOf(mine).length;
  const admin = home.user.managesFamily;
  const details = admin ? [
    detailRow("Year and subjects", s.year ? enrolmentFacts(s) : notSet(), "enrolment-sheet"),
    detailRow("Student account", accountLine(s), "account-sheet"),
    detailRow("Parents", s.parents.length ? s.parents.map((p) => `<span class="prop-line">${esc(p.name)} · ${esc(p.state)}</span>`).join("") : notSet("No parents yet"), "parents-sheet"),
    detailRow("Family lookup", s.firstName ? esc(`${s.firstName} ${s.lastName} · ${s.dob ? dobText(s.dob) : "no date of birth"}`) : notSet(), "lookup-sheet"),
    detailRow("Tuition", tuitionLine(s.tuitionBalance, rateText(s)), "tuition-sheet"),
  ] : [detailRow("Tuition", tuitionLine(s.tuitionBalance))];
  const sheets = admin ? [
    editSheet("enrolment-sheet", "Year and subjects", enrolmentForm(s)),
    editSheet("account-sheet", "Student account", `<form id="student-contact" class="form"><p>Account status: ${esc(s.claimState)}</p>
        <label>Student email<input name="email" type="email" maxlength="254" value="${esc(s.contactEmail || "")}" ${s.claimState === "Unclaimed" ? "" : "readonly"}></label>
        ${s.claimState === "Unclaimed" ? iconButton("save", "Save email", { type: "submit", primary: true, small: false, text: "Save" }) : ""}</form>
      ${s.claimState === "Invited" && s.invitation ? `<div id="invite-family" class="form"><h3>Student invitation</h3>
        ${pendingInvite(s.invitation, { role: "student" })}</div>`
      : s.claimState !== "Claimed" ? `<form id="invite-family" class="form"><h3>Student invitation</h3>
        <label>Student email<input type="email" name="email" maxlength="254" value="${esc(s.contactEmail || "")}" required></label>
        ${iconButton("send", "Send invitation", { type: "submit", primary: true, small: false, text: "Send invitation", attrs: s.contactEmail ? "" : "disabled" })}
        <p role="status" data-invite-status></p>
      </form>` : ""}`),
    editSheet("parents-sheet", "Parents", `<div class="parents" data-parents>
        ${s.parents.length ? s.parents.map(parentRow).join("") : '<p class="hint-text">No parents yet.</p>'}
        <form id="add-parent" class="form"><h3>Add parent</h3>
          <label>Name<input name="name" maxlength="100" required></label>
          <label>Email <small>Optional</small><input name="email" type="email" maxlength="254"></label>
          <label>Phone <small>Optional</small><input name="phone" type="tel" maxlength="40"></label>
          ${iconButton("person_add", "Add parent", { type: "submit", primary: true, small: false, text: "Add parent" })}
          <p role="status" data-parent-status></p>
        </form></div>`),
    editSheet("lookup-sheet", "Family lookup details", `<form id="student-identity" class="form" data-student="${esc(s.id)}">
        <label>First name<input name="firstName" maxlength="100" value="${esc(s.firstName || "")}" required></label>
        <label>Last name<input name="lastName" maxlength="100" value="${esc(s.lastName || "")}" required></label>
        <p class="hint-text">These details let a parent or guardian request a link to this student. Only enter details you have authority to share. Give the family our <a href="https://stemina.com.au/privacy/#classes-and-family-access" target="_blank" rel="noopener">privacy notice</a>.</p>
        <label>Date of birth${dateField({ name: "dob", value: s.dob || "", required: true })}</label>
        ${iconButton("save", "Save lookup details", { type: "submit", primary: true, small: false, text: "Save" })}</form>`),
    editSheet("tuition-sheet", "Tuition", `<form id="tuition-balance" class="form">
        <div class="grid2">
          <label data-unit="h">Hours purchased<input name="purchasedHours" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(s.tuitionBalance?.purchasedHours ?? "")}" required></label>
          <label data-unit="h">Extra hours used<span class="sr"> in hours</span><input name="completedHours" type="number" inputmode="decimal" min="0" step="0.01" aria-describedby="tuition-hours-hint" value="${esc(s.tuitionBalance?.manualAdjustmentHours ?? "")}" required></label>
        </div>
        <p class="hint" id="tuition-hours-hint">${ms("info")}<span>Lessons are counted automatically.</span></p>
        <div class="grid2">
          <label data-prefix="$">Total paid<span class="sr"> in dollars</span><input name="paid" type="number" inputmode="decimal" min="0" step="0.01" value="${s.tuitionBalance?.paidCents == null ? "" : esc(s.tuitionBalance.paidCents / 100)}"></label>
          <label data-prefix="$" data-unit="/h">Hourly rate<span class="sr"> in dollars per hour</span><input name="hourlyRate" type="number" inputmode="decimal" min="0.01" max="10000" step="0.01" placeholder="70" aria-describedby="tuition-rate-hint" value="${s.hourlyRateIsDefault ? "" : esc(s.hourlyRateCents / 100)}"></label>
        </div>
        <p class="hint" id="tuition-rate-hint">${ms("visibility_off")}<span>Blank means $70. Students never see the rate.</span></p>
        ${iconButton("save", "Save balance", { type: "submit", primary: true, small: false, text: "Save" })}</form>`),
  ] : [];
  root.innerHTML = `<div class="narrow"><div class="crumb"><a href="#/students">Students</a>${ms("chevron_right")}<span>${esc(s.name)}</span></div>
    <div class="sec-h title-row"><div><h1>${esc(s.name)}</h1>${s.year ? `<p class="sub" data-enrolment>${enrolmentFacts(s)}</p>` : ""}</div>${iconButton("add", `Write up a lesson with ${s.name}`, { href: `#/new/${s.id}`, primary: true, small: false })}</div>
    <section class="sec" data-details><h2>Details</h2><dl class="props">${details.join("")}</dl></section>
    <section class="sec"><h2>Classes ${hcount(mine.length)}</h2>${mine.length ? `<div class="rows">${mine.map((c) => lessonRow(home, c, { student: false })).join("")}</div>` : emptyState({ title: "No lessons yet", body: "Lessons you write up for this student appear here.", compact: true })}</section>
    <section class="sec" data-mistakes><h2>Mistakes ${hcount(mistakes)}</h2>${mistakesView(mine, (c) => `#/write/${c.id}`, 3)}</section>
    <section class="sec"><h2>Subject topics</h2><div class="rows">${s.subjects.map(key =>
      `<a class="row" href="#/students/${esc(s.id)}/topics/${esc(key)}"><b>${esc(subjectOf(key).label)}</b>${chevron()}</a>`).join("")}</div></section>
    <section class="sec"><h2>Homework cadence</h2><div class="rows"><a class="row" href="#/students/${esc(s.id)}/cadences" data-cadence-link>${ms("event_repeat")}<b>Recurring homework</b>${chevron()}</a></div></section>
    ${sheets.join("")}</div>`;
}
// ---------- Homework cadences ----------
// A student's recurring homework: which days and time it is set, in which timezone, and how many bank questions.
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const cadenceSummary = (c) =>
  `${c.config.daysOfWeek.map((d) => WEEKDAYS[d - 1]).join(" & ")} at ${c.config.publishTime} (${c.config.timezone})`;
function cadenceRow(c) {
  return `<div class="row" data-cadence="${esc(c.id)}" data-paused="${c.paused}">
    <div><b>${esc(c.config.title)}</b><small>
      ${meta("event_repeat", cadenceSummary(c))}
      ${meta("quiz", plural(c.config.questionCount, "question"))}
      ${meta("calendar_today", "from " + shortDate(c.startsOn), "Starts " + longDate(c.startsOn))}
      ${c.endsOn ? meta("event_busy", "until " + shortDate(c.endsOn), "Ends " + longDate(c.endsOn)) : ""}
    </small></div>
    <span class="chips"><span class="st">${ms(c.paused ? "pause_circle" : "check_circle")}${c.paused ? "Paused" : "Active"}</span></span>
    <button class="btn ghost sm" type="button" data-track="cadence.pause_toggle" data-cadence-pause="${esc(c.id)}" data-paused="${c.paused}">${c.paused ? "Resume" : "Pause"}</button>
  </div>`;
}
export async function cadencesPage(home, s) {
  const { cadences } = await api("cadences?student=" + encodeURIComponent(s.id));
  const enrolled = s.subjects || [];
  root.innerHTML = `<div class="crumb"><a href="#/students">Students</a>${ms("chevron_right")}<a href="#/students/${esc(s.id)}">${esc(s.name)}</a>${ms("chevron_right")}<span>Homework cadence</span></div>
    <div class="sec-h"><h1>Homework cadence</h1></div>
    <section class="sec"><h2>Scheduled for ${esc(s.name)}</h2>
      <div class="rows" data-cadences>${cadences.length ? cadences.map(cadenceRow).join("") : emptyState({ title: "No homework cadence yet", body: "Recurring homework you set up appears here.", compact: true })}</div>
    </section>
    ${enrolled.length ? `<form id="create-cadence" class="sec form" data-student="${esc(s.id)}" data-subject="${enrolled.length === 1 ? esc(enrolled[0]) : ""}"><h2>New cadence</h2>
      <div class="cadence-fields">
        ${enrolled.length > 1 ? `<label>Subject<select name="subject" required>${enrolled.map((key) => `<option value="${esc(key)}">${esc(subjects[key]?.label || key)}</option>`).join("")}</select></label>` : ""}
        <fieldset class="weekday-picks"><legend>Days</legend>${WEEKDAYS.map((day, i) =>
          `<label class="check"><input type="checkbox" name="daysOfWeek" value="${i + 1}">${day}</label>`).join("")}</fieldset>
        <label>Publish time<input name="publishTime" type="time" value="08:00" required></label>
      </div>
      ${iconButton("event_repeat", "Create cadence", { type: "submit", primary: true, small: false, text: "Create cadence" })}
    </form>` : emptyState({ title: "No subjects enrolled", body: "Enrol this student in a subject before setting a homework cadence.", compact: true })}`;
}
export function readCadenceForm(form) {
  const f = new FormData(form);
  return {
    student: form.dataset.student, subject: f.get("subject") || form.dataset.subject, title: "",
    daysOfWeek: f.getAll("daysOfWeek").map(Number), publishTime: f.get("publishTime"), timezone: "Australia/Adelaide",
    questionCount: 5, startsOn: today(), endsOn: null,
  };
}

// A parent profile the tutor created; it can be invited by email until a parent claims it.
function parentRow(p) {
  return `<div class="parent" data-parent="${esc(p.id)}"><p><b>${esc(p.name)}</b> · ${esc(p.state)}</p>
    ${p.email ? `<p class="hint-text">${esc(p.email)}</p>` : ""}${p.phone ? `<p class="hint-text">${esc(p.phone)}</p>` : ""}
    ${p.state === "Invited" && p.invitation ? pendingInvite(p.invitation, { role: "parent", parent: p.id })
    : p.state !== "Claimed" ? `<form id="invite-parent-${esc(p.id)}" class="form invite-parent" data-invite-parent="${esc(p.id)}">
      <label><span class="sr">Email for ${esc(p.name)}</span><input type="email" name="email" maxlength="254" value="${esc(p.email)}" placeholder="Parent email" required></label>
      ${iconButton("send", "Send invitation", { type: "submit", primary: true, small: false, text: "Send" })}
      <p role="status" data-invite-status></p></form>` : ""}</div>`;
}
// A pending invitation has one live link. The tutor revokes it, which disables the link, before sending another.
const sentTime = ms => new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Adelaide", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(ms);
function pendingInvite({ email, expires }, { role, parent = "" }) {
  return `<p>Invitation sent to <b>${esc(email)}</b></p>
    <p class="hint-text">Expires ${esc(sentTime(expires))}. Revoke it to send a new invitation.</p>
    ${iconButton("block", "Revoke invitation", { action: "revoke-invite", text: "Revoke invitation", attrs: `data-role="${role}" data-parent="${esc(parent)}" data-email="${esc(email)}"` })}`;
}
// Only the tutor sets a student's year and subjects; lessons and time slots can then use those subjects.
function enrolmentForm(s) {
  return `<form id="enrolment" class="form enrol-form">
    ${s.year ? "" : `<p class="hint" data-enrol-prompt>${ms("info")}<span>Choose ${esc(s.name)}’s year and subjects. These subjects will be available when you schedule or write up a lesson.</span></p>`}
    <label>Year<input name="year" type="number" min="1" max="12" value="${esc(s.year ?? "")}" required></label>
    <fieldset class="subject-picks"><legend>Subjects</legend>${Object.entries(subjects).map(([key, sub]) => `<label class="check"><input type="checkbox" name="subjects" value="${esc(key)}" ${s.subjects.includes(key) ? "checked" : ""}>${ms(sub.icon)}${esc(sub.label)}</label>`).join("")}</fieldset>
    <div class="row-actions">${iconButton("save", "Save year and subjects", { type: "submit", primary: true, small: false, text: "Save" })}</div>
  </form>`;
}
export async function saveEnrolment(form, student) {
  const f = new FormData(form);
  await api(`students/${encodeURIComponent(student)}/enrolment`, { year: Number(f.get("year")), subjects: f.getAll("subjects") });
}

let query = "", statusFilter = "", studentFilter = "";
const statusOptions = [
  ["draft", "Draft"], ["none", "No homework"], ["todo", "To do"], ["overdue", "Overdue"],
  ["handed_in", "Handed in"], ["marked", "Marked"],
];
// Lessons prepared ahead of time. Only the teacher sees them until one is scheduled on a student's timetable.
const preparedRow = (home, c) => {
  const questions = c.questions.length ? c.questions : c.homeworkDraft?.questions || [];
  const who = c.student ? nameOf(home, c.student) : "Unassigned";
  return `<div class="prepared-row" data-prepared-row="${esc(c.id)}"><a class="row" href="#/write/${esc(c.id)}" data-record="${esc(c.id)}"><div><b>${esc(c.title || "Untitled lesson")}</b><small>${meta("person", who, who)}${meta(subjectOf(c.subject).icon, subjectOf(c.subject).label)}${questions.length ? meta("quiz", questions.length, plural(questions.length, "question")) : ""}${c.materials.length ? meta("attach_file", c.materials.length, plural(c.materials.length, "file")) : ""}${meta("lock", "Not scheduled", "Only you can see this lesson")}</small></div>${chevron()}</a>
    ${iconButton("event", "Schedule", { href: `#/schedule/${c.id}`, text: "Schedule", small: true })}</div>`;
};
const preparedSection = (home) => `<section class="sec prepared" data-prepared-list><div class="sec-h"><h2>Prepared lessons ${hcount(home.prepared.length)}</h2>${iconButton("edit_note", "Prepare a lesson", { href: "#/prepare", text: "Prepare a lesson", small: true, attrs: 'data-prepare="true"' })}</div>
  <p class="sub">${meta("lock", "Only you can see these until you schedule one on a student's timetable.")}</p>
  ${home.prepared.length ? `<div class="rows">${home.prepared.map((c) => preparedRow(home, c)).join("")}</div>` : emptyState({ title: "Nothing prepared yet", body: "Plan the next class before you know its time.", compact: true })}</section>`;

// Choose a time for a prepared lesson: attach it to a planned class of the student, or add a one-off class. Scheduling
// shares the lesson with the student and their family; unscheduling takes it back.
export function schedulePage(home, c) {
  const upcoming = (id) => (home.schedule || []).filter((o) => o.student === id && !o.cancelled && !o.record && o.time && o.date >= today() && (!o.subject || o.subject === c.subject));
  const students = home.students.filter((s) => (s.subjects || []).includes(c.subject));
  const subject = subjectOf(c.subject);
  root.innerHTML = `<div class="crumb"><a href="#/lessons">Classes</a>${ms("chevron_right")}<a href="#/write/${esc(c.id)}">${esc(c.title || "Prepared lesson")}</a>${ms("chevron_right")}<span>Schedule</span></div>
    <div class="sec-h title-row"><div><h1>Schedule “${esc(c.title || "Untitled lesson")}”</h1><p class="sub">${meta(subject.icon, subject.label)}</p></div></div>
    <form id="prepared-schedule" class="box form" data-record="${esc(c.id)}" data-fixed-student="${esc(c.student || "")}">
      ${c.student ? `<label>Student<input value="${esc(nameOf(home, c.student))}" disabled></label>`
        : `<label>Student<select name="student" required><option value="">Choose a student</option>${students.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</select></label>`}
      <fieldset class="when"><legend>When</legend>
        <label class="check"><input type="radio" name="mode" value="attach">Use a planned class</label>
        <label><span class="sr">Planned class</span><select name="slot"></select></label>
        <label class="check"><input type="radio" name="mode" value="new">Add a class at a new time</label>
        <div class="grid3">
          <label>Date${dateField({ name: "date", min: today() })}</label>
          <label>Start time<input name="time" type="time"></label>
          <label data-unit="min">Length<span class="sr"> in minutes</span><input name="minutes" type="number" min="15" max="600" value="${esc(c.minutes ?? 60)}"></label>
        </div>
      </fieldset>
      ${c.materials.length ? `<fieldset class="share"><legend>Files to share <small>Private unless ticked</small></legend>${c.materials.map((f) => `<label class="check"><input type="checkbox" name="material-id" value="${esc(f.id)}" data-review-reason="${esc(f.reviewReason || "")}" ${f.staffOnly ? "" : "checked"}>${esc(materialLabel(f))}${reviewLabel(f.reviewReason)}</label>`).join("")}</fieldset>` : ""}
      <p class="hint-text">${c.notes?.trim() ? "" : "Add teacher notes first; they tell the family what the class covers. "}The student and their parents will see this lesson as soon as it is scheduled.</p>
      ${iconButton("event", "Schedule lesson", { type: "submit", primary: true, small: false, text: "Schedule lesson" })}
      <p role="status" data-schedule-status></p>
    </form>`;
  const form = qs("#prepared-schedule");
  const sync = () => {
    const id = c.student || form.elements.student.value;
    const options = upcoming(id);
    form.elements.slot.innerHTML = options.length
      ? options.map((o) => `<option value="${esc(o.slot + "|" + o.key)}">${esc(longDate(o.date))} · ${esc(clock(o.time))} · ${o.minutes} min</option>`).join("")
      : `<option value="">No planned classes${id ? " for this student" : ""}</option>`;
    form.elements.mode.value = options.length ? "attach" : "new";
    toggle();
  };
  const toggle = () => {
    const mode = form.elements.mode.value;
    form.elements.slot.disabled = mode !== "attach";
    for (const name of ["date", "time", "minutes"]) form.elements[name].disabled = mode !== "new";
    form.elements.date.required = form.elements.time.required = mode === "new";
  };
  form.addEventListener("change", (e) => {
    if (e.target.name === "student") sync();
    else if (e.target.name === "mode") toggle();
  });
  sync();
}
export async function scheduleAction(form, home) {
  const f = new FormData(form);
  const mode = f.get("mode");
  const student = form.dataset.fixedStudent || f.get("student");
  if (!student) throw Error("Choose a student.");
  const boxes = [...form.querySelectorAll("input[name=material-id]")].filter((b) => b.checked);
  if (boxes.some((b) => isReview(b.dataset.reviewReason)) && !window.confirm("Share the selected teacher-review materials with this student and their family?")) return null;
  const when = mode === "attach"
    ? (([slot, key]) => ({ slot, key }))(String(f.get("slot") || "|").split("|"))
    : { date: f.get("date"), time: f.get("time"), minutes: Number(f.get("minutes")) || 60 };
  if (mode === "attach" && !when.slot) throw Error("Choose a planned class, or add a class at a new time.");
  await api(`classes/${encodeURIComponent(form.dataset.record)}/schedule`, {
    student, ...when, materialIds: boxes.map((b) => b.value),
    reviewMaterialIds: boxes.filter((b) => isReview(b.dataset.reviewReason)).map((b) => b.value),
  });
  return `Scheduled. ${nameOf(home, student)} and their family can now see it.`;
}
export async function unscheduleAction(id) {
  if (!window.confirm("Return this lesson to Prepared lessons? The student and their family will no longer see it.")) return false;
  await api(`classes/${encodeURIComponent(id)}/unschedule`, {});
  return true;
}

export function lessonsPage(home) {
  root.innerHTML = `<div class="sec-h title-row"><h1>Classes</h1>${iconButton("add", "Write up a lesson", { href: "#/new", primary: true, small: false, attrs: 'data-new="true"' })}</div>
    ${preparedSection(home)}
    <div class="toolbar" aria-label="Lesson filters">
      <label class="search-field">${ms("search")}<span class="sr">Search</span><input id="search" type="search" placeholder="Title, student or note" value="${esc(query)}"></label>
      ${home.students.length > 1 ? `<label>${ms("person")}<span class="sr">Student</span><select id="filter"><option value="">All students</option>${home.students.map((s) => `<option value="${esc(s.id)}" ${studentFilter === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>` : ""}
      <label>${ms("filter_list")}<span class="sr">Status</span><select id="status-filter"><option value="">All statuses</option>${statusOptions.map(([v, l]) => `<option value="${v}" ${statusFilter === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    </div>
    <div id="list" class="rows"></div>`;
  const list = () => {
    query = qs("#search").value.trim();
    statusFilter = qs("#status-filter").value;
    studentFilter = qs("#filter")?.value || "";
    const q = query.toLowerCase();
    const items = home.classes.filter((c) =>
      (!q || [c.title, c.notes, c.next, c.covered, c.topic, nameOf(home, c.student)].join(" ").toLowerCase().includes(q)) &&
      (!studentFilter || studentFilter === c.student) &&
      (!statusFilter || (statusFilter === "draft" ? c.publication === "draft" : c.state === statusFilter)));
    const missing = home.missingWriteUps.filter(o => !statusFilter && (!studentFilter || o.student === studentFilter) &&
      [nameOf(home, o.student), lessonSubject(o).label, o.date].join(" ").toLowerCase().includes(q));
    qs("#list").innerHTML = missing.map(o => missingRow(home, o)).join("") + items.map((c) => lessonRow(home, c)).join("") ||
      (home.classes.length || home.missingWriteUps.length
        ? emptyState({ art: "search", icon: "search_off", title: "No matches", body: "No lessons match these filters." })
        : emptyState({ art: "lessons", icon: "menu_book", title: "No lessons yet", body: "Lessons appear here once you write them up.", action: '<a class="btn sm" href="#/new">Write up a lesson</a>' }));
  };
  ["#search", "#filter", "#status-filter"].forEach((s) => qs(s)?.addEventListener("input", list));
  list();
}

// ---------- Library ----------
let libraryStudent = "";
export const setLibraryStudent = (id) => (libraryStudent = id);
const reviewLabel = (reason) =>
  isReview(reason) ? `<span class="review-reason">${ms("lock")}${reviewReasons[reason]}, kept private unless you tick it</span>` : "";

const bankExample = `---
subject: math
year: 11
topic: Index laws
title: Powers
---

## Q1 {id=square type=single marks=1}
Which expression equals 16?

- [x] $4^2$
- [ ] $4^3$

::: solution
Multiplying 4 by itself gives 16.
:::
`;
const importQuestions = `<details class="sec panel-d"><summary data-track="teacher.import_questions">Import questions</summary><form id="import-questions" class="form">
  ${fileUpload({ id: "question-file", name: "file", label: "Question file", hint: "Markdown (.md) · up to 300 KB · required", accept: ".md,text/markdown", required: true })}
  <p class="hint-text">A file with the same name replaces your previous copy.</p>
  <div class="row-actions"><a class="btn ghost ib" aria-label="Download example" title="Download example" download="powers.md" href="data:text/markdown;charset=utf-8,${encodeURIComponent(bankExample)}">${ms("download")}</a>${iconButton("upload", "Import questions", { type: "submit", primary: true, small: false })}</div>
  <p role="status" data-import-result></p></form></details>`;
const fileSearch = '<label class="file-search">Find a file<input type="search" placeholder="Filename or folder"></label>';
function filterFiles(container, field) {
  const query = field.value.trim().toLowerCase();
  let matches = 0;
  for (const row of container.querySelectorAll("[data-library-path]")) {
    row.hidden = !row.dataset.libraryPath.toLowerCase().includes(query);
    if (!row.hidden) matches++;
  }
  for (const group of container.querySelectorAll(".lib-group"))
    group.hidden = !group.querySelector("[data-library-path]:not([hidden])");
  container.querySelector("[data-no-match]").hidden = !query || !!matches;
}
root.addEventListener("input", event => {
  if (event.target.matches(".file-search input")) filterFiles(event.target.closest("[data-file-search]"), event.target);
});
const noMatch = `<div data-no-match hidden>${emptyState({ title: "No matches", body: "No files match your search.", compact: true })}</div>`;

export async function libraryPage(home) {
  const s = home.students.find((x) => x.id === libraryStudent) || home.students[0];
  if (!s) return (root.innerHTML = `<h1>Library</h1>${emptyState({ art: "people", icon: "group", title: "No students yet", body: "Lesson materials appear here once a student is assigned to you." })}${importQuestions}`);
  const switcher = home.students.length > 1
    ? `<div class="seg" role="group" aria-label="Student">${home.students.map((x) => `<button type="button" data-action="library:${esc(x.id)}" aria-pressed="${x.id === s.id}">${esc(x.name)}</button>`).join("")}</div>`
    : "";
  root.innerHTML = `<div class="sec-h title-row"><h1>Library</h1>${switcher}</div><p class="hint-text">${esc(s.name)}'s lesson materials. Attach them from a lesson write-up.</p>${importQuestions}<div data-file-search>${fileSearch}<div id="library-browse">${status("hourglass_top", "Loading")}</div>${noMatch}</div>`;
  let files;
  try {
    files = (await api(`library?student=${encodeURIComponent(s.id)}`)).files || [];
  } catch (error) {
    return (qs("#library-browse").innerHTML = status("error", error.message));
  }
  const groups = new Map();
  for (const f of files) {
    const key = f.classKey || `${f.subject}/${f.date}`;
    if (!groups.has(key)) groups.set(key, { subject: f.subject, date: f.date, files: [] });
    groups.get(key).files.push(f);
  }
  qs("#library-browse").innerHTML = groups.size
    ? [...groups.values()].sort((a, b) => String(b.date).localeCompare(String(a.date))).map((g) => `<section class="sec lib-group"><div class="sec-h"><h2>${esc(g.subject || "Materials")}</h2><span class="sub">${g.date ? meta("event", shortDate(g.date), longDate(g.date)) : ""}${meta("description", g.files.length, plural(g.files.length, "file"))}</span></div>
        <div class="files">${g.files.map((f) => `<div data-library-path="${esc(f.path)}">${fileRow(null, { ...f, type: f.mime }, { libraryUrl: `/api/library/${encodeURIComponent(s.id)}/files/${encodeURIComponent(f.id)}`, lesson: meta("", (f.relativePath || f.path).split("/").slice(0, -1).join("/")), extra: reviewLabel(f.reason) })}</div>`).join("")}</div></section>`).join("")
    : emptyState({ art: "files", icon: "folder_open", title: "No files yet", body: "Publishable lesson materials for this student appear here." });
  filterFiles(qs("#library-browse").parentElement, qs(".file-search input"));
}

// ---------- Write up a lesson ----------
// One Topic field holds the title. The structured topic (topic order, bank ranking) is the value when it is one of the
// student's suggested topics for the subject; an untouched title keeps the record's own topic; free text has none.
const lessonTopic = (title, c) => {
  const value = String(title || "").trim();
  if ([...qs("#lesson-topics").options].some((o) => o.value === value)) return value;
  return c && value === String(c.title || "").trim() ? c.topic || "" : "";
};
const lessonFields = (c, open = false) => `
  <div class="grid3">
    <label>Topic<input name="title" list="lesson-topics" required maxlength="160" value="${esc(c.title || "")}" placeholder="Choose or enter a topic"></label><datalist id="lesson-topics"></datalist>
    ${open ? "" : `<label>Date${dateField({ name: "date", value: c.date || "", required: true, readonly: Boolean(c.calendarLinked) })}</label>`}
    <label data-unit="min">Length<span class="sr"> in minutes</span><input name="minutes" type="number" min="1" max="600" value="${esc(c.minutes ?? "")}"></label>
  </div>
  <fieldset class="family-notes"><legend>Shared with the family</legend><label>What we covered<textarea name="covered">${esc(c.covered || "")}</textarea></label>
  <label>Teacher notes<textarea name="notes" placeholder="What did the student understand or demonstrate?">${esc(c.notes || "")}</textarea></label>
  <label>Before next lesson<textarea name="next" placeholder="What should happen before the next lesson?">${esc(c.next || "")}</textarea></label></fieldset>
  <div class="private"><label>${ms("lock")}Private note <small>Only you can see this note.</small><textarea name="privateNote">${esc(c.privateNote || "")}</textarea></label></div>`;

function shareRow(c, f, { draft }) {
  const label = materialLabel(f);
  // A prepared lesson shares nothing until it is scheduled, and the schedule page asks which files to share.
  const checked = !f.staffOnly || (draft && !c.prepared && !isReview(f.reviewReason));
  const box = `<label class="share-toggle">
    <input type="checkbox" name="material-id" value="${esc(f.id)}" data-review-reason="${esc(f.reviewReason || "")}" data-was-published="${!f.staffOnly}" ${checked ? "checked" : ""} aria-label="Share ${esc(label)} with the family" title="Share with the family">
    <span class="share-on">${ms("visibility")}</span><span class="share-off">${ms("lock")}</span>
    <span class="share-tooltip" aria-hidden="true"></span>
  </label>`;
  return `<div class="share-row">${box}${fileRow(c, f, { extra: reviewLabel(f.reviewReason) })}</div>`;
}

function homeworkSection(c) {
  if (c.state !== "none") {
    const action = c.state === "handed_in"
      ? iconButton("grading", "Mark homework", { href: `#/mark/${c.id}`, primary: true, small: false })
      : c.state === "marked" ? iconButton("grading", "Open marked homework", { href: `#/mark/${c.id}`, small: false }) : "";
    const list = c.questions.map((q, i) => `<div class="row" data-question="${i}"><div><b class="q-line"><span class="num">${i + 1}.</span>${richText(q.prompt, "prompt")}</b><small>${q.options?.length ? meta(kindIcons[q.kind], q.options.length, `${kinds[q.kind]}, ${plural(q.options.length, "choice")}`) : meta(kindIcons[q.kind], "", kinds[q.kind])}${q.parts?.length ? meta("format_list_numbered", q.parts.length, plural(q.parts.length, "part")) : ""}${q.solution || q.answer || q.parts?.some((p) => p.solution || p.answer) ? meta("lightbulb", "", "Has a correct answer or solution") : ""}</small></div><span class="mark num" title="${plural(q.marks, "mark")}">${q.marks}</span></div>`).join("");
    return `<div class="sec-h"><h2>${esc((c.assessmentType || "homework").toUpperCase())}</h2>${stateChip(c)}</div>
      ${c.questions.length ? `<p class="sub">${meta("quiz", c.questions.length, plural(c.questions.length, "question"))}${meta("grade", totalMarks(c), plural(totalMarks(c), "mark"))}</p>
      <div class="rows">${list}</div>${iconButton("download", "Download question PDF", { action: "worksheet", small: false })}` : '<p class="sub">Students submit files for this homework.</p>'}
      <form id="hw-form" class="form"><label>Due (end of day, Adelaide)${dateField({ name: "due", value: c.due || "" })}</label></form>
      ${action ? `<div class="row-actions">${action}</div>` : ""}`;
  }
  return `<div class="sec-h"><h2>Homework</h2><span class="st draft" role="img" aria-label="Homework not set" title="Homework not set">${ms("edit_note")}</span></div>
    <form id="hw-form" class="form">${assessmentFields(c.homeworkDraft)}<div id="editors"></div>
      <div class="row-actions">${iconButton("add", "Add a question", { action: "add" })}${iconButton("inventory_2", "Add from the question bank", { attrs: 'data-bank-open aria-expanded="false" aria-controls="bank-panel"' })}</div>
      <div id="bank-panel" class="bank" hidden></div>
      <label>Due (end of day, Adelaide)${dateField({ name: "due", value: c.due || "" })}</label></form>`;
}

let previewAs = "parent";
let preview = () => {};
export function setPreviewAs(who) {
  previewAs = who;
  for (const b of root.querySelectorAll("[data-action^='preview:']")) b.setAttribute("aria-pressed", String(b.dataset.action === `preview:${who}`));
  preview();
}
export const refreshPreview = () => {
  refreshBankButtons();
  preview();
};

export function writeUp(home, c, presetStudent, preset = {}) {
  const isNew = !c;
  if (isNew) {
    const student = preset.prepared ? home.students.find((s) => s.id === presetStudent)?.id || "" : home.students.find((s) => s.id === presetStudent)?.id || home.students[0]?.id;
    const date = /^\d{4}-\d\d-\d\d$/.test(preset.date || "") ? preset.date : today();
    const minutes = Number(preset.minutes) || null;
    const subject = Object.hasOwn(subjects, preset.subject || "") ? preset.subject : "";
    c = { student, date, minutes, subject, calendarLinked: Boolean(preset.slot), materials: [], questions: [], publication: "draft", state: "none", answered: 0, ...(preset.prepared ? { prepared: true } : {}) };
  }
  // A prepared lesson not yet on a timetable has no date and may have no student; only its teacher can see it.
  const open = Boolean(c.prepared) && !c.calendarLinked;
  const pick = isNew || open;
  if (!c.student && !c.prepared) return (root.innerHTML = `<h1>Write up a lesson</h1>${emptyState({ art: "people", icon: "group", title: "No students yet", body: "Students appear here once they are assigned to you." })}`);
  const draft = c.publication === "draft";
  const name = c.student ? nameOf(home, c.student) : "Unassigned";
  const studentField = pick
    ? `<label>Student<select name="student" ${preset.slot && c.subject ? "disabled" : ""}>${open ? `<option value="" ${c.student ? "" : "selected"}>Unassigned (choose when scheduling)</option>` : ""}${home.students.map((s) => `<option value="${esc(s.id)}" ${s.id === c.student ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>`
    : `<label>Student<input value="${esc(name)}" disabled></label>`;
  // A new lesson uses one of the student's enrolled subjects (prefilled from a calendar lesson).
  const subjectOptions = (studentId, chosen) => {
    const enrolled = studentId ? home.students.find((s) => s.id === studentId)?.subjects || [] : open ? Object.keys(subjects) : [];
    if (!enrolled.length) return '<option value="">Set enrolled subjects first</option>';
    return enrolled.map((key) => `<option value="${esc(key)}" ${key === chosen ? "selected" : ""}>${esc(subjectOf(key).label)}</option>`).join("");
  };
  const subjectField = pick ? `<label>Subject<select name="subject" ${preset.slot && c.subject ? "disabled" : ""} required>${subjectOptions(c.student, c.subject)}</select></label>` : "";
  const attached = c.materials.length
    ? `<div class="files share-list">${c.materials.map((f) => shareRow(c, f, { draft })).join("")}</div>`
    : isNew ? "" : emptyState({ title: "No files attached", body: "Add files from the library or upload one.", compact: true });
  const publishLabel = draft ? "Publish to family" : "Update published lesson";
  const canWithdraw = !draft && ["Class notes", "Assigned"].includes(c.status) && !c.answered;
  const banner = open
    ? `<p class="hint prepared-note" data-prepared-note>${ms("lock")}<span>Prepared lesson. Only you can see it. Students and parents see it once you schedule it on a student's timetable.</span></p>`
    : c.prepared && c.calendarLinked
      ? `<p class="hint prepared-note" data-prepared-note>${ms("event_available")}<span>Scheduled for ${esc(longDate(c.date))}${c.scheduled?.time ? ` at ${esc(clock(c.scheduled.time))}` : ""}. ${esc(name)} and their family can see it. Unschedule it to make it teacher-only again.</span></p>` : "";
  root.innerHTML = `<div class="narrow editor" data-subject="${esc(c.subject)}"><div class="crumb"><a href="#/lessons">Classes</a>${ms("chevron_right")}<span>${isNew ? "New" : esc(name)}</span></div>
    <div class="sec-h title-row"><div><h1>${open ? (isNew ? "Prepare a lesson" : esc(c.title || "Prepared lesson")) : isNew ? "Write up a lesson" : `Lesson with ${esc(name)}`}</h1>${isNew ? (c.subject ? `<p class="sub">${meta(subjectOf(c.subject).icon, subjectOf(c.subject).label)}</p>` : "") : `<p class="sub">${meta("event", shortDate(c.date), longDate(c.date))}</p>`}</div><span class="chips">${draft ? draftChip() : ""}${stateChip(c)}</span></div>
    ${banner}
    <div class="write" data-write="${esc(c.id || "new")}">
      <form id="write" class="form" data-prepared="${open ? 1 : ""}" data-slot="${esc(preset.slot || "")}" data-key="${esc(preset.key || "")}">${pick ? `<div class="grid2">${studentField}${subjectField}</div>` : studentField}${lessonFields(c, open)}</form>
      <details class="preview">
        <summary data-track="teacher.preview_family">${ms("visibility")}Preview what the family sees</summary>
        <div class="preview-h"><h2 id="preview-who">Family visibility</h2><div class="preview-switch" role="group" aria-label="Preview as">
          ${iconButton("group", "Parent preview", { action: "preview:parent", small: false, attrs: `aria-pressed="${previewAs === "parent"}"` })}
          ${iconButton("school", "Student preview", { action: "preview:student", small: false, attrs: `aria-pressed="${previewAs === "student"}"` })}
        </div></div>
        <article class="box report" data-preview aria-live="polite"></article>
      </details>
    </div>
      <section class="sec form" id="files-section"><div class="sec-h"><h2>Class materials</h2><div class="row-actions">${iconButton("folder_open", "Add from library", { action: "toggle:library-panel", small: false })}${iconButton("upload", "Upload a file", { action: "toggle:upload-panel", small: false })}</div></div>
        ${c.materials.length ? `<p class="sub share-legend">${meta("visibility", "Shared on publish")}${meta("lock", "Private")}</p>` : ""}
        ${attached}
        <div id="library-panel" data-file-search ${isNew ? "" : "hidden"}>${fileSearch}<div id="library-files" class="library-list"></div>${noMatch}</div>
        <div id="upload-panel" hidden>
          ${fileUpload({ id: "lesson-upload", name: "upload", label: "Upload a lesson file", hint: "Documents, images or videos · up to 256 MB", accept: ".mp4,.webm,.mov,.png,.jpg,.jpeg,.webp,.pdf,.md,.txt,.csv,.doc,.docx,.xlsx,.ppt,.pptx" })}
          <label>Caption<input name="upload-caption" maxlength="500" placeholder="What should the student see?"></label>
        </div>
      </section>
      ${isNew ? "" : sectionsPanel(c)}
      <section class="sec" id="homework-section">${homeworkSection(c)}</section>
    <div class="action-bar">
      ${open ? `${iconButton("save", "Save prepared lesson", { action: "write:save", text: "Save prepared lesson", small: false })}
        ${isNew ? "" : iconButton("event", "Schedule", { href: `#/schedule/${c.id}`, text: "Schedule…", primary: true, small: false })}` : `
      ${c.prepared && canWithdraw ? iconButton("event_busy", "Unschedule lesson", { action: "unschedule", text: "Unschedule", small: false }) : ""}
      ${canWithdraw ? iconButton("undo", "Unpublish lesson", { action: "withdraw", text: "Unpublish", small: false }) : ""}
      ${draft ? iconButton("save", "Save draft", { action: "write:save", small: false }) : ""}
      ${!draft || isNew || c.state !== "none" ? "" : iconButton("assignment_add", "Set homework", { action: "write:homework", text: "Set homework", small: false })}
      ${c.state === "none" ? iconButton("attach_file", "Publish file homework", { action: "write:file-homework", text: "Publish file homework", small: false }) : ""}
      ${iconButton("send", publishLabel, { text: publishLabel, action: "write:publish", primary: true, small: false })}`}
    </div></div>`;

  for (const textarea of root.querySelectorAll("#write textarea")) markdownField(textarea);
  const uploadInput = qs('[name="upload"]');
  uploadInput.addEventListener("change", () => {
    const file = uploadInput.files[0];
    uploadInput.setCustomValidity(file && (!file.size || file.size > 256 * 1024 * 1024) ? "Choose a non-empty file up to 256 MB." : "");
    uploadInput.reportValidity();
  });
  bank = { home, c, isNew: pick, all: false, byId: new Map() };
  qs("[data-bank-open]")?.addEventListener("click", toggleBank);
  // A required field in a folded question cannot show its message; open the first invalid one's question.
  let opening = false;
  qs("#hw-form").addEventListener("invalid", (e) => {
    if (opening) return;
    opening = true;
    queueMicrotask(() => (opening = false));
    const fold = e.target.closest("details.q-fold");
    if (fold) fold.open = true;
  }, true);
  qs("#bank-panel")?.addEventListener("click", bankClick);
  if (pick) {
    qs("[name=student]").addEventListener("change", (e) => {
      qs("#write [name=subject]").innerHTML = subjectOptions(e.target.value, "");
      loadLibrary(e.target.value);
      preview();
      delete qs("#bank-panel").dataset.loaded;
      if (!qs("#bank-panel").hidden) loadBank();
    });
    qs("#write [name=subject]").addEventListener("change", () => !qs("#bank-panel").hidden && loadBank());
  }
  const topicSuggestions = () => {
    const student = home.students.find(s => s.id === (pick ? qs("#write [name=student]").value : c.student));
    const subject = pick ? qs("#write [name=subject]").value : c.subject;
    qs("#lesson-topics").innerHTML = (student?.topicOrder?.[subject] || []).map(topic => `<option value="${esc(topic)}"></option>`).join("");
  };
  topicSuggestions();
  qs("#write").addEventListener("change", e => {
    if (["subject", "student"].includes(e.target.name)) topicSuggestions();
  });
  loadLibrary(c.student);

  // The preview is built only from the shared fields; the private note is never read here.
  const editor = qs("#write");
  let revision = 0;
  preview = async () => {
    if (!editor.isConnected) return;
    const target = qs("[data-preview]");
    if (!target) return;
    const mine = ++revision;
    const f = new FormData(editor);
    const name = pick ? (f.get("student") ? nameOf(home, f.get("student")) : "the student") : nameOf(home, c.student);
    target.setAttribute("aria-label", previewAs === "parent" ? `What ${name}'s parent will see` : `What ${name} will see`);
    const minutes = String(f.get("minutes") || "").trim();
    const title = String(f.get("title") || "").trim();
    const date = String(f.get("date") || "");
    const head = document.createElement("div");
    head.innerHTML = `<h2 class="preview-title">${esc(title || "Untitled lesson")}</h2><p class="sub">${date ? meta("event", shortDate(date), longDate(date)) : ""}${minutes ? meta("schedule", `${minutes} min`, `${minutes} minutes`) : ""}${topicMeta(lessonTopic(title, c), title)}</p>`;
    const parts = [head];
    for (const [field, heading] of [["covered", "What we covered"], ["notes", "Teacher notes"], ["next", "Before next lesson"]]) {
      const value = String(f.get(field) || "").trim();
      if (!value) continue;
      const h = document.createElement("h2");
      h.textContent = heading;
      parts.push(h, await renderMarkdown(value));
    }
    const drafted = [...root.querySelectorAll("#editors fieldset.q-edit")];
    const set = c.questions.length;
    const n = set || drafted.length;
    const marks = set
      ? totalMarks(c)
      : drafted.reduce((sum, el) => sum + (Number(el.bankQuestion ? el.bankQuestion.marks : el.querySelector("[name=marks]").value) || 0), 0);
    const due = qs("#hw-form [name=due]")?.value || "";
    const hw = document.createElement("div");
    hw.className = "preview-hw";
    hw.innerHTML = n
      ? `<h2>Homework</h2><p class="sub">${meta("quiz", n, plural(n, "question"))}${meta("grade", marks, plural(marks, "mark"))}${due ? meta("event", shortDate(due), `Due ${longDate(due)}`) : ""}${previewAs === "student" ? meta("play_arrow", "", "Student can answer") : meta("visibility", "", "Read only")}</p>`
      : c.state !== "none" ? `<h2>Homework</h2><p class="sub">${meta("attach_file", "File homework")}${due ? meta("event", shortDate(due), `Due ${longDate(due)}`) : ""}</p>` : "";
    const boxes = [...root.querySelectorAll("input[name=material-id]")];
    const picks = [...root.querySelectorAll("input[name=library-path]:checked")];
    const shared = boxes.filter((b) => b.checked).length + picks.filter((p) => !isReview(p.dataset.reason)).length;
    if (hw.innerHTML) parts.push(hw);
    if (shared) {
      const files = document.createElement("p");
      files.className = "sub";
      files.innerHTML = meta("attach_file", shared, `${plural(shared, "file")} shared`);
      parts.push(files);
    }
    if (mine === revision) target.replaceChildren(...parts);
  };
  let timer;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(preview, 150);
  };
  qs("#write").addEventListener("input", later);
  qs("#hw-form").addEventListener("input", later);
  qs("#files-section").addEventListener("change", later);
  preview();
  // Unset questions saved earlier come back into the editor with their due date.
  const saved = c.state === "none" && c.homeworkDraft;
  if (saved) {
    qs("#hw-form [name=due]").value = saved.due || "";
    fillEditors(saved.questions || []).then(refreshPreview);
  }
  if (!isNew) mountSections(c, openSectionBank);
}

async function loadLibrary(student) {
  const target = qs("#library-files");
  if (!target) return;
  target.dataset.student = student;
  if (!student) return (target.innerHTML = `<p class="hint-text">Choose a student to browse their library, or upload a file.</p>`);
  target.innerHTML = `<p class="hint-text">Loading the library…</p>`;
  try {
    const files = (await api(`library?student=${encodeURIComponent(student)}`)).files || [];
    if (target.dataset.student !== student) return;
    target.innerHTML = files.length
      ? files.map((file) => `<label class="library-file" data-library-path="${esc(file.path)}"><input type="checkbox" name="library-path" value="${esc(file.path)}" data-caption="${esc(file.name)}" data-reason="${esc(file.reason || "")}"><span><strong>${esc(materialLabel(file))}</strong><small>${esc(file.path.split("/").slice(0, -1).join("/"))}</small>${reviewLabel(file.reason)}</span></label>`).join("")
      : emptyState({ title: "No files yet", body: "This student's library has no publishable files.", compact: true });
    if (target.isConnected) filterFiles(target.parentElement, target.parentElement.querySelector(".file-search input"));
  } catch (error) {
    if (target.dataset.student !== student) return;
    target.innerHTML = `<p class="hint-text">${esc(error.message)}</p>`;
  }
}

// A hand-written question folds into a one-line summary (number, prompt, type, marks); the shared details name keeps
// one question open at a time. The summary prompt copies the editor's own rendered preview.
export function questionEditor({ open = true } = {}) {
  const el = createQuestionEditor(renderMarkdown, true);
  const fold = document.createElement("details");
  fold.name = "hw-question";
  fold.className = "q-fold";
  fold.innerHTML = `<summary data-track="teacher.question_fold"><span class="q-sum-prompt"></span><span class="q-sum-facts"></span>${ms("expand_more")}</summary><div class="q-fold-body"></div>`;
  fold.lastElementChild.append(...el.childNodes);
  el.append(fold);
  // Every Markdown field gets its preview beside it. Prompt and choices reuse the module's own live preview nodes,
  // so the old preview block at the bottom goes.
  const oldPreview = el.querySelector(".question-preview");
  markdownField(el.querySelector("[name=prompt]"), el.querySelector("[data-question-preview]"));
  markdownField(el.querySelector("[name=options]"), el.querySelector("[data-question-options]"));
  el.querySelector("[name=criteria]").dataset.mdLines = "";
  for (const name of ["answer", "criteria", "solution"]) markdownField(el.querySelector(`[name=${name}]`));
  oldPreview.remove();
  const promptBox = fold.querySelector(".q-sum-prompt");
  const preview = el.querySelector("[data-question-preview]");
  const syncPrompt = () => {
    // The preview empties before each render; keep the old summary until the new render lands.
    if (!preview.childElementCount && el.querySelector("[name=prompt]").value.trim()) return;
    promptBox.replaceChildren(preview.firstElementChild?.cloneNode(true) || Object.assign(document.createElement("span"), { className: "q-untitled", textContent: "Untitled question" }));
  };
  const syncFacts = () => {
    fold.querySelector(".q-sum-facts").innerHTML = questionFacts({ kind: el.querySelector("[name=kind]").value, marks: el.querySelector("[name=marks]").value });
  };
  new MutationObserver(syncPrompt).observe(preview, { childList: true });
  el.addEventListener("input", syncFacts);
  el.addEventListener("change", syncFacts, true); // capture: fillEditors dispatches a non-bubbling change
  syncPrompt();
  syncFacts();
  qs("#editors").append(el);
  if (open) {
    fold.open = true;
    el.querySelector("[name=prompt]").focus();
  }
  refreshPreview();
  return el;
}

async function fillEditors(questions) {
  for (const question of questions) {
    if (question.bankId) {
      bankItem(question);
      continue;
    }
    const editor = questionEditor({ open: false });
    editor.querySelector("[name=kind]").value = question.kind || "short";
    editor.querySelector("[name=marks]").value = question.marks ?? "";
    editor.querySelector("[name=prompt]").value = question.prompt || "";
    editor.querySelector("[name=options]").value = (question.options || []).join("\n");
    editor.querySelector("[name=answer]").value = question.answer || "";
    editor.querySelector("[name=criteria]").value = (question.criteria || []).map(c => `${c.marks} ${c.prompt}`).join("\n");
    editor.querySelector("[name=solution]").value = question.solution || "";
    editor.querySelector("[name=kind]").dispatchEvent(new Event("change"));
    renderCorrect(editor, (question.correct || []).map((i) => question.options?.[i]).filter(Boolean));
    await previewQuestion(editor);
  }
}

// ---------- Question bank ----------
// Bank questions for the lesson's subject (else the student's enrolled subjects) and the student's year, or every year.
// An added question is a read-only copy in the draft, set with the homework exactly as it was added.
let bank = null;
const bankContext = () => {
  const studentId = bank.isNew ? qs("#write [name=student]").value : bank.c.student;
  const student = bank.home.students.find((s) => s.id === studentId);
  const subject = bank.isNew ? qs("#write [name=subject]").value : bank.c.subject;
  return { student, subjects: subject ? [subject] : student?.subjects || [] };
};
const bankPanel = () => bank?.panel || qs("#bank-panel");
const inDraft = () => new Set([...(bank.list || qs("#editors")).querySelectorAll("fieldset.q-bank")].map(el => el.bankQuestion.bankId));

// The lesson section uses the same question picker, with its own selection and filters.
function openSectionBank(list, add) {
  const dialog = document.createElement("dialog");
  dialog.className = "formula-dialog section-bank form";
  dialog.setAttribute("aria-label", "Question bank");
  dialog.innerHTML = '<div class="section-bank-head"><span role="status"></span><button class="btn sm" type="button" data-track="teacher.bank_close">Done</button></div><div class="bank"></div>';
  root.append(dialog);
  const previous = bank;
  const panel = dialog.querySelector(".bank");
  const status = dialog.querySelector("[role=status]");
  status.textContent = plural(list.children.length, "question") + " in this section";
  bank = { home: previous.home, c: previous.c, isNew: previous.isNew, list, add, panel, status, byId: new Map() };
  panel.onclick = bankClick;
  dialog.querySelector("button").onclick = () => dialog.close();
  dialog.onclose = () => {
    if (bank.panel === panel) bank = previous;
    dialog.remove();
  };
  dialog.showModal();
  loadBank();
}
const questionFacts = (q) =>
  `${meta(kindIcons[q.kind], "", kinds[q.kind])}${meta("grade", Number(q.marks), plural(Number(q.marks), "mark"))}${q.parts?.length ? meta("format_list_numbered", q.parts.length, plural(q.parts.length, "part")) : ""}`;

function toggleBank(e) {
  const panel = qs("#bank-panel");
  panel.hidden = !panel.hidden;
  e.currentTarget.setAttribute("aria-expanded", String(!panel.hidden));
  if (!panel.hidden && !panel.dataset.loaded) loadBank();
}
async function loadBank() {
  const panel = bankPanel();
  panel.dataset.loaded = "true";
  const { student, subjects: wanted } = bankContext();
  const schoolYears = wanted.some(subject => subject !== "gamsat");
  const year = schoolYears && !bank.all && student?.year ? student.year : null;
  const head = `<div class="bank-h"><h3 class="sub-h">Question bank</h3>
    <p class="sub">${wanted.map((k) => meta(subjectOf(k).icon, subjectOf(k).label)).join("")}${year ? meta("school", `Year ${year}`) : meta("school", "All years")}</p>
    ${schoolYears && student?.year ? `<label class="check"><input type="checkbox" data-bank-years ${bank.all ? "checked" : ""}>Show other years</label>` : ""}</div>`;
  if (!wanted.length) return (panel.innerHTML = head + emptyState({ title: "No subjects set", body: "Set the student's subjects to see bank questions.", compact: true }));
  panel.innerHTML = head + status("hourglass_top", "Loading");
  const params = new URLSearchParams(wanted.map((k) => ["subject", k]));
  if (year) params.set("year", year);
  let questions, sets;
  if (bank.set && wanted.includes("gamsat")) params.set("set", bank.set);
  const request = bank.request = Symbol();
  try {
    ({ questions, sets } = await api(`question-bank?${params}`));
  } catch (error) {
    return (panel.innerHTML = head + status("error", error.message));
  }
  if (panel !== bankPanel() || request !== bank.request) return;
  const purposes = [...new Set(questions.flatMap(q => q.teacherUse ? [q.teacherUse.split(" · ")[0]] : []))].sort();
  const selection = purposes.includes(bank.purpose) ? bank.purpose : "";
  const picker = purposes.length ? `<label>Teaching use<select data-bank-purpose><option value="">All questions</option>${purposes.map(p => `<option value="${esc(p)}" ${selection === p ? "selected" : ""}>${esc(p)}</option>`).join("")}</select></label>` : "";
  if (selection) questions = questions.filter(q => q.teacherUse?.split(" · ")[0] === selection);
  bank.byId = new Map(questions.map((q) => [q.id, q]));
  const order = wanted.flatMap(subject => student?.topicOrder?.[subject] || []);
  const rank = topic => order.includes(topic) ? order.indexOf(topic) : order.length;
  const topics = [...Map.groupBy(questions, q => q.topic)].sort(([a], [b]) => rank(a) - rank(b));
  const fileGroup = (file, list) => {
    const first = list[0];
    return `<div class="bank-file" data-bank-file="${esc(file)}"><div class="bank-file-h"><div><b>${esc(first.title)}</b><small>${first.source ? esc(first.source) + " " : ""}${meta(subjectOf(first.subject).icon, subjectOf(first.subject).label)}${first.year ? meta("school", `Year ${first.year}`) : ""}${meta("quiz", list.length, plural(list.length, "question"))}</small></div>${iconButton("playlist_add", `Add all ${plural(list.length, "question")} from ${first.title}`, { attrs: `data-bank-add-file="${esc(file)}" data-topic="${esc(first.topic)}"` })}</div>
      <div class="rows">${list.map((q) => `<div class="row no-go" data-bank-question="${esc(q.id)}"><div><b class="q-line"><span class="num">${q.order + 1}.</span>${q.subject === "gamsat" ? `<details><summary data-track="teacher.bank_question_toggle">${esc(q.prompt.match(/\*\*Question \d+\*\*/)?.[0].replaceAll("*", "") || q.prompt.split("\n")[0])}</summary>${richText(q.prompt, "prompt")}</details>` : richText(q.prompt, "prompt")}</b><small>${questionFacts(q)}${q.teacherUse ? " · " + esc(q.teacherUse) : ""}</small></div>${iconButton("add", "Add this question", { attrs: `data-bank-add="${esc(q.id)}"` })}</div>`).join("")}</div></div>`;
  };
  const setsPicker = sets?.length ? `<label>GAMSAT question set<select data-bank-set><option value="">Choose a section and question set</option>${sets.map(s => `<option value="${esc(s.file)}" ${s.file === bank.set ? "selected" : ""}>${esc(s.topic)} · ${esc(s.title)}</option>`).join("")}</select></label>` : "";
  panel.innerHTML = head + setsPicker + picker + (questions.length
    ? [...topics].map(([topic, list]) => `<section class="bank-topic"><h4>${esc(topic)}</h4>${[...Map.groupBy(list, (q) => q.file)].map(([file, inFile]) => fileGroup(file, inFile)).join("")}</section>`).join("")
    : setsPicker ? "" : emptyState({ title: "No matches", body: year ? `No bank questions for Year ${year} in these subjects.` : "No bank questions in these subjects.", compact: true }));
  refreshBankButtons();
  await hydrateRichText();
}
function bankClick(e) {
  const one = e.target.closest("[data-bank-add]");
  const file = e.target.closest("[data-bank-add-file]");
  if (!one && !file) return;
  const have = inDraft();
  const picked = one
    ? [bank.byId.get(one.dataset.bankAdd)]
    : [...bank.byId.values()].filter((q) => q.file === file.dataset.bankAddFile && q.topic === file.dataset.topic);
  const questions = picked.filter(q => q && !have.has(q.id)).map(fromBank);
  if (bank.list) {
    if (bank.list.children.length + questions.length > 60) {
      bank.status.textContent = "Use up to 60 questions in a section.";
      return;
    }
    bank.add(questions);
    bank.status.textContent = plural(bank.list.children.length, "question") + " in this section";
    refreshBankButtons();
    return;
  }
  for (const q of questions) bankItem(q);
  refreshPreview();
}
root.addEventListener("change", (e) => {
  if (e.target.matches("[data-bank-set]")) {
    bank.set = e.target.value;
    loadBank();
    return;
  }
  if (e.target.matches("[data-bank-purpose]")) {
    bank.purpose = e.target.value;
    loadBank();
    return;
  }
  if (!e.target.matches("[data-bank-years]")) return;
  bank.all = e.target.checked;
  loadBank();
});
// The homework question copied from a bank question: everything, including correct options, answers and solutions.
const fromBank = (b) => ({
  kind: b.kind, prompt: b.prompt, marks: b.marks, options: b.options,
  ...(b.correct ? { correct: b.correct } : {}), ...(b.parts ? { parts: b.parts } : {}),
  ...(b.answer ? { answer: b.answer } : {}), ...(b.solution ? { solution: b.solution } : {}),
  bankId: b.id, subject: b.subject, topic: b.topic, ...(b.source ? {source: b.source} : {}),
});
// Buttons for questions already in the draft are disabled and say so.
function refreshBankButtons() {
  const panel = bankPanel();
  if (!panel) return;
  const have = inDraft();
  const where = bank.list ? "this section" : "the homework";
  const set = (button, added, label) => {
    button.disabled = added;
    button.querySelector(".ms").textContent = added ? "check" : button.dataset.bankAdd ? "add" : "playlist_add";
    button.setAttribute("aria-label", label);
    button.title = label;
  };
  for (const button of panel.querySelectorAll("[data-bank-add]")) {
    const added = have.has(button.dataset.bankAdd);
    set(button, added, added ? "Already in " + where : "Add this question");
  }
  for (const button of panel.querySelectorAll("[data-bank-add-file]")) {
    const list = [...bank.byId.values()].filter((q) => q.file === button.dataset.bankAddFile && q.topic === button.dataset.topic);
    const added = list.every((q) => have.has(q.id));
    set(button, added, added ? "All already in " + where : `Add all ${plural(list.length, "question")} from ${list[0].title}`);
  }
}
// A bank question in the draft: read only (prompt, type, marks, options, parts), removable.
function bankItem(q) {
  const el = document.createElement("fieldset");
  el.className = "q-edit q-bank";
  el.bankQuestion = structuredClone(q);
  const markInput = (value, index) => `<label data-unit="marks">Maximum marks<input data-bank-marks="${index}" type="number" min="1" max="100" value="${esc(value)}" required></label>`;
  el.dataset.bankId = q.bankId;
  el.innerHTML = `<legend class="sr">Question from the bank</legend>
    <div class="q-meta q-bank-h"><span class="st" role="img" aria-label="From the question bank" title="From the question bank">${ms("inventory_2")}</span>${questionFacts(q)}${q.topic ? meta("", q.topic) : ""}</div>
    ${richText(q.prompt, "prompt-copy")}
    ${q.options?.length ? `<ol type="A" class="read-choices">${q.options.map((o) => `<li>${richText(o, "option-copy")}</li>`).join("")}</ol>` : ""}
    ${q.parts?.length ? `<div class="bank-parts">${q.parts.map((p, i) => `<div class="bank-part"><div class="q-meta"><b>(${esc(p.label)})</b>${meta("grade", Number(p.marks), plural(Number(p.marks), "mark"))}</div>${richText(p.prompt, "part-prompt")}${markInput(p.marks, i)}</div>`).join("")}</div>` : ""}
    ${q.parts?.length ? "" : markInput(q.marks, -1)}
    <div class="row-actions">${iconButton("delete", "Remove question", { action: "remove" })}</div>`;
  el.addEventListener("input", e => {
    if (!e.target.matches("[data-bank-marks]")) return;
    const question = el.bankQuestion;
    if (question.parts?.length) {
      question.parts[Number(e.target.dataset.bankMarks)].marks = Number(e.target.value);
      question.marks = question.parts.reduce((sum, p) => sum + p.marks, 0);
    } else question.marks = Number(e.target.value);
  });
  qs("#editors").append(el);
  hydrateRichText();
  return el;
}

// Save draft, set homework or publish. Every action first saves the report, new homework and picked files.
// Returns the record id to show next, or null when nothing was saved.
export async function writeAction(kind, c, onCreate) {
  const form = qs("#write");
  const hwForm = qs("#hw-form");
  const uploadInput = qs('[name="upload"]');
  if (!uploadInput.validity.valid) qs("#upload-panel").hidden = false;
  if (!uploadInput.reportValidity()) return null;
  const fileHomework = kind === "file-homework";
  const publishing = kind === "publish" || fileHomework;
  form.elements.notes.required = publishing || c?.publication === "published";
  const valid = form.reportValidity();
  form.elements.notes.required = false;
  if (!valid) return null;
  const questions = readQuestions(hwForm);
  if (fileHomework && questions.length) throw Error("Remove the questions or use Publish to family.");
  const preparing = form.dataset.prepared === "1";
  const settingHomework = !preparing && questions.length > 0 && (!c || kind !== "save");
  if (kind === "homework" && !questions.length) throw Error("Add at least one question.");
  if ((settingHomework || (!c && questions.length)) && !hwForm.reportValidity()) return null;
  const boxes = [...root.querySelectorAll("input[name=material-id]")];
  if (publishing && boxes.some((b) => b.checked && isReview(b.dataset.reviewReason) && b.dataset.wasPublished !== "true") &&
    !window.confirm("Share the selected teacher-review materials with this student and their family?")) return null;
  const f = new FormData(form);
  const due = new FormData(hwForm).get("due") || "";
  if (publishing && !uploadInput.files.length && !boxes.some(b => b.checked) &&
      !root.querySelector("input[name=library-path]:checked")) throw Error("Select or upload a class material to share before publishing.");
  const settings = { assessmentType: hwForm.elements.assessmentType?.value, reviewMode: hwForm.elements.reviewMode?.value };
  const lesson = {
    title: f.get("title"), date: f.get("date"), notes: f.get("notes"), next: f.get("next"),
    covered: f.get("covered"), minutes: f.get("minutes"), topic: lessonTopic(f.get("title"), c), privateNote: f.get("privateNote"),
    ...(preparing ? { student: f.get("student") || "", subject: f.get("subject") } : {}),
  };
  const assignment = settingHomework ? { questions, due, ...settings } : null;
  const changes = c && c.state !== "none" ? { ...lesson, due } : { ...lesson, homeworkDraft: settingHomework ? null : { questions, due, ...settings } };
  let id = c?.id;
  if (!c) {
    ({ id } = preparing
      ? await api("classes", { ...lesson, prepared: true, homeworkDraft: { questions, due, ...settings } })
      : await api("classes", { student: form.elements.student.value, subject: form.elements.subject.value, slot: form.dataset.slot, key: form.dataset.key, ...lesson, due, questions, ...settings }));
    onCreate(id);
  } else if (!publishing) {
    await api(`classes/${id}/notes`, changes);
    if (assignment) await api(`classes/${id}/assignment`, assignment);
  }
  for (const pick of root.querySelectorAll("input[name=library-path]:checked")) {
    await api(`classes/${id}/source`, { path: pick.value, caption: pick.dataset.caption });
    pick.checked = false;
  }
  const upload = uploadInput.files[0];
  if (upload) {
    await api(`classes/${id}/materials?` + new URLSearchParams({ name: upload.name, caption: qs("[name=upload-caption]").value }), upload, true);
    clearFileUpload(uploadInput);
  }
  if (publishing) {
    const record = (await api("home")).classes.find((x) => x.id === id);
    const ticked = new Map(boxes.map((b) => [b.value, b.checked]));
    const selected = record.materials.filter((m) => ticked.has(m.id) ? ticked.get(m.id) : !isReview(m.reviewReason));
    await api(`classes/${id}/publish`, {
      ...(c ? { lesson: changes, assignment } : {}),
      ...(fileHomework ? { fileHomework, due } : {}),
      materialIds: selected.map((m) => m.id),
      reviewMaterialIds: selected.filter((m) => isReview(m.reviewReason)).map((m) => m.id),
    });
  }
  return id;
}

// ---------- Mark homework ----------
export function markPage(home, c) {
  const name = nameOf(home, c.student);
  if (c.state !== "handed_in") {
    root.innerHTML = homeworkResult(c, { back: { href: "#/today", label: "Dashboard" } });
    return;
  }
  if (!c.questions.length) {
    root.innerHTML = `<div class="crumb"><a href="#/today">Dashboard</a>${ms("chevron_right")}<span>To mark</span></div>
      <div class="sec-h title-row"><div><h1>${esc(c.title)}</h1><p class="sub">${esc(name)}</p></div>${stateChip(c)}</div>
      <section class="sec"><h2>Submitted files</h2>${fileList(c, c.paper)}</section>
      <form id="mark" class="form"><label for="file-feedback">Feedback</label><textarea id="file-feedback" name="feedback" maxlength="4000" required></textarea>
        <div class="row-actions"><button type="submit" class="btn" data-track="review.release_feedback">${ms("done_all")}Release feedback</button></div>
      </form>`;
    markdownField(qs("#file-feedback"));
    return;
  }
  const handed = c.submittedAt ? localDay(c.submittedAt) : "";
  const draft = c.reviewDraft || [];
  root.innerHTML = `<div class="crumb"><a href="#/today">Dashboard</a>${ms("chevron_right")}<span>To mark</span></div>
    <div class="sec-h title-row"><div><h1>${esc(c.title)}</h1><p class="sub">${meta("person", name, name)}${handed ? meta("outbox", shortDate(handed), `Handed in ${longDate(handed)}`) : ""}${meta("quiz", c.questions.length, plural(c.questions.length, "question"))}${meta("grade", totalMarks(c), plural(totalMarks(c), "mark"))}${iconButton("edit_note", "Open the lesson write-up", { href: `#/write/${c.id}` })}</p></div>${stateChip(c)}</div>
    ${(c.paper || []).length ? `<section class="sec"><h2>Whole paper</h2>${fileList(c, c.paper)}</section>` : ""}
    <form id="mark" class="form" novalidate>
      <div class="questions">${c.questions.map((_, i) => questionResult(c, i, { markForm: true, draft: draft[i] })).join("")}</div>
      <div class="action-bar mark-bar"><p id="tally" class="tally" role="status"></p>
        ${iconButton("save", "Save and finish later", { action: "mark-save", text: "Save and finish later", small: false })}
        <button type="submit" class="btn" id="release" aria-label="Release marks and feedback" title="Release marks and feedback">${ms("done_all")}Release marks</button></div>
      <p id="release-hint" class="hint-text">Enter the missing marks and add feedback where required.</p>
    </form>`;
  const form = qs("#mark");
  for (const textarea of form.querySelectorAll("textarea")) markdownField(textarea);
  // Every question without parts, and every part, needs a mark. Feedback is needed where the tutor marked by hand
  // and marks were lost; an automatic mark left as it is needs none.
  const items = markItems(c);
  const tally = () => {
    let marked = 0, complete = 0, got = 0, out = 0;
    for (const item of items) {
      const mark = form.querySelector(`[name="mark${item.name}"]`);
      const feedback = form.querySelector(`[name="feedback${item.name}"]`);
      const ok = mark.value !== "" && mark.checkValidity();
      const auto = ok && item.auto !== null && Number(mark.value) === item.auto;
      const chip = mark.closest("label").querySelector("[data-auto]");
      if (chip) chip.hidden = !auto;
      const needed = ok && !auto && Number(mark.value) < item.max;
      feedback.required = needed;
      feedback.closest("label").querySelector("[data-feedback-hint]").textContent = needed ? "Explain why you deducted marks." : "Optional";
      if (ok) {
        marked++;
        got += Number(mark.value);
        out += item.max;
        if (!needed || feedback.value.trim()) complete++;
      }
    }
    const ready = complete === items.length;
    qs("#tally").innerHTML = `${marked} of ${items.length} marked, <b class="num">${got} / ${out}</b> so far`;
    const release = qs("#release");
    release.disabled = !ready;
    qs("#release-hint").hidden = ready;
    if (ready) release.removeAttribute("aria-describedby");
    else release.setAttribute("aria-describedby", "release-hint");
  };
  form.addEventListener("input", tally);
  tally();
}
const markItems = (c) =>
  c.questions.flatMap((q, i) =>
    (q.criteria || q.parts)?.length
      ? (q.criteria || q.parts).map((p, j) => ({ name: `${i}-${j}`, max: p.marks, auto: null }))
      : [{ name: String(i), max: q.marks, auto: c.autoMarks?.[i] ?? null }]);
export const readMarks = (form, c, partial = false) => {
  const read = (name) => {
    const mark = form.querySelector(`[name="mark${name}"]`).value;
    return { mark: mark === "" && partial ? null : Number(mark), feedback: form.querySelector(`[name="feedback${name}"]`).value };
  };
  return c.questions.map((q, i) => {
    if (q.parts?.length) return { parts: q.parts.map((_, j) => read(`${i}-${j}`)) };
    const result = q.criteria?.length ? { criteria: q.criteria.map((_, j) => read(`${i}-${j}`)), feedback: form.elements[`overall${i}`].value } : read(i);
    if (q.kind === "working") result.lineFeedback = [...form.querySelectorAll(`[data-line-feedback="${i}"]`)].map(el => el.value);
    return result;
  });
};
