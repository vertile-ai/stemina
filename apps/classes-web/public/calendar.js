// Month and week calendars for tutors and families.
import {
  addDays, api, classRecordHref, clock, dayOfMonth, esc, iconButton, inViewZone, isOpen, lessonWhen, lessonWhenLong, longDate, meta, monthName, ms,
  lessonSubject, nextLesson, shortDate, stateChip, subjectOf, today, dateField, viewToday, weekday, weekStart, zoneChip,
} from "./ui.js";

let anchor = ""; // a date inside the shown week or month; empty means today
let unit = "month";
let picked = ""; // tutor: "slot|key" of the selected lesson
let open = ""; // tutor: the open inline form, "add", "move" or "change"
let shown = []; // Lessons visible to the current account in the displayed range
let warned = []; // sections /api/calendar could not load for the displayed range (its `warnings`)
export const calendarWarnings = () => warned;

export const resetCalendar = () => {
  unit = "month";
  anchor = picked = open = "";
};
const occId = (o) => `${o.slot}|${o.key}`;
const nameOf = (home, id) => home.students.find((s) => s.id === id)?.name || id;
const firstName = (name) => name.split(/\s+/)[0];
const minutesOf = (time) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};
const timedMinutes = (o) => o.history?.timedMinutes ?? o.minutes;
function lessonTimeRange(o) {
  if (!o.time) return clock(null);
  const end = minutesOf(o.time) + timedMinutes(o);
  const endTime = [Math.floor(end / 60) % 24, end % 60].map(n => String(n).padStart(2, "0")).join(":");
  return o.time + " – " + endTime + (o.zone ? " " + o.zone : "");
}
// A prominent start time with its zone: "5:00 pm AEDT".
const clockZone = (o) => o.time && o.zone ? `${clock(o.time)} ${o.zone}` : clock(o.time);
const monthStart = (iso, add = 0) => {
  const [y, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + add, 1)).toISOString().slice(0, 10);
};
const chip = (cls, icon, label, fill = false) =>
  `<span class="st ${cls}" role="img" aria-label="${esc(label)}" title="${esc(label)}">${ms(icon, fill)}</span>`;
const submit = (icon, label, value = "", ghost = false) =>
  `<button type="submit" class="btn ib${ghost ? " ghost" : ""}" data-track="cal.submit:${esc(value || icon)}" ${value ? `name="intent" value="${value}"` : ""} aria-label="${esc(label)}" title="${esc(label)}">${ms(icon)}</button>`;
const nav = (what, extra = "") =>
  `<div class="cal-nav"><div class="seg" role="group" aria-label="Calendar view">${["month", "week"].map((v) => `<button type="button" data-action="cal-view:${v}" aria-pressed="${v === what}">${v === "month" ? "Month" : "Week"}</button>`).join("")}</div>${iconButton("chevron_left", `Previous ${what}`, { action: "cal-nav:prev" })}${iconButton("today", `This ${what}`, { action: "cal-nav:today" })}${iconButton("chevron_right", `Next ${what}`, { action: "cal-nav:next" })}${extra}</div>`;

const lessonStates = {
  done: ["done", "check_circle", true, "done and written up"],
  held: ["done", "check_circle", true, "lesson held"],
  draft: ["done", "edit_note", false, "write-up is a draft"],
  moved: ["", "event_repeat", false, ""],
  cancelled: ["off", "event_busy", false, "cancelled"],
  planned: ["", "", false, ""],
};

// Dates in view, "today" and the grid follow the viewer's zone (Adelaide for tutors).
function visibleRange() {
  const date = anchor || viewToday();
  const first = unit === "month" ? monthStart(date) : date;
  const start = weekStart(first);
  const end = unit === "month" ? addDays(weekStart(addDays(monthStart(first, 1), -1)), 6) : addDays(start, 6);
  const title = unit === "month" ? `${monthName(first)} ${first.slice(0, 4)}` : `${shortDate(start)} – ${shortDate(end)}, ${end.slice(0, 4)}`;
  return { first, start, end, title };
}

function calendarGrid(home, lessons, due, range, tutor) {
  const { first: focus, start, end } = range;
  const items = (d) => due.filter((c) => c.due === d).map((c) => dueItem(c, tutor)).join("");
  if (unit === "month") {
    const cells = [];
    for (let d = start; d <= end; d = addDays(d, 1)) {
      const entries = [
        ...lessons.filter((o) => o.original?.date === d).map((o) => monthLesson(home, o, true, tutor)),
        ...lessons.filter((o) => o.date === d).map((o) => monthLesson(home, o, false, tutor)),
      ];
      cells.push(`<div class="cc${d.slice(0, 7) !== focus.slice(0, 7) ? " out" : ""}${d === viewToday() ? " today" : ""}" data-date="${d}"><button class="num day-zoom" data-action="cal-day:${d}" aria-label="Show week of ${longDate(d)}">${dayOfMonth(d)}</button>${items(d)}${entries.join("")}</div>`);
    }
    return `<div class="mon"><div class="mon-h">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<small>${d}</small>`).join("")}</div><div class="mon-b">${cells.join("")}</div></div>`;
  }
  const inWeek = (d) => d >= start && d <= end;
  const blocks = lessons.filter((o) => inWeek(o.date) && o.time);
  const ghosts = lessons.filter((o) => o.original?.time && inWeek(o.original.date));
  const undatedTime = (d) => lessons.flatMap(o => [
    o.date === d && !o.time ? monthLesson(home, o, false, tutor) : "",
    o.original?.date === d && !o.original.time ? monthLesson(home, o, true, tutor) : "",
  ]).join("");
  const spans = [
    ...blocks.map((o) => [minutesOf(o.time), minutesOf(o.time) + timedMinutes(o)]),
    ...ghosts.map((o) => [minutesOf(o.original.time), minutesOf(o.original.time) + timedMinutes(o)]),
  ];
  // Hours shown: 9 am to 6 pm, widened to the earliest and latest lesson of the week.
  const first = Math.floor(Math.min(9 * 60, ...spans.map((s) => s[0])) / 60);
  const last = Math.min(24, Math.ceil(Math.max(18 * 60, ...spans.map((s) => s[1])) / 60));
  const top = (time) => ((minutesOf(time) - first * 60) * 44) / 60;
  const height = (o) => (timedMinutes(o) * 44) / 60;
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const column = (d) => days.indexOf(d) + 2;

  const timeLabel = (time, icon) => `<span class="m">${ms(icon)}${clock(time)}</span>`;
  const block = (o) => {
    const state = tutor ? o.state : familyState(o);
    const [cls, icon, fill, words] = lessonStates[state];
    const s = lessonSubject(o);
    const name = nameOf(home, o.student);
    const label = [`${name}, ${weekday(o.date)} ${clock(o.time)}`, s.label, words,
      o.original && `moved from ${longDate(o.original.date)}, ${clock(o.original.time)}`].filter(Boolean).join(", ");
    const on = occId(o) === picked;
    return `<button type="button" data-subject="${esc(o.subject)}" class="ev ${cls}${on ? " sel" : ""}" data-action="cal-pick:${esc(occId(o))}" ${tutor ? `aria-pressed="${on}"` : ""} data-occ="${esc(occId(o))}" data-state="${state}" aria-label="${esc(label)}" title="${esc(label)}" style="grid-column:${column(o.date)};margin-top:${top(o.time)}px;--lesson-height:${height(o)}px"><b>${esc(tutor ? firstName(name) : s.label)}</b>${timeLabel(o.time, s.icon)}${icon ? ms(icon, fill).replace('class="ms', 'class="ms st-i') : ""}</button>`;
  };
  const ghost = (o) => {
    const s = lessonSubject(o);
    const name = nameOf(home, o.student);
    const label = `${name}, ${weekday(o.original.date)} ${clock(o.original.time)}, ${s.label}, moved to ${longDate(o.date)}, ${clock(o.time)}`;
    return `<button type="button" data-action="cal-pick:${esc(occId(o))}" data-subject="${esc(o.subject)}" class="ev ghost" data-ghost="${esc(occId(o))}" aria-label="${esc(label)}" title="${esc(label)}" style="grid-column:${column(o.original.date)};margin-top:${top(o.original.time)}px;--lesson-height:${height(o)}px"><b>${esc(tutor ? firstName(name) : s.label)}</b>${timeLabel(o.original.time, s.icon)}${ms("redo").replace('class="ms', 'class="ms st-i')}</button>`;
  };

  const hourLabel = (h) => `${h % 12 || 12} ${h < 12 || h === 24 ? "am" : "pm"}`;
  return `<div class="cal-scroll"><div class="cal">
        <div class="cal-h"><span></span>${days.map((d) => `<div class="cal-d${d === viewToday() ? " today" : ""}"><small>${weekday(d).slice(0, 3)}</small><b class="num">${dayOfMonth(d)}</b></div>`).join("")}</div>
        ${lessons.some(o => (!o.time && inWeek(o.date)) || (o.original && !o.original.time && inWeek(o.original.date))) ? `<div class="cal-due"><small>Untimed</small>${days.map(d => `<div>${undatedTime(d)}</div>`).join("")}</div>` : ""}
        ${due.some((c) => inWeek(c.due)) ? `<div class="cal-due"><small>Due</small>${days.map((d) => `<div>${items(d)}</div>`).join("")}</div>` : ""}
        <div class="cal-b" style="height:${(last - first) * 44}px">${days.map((_, i) => `<i class="col" style="grid-column:${i + 2}"></i>`).join("")}<div class="cal-t" aria-hidden="true">${Array.from({ length: last - first }, (_, i) => `<span class="num"><span class="hour-long">${hourLabel(first + i)}</span><span class="week-time">${String(first + i).padStart(2, "0")}:00</span></span>`).join("")}</div>${ghosts.map(ghost).join("")}${blocks.map(block).join("")}</div>
      </div></div>`;
}

export async function tutorCalendar(home, root) {
  const pending = open === "add" && root.querySelector("#cal-add");
  const range = visibleRange();
  const data = await api(`calendar?from=${range.start}&to=${range.end}`);
  shown = data.occurrences.map(inViewZone);
  warned = data.warnings || [];
  const add = iconButton("add", "Add a lesson", { action: "cal-form:add", primary: true, attrs: `aria-expanded="${open === "add"}"` });
  const o = shown.find((x) => occId(x) === picked);
  const due = home.classes.filter((c) => c.due && dueStates[c.state]);
  root.innerHTML = `<div class="sec-h title-row"><h1>${esc(range.title)}</h1>${nav(unit, home.students.length ? add : "")}</div>
    <p class="sub">${zoneChip(range.start, range.end, false)}</p>
    <div class="cal-layout">${calendarGrid(home, shown, due, range, true)}
      ${o || open ? `<aside class="cal-side" aria-label="${open === "add" ? "Add a lesson" : "Selected lesson"}">${open === "add" ? addForm(home, anchor || today()) : panel(home, o)}</aside>` : ""}</div>`;
  if (pending) root.querySelector("#cal-add").replaceWith(pending);
  const from = root.querySelector("#cal-change [name=from]");
  if (from) from.addEventListener("input", () => {
    const end = from.form.querySelector('[value="end"]');
    end.disabled = !from.value;
    end.querySelector("span:last-child").textContent = from.value ? `End weekly lessons from ${longDate(from.value)}` : "End weekly lessons";
  });
}

// The subjects offered are the chosen student's; with none set yet the form says where to set them.
const subjectChoice = (student) =>
  student?.subjects?.length === 1
    ? `<input type="hidden" name="subject" value="${esc(student.subjects[0])}">`
    : student?.subjects?.length
    ? `<label>Subject<select name="subject">${student.subjects.map((key) => `<option value="${esc(key)}">${esc(subjectOf(key).label)}</option>`).join("")}<option value="">Subject unspecified</option></select></label>`
    : `<p class="hint">${ms("info")}<span>Set ${esc(student?.name || "this student")}'s year and subjects on <a href="#/students/${esc(student?.id || "")}">their page</a> before adding lessons.</span></p>`;
export function slotSubjects(home, form) {
  const student = home.students.find((s) => s.id === form.student.value);
  form.querySelector("[data-subject-choice]").innerHTML = subjectChoice(student);
  form.querySelector("button[type=submit]").disabled = !student?.subjects?.length;
}

function addForm(home, date) {
  const first = home.students[0];
  return `<div class="sec-h"><h2>Add a lesson</h2>${iconButton("close", "Close", { action: "cal-dismiss" })}</div>
    <form id="cal-add" class="form cal-form">
      <label>Student<select name="student">${home.students.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</select></label>
      <div data-subject-choice>${subjectChoice(first)}</div>
      <div class="grid2"><label>Date${dateField({ name: "date", value: date, required: true })}</label><label>Start<input name="time" type="time" value="16:00" step="300"></label></div>
      <small>For a past one-off lesson, leave the start blank if it was not recorded.</small>
      <label data-unit="min">Length<span class="sr"> in minutes</span><input name="minutes" type="number" min="15" max="600" value="60" required></label>
      <label class="check"><input name="weekly" type="checkbox" checked>Repeats every week</label>
      <div class="row-actions">${submit("check", "Add the lesson").replace("<button", first?.subjects?.length ? "<button" : "<button disabled")}</div>
    </form>`;
}

function panel(home, o) {
  const s = lessonSubject(o);
  const name = nameOf(home, o.student);
  const status = {
    done: chip("ok", "check_circle", "Done and written up", true),
    held: chip("ok", "check_circle", "Lesson held", true),
    draft: chip("draft", "edit_note", "Write-up is a draft"),
    cancelled: chip("over", "event_busy", "Cancelled"),
    moved: chip("due", "event_repeat", "Moved"),
    planned: "",
  }[o.state];
  const moved = o.original ? meta("event_repeat", `from ${shortDate(o.original.date)}`, `Moved from ${longDate(o.original.date)}, ${clock(o.original.time)}`) : "";
  const repeat = o.weekly ? meta("repeat", `Every ${weekday(o.key)}`, `Repeats every ${weekday(o.key)}`) : meta("event_note", "Once", "A one-off lesson");
  const writeHref = classRecordHref(o);
  const actions = [
    o.cancelled ? "" : iconButton("edit_note", o.record ? "Open the write-up" : "Write up this lesson", { text: o.record ? "Open class record" : "Write class notes", href: writeHref, primary: true, small: false }),
    iconButton("event_repeat", "Move this lesson", { action: "cal-form:move", small: false, attrs: `aria-expanded="${open === "move"}"` }),
    o.cancelled
      ? iconButton("event_available", "Restore this lesson", { action: "cal-restore", small: false })
      : iconButton("event_busy", "Cancel this lesson", { action: "cal-cancel", small: false }),
    o.weekly ? iconButton("repeat", "Change the weekly slot", { action: "cal-form:change", small: false, attrs: `aria-expanded="${open === "change"}"` }) : "",
  ].join("");
  const form = open === "move"
    ? `<form id="cal-move" class="form cal-form"><h3 class="sub-h">Move this lesson</h3>
        <div class="grid2"><label>Date${dateField({ name: "date", value: o.date, required: true })}</label><label>Start<input name="time" type="time" value="${o.time || ""}" step="300" required></label></div>
        <div class="row-actions">${submit("check", "Move this lesson")}${iconButton("close", "Close", { action: "cal-form:close", small: false })}</div></form>`
    : open === "change"
      ? `<form id="cal-change" class="form cal-form"><h3 class="sub-h">Change the weekly slot</h3>
        <label>From <small>first lesson at the new time</small>${dateField({ name: "from", value: o.key, required: true })}</label>
        <div class="grid2"><label>Start<input name="time" type="time" value="${o.slotTime}" step="300" required></label><label data-unit="min">Length<span class="sr"> in minutes</span><input name="minutes" type="number" min="15" max="600" value="${o.minutes}" required></label></div>
        <div class="row-actions">${submit("check", "Change the weekly slot from this date", "change")}<button type="submit" name="intent" value="end" class="btn ghost" data-track="cal.end_weekly" aria-label="End weekly lessons from ${esc(longDate(o.key))}" title="End weekly lessons from ${esc(longDate(o.key))}">${ms("block")}<span>End from ${esc(shortDate(o.key))}</span></button>${iconButton("close", "Close", { action: "cal-form:close", small: false })}</div></form>`
      : "";
  const overdue = home.classes.filter((c) => c.student === o.student && c.state === "overdue");
  return `<div class="sec-h"><h2>${esc(name)}</h2>${iconButton("close", "Close lesson details", { action: "cal-dismiss" })}</div>
    <p class="sub">${meta(s.icon, s.label)}${meta("event", shortDate(o.date), longDate(o.date))}${meta("schedule", `${clockZone(o)}, ${o.minutes} min`, `${clockZone(o)}, ${o.minutes} minutes`)}</p>
    ${o.history?.note ? `<p>${esc(o.history.note)}</p>` : ""}
    <p class="sub">${repeat}${moved}${status}</p>
    <div class="cal-actions">${actions}</div>
    ${form}
    ${overdue.length ? `<h3 class="sub-h">Overdue homework</h3><div class="rows">${overdue.map((c) => `<a class="row" href="#/write/${esc(c.id)}" data-record="${esc(c.id)}"><div><b>${esc(c.title)}</b><small>${meta("event", shortDate(c.due), `Was due ${longDate(c.due)}`)}</small></div>${stateChip(c)}</a>`).join("")}</div>` : ""}`;
}

// ---------- Student and parent: calendar entries ----------
// Show the report status from the lesson date (Adelaide, as the server judges it), even if the tutor wrote it early.
const familyState = (o) => (o.state === "done" && o.adelaideDate > today() ? (o.original ? "moved" : "planned") : o.state);
function monthLesson(home, o, ghost, tutor) {
  const time = clock(ghost ? o.original.time : o.time);
  const state = tutor ? o.state : familyState(o);
  const name = tutor ? nameOf(home, o.student) : lessonSubject(o).label;
  const detail = ghost ? `moved to ${longDate(o.date)}, ${clock(o.time)}` : state;
  const label = esc(`${name}, ${time}, ${detail}`);
  const id = esc(occId(o));
  const selected = tutor ? `aria-pressed="${occId(o) === picked}"` : "";
  return `<button type="button" data-subject="${esc(o.subject)}" class="ci lesson ${ghost ? "off" : lessonStates[state][0]}" data-${ghost ? "ghost" : "occ"}="${id}" data-state="${state}" data-action="cal-pick:${id}" ${selected} title="${label}" aria-label="${label}">
    <span class="ci-time">${ghost || state === "moved" ? "↪ " : ""}${time}</span><span class="lesson-name">${tutor ? `<span class="mobile-subject">${esc(lessonSubject(o).label)} · </span>` : ""}${o.cancelled ? `<s>${esc(name)}</s>` : esc(name)}</span></button>`;
}
const dueStates = {
  todo: ["hw", "assignment", "due"], overdue: ["over", "error", "overdue"],
  handed_in: ["done", "outbox", "handed in"], marked: ["done", "check_circle", "marked"],
};
function dueItem(c, tutor) {
  const [cls, icon, words] = dueStates[c.state];
  const label = `${c.title}, ${words}`;
  return `<a href="#/${tutor ? "write" : "homework"}/${esc(c.id)}" class="ci ${cls}" data-due="${esc(c.id)}" data-state="${c.state}" title="${esc(label)}"><span class="sr">${esc(label)}</span>${ms(icon)}<span aria-hidden="true">${esc(c.title)}</span></a>`;
}
export async function familyCalendar(home, classes, student) {
  const range = visibleRange();
  // A day either side: in the viewer's zone a class near midnight can land on the neighbouring date.
  const data = await api(`calendar?from=${addDays(range.start, -1)}&to=${addDays(range.end, 1)}`);
  warned = data.warnings || [];
  shown = data.occurrences.filter((o) => o.student === student).map(inViewZone);
  const due = classes.filter((c) => c.due && c.state !== "none");
  const next = nextLesson(home.schedule, student);
  const nextDue = classes.filter((c) => isOpen(c) && c.due && c.due >= today()).sort((a, b) => a.due.localeCompare(b.due))[0];
  const sub = `<p class="sub">${next ? meta(lessonSubject(next).icon, lessonWhen(next), `Next lesson, ${lessonSubject(next).label}, ${lessonWhenLong(next)}`) : ""}${nextDue ? meta("assignment", shortDate(nextDue.due), `Next homework due ${longDate(nextDue.due)}, ${nextDue.title}`) : ""}${zoneChip(range.start, range.end, true)}</p>`;

  return `<div class="sec-h title-row"><h1>${esc(range.title)}</h1>${nav(unit)}</div>${sub}
    <div class="family-grid">${calendarGrid(home, shown, due, range, false)}</div>`;
}

export function showLessonDetails(home, id, trigger) {
  const lesson = shown.find((o) => occId(o) === id);
  if (!lesson) return;
  const tutor = home.user.role === "teacher";
  const subject = lessonSubject(lesson);
  const state = tutor ? lesson.state : familyState(lesson);
  const dialog = document.createElement("dialog");
  dialog.className = "lesson-sheet";
  dialog.dataset.subject = lesson.subject;
  dialog.setAttribute("aria-labelledby", "lesson-sheet-title");
  dialog.innerHTML = `<header><span class="subject-symbol">${ms(subject.icon)}</span><h2 id="lesson-sheet-title">${esc(lesson.subject ? subject.label + " lesson" : subject.label)}</h2>
    <button type="button" class="btn ib ghost" data-track="cal.close_details" aria-label="Close lesson details">${ms("close")}</button></header>
    <p>${ms("event")}${esc(longDate(lesson.date))}</p>
    <p>${ms("schedule")}<strong>${esc(lessonTimeRange(lesson))}</strong> · ${lesson.minutes} min</p>
    ${lesson.history?.note ? `<p>${esc(lesson.history.note)}</p>` : ""}
    ${state === "held" ? `<p>${ms("check_circle")}Lesson held</p>` : ""}
    <p>${ms("person")}${esc(nameOf(home, lesson.student))}</p>
    ${lesson.weekly ? `<p>${ms("repeat")}Weekly on ${weekday(lesson.weeklyDay)}s</p>` : ""}
    ${lesson.original ? `<p>${ms("event_repeat")}Moved from ${longDate(lesson.original.date)}, ${clock(lesson.original.time)}</p>` : ""}
    ${["done", "draft", "cancelled"].includes(state) ? `<p>${ms(lessonStates[state][1])}${esc(state === "done" ? "Lesson report available" : state === "draft" ? "Draft report" : "Cancelled")}</p>` : ""}
    ${state === "done" || (tutor && state === "draft") ? iconButton("menu_book", "Open class record", { href: tutor ? classRecordHref(lesson) : `#/lesson/${lesson.record.id}`, text: "Open class record", small: false }) : ""}
    ${!tutor && lesson.adelaideDate <= today() && !lesson.cancelled && !lesson.record ? "<p>Class notes haven’t been published yet.</p>" : ""}
    ${tutor ? `${iconButton("edit_calendar", "Manage lesson", {action: "cal-pick:" + id, primary: true, small: false})}` : ""}`;
  trigger.closest(".cal-layout, .family-grid").append(dialog);
  dialog.addEventListener("close", () => { dialog.remove(); trigger.focus(); }, { once: true });
  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return;
    const { top, bottom, left, right } = dialog.getBoundingClientRect();
    if (e.clientY < top || e.clientY > bottom || e.clientX < left || e.clientX > right) dialog.close();
  });
  dialog.querySelector("header button").addEventListener("click", () => dialog.close());
  dialog.showModal();
}

// ---------- Actions ----------
// Returns a message when the calendar changed on the server, so the caller reloads.
export async function calendarAction(action, arg) {
  if (action === "cal-view" || action === "cal-day") {
    if (action === "cal-day") anchor = arg;
    unit = action === "cal-day" ? "week" : arg;
    picked = "";
    if (open !== "add") open = "";
    return "";
  }
  if (action === "cal-nav") {
    const base = anchor || viewToday();
    const dir = arg === "next" ? 1 : -1;
    anchor = arg === "today" ? "" : unit === "week" ? addDays(weekStart(base), 7 * dir) : monthStart(base, dir);
    picked = "";
    if (open !== "add") open = "";
    return "";
  }
  if (action === "cal-dismiss") {
    picked = open = "";
    return "";
  }
  if (action === "cal-pick") {
    if (picked !== arg) open = "";
    picked = arg;
    return "";
  }
  if (action === "cal-form") {
    open = arg === "close" || open === arg ? "" : arg;
    return "";
  }
  const o = shown.find((x) => occId(x) === picked);
  if (!o) return "";
  if (action === "cal-cancel") {
    await api(`slots/${o.slot}/occurrence`, { key: o.key, action: "cancel" });
    return "Lesson cancelled. The family sees it struck through.";
  }
  if (action === "cal-restore") {
    await api(`slots/${o.slot}/occurrence`, { key: o.key, action: "move", date: o.key, time: o.slotTime });
    return "Lesson restored.";
  }
  return "";
}

export async function calendarSubmit(form, submitter) {
  const f = Object.fromEntries(new FormData(form));
  if (form.id === "cal-add") {
    const { id } = await api("slots", { student: f.student, subject: f.subject, date: f.date, time: f.time, minutes: f.minutes, weekly: Boolean(f.weekly) });
    anchor = f.date;
    picked = `${id}|${f.date}`;
    open = "";
    return "Lesson added.";
  }
  const o = shown.find((x) => occId(x) === picked);
  if (!o) return "";
  if (form.id === "cal-move") {
    await api(`slots/${o.slot}/occurrence`, { key: o.key, action: "move", date: f.date, time: f.time });
    open = "";
    return "Lesson moved. Other weeks are unchanged.";
  }
  const end = submitter?.value === "end";
  const { id, removed } = await api(`slots/${o.slot}/${end ? "end" : "change"}`, { from: f.from, time: f.time, minutes: f.minutes });
  picked = end ? "" : `${id}|${f.from}`;
  anchor = f.from;
  open = "";
  return removed ? "Weekly slot removed." : end ? "Weekly slot ended." : "Weekly slot changed from that date.";
}
