// Student and parent screens. Both read the same lesson records; only the student can answer.
import {
  addDays, byUrgency, clock, dayOfMonth, emptyState, enrolmentFacts, esc, fileList, hcount, panel, fileRow, firstUnanswered, iconButton, isOpen,
  lessonWhen, localDay, longDate, meta, monthName, ms, nextLesson, plural, richText, scored, shortDate, stateChip,
  lessonSubject, subjectOf, teacherCredit, today, topicMeta, dateField, totalMarks, tuitionSummary, viewNow, viewToday, weekday, weekStart, zoneChip,
} from "./ui.js";
import { homeworkResult, mistakesOf, mistakesView } from "./homework.js";
import { familySection, lessonDownload, lessonPaper } from "./sections.js";

const withHomework = (classes) => classes.filter((c) => c.state !== "none");
const recentlyMarked = (c) =>
  c.state === "marked" && c.reviewedAt && new Date(today()) - new Date(localDay(c.reviewedAt)) <= 7 * 86400000;

function lessonFacts(c) {
  return `${teacherCredit(c)}${meta("event", shortDate(c.date), longDate(c.date))}${c.minutes ? meta("schedule", `${c.minutes} min`, `${c.minutes} minutes`) : ""}${topicMeta(c.topic, c.title)}${c.materials.length ? meta("attach_file", c.materials.length, plural(c.materials.length, "file")) : ""}`;
}
function homeworkFacts(c) {
  if (!c.questions.length) {
    const subject = subjectOf(c.subject);
    return meta(subject.icon, subject.label) + (c.due ? meta("event", shortDate(c.due), `Due ${longDate(c.due)}`) : "");
  }
  return `${meta("quiz", c.questions.length, plural(c.questions.length, "question"))}${meta("grade", totalMarks(c), plural(totalMarks(c), "mark"))}${c.due ? meta("event", shortDate(c.due), (c.state === "overdue" ? "Was due " : "Due ") + longDate(c.due)) : ""}${isOpen(c) ? meta("edit", `${c.answered} / ${c.questions.length}`, `${c.answered} of ${c.questions.length} answered`) : ""}`;
}
const lessonRow = (c) =>
  `<a class="row" href="#/lesson/${esc(c.id)}" data-record="${esc(c.id)}"><div><b>${esc(c.title)}</b><small>${lessonFacts(c)}</small></div>${stateChip(c, { compact: true })}${ms("chevron_right").replace('class="ms', 'class="ms go')}</a>`;

function homeworkRow(c) {
  const body = `<div><b>${esc(c.title)}</b><small>${homeworkFacts(c)}</small></div>${stateChip(c)}`;
  return `<a class="row" href="#/homework/${esc(c.id)}" data-record="${esc(c.id)}">${body}${ms("chevron_right").replace('class="ms', 'class="ms go')}</a>`;
}
const feedbackRow = (c) =>
  `<a class="row" href="#/homework/${esc(c.id)}" data-record="${esc(c.id)}" data-feedback="true"><div><b>${ms("rate_review")} ${esc(c.title)}</b><small>${meta("check_circle", shortDate(localDay(c.reviewedAt)), `Marked ${longDate(localDay(c.reviewedAt))}, feedback to read`)}</small></div>${stateChip(c)}${ms("chevron_right").replace('class="ms', 'class="ms go')}</a>`;

const fileHomeworkLink = (c) => iconButton("attach_file", "Open file homework", { href: `#/homework/${c.id}`, primary: true, small: false, attrs: 'data-continue="true"' });
const enrolmentLine = (s) => (s?.year ? `<p class="sub" data-enrolment>${enrolmentFacts(s)}</p>` : "");

// The student's To do: open homework and the next lessons in one queue, grouped by when they are due.
const queueGroups = ["Overdue", "Today", "This week", "Later", "No due date"];
export function studentHome(classes, schedule, student) {
  // Lessons are already in the viewer's zone; homework and lessons are grouped on the viewer's calendar, so a due date
  // and a lesson on the same shown date land in the same group. Overdue still comes from the server (Adelaide).
  const viewDay = viewToday();
  const groupOf = (date, overdue = false) =>
    overdue ? "Overdue" : !date ? "No due date" : date <= viewDay ? "Today" : date <= addDays(weekStart(viewDay), 6) ? "This week" : "Later";
  const open = classes.filter(isOpen).sort(byUrgency);
  const feedback = classes.filter(recentlyMarked).sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt))[0];
  const homework = open.map((c, index) => {
    const step = c.questions.length ? `/${firstUnanswered(c) + 1}` : "";
    const subject = c.subject ? `<small>${esc(subjectOf(c.subject).label)}</small>` : "";
    const date = c.due ? `<time datetime="${esc(c.due)}">Due ${esc(shortDate(c.due))}</time>` : "No due date";
    return { group: groupOf(c.due, c.state === "overdue"), key: `${c.due || "9999"}T24:00`, html: `<li><a class="row agenda-row" href="#/homework/${esc(c.id)}${step}" data-record="${esc(c.id)}" ${index === 0 ? `data-next="${esc(c.id)}"` : ""}>
      <span class="agenda-icon">${ms(step ? "assignment" : "attach_file")}</span>
      <div><b>${esc(c.title)}</b>${subject}</div>
      <div class="agenda-time" data-state="${esc(c.state)}">${date}${c.state === "overdue" ? '<span class="st over">Overdue</span>' : ""}</div>
    </a></li>` };
  });
  const viewTime = viewNow();
  const upcoming = schedule.filter(o => o.student === student && !o.cancelled && (o.date > viewDay || (o.date === viewDay && o.time > viewTime)));
  const lessonLabel = (o) => (o.subject ? subjectOf(o.subject).label + " lesson" : lessonSubject(o).label);
  const lessons = upcoming.slice(0, 3).map(o => ({
    group: groupOf(o.date),
    key: `${o.date}T${o.time}`,
    html: `<li><a class="row agenda-row" href="#/calendar" data-next-lesson="${esc(o.date)}">
        <span class="agenda-icon">${ms("event")}</span>
        <div><b>${esc(lessonLabel(o))}</b></div>
        <span class="agenda-time">${esc(lessonWhen(o))}</span>
      </a></li>`,
  }));
  const tasks = [...homework, ...lessons].sort((a, b) => a.key.localeCompare(b.key));
  const groups = queueGroups.map((name, i) => {
    const items = tasks.filter(t => t.group === name);
    return items.length ? `<div class="queue-group"><h2 class="queue-label" id="queue-${i}">${name} ${hcount(items.length)}</h2>
      <ol class="rows agenda-list" aria-labelledby="queue-${i}" role="list">${items.map(t => t.html).join("")}</ol></div>` : "";
  }).join("");
  const queue = groups || (classes.length === 0 && !upcoming.length
    ? emptyState({ art: "tasks", icon: "inbox", title: "Nothing to do yet", body: "Homework and lessons from your tutor will show up here." })
    : emptyState({ art: "done", icon: "task_alt", title: "You're all caught up", body: "No homework is due and no lessons are booked.", action: '<a class="btn ghost sm" href="#/homework">View homework</a>' }));
  const next = upcoming[0];
  const nextBody = next
    ? `<div class="rows"><a class="row agenda-row" href="#/calendar"><span class="agenda-icon">${ms("event")}</span>
        <div><b>${esc(lessonLabel(next))}</b><small>${esc(lessonWhen(next))}${next.zone ? " " + esc(next.zone) : ""}${next.minutes ? ` · ${esc(next.minutes)}&nbsp;min` : ""}</small></div>${ms("chevron_right").replace('class="ms', 'class="ms go')}</a></div>`
    : emptyState({ title: "No lesson booked", body: "Booked lessons appear on your calendar.", compact: true });
  const feedbackBody = feedback
    ? `<div class="rows">${feedbackRow(feedback)}</div>`
    : emptyState({ title: "No new feedback", body: "Marked homework from the last 7 days appears here.", compact: true });
  return `<div class="family-overview student-agenda home"><div class="sec-h"><div><h1>To do</h1><p class="sub"><span class="m">${esc(longDate(viewDay))}</span>${upcoming.length ? zoneChip(viewDay, upcoming[Math.min(2, upcoming.length - 1)].date, true) : ""}</p></div>
    ${iconButton("menu_book", "All lessons", { href: "#/lessons", small: false })}</div>
    <div class="home-grid">
      <div class="home-main"><section class="panel queue" aria-label="Upcoming lessons and homework">${queue}</section></div>
      <div class="home-side">
        ${panel("Next lesson", nextBody, { id: "next-lesson", head: '<a href="#/calendar">Calendar</a>' })}
        ${panel("Latest feedback", feedbackBody, { id: "latest-feedback" })}
        ${panel("Practise on Play", `<div class="rows"><button type="button" class="row agenda-row" data-action="play-link" aria-labelledby="practise-play" aria-describedby="practise-play-line">
          <span class="agenda-icon">${ms("sports_esports")}</span><div><small id="practise-play-line">Questions picked from what your tutor taught and marked.</small></div>${ms("chevron_right").replace('class="ms', 'class="ms go')}</button></div>`, { id: "practise-play" })}
        <div data-continue-reading></div>
      </div>
    </div>
  </div>`;
}

export function lessonsList(classes) {
  return `<h1>Classes</h1>${classes.length ? `<div class="rows">${classes.map(lessonRow).join("")}</div>` : emptyState({ art: "lessons", icon: "menu_book", title: "No classes yet", body: "Lessons appear here once your tutor publishes them." })}`;
}

export function lessonPage(c, role) {
  let action = "";
  if (role === "student" && isOpen(c)) {
    const step = firstUnanswered(c);
    action = c.questions.length ? iconButton("play_arrow", `Continue at question ${step + 1}`, { href: `#/homework/${c.id}/${step + 1}`, primary: true, small: false, fill: true, text: String(step + 1), attrs: 'data-continue="true"' }) : fileHomeworkLink(c);
  } else if (c.state === "marked" || (role === "student" && c.state === "handed_in")) {
    action = iconButton(c.state === "marked" ? "grading" : "outbox", c.state === "marked" ? "Open marked homework" : "Open handed-in homework", { href: `#/homework/${c.id}`, small: false });
  }
  const homework = c.state !== "none"
    ? `<div class="box"><div class="sec-h"><h2>${esc((c.assessmentType || "homework").toUpperCase())}</h2>${stateChip(c)}</div><p class="sub">${homeworkFacts(c)}</p><div class="row-actions">${action}${c.questions.length ? iconButton("download", "Download question PDF", { action: "worksheet", small: false }) : ""}</div></div>`
    : "";
  const files = c.materials.length ? `<section class="sec"><h2>Class materials</h2>${fileList(c, c.materials)}</section>` : "";
  return `<div class="crumb"><a href="#/lessons">Classes</a>${ms("chevron_right")}<span>${esc(c.topic || shortDate(c.date))}</span></div>
    <article class="report lesson-report">
      <h1>${esc(c.title)}</h1>
      <p class="sub">${lessonFacts(c)}</p>
      ${lessonDownload(c)}
      ${(c.sections || [{ kind: "homework" }]).map((s) => s.kind === "homework" ? homework : familySection(c, s, role)).join("")}
      ${c.covered?.trim() ? `<h2>What we covered</h2>${richText(c.covered, "covered-rich")}` : ""}
      ${c.notes?.trim() ? `<h2>Teacher notes</h2>${richText(c.notes, "notes-rich")}` : ""}
      ${c.next?.trim() ? `<h2>Before next lesson</h2>${richText(c.next, "next-rich")}` : ""}
    </article>${files}${lessonPaper(c)}`;
}

let homeworkTab = "todo";
export const setHomeworkTab = (tab) => (homeworkTab = tab);
const segButton = (tab, label, n) =>
  `<button type="button" data-action="hw-tab:${tab}" aria-pressed="${homeworkTab === tab}">${label} <span class="num">${n}</span></button>`;
export function homeworkList(classes, role, childName) {
  const all = withHomework(classes);
  const mistakes = mistakesOf(all).length;
  const mistakeList = mistakesView(all, (c) => `#/lesson/${c.id}`);
  if (role === "parent") {
    const order = { overdue: 0, todo: 1, handed_in: 2, marked: 3 };
    const sorted = all.sort((a, b) => order[a.state] - order[b.state] || byUrgency(a, b));
    const showMistakes = homeworkTab === "mistakes";
    return `<div class="sec-h title-row"><h1>Homework</h1><div class="seg" role="group" aria-label="Show">${segButton("todo", "All", all.length)}${segButton("mistakes", "Mistakes", mistakes)}</div></div>
      ${showMistakes ? mistakeList : sorted.length ? `<div class="rows">${sorted.map(c => homeworkRow(c)).join("")}</div>` : emptyState({ art: "tasks", icon: "assignment", title: "No homework yet", body: "Homework appears here when the tutor sets it." })}
      <p class="hint">${ms("visibility")}<span>You can view marks and feedback here. ${esc(childName)} answers and hands in homework from their own account.</span></p>`;
  }
  const open = all.filter(isOpen).sort(byUrgency);
  const done = all.filter((c) => !isOpen(c)).sort((a, b) => b.date.localeCompare(a.date));
  const list = homeworkTab === "todo" ? open : done;
  return `<div class="sec-h title-row"><h1>Homework</h1><div class="seg" role="group" aria-label="Show">
      ${segButton("todo", "To do", open.length)}${segButton("done", "Handed in", done.length)}${segButton("mistakes", "Mistakes", mistakes)}</div></div>
    ${homeworkTab === "mistakes" ? mistakeList : list.length ? `<div class="rows">${list.map((c) => homeworkRow(c)).join("")}</div>` : (homeworkTab === "todo"
      ? emptyState({ art: "done", icon: "task_alt", title: "No homework to do", body: "You're up to date." })
      : emptyState({ art: "tasks", icon: "outbox", title: "Nothing handed in yet", body: "Homework you hand in waits here until it's marked." }))}`;
}

export function filesPage(classes) {
  const rows = classes.flatMap((c) =>
    c.materials.map((f) => ({ c, f })),
  );
  return `<h1>Files</h1>${rows.length
    ? `<div class="files">${rows.map(({ c, f }) => fileRow(c, f, { lesson: meta("menu_book", c.title, `From the lesson ${c.title}`) + meta("event", shortDate(c.date), longDate(c.date)) })).join("")}</div>`
    : emptyState({ art: "files", icon: "folder_open", title: "No files yet", body: "Files your tutor shares with a lesson appear here." })}`;
}

const markDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "Australia/Adelaide" });

function markHistory(released) {
  const marks = released.filter(c => c.questions.length && c.review?.length);
  if (!marks.length) return "";
  const row = (c) => {
    const date = c.reviewedAt || c.date;
    const type = { homework: "Homework", test: "Test", exam: "Exam" }[c.assessmentType] || "Homework";
    const context = [c.subject && subjectOf(c.subject).label, type].filter(Boolean).join(" · ");
    return `<li><a class="row" href="#/homework/${esc(c.id)}">
      <div><b>${esc(c.title)}</b><small>${esc(context)} · <time datetime="${esc(date)}">${c.reviewedAt ? "" : "Lesson "}${markDate.format(new Date(date))}</time></small></div>
      <span class="mark num">${scored(c)} / ${totalMarks(c)}</span>${ms("chevron_right")}
    </a></li>`;
  };
  return panel("Mark history", `<ol class="rows">${marks.slice(0, 3).map(row).join("")}</ol>
    ${marks.length > 3 ? `<details><summary data-track="family.earlier_results">${plural(marks.length - 3, "earlier result")}</summary><ol class="rows" start="4">${marks.slice(3).map(row).join("")}</ol></details>` : ""}`,
    { id: "mark-history", cls: "parent-marks" });
}

export function parentWeek(classes, child, schedule = []) {
  const currentDay = today();
  const last = classes.find(c => c.date <= currentDay);
  const report = classes.find(c => c.date <= currentDay && (c.notes?.trim() || c.next?.trim()));
  const homework = withHomework(classes);
  const outstanding = homework.filter(isOpen).sort(byUrgency);
  const homeworkRows = outstanding.map(c => `<li><a class="row" href="#/homework/${esc(c.id)}" data-record="${esc(c.id)}">
    <div><b>${esc(c.title)}</b>${c.subject ? `<small>${esc(subjectOf(c.subject).label)}</small>` : ""}</div>
    <div class="parent-due" data-state="${esc(c.state)}">
      ${c.due ? `<time datetime="${esc(c.due)}">Due ${esc(shortDate(c.due))}</time>` : '<span>No due date</span>'}
      ${c.state === "overdue" ? '<span class="st over">Overdue</span>' : ""}
    </div>
    ${ms("chevron_right").replace('class="ms', 'class="ms go')}
  </a></li>`).join("");
  const answer = (icon, label, value, detail = "") =>
    `<div data-answer="${esc(label)}">${ms(icon)}<div><dt>${esc(label)}</dt><dd>${value}${detail ? `<small>${detail}</small>` : ""}</dd></div></div>`;
  const released = homework.filter(c => c.state === "marked").sort((a, b) => (b.reviewedAt || b.date).localeCompare(a.reviewedAt || a.date));
  const latest = released[0];
  const next = nextLesson(schedule, child.id);
  const exam = outstanding.filter(c => c.assessmentType === "exam" && c.due >= currentDay)
    .sort((a, b) => a.due.localeCompare(b.due))[0];
  const rows = [
    next ? answer("schedule", "Next lesson", `<a href="#/calendar">${next.date === viewToday() ? "Today" : esc(shortDate(next.date))}, <span class="parent-time">${esc([clock(next.time), next.zone].filter(Boolean).join(" "))}</span></a>`, esc([lessonSubject(next).label, `${next.minutes} min`].join(" · ")))
      : answer("schedule", "Next lesson", '<span class="muted">Not booked</span>'),
    exam ? answer("quiz", "Next exam due", `<a href="#/homework/${esc(exam.id)}">${esc(shortDate(exam.due))}</a>`, esc(exam.title)) : "",
    latest && !latest.questions.length ? answer("grading", "Latest feedback", `<a href="#/homework/${esc(latest.id)}">Feedback released</a>`, esc(latest.title)) : "",
    last ? answer("menu_book", "Latest lesson", `<a href="#/lesson/${esc(last.id)}">${esc(last.title)}</a>`, esc([shortDate(last.date), last.subject && subjectOf(last.subject).label].filter(Boolean).join(" · "))) : "",
  ].join("");
  const monday = weekStart(today());
  const sunday = addDays(monday, 6);
  const range = monthName(monday) === monthName(sunday)
    ? `${weekday(monday)} ${dayOfMonth(monday)} to ${weekday(sunday)} ${dayOfMonth(sunday)} ${monthName(sunday)}`
    : `${longDate(monday)} to ${longDate(sunday)}`;
  const homeworkBody = homeworkRows
    ? `<ol class="rows" role="list">${homeworkRows}</ol>`
    : emptyState({ title: "Nothing to hand in", body: `${child.name} has no outstanding homework.`, compact: true });
  const reportBody = report
    ? `<div class="panel-b"><p class="sub">${esc([shortDate(report.date), report.subject && subjectOf(report.subject).label].filter(Boolean).join(" · "))}</p>
      ${report.notes?.trim() ? richText(report.notes, "parent-excerpt") : ""}
      ${report.next?.trim() ? `<h3>Before the next lesson</h3>${richText(report.next, "parent-excerpt")}` : ""}</div>`
    : emptyState({ title: "No lesson report yet", body: "Your tutor's notes appear here after each lesson.", compact: true });
  // The container (.home) starts below the heading: the Add a student button floats beside the heading, and a
  // container next to a float would be narrowed by it.
  return `<div class="family-overview"><h1>${esc(child.name)}'s week</h1><p class="sub" data-week>${esc(range)}</p>${enrolmentLine(child)}
    <div class="home"><div class="home-grid">
      <div class="home-main">
        ${panel(`Homework to hand in ${hcount(outstanding.length)}`, homeworkBody, { id: "outstanding-homework", cls: "parent-homework", attrs: 'data-answer="Homework"', head: '<a href="#/homework">All homework</a>' })}
        ${panel("From the tutor", reportBody, { id: "tutor-report", cls: "parent-report", head: report ? `<a href="#/lesson/${esc(report.id)}">Lesson report ${ms("arrow_forward")}</a>` : "" })}
      </div>
      <div class="home-side">
        ${panel("This week", `<dl class="ans">${rows}</dl>`, { id: "this-week" })}
        ${markHistory(released)}
        ${child.tuitionBalance || child.hourlyRateCents != null ? tuitionSummary(child.tuitionBalance, child.hourlyRateCents) : ""}
      </div>
    </div></div>
    <div data-continue-reading></div>
  </div>`;
}

export function homeworkView(c, role) {
  const back = role === "parent" ? { href: "#/homework", label: "Homework" } : { href: `#/lesson/${c.id}`, label: c.title };
  return homeworkResult(c, { back });
}

export function addStudentPage(method) {
  const pending = method === "details" ? `<form class="box form" id="family-code"><h2>Enter verification code</h2>
    <p>If the details match one student, they will receive a code by email. Ask them to share it if they approve.</p>
    <label for="family-verification-code">Verification code</label>
    <span class="code-cells">
      ${'<span aria-hidden="true"></span>'.repeat(6)}
      <input id="family-verification-code" name="code" type="text" dir="ltr" inputmode="numeric"
        autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" spellcheck="false" required>
    </span>
    ${iconButton("check", "Verify and add student", { type: "submit", primary: true, small: false })}</form>` : method === "email" ?
    `<div class="box"><p>If the address matches a student, they can approve access in Classes. After they approve, check your linked students.</p>${iconButton("refresh", "Check linked students", {href: "#/week", small: false, attrs: "data-family-refresh"})}</div>` : "";
  return `<h1>Add a student</h1>${pending}
    <p class="sub">Only request access for a student you are authorised to represent. We use their email or name and date of birth
      to find their account and ask for approval. The student may see your name or email. If you cannot provide these details,
      ask the tutor for an invitation. <a href="https://stemina.com.au/privacy/#classes-and-family-access">Family privacy</a></p>
    <div class="family-lookup">
    <form class="box form" data-family-method="email"><h2>Student email</h2>
      <label>Email<input type="email" name="email" required maxlength="254"></label>
      ${iconButton("person_add", "Request access by email", { type: "submit", primary: true, small: false })}</form>
    <form class="box form" data-family-method="details"><h2>Student details</h2>
      <label>First name<input name="firstName" maxlength="100" required></label>
      <label>Last name<input name="lastName" maxlength="100" required></label>
      <label>Date of birth${dateField({ name: "dob", required: true })}</label>
      ${iconButton("send", "Send verification code", { type: "submit", primary: true, small: false })}</form></div>`;
}

export function familyApprovals(requests) {
  return requests.map(parent => `<form class="box form" data-approve-family="${esc(parent.id)}"><h2>Parent access request</h2>
    <p>${esc(parent.email || parent.name)} is asking to see your Classes records. Approve only if you recognise this parent.</p>
    <button class="btn" data-track="family.approve_access" aria-label="Approve parent access">Approve access</button></form>`).join("");
}
