// Shared helpers for every Classes screen: escaping, API calls, icons, dates, statuses, rich text and files.
import { CLASS_TIME_ZONE, classTimeIn, formatAuDate, parseAuDate, wallIn, wallInstant, zoneAbbr } from "./dates.js";
export async function renderMarkdown(source, url) {
  const renderer = await import("./markdown.js");
  return renderer.renderMarkdown(source, url);
}

export const root = document.querySelector("#app");
const note = document.querySelector("#notice");
let noticeTimer;

export const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch],
  );

// Part of a page the server could not load (the `warnings` of /api/home and /api/calendar: a section that failed is
// sent empty instead of failing the page). One quiet line at the top of the screen says what may be missing.
const SECTION_NAMES = {
  classes: "lessons and homework", schedule: "timetable", students: "students", lessonUsage: "lesson hours",
  missingWriteUps: "write-ups to do", prepared: "prepared lessons", teachers: "teachers", familyRequests: "family requests",
  feedback: "question ratings",
};
export function showDegraded(sections) {
  root.querySelector("#degraded")?.remove();
  const names = [...new Set((sections || []).map((s) => SECTION_NAMES[s] || "some details"))];
  if (!names.length) return;
  const list = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names.at(-1) : names[0];
  const note = document.createElement("p");
  note.id = "degraded";
  note.className = "degraded";
  note.setAttribute("role", "status");
  note.innerHTML = `${ms("info")}<span>Some of this page couldn’t load just now (${esc(list)}), so it may be incomplete. Refresh to try again.</span>`;
  root.prepend(note);
}
export function message(text) {
  note.textContent = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (note.textContent = ""), 6500);
}

export async function api(path, body, raw = false) {
  if (raw) {
    const { url } = await api(path, { size: body.size });
    const uploaded = await fetch(url, { method: "PUT", body, credentials: "omit" }).catch(() => {
      throw Object.assign(Error("Could not reach Classes. Check your connection and try again."), { offline: true });
    });
    if (!uploaded.ok) throw Error("Could not upload the file.");
    return api(path, await uploaded.json());
  }
  let r;
  try {
    r = await fetch(
      "/api/" + path,
      body === undefined
        ? {}
        : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
    );
  } catch {
    // No connection: the caller decides what to say; the raw browser message is never shown.
    throw Object.assign(Error("Could not reach Classes. Check your connection and try again."), { offline: true });
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error(data.error), { status: r.status, existing: data.existing });
  if (body !== undefined) trackKeyAction(path);
  return data;
}

// Key actions for usage tracking (track.js is a separate script that may not be there: tracking is optional).
const KEY_ACTIONS = [[/^classes\/[^/]+\/submit$/, "homework_submit"], [/^classes\/[^/]+\/review$/, "homework_review"], [/^classes\/[^/]+\/schedule$/, "lesson_schedule"], [/^students\/[^/]+\/invitations$/, "invitation_send"]];
function trackKeyAction(path) {
  try { const hit = KEY_ACTIONS.find(([re]) => re.test(path)); if (hit) window.track?.(hit[1]); } catch { /* never into the page */ }
}

export async function apiText(path) {
  const r = await fetch("/api/" + path, { cache: "no-store" });
  if (!r.ok) throw Error(`Could not open ${r.status} material`);
  return r.text();
}

// ---------- Icons ----------
export const ms = (name, fill = false) => `<span class="ms${fill ? " fill" : ""}" aria-hidden="true">${name}</span>`;
// A meta fact: icon plus value, with the full sentence as tooltip and for screen readers.
export const meta = (icon, text, title = "") =>
  `<span class="m"${title ? ` title="${esc(title)}"` : ""}>${icon ? ms(icon) : ""}${title ? `<span class="sr">${esc(title)}</span><span aria-hidden="true">${esc(text)}</span>` : esc(text)}</span>`;
// A lesson's topic as a meta fact, left out when it only repeats the title.
const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
export const topicMeta = (topic, title) => topic && !same(topic, title) ? meta("", topic) : "";
export const teacherCredit = c => c?.teacherName ? meta("person", `Teacher · ${c.teacherName}`) : "";
// An icon-only button or link. Its name is both the accessible name and the tooltip. For click tracking it is named by
// `action` (data-action, the part before ":"), else `track`, else its icon (`icon:save`): the label is not used there,
// because it can hold a student's name.
export function iconButton(icon, label, { action, track, href, primary = false, small = true, text = "", fill = false, type = "button", attrs = "" } = {}) {
  const cls = `btn${primary ? "" : " ghost"}${text ? "" : " ib"}${small ? " sm" : ""}`;
  const inner = ms(icon, fill) + (text ? `<span>${esc(text)}</span>` : "");
  const named = `aria-label="${esc(label)}" title="${esc(label)}"`;
  return href
    ? `<a class="${cls}" href="${esc(href)}" ${named} ${attrs}>${inner}</a>`
    : `<button type="${type}" class="${cls}" ${action ? `data-action="${esc(action)}"` : ""} ${track || !action ? `data-track="${esc(track ?? `icon:${icon}`)}"` : ""} ${named} ${attrs}>${inner}</button>`;
}

// A count beside a heading.
export const hcount = (n) => `<span class="hcount num">${n}</span>`;

// A home-page panel: a surface with a header row (title HTML, optional right-hand link) and its body.
export const panel = (title, body, { id = "", cls = "", attrs = "", head = "" } = {}) =>
  `<section class="panel${cls ? " " + cls : ""}" ${id ? `aria-labelledby="${id}"` : ""} ${attrs}><div class="panel-h"><h2${id ? ` id="${id}"` : ""}>${title}</h2>${head}</div>${body}</section>`;

// Ghost previews for full empty states: a faded, grey mock of what the page holds once it has data.
const gTask = (t, due) => `<div class="g-row"><i class="g-check"></i><span class="g-t">${t}</span><span class="g-pill g-end">${due}</span></div>`;
const gDone = (t) => `<div class="g-row"><i class="g-check on">${ms("check")}</i><span class="g-t g-strike">${t}</span></div>`;
const gLesson = (d, m, t, s) => `<div class="g-row"><i class="g-date"><b>${d}</b><small>${m}</small></i><div class="g-stack"><span class="g-t">${t}</span><span class="g-s">${s}</span></div></div>`;
const gFile = (n, size) => `<div class="g-row"><i class="g-tile">${ms("picture_as_pdf")}</i><span class="g-t">${n}</span><span class="g-s g-end">${size}</span></div>`;
const gPerson = (i, n, s) => `<div class="g-row"><i class="g-avatar">${i}</i><span class="g-t">${n}</span><span class="g-pill">${s}</span></div>`;
const gMsg = (t, p, d) => `<div class="g-row"><div class="g-stack"><span class="g-t">${t}</span><span class="g-s">${p}</span></div><span class="g-s g-end">${d}</span></div>`;
const gSubject = (icon, label) => `<div class="g-subject">${ms(icon)}<span class="g-t">${label}</span></div>`;
const gReview = (q, t, mark) => `<div class="g-row"><span class="g-q">${q}</span><span class="g-t">${t}</span><span class="g-s g-end g-mark">${ms("close")}${mark}</span></div>`;
const blankArt = {
  tasks: gTask("Quadratics worksheet", "Due Fri") + gTask("Vectors problem set", "Due Mon") + gTask("Chapter 4 review", "Next week"),
  done: gDone("Quadratics worksheet") + gDone("Vectors problem set") + gDone("Chapter 4 review"),
  lessons: gLesson("12", "Mar", "Differentiation rules", "Maths Methods · 60 min") + gLesson("19", "Mar", "Projectile motion", "Physics · 60 min") + gLesson("26", "Mar", "Integration by parts", "Maths Methods · 60 min"),
  files: gFile("Lesson notes.pdf", "240 KB") + gFile("Worked examples.pdf", "1.2 MB") + gFile("Formula sheet.pdf", "88 KB"),
  people: gPerson("AC", "Alex Chen", "Physics") + gPerson("JP", "Jamie Park", "Maths Methods") + gPerson("SR", "Sam Rivera", "Chemistry"),
  search: `<div class="g-row"><div class="g-search">${ms("search")}<span>Search</span></div></div><div class="g-row"><i class="g-bar" style="width:60%"></i></div><div class="g-row"><i class="g-bar" style="width:40%"></i></div>`,
  inbox: gMsg("Homework reminder", "Quadratics worksheet is due Friday", "Tue") + gMsg("Lesson moved", "Thursday's lesson starts at 5 pm", "Mon") + gMsg("New feedback", "Your vectors problem set was marked", "Fri"),
  subjects: `<div class="g-grid">${gSubject("functions", "Maths Methods") + gSubject("science", "Physics") + gSubject("experiment", "Chemistry") + gSubject("calculate", "Specialist Maths")}</div>`,
  review: gReview("Q2", "Expand and simplify", "1 / 3") + gReview("Q5", "Solve for x", "0 / 2") + gReview("Q7", "Sketch the graph", "2 / 4"),
  missing: `<div class="g-row"><i class="g-bar" style="width:40%"></i></div><div class="g-page">${ms("link_off")}</div>`,
};

// One empty state for every screen. Full: a page or panel with nothing in it (a ghost preview named by `art`, else an
// icon tile; title, one sentence, optional action). Compact: a section inside a page that has other content (dashed
// box, no icon). `action` is trusted HTML.
export function emptyState({ art, icon, title, body = "", action = "", compact = false }) {
  const top = compact ? ""
    : art ? `<div class="blank-art" aria-hidden="true"><div class="ghost ghost-${art}">${blankArt[art]}</div><span class="blank-icon">${ms(icon)}</span></div>`
    : `<span class="blank-icon">${ms(icon)}</span>`;
  return `<div class="blank empty${compact ? " compact" : ""}">${top}<p class="blank-title">${esc(title)}</p>${body ? `<p class="blank-body">${esc(body)}</p>` : ""}${action ? `<div class="blank-action">${action}</div>` : ""}</div>`;
}

// ---------- Dates ----------
const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const parts = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
export const shortDate = (iso) => {
  if (!iso) return "";
  const d = parts(iso);
  return `${days[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()} ${months[d.getUTCMonth()].slice(0, 3)}`;
};
export const longDate = (iso) => {
  if (!iso) return "";
  const d = parts(iso);
  return `${days[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
};
// Lessons happen in Adelaide; "today" and "late" use its calendar, the same as the server's state.
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" }).format(new Date());
export const localDay = (timestamp) =>
  timestamp ? new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" }).format(new Date(timestamp)) : "";
export const daysLate = (due) => Math.round((parts(today()) - parts(due)) / 86400000);
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const addDays = (iso, n) => new Date(parts(iso).getTime() + n * 86400000).toISOString().slice(0, 10);
export const weekStart = (iso) => addDays(iso, -((parts(iso).getUTCDay() + 6) % 7));
export const weekday = (iso) => days[parts(iso).getUTCDay()];
export const monthName = (iso) => months[parts(iso).getUTCMonth()];
export const dayOfMonth = (iso) => parts(iso).getUTCDate();
// Adelaide wall-clock time now, HH:MM.
export const nowTime = () =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Adelaide", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
// Class times are shown in the viewer's zone: a family account's own, Adelaide for tutors (who enter Adelaide times).
// Lesson dates, due dates and "attended" stay on the Adelaide calendar (today() above).
let viewZone = CLASS_TIME_ZONE;
export const setViewZone = (zone) => { viewZone = zone || CLASS_TIME_ZONE; };
export const viewToday = () => wallIn(new Date(), viewZone).date;
export const viewNow = () => wallIn(new Date(), viewZone).time;
const at = (date, time) => time ? classTimeIn(date, time, viewZone) : { date, time, zone: "" };
/** A schedule occurrence with its date, time and moved-from in the viewer's zone, plus that zone's short name. The
 *  Adelaide date stays in `adelaideDate` for the lesson-date rules; `key` and `slot` are untouched for the API. */
export function inViewZone(o) {
  const here = at(o.date, o.time);
  return { ...o, date: here.date, time: here.time, zone: here.zone, adelaideDate: o.date,
    original: o.original && { date: at(o.original.date, o.original.time).date, time: at(o.original.date, o.original.time).time },
    weeklyDay: o.weekly && o.slotTime ? at(o.key, o.slotTime).date : o.key };
}
/** The viewer's zone as a chip for a calendar or agenda showing `from`..`to`: "AEDT", or "ACST/ACDT" across a change.
 *  For a family account it opens Profile settings, where the zone is chosen. */
export function zoneChip(from, to, family) {
  const names = [...new Set([from, to].map((d) => zoneAbbr(wallInstant(d, "12:00", viewZone), viewZone)))].join("/");
  const city = viewZone.split("/").pop().replaceAll("_", " ");
  const chip = meta("public", names, `Times are shown in ${city} time (${names})`);
  return family ? `<a class="zone-chip" href="#/settings">${chip}</a>` : chip;
}
// "16:30" → "4:30 pm"
export const clock = (time) => {
  if (!time) return "Time not recorded";
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};


// A date field the family and tutors type as dd/mm/yyyy. The named input stays type=date with an ISO value so
// forms and scripts keep sending yyyy-mm-dd. The native control is only the calendar button; its locale-dependent
// text is hidden, because Chrome would otherwise show 11/28/2026 on a US-locale browser.
export function dateField({ name, value = "", required = false, readonly = false, min = "", max = "", attrs = "" } = {}) {
  const iso = formatAuDate(value) ? String(value).slice(0, 10) : "";
  const req = required ? " required" : "";
  const ro = readonly ? " readonly" : "";
  const bounds = `${min ? ` min="${esc(min)}"` : ""}${max ? ` max="${esc(max)}"` : ""}`;
  return `<span class="date-field">
    <input type="text" class="date-display" inputmode="numeric" autocomplete="off" placeholder="dd/mm/yyyy" maxlength="10"
      spellcheck="false" value="${esc(formatAuDate(iso))}"${ro}${req}>
    <input type="date" class="date-value" name="${esc(name)}" value="${esc(iso)}"${req}${ro}${bounds} ${attrs}
      aria-label="Choose a date from the calendar" title="Choose a date from the calendar">
  </span>`;
}

export function bindDateFields(scope = document) {
  const valueDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  const disabledDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "disabled");
  const requiredDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "required");
  for (const field of scope.querySelectorAll(".date-field")) {
    if (field.dataset.bound) continue;
    const display = field.querySelector(".date-display");
    const value = field.querySelector("input.date-value");
    if (!display || !value || !valueDesc) continue;
    field.dataset.bound = "true";
    const paint = () => {
      display.value = formatAuDate(value.value) || (value.value ? display.value : "");
    };
    const syncEnabled = () => {
      display.readOnly = value.readOnly;
      display.disabled = value.disabled;
    };
    const applyDisplay = () => {
      const raw = display.value.trim();
      if (!raw) {
        valueDesc.set.call(value, "");
        const message = value.required ? "Enter a date as dd/mm/yyyy." : "";
        display.setCustomValidity(message);
        value.setCustomValidity(message);
        return;
      }
      const iso = parseAuDate(raw);
      if (!iso) {
        display.setCustomValidity("Enter a date as dd/mm/yyyy.");
        return;
      }
      if (value.min && iso < value.min) {
        display.setCustomValidity("This date is too early.");
        return;
      }
      if (value.max && iso > value.max) {
        display.setCustomValidity("This date is too late.");
        return;
      }
      display.setCustomValidity("");
      value.setCustomValidity("");
      valueDesc.set.call(value, iso);
      display.value = formatAuDate(iso);
    };
    display.addEventListener("change", applyDisplay);
    display.addEventListener("blur", applyDisplay);
    display.addEventListener("input", () => {
      const iso = parseAuDate(display.value);
      if (iso) {
        display.setCustomValidity("");
        value.setCustomValidity("");
        valueDesc.set.call(value, iso);
      }
    });
    value.addEventListener("input", paint);
    value.addEventListener("change", paint);
    value.form?.addEventListener("submit", () => applyDisplay());
    Object.defineProperty(value, "value", {
      configurable: true,
      enumerable: true,
      get() { return valueDesc.get.call(this); },
      set(next) { valueDesc.set.call(this, next); paint(); },
    });
    if (disabledDesc) {
      Object.defineProperty(value, "disabled", {
        configurable: true,
        enumerable: true,
        get() { return disabledDesc.get.call(this); },
        set(next) { disabledDesc.set.call(this, next); syncEnabled(); },
      });
    }
    if (requiredDesc) {
      Object.defineProperty(value, "required", {
        configurable: true,
        enumerable: true,
        get() { return requiredDesc.get.call(this); },
        set(next) {
          requiredDesc.set.call(this, next);
          display.required = next;
        },
      });
    }
    value.addEventListener("invalid", () => {
      if (!value.value) display.setCustomValidity(value.required ? "Enter a date as dd/mm/yyyy." : "");
      display.reportValidity();
    });
    syncEnabled();
    paint();
  }
}
// A click anywhere on a date or time chip opens the browser's own picker; typing into the field still works.
document.addEventListener("click", (e) => {
  const input = e.target.closest?.(".date-field")?.querySelector("input.date-value")
    || (e.target.matches?.('input[type="time"]') ? e.target : null);
  if (!input || input.readOnly || input.disabled || typeof input.showPicker !== "function") return;
  try { input.showPicker(); } catch {}
});

// ---------- Lessons on the calendar ----------
// The catalogue (keys and labels) comes from the server; each subject's icon is here.
const subjectIcons = { math: "functions", chemistry: "experiment", biology: "biotech", physics: "science" };
export const subjects = {};
export function setSubjects(catalogue) {
  for (const key of Object.keys(subjects)) delete subjects[key];
  for (const { key, label } of catalogue) subjects[key] = { label, icon: subjectIcons[key] || "school" };
}
export const subjectOf = (key) => subjects[key] || { label: "Lesson", icon: "event" };
export function lessonSubject(o) {
  if (o.subject) return subjectOf(o.subject);
  const label = o.history?.subjects || (o.history || (!o.weekly && (o.adelaideDate ?? o.date) < today()) ? "Subject not recorded" : "Subject set in class");
  return { label, icon: "event" };
}
// A student's year and enrolled subjects: "Year 11, Math, Chemistry" as words, or as icon facts.
export const enrolmentText = (s) =>
  [s?.year ? `Year ${s.year}` : "", ...(s?.subjects || []).map((k) => subjectOf(k).label)].filter(Boolean).join(", ");
export const enrolmentFacts = (s) =>
  s?.year
    ? meta("school", `Year ${s.year}`) + s.subjects.map((k) => meta(subjectOf(k).icon, subjectOf(k).label)).join("")
    : "";
// The first lesson still to come for a learner, from the server's schedule. Cancelled lessons are skipped.
// Judged in the viewer's zone, like the times shown.
export const nextLesson = (schedule, student) =>
  (schedule || []).find((o) => o.student === student && !o.cancelled && (o.date > viewToday() || (o.date === viewToday() && o.time > viewNow())));
export const lessonWhen = (o) => `${o.date === viewToday() ? "Today" : shortDate(o.date)}, ${clock(o.time)}`;
export const lessonWhenLong = (o) => `${o.date === viewToday() ? "Today" : longDate(o.date)}, ${clock(o.time)}`;

// ---------- Homework facts ----------
// "$70" or "$33.33": whole dollars have no cents.
export const dollars = (cents) => "$" + (cents / 100).toLocaleString("en-AU", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });
export const hourlyRate = (cents) => `${dollars(cents)} per hour`;
export const ratePerHour = (cents) => `${dollars(cents)}/h`;
// "12 hours left", "No hours left", "2.5 hours over": the words carry the state, never a minus sign.
export const hoursLeftText = (remaining) =>
  remaining < 0 ? `${plural(Math.abs(remaining), "hour")} over` : remaining === 0 ? "No hours left" : `${plural(remaining, "hour")} left`;
// The hourly rate as an icon fact. data-hourly-rate marks the visible short text ("$60/h").
export const rateFact = (cents, title = `Hourly rate ${hourlyRate(cents)}`) =>
  meta("sell", ratePerHour(cents), title).replace('<span aria-hidden="true">', '<span aria-hidden="true" data-hourly-rate>');
// A parent's view of one child's tuition, as a home-page side panel. rateCents is that child's hourly rate (null when
// the server sent none).
export function tuitionSummary(balance, rateCents = null) {
  const rate = rateCents == null ? "" : rateFact(rateCents);
  if (!balance) return panel("Tuition", rate ? `<p class="tuition-facts">${rate}</p>` : "", { id: "tuition", cls: "tuition" });
  const { purchasedHours, completedHours, paidCents, pendingHours = 0 } = balance;
  const remaining = Math.round((purchasedHours - completedHours) * 100) / 100;
  const state = remaining < 0 ? "over" : remaining === 0 ? "none" : "ok";
  const text = hoursLeftText(remaining);
  const number = String(Math.abs(remaining));
  const left = state === "none"
    ? `${ms("warning")}<span>${esc(text)}</span>`
    : `${ms(state === "over" ? "error" : "hourglass_top")}<span class="tuition-num">${esc(number)}</span> <span class="tuition-words">${esc(text.slice(number.length + 1))}</span>`;
  const used = purchasedHours > 0 ? Math.min(Math.max(completedHours / purchasedHours, 0), 1) : completedHours > 0 ? 1 : 0;
  const usedTitle = `${completedHours} of ${plural(purchasedHours, "hour")} used`;
  const facts = [
    pendingHours > 0 ? meta("pending_actions", `${pendingHours.toFixed(2)} h`, `${pendingHours.toFixed(2)} hours pending`) : "",
    paidCents == null ? "" : meta("payments", dollars(paidCents), `Total paid ${dollars(paidCents)}`),
    rate,
  ].join("");
  return panel("Tuition", `<div class="panel-b tuition-now" data-state="${state}">
      <p class="tuition-left">${left}</p>
      <div class="tuition-meter"><div class="tuition-bar" aria-hidden="true" style="--used: ${used}"></div>
        <span class="tuition-used" role="img" aria-label="${esc(usedTitle)}" title="${esc(usedTitle)}">${esc(`${completedHours} / ${purchasedHours} h`)}</span></div>
    </div>${facts ? `<p class="tuition-facts">${facts}</p>` : ""}`, { id: "tuition", cls: "tuition" });
}
export const totalMarks = (c) => c.questions.reduce((sum, q) => sum + q.marks, 0);
export const scored = (c) => c.review?.reduce((sum, r) => sum + r.mark, 0);
export const isOpen = (c) => c.state === "todo" || c.state === "overdue";
export const hasAnswer = (a) =>
  Boolean(a && (a.lines?.length || a.text.trim() || a.files.length || a.selected?.length || a.parts?.some((p) => p.trim())));
export const firstUnanswered = (c) => {
  const i = c.answers.findIndex((a) => !hasAnswer(a));
  return i === -1 ? 0 : i;
};
// Overdue first, then by due date (no due date last), then oldest lesson first.
export const byUrgency = (a, b) =>
  (b.state === "overdue") - (a.state === "overdue") ||
  (a.due || "9999").localeCompare(b.due || "9999") ||
  a.date.localeCompare(b.date);

// One status chip per homework state. Always an icon, and a value or word where there is one; never colour alone.
export function stateChip(c, { compact = false } = {}) {
  const chip = (cls, icon, text, label, fill = false) =>
    `<span class="st ${cls}" data-state="${c.state}" role="img" aria-label="${esc(label)}" title="${esc(label)}">${ms(icon, fill)}${compact ? "" : esc(text)}</span>`;
  if (c.state === "todo")
    return chip("", "radio_button_unchecked", c.due ? shortDate(c.due) : "", c.due ? `To do, due ${longDate(c.due)}` : "To do");
  if (c.state === "overdue") {
    const late = daysLate(c.due);
    return chip("over", "error", plural(late, "day"), `Overdue by ${plural(late, "day")}`);
  }
  if (c.state === "handed_in") return chip("in", "outbox", "", "Handed in");
  if (c.state === "marked") {
    if (!c.questions.length) return chip("ok", "check_circle", "Feedback released", "Feedback released", true);
    const total = `${scored(c)} / ${totalMarks(c)}`;
    return chip("ok", "check_circle", total, `Marked, ${scored(c)} out of ${totalMarks(c)}`, true);
  }
  return "";
}
export const draftChip = () =>
  `<span class="st draft" data-publication="draft" role="img" aria-label="Draft, not visible to the family" title="Draft, not visible to the family">${ms("edit_note")}</span>`;

// ---------- Rich text ----------
export function richText(value, className = "rich-text") {
  const text = String(value ?? "");
  return `<div class="${className}" data-rich-text="${esc(text)}">${esc(text)}</div>`;
}
export async function hydrateRichText() {
  bindDateFields(root?.ownerDocument || document);
  for (const input of root.querySelectorAll(".sec-answer textarea, .hw .q textarea.ta")) formulaField(input);
  const blocks = [...root.querySelectorAll("[data-rich-text]")];
  await Promise.all(
    blocks.map(async (block) => {
      try {
        const rendered = await renderMarkdown(block.dataset.richText || "");
        for (const className of block.classList) if (className !== "rich-text") rendered.classList.add(className);
        if (block.classList.contains("fill-in")) {
          const input = block.parentElement.querySelector('input[aria-label="Fill in the blank"]');
          const walker = document.createTreeWalker(rendered, NodeFilter.SHOW_TEXT);
          while (input && walker.nextNode()) {
            const node = walker.currentNode;
            const offset = node.textContent.indexOf("□");
            if (offset < 0) continue;
            const rest = node.splitText(offset);
            rest.deleteData(0, 1);
            const label = input.closest("label");
            const formula = document.createElement("button");
            formula.dataset.track = "formula.blank";
            formula.type = "button";
            formula.className = "btn ghost sm";
            const display = async () => {
              const match = /^\$(.*)\$$/.exec(input.value);
              input.hidden = !!match;
              formula.textContent = match ? "" : "Formula";
              formula.title = match ? "Edit formula" : "Insert formula";
              if (match) (await import("./markdown.js")).renderFormula(match[1], formula, { throwOnError: false });
            };
            formula.onclick = async () => {
              const { editFormula } = await import("./formula-answer.js");
              editFormula(input.value.replace(/^\$(.*)\$$/, "$1"), value => {
                input.value = value ? "$" + value + "$" : "";
                display();
                input.dispatchEvent(new Event("input", { bubbles: true }));
              }, input.closest("[data-subject]")?.dataset.subject);
            };
            display();
            rest.before(input, formula);
            label.remove();
            break;
          }
        }
        block.replaceWith(rendered);
      } catch (error) {
        block.textContent = error.message;
        block.className = "markdown-error";
      }
    }),
  );
}

// Question editors are created on demand, including when the teacher adds a question.
root?.addEventListener("toggle", (e) => {
  if (!e.target.matches(".q-fold[open]")) return;
  for (const input of e.target.querySelectorAll("textarea")) formulaField(input);
}, true);

// Keep the native textarea and its form value. Only switch to inline, editable formula
// buttons once there is mathematics to display. Markdown outside a formula stays plain text.
function formulaField(input) {
  if (input.closest(".formula-writing")) return;
  const focused = input === document.activeElement;
  const label = input.closest("label");
  const name = label?.querySelector(".md-label, .sr")?.textContent || label?.firstChild.textContent.trim();
  const box = document.createElement("div");
  box.className = "formula-writing";
  box.innerHTML = `<div class="formula-text" contenteditable="plaintext-only" role="textbox" aria-multiline="true" hidden></div>
    <button type="button" class="formula-add" data-track="formula.insert" aria-haspopup="dialog">${ms("function")}Formula</button>`;
  const editor = box.firstElementChild;
  const add = box.lastElementChild;
  const subject = () => root.querySelector("#write [name=subject]")?.value || input.closest("[data-subject]")?.dataset.subject;
  if (!["criteria", "options"].includes(input.name) && !input.closest(".fill-in")) {
    box.insertAdjacentHTML("beforeend", '<div class="block-tools"><button type="button" data-track="block.table">Table</button><button type="button" data-track="block.code">Code</button></div>');
    for (const button of box.querySelectorAll(".block-tools button")) {
      button.onmousedown = e => e.preventDefault();
      button.onclick = () => { rememberCaret(); openBlock(button.textContent.toLowerCase()); };
    }
    if (subject() === "chemistry") {
      const tools = box.querySelector(".block-tools");
      tools.insertAdjacentHTML("afterbegin", `<button type="button" data-track="formula.elements" aria-label="Periodic table" title="Periodic table" aria-haspopup="dialog">${ms("grid_on")}<span>Periodic table</span></button>`);
      tools.firstElementChild.onmousedown = e => e.preventDefault();
      tools.firstElementChild.onclick = () => { rememberCaret(); open({ periodic: true }); };
    }
  }
  editor.setAttribute("aria-label", name);
  input.setAttribute("aria-label", name);
  input.replaceWith(box);
  box.prepend(input);
  if (focused) input.focus({ preventScroll: true });
  let caret;
  function sync() {
    input.value = [...editor.childNodes].map(node => node.dataset?.formula ?? node.dataset?.source ?? node.textContent).join("");
    if (!editor.querySelector("[data-formula], [data-source]")) {
      const before = new Range();
      before.selectNodeContents(editor);
      const selection = window.getSelection();
      if (editor.contains(selection.focusNode)) before.setEnd(selection.focusNode, selection.focusOffset);
      const end = before.toString().length;
      editor.hidden = true;
      input.hidden = false;
      input.focus();
      input.setSelectionRange(end, end);
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function token(latex, render, delimiter = "$") {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.track = "formula.edit";
    button.contentEditable = "false";
    button.dataset.formula = delimiter + latex + delimiter;
    button.title = "Edit formula";
    render(latex, button, { strict: "ignore", throwOnError: false });
    button.onclick = () => open({ existing: button, initial: latex, delimiter });
    return button;
  }
  function show(render) {
    const text = input.value;
    let start = 0;
    editor.replaceChildren();
    const tokens = /^(`{3,})\n[\s\S]*?^\1$|^\|[^\n]*\|\n\|(?:\s*---\s*\|)+(?:\n\|[^\n]*\|)*|(?<!\\)([$]{1,2})((?:\\.|[^$\\\n])+)\2/gm;
    for (const match of text.matchAll(tokens)) {
      editor.append(text.slice(start, match.index), match[2] ? token(match[3], render, match[2])
        : blockToken(match[1] ? "code" : "table", match[0]));
      start = match.index + match[0].length;
    }
    if (!start) return;
    editor.append(text.slice(start));
    input.hidden = true;
    editor.hidden = false;
  }
  function rememberCaret() {
    const selection = window.getSelection();
    if (selection.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      caret = selection.getRangeAt(0).cloneRange();
    }
  }
  function insertion(existing) {
    const { selectionStart, selectionEnd } = input;
    return item => {
      const last = item.lastChild && item.nodeType === Node.DOCUMENT_FRAGMENT_NODE ? item.lastChild : item;
      if (existing) existing.replaceWith(item);
      else if (!input.hidden) {
        editor.replaceChildren(input.value.slice(0, selectionStart), item, input.value.slice(selectionEnd));
        input.hidden = true;
        editor.hidden = false;
      } else if (caret && editor.contains(caret.commonAncestorContainer)) {
        caret.deleteContents();
        caret.insertNode(item);
      } else editor.append(item);
      editor.focus();
      const range = new Range();
      range.setStartAfter(last);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      sync();
    };
  }
  function blockToken(kind, source) {
    const button = document.createElement("button");
    button.dataset.track = "block.edit";
    button.type = "button";
    button.contentEditable = "false";
    button.dataset.source = source;
    button.className = "answer-block";
    button.setAttribute("aria-label", "Edit " + kind);
    renderMarkdown(source).then(view => button.replaceChildren(view));
    button.onclick = () => openBlock(kind, button);
    return button;
  }
  async function openBlock(kind, existing) {
    const put = insertion(existing);
    const { editBlock } = await import("./answer-blocks.js");
    editBlock(kind, existing?.dataset.source || "", source => {
      if (!source) return put(document.createTextNode(""));
      const token = blockToken(kind, source);
      if (existing) return put(token);
      const group = document.createDocumentFragment();
      group.append("\n\n", token, "\n\n");
      put(group);
    });
  }
  async function open({ existing, initial = "", delimiter = "$", periodic = false } = {}) {
    const put = insertion(existing);
    try {
      const [{ editFormula }, { renderFormula }] = await Promise.all([import("./formula-answer.js"), import("./markdown.js")]);
      editFormula(initial, (latex) => {
        put(latex ? token(latex, renderFormula, delimiter) : document.createTextNode(""));
      }, subject(), periodic);
    } catch {
      message("The formula editor could not load. Reload this page.");
    }
  }
  add.onmousedown = e => e.preventDefault();
  add.onclick = () => { rememberCaret(); open(); };
  editor.onblur = rememberCaret;
  editor.oninput = e => { e.stopPropagation(); sync(); };
  if (/[$]|^\||^```/m.test(input.value)) import("./markdown.js").then(({ renderFormula }) => show(renderFormula));
}

// ---------- Markdown fields ----------
// A teacher textarea that takes Markdown and KaTeX, with its rendered preview: side by side when the field is wide,
// Write / Preview buttons when it is narrow (a container query in styles.css). `target` is a node the caller already
// keeps rendered; without one the field renders its own value, debounced, and not while it sits in a closed <details>.
let markdownFields = 0;
export function markdownField(textarea, target = null) {
  const id = `md${++markdownFields}`;
  const field = document.createElement("div");
  field.className = "md-field";
  field.dataset.mode = "write";
  field.innerHTML = `<div class="md-tabs" role="group" aria-label="Write or preview"><button type="button" class="btn ghost sm" data-md="write" data-track="md.write" aria-pressed="true">Write</button><button type="button" class="btn ghost sm" data-md="preview" data-track="md.preview" aria-pressed="false">Preview</button></div>
    <div class="md-panes"><div class="md-preview markdown-body" role="group" aria-label="Preview" aria-live="off"></div></div>`;
  const pane = field.querySelector(".md-preview");
  const body = target || document.createElement("div");
  pane.append(body);
  textarea.replaceWith(field);
  pane.before(textarea);
  // Name the textarea by the label's own text only, not the buttons and preview that now sit inside the label.
  const label = textarea.closest("label");
  if (label) {
    textarea.id ||= `${id}-input`;
    const name = document.createElement("span");
    name.className = "md-label";
    name.id = `${id}-label`;
    while (label.firstChild !== field) name.append(label.firstChild);
    label.prepend(name);
    label.htmlFor = textarea.id;
    textarea.setAttribute("aria-labelledby", name.id);
  }
  const show = (mode, focus = true) => {
    const writer = textarea.closest(".formula-writing") || textarea;
    if (mode === "preview") field.style.setProperty("--md-h", `${writer.offsetHeight}px`);
    field.dataset.mode = mode;
    for (const b of field.querySelectorAll("[data-md]")) b.setAttribute("aria-pressed", String(b.dataset.md === mode));
    if (mode === "write" && focus) (textarea.hidden ? writer.querySelector(".formula-text") : textarea).focus();
  };
  field.querySelector(".md-tabs").addEventListener("click", (e) => {
    const mode = e.target.closest("[data-md]")?.dataset.md;
    if (mode && mode !== field.dataset.mode) show(mode);
  });
  // A required field hidden behind Preview must still show its validation message.
  textarea.addEventListener("invalid", () => field.dataset.mode === "preview" && show("write", false));
  if (target) return field;
  let timer, revision = 0;
  const render = async () => {
    const mine = ++revision;
    // A one-per-line field (scoring criteria) previews each line as its own paragraph.
    const value = "mdLines" in textarea.dataset
      ? textarea.value.split("\n").map((line) => line.trim()).filter(Boolean).join("\n\n")
      : textarea.value.trim();
    const rendered = value ? await renderMarkdown(value) : null;
    if (mine === revision) body.replaceChildren(...(rendered ? [rendered] : []));
  };
  const folded = () => textarea.closest("details:not([open])");
  textarea.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => !folded() && render(), 150);
  });
  const details = textarea.closest("details");
  details?.addEventListener("toggle", () => details.open && render());
  if (!folded()) render();
  return field;
}

export function setupInk(can, onDraw) {
  const ctx = can.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, can.width, can.height);
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#243934";
  let pointer = null;
  const point = (e) => {
    const r = can.getBoundingClientRect();
    return [((e.clientX - r.left) * can.width) / r.width, ((e.clientY - r.top) * can.height) / r.height];
  };
  can.onpointerdown = (e) => {
    if (pointer != null) return;
    e.preventDefault();
    pointer = e.pointerId;
    can.setPointerCapture(pointer);
    const [x, y] = point(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
    onDraw();
  };
  can.onpointermove = (e) => {
    if (e.pointerId !== pointer) return;
    ctx.lineTo(...point(e));
    ctx.stroke();
  };
  can.onpointerup = can.onpointercancel = () => (pointer = null);
}
// ---------- Files ----------
export function fileUpload({ id, name = id, label, hint, accept, multiple = false, required = false }) {
  return `<div class="file-upload">
    <label for="${esc(id)}" class="file-upload-zone">
      <input class="sr" type="file" id="${esc(id)}" name="${esc(name)}" accept="${esc(accept)}" aria-labelledby="${esc(id)}-label" aria-describedby="${esc(id)}-hint" ${multiple ? "multiple" : ""} ${required ? "required" : ""}>
      <span class="file-upload-icon">${ms("upload_file")}</span>
      <span class="file-upload-copy"><strong id="${esc(id)}-label">${esc(label)}</strong><span id="${esc(id)}-hint">${esc(hint)}</span></span>
      <span class="file-upload-browse" aria-hidden="true">${multiple ? "Browse files" : "Browse"}</span>
      <span class="file-upload-drop-hint" aria-hidden="true">or drag and drop</span>
    </label>
    <div aria-live="polite"><ul class="file-upload-list" hidden></ul></div>
  </div>`;
}

function renderUploadSelection(input) {
  const list = input.closest(".file-upload").querySelector("ul");
  list.innerHTML = [...input.files].map((file, index) => {
    const size = file.size >= 1048576 ? `${(file.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.ceil(file.size / 1024))} KB`;
    return `<li>${ms("draft")}<span><strong>${esc(file.name)}</strong><small>${size}</small></span>
      ${iconButton("close", `Remove ${file.name}`, { attrs: `data-remove-upload="${index}"` })}</li>`;
  }).join("");
  list.hidden = !input.files.length;
}

export function clearFileUpload(input) {
  input.value = "";
  renderUploadSelection(input);
}

function selectUploadFiles(input, files) {
  const selection = new DataTransfer();
  for (const file of files) selection.items.add(file);
  input.files = selection.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

root.addEventListener("change", ({ target }) => {
  if (target.matches('.file-upload input[type="file"]')) renderUploadSelection(target);
});
root.addEventListener("click", ({ target }) => {
  const remove = target.closest("[data-remove-upload]");
  if (!remove) return;
  const input = remove.closest(".file-upload").querySelector("input");
  selectUploadFiles(input, [...input.files].filter((_, index) => index !== Number(remove.dataset.removeUpload)));
  input.focus();
});
root.addEventListener("dragover", event => {
  const zone = event.target.closest(".file-upload-zone");
  if (!zone || !event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
  zone.classList.add("drag-over");
});
root.addEventListener("dragleave", event => {
  const zone = event.target.closest(".file-upload-zone");
  if (zone && !zone.contains(event.relatedTarget)) zone.classList.remove("drag-over");
});
root.addEventListener("drop", event => {
  const zone = event.target.closest(".file-upload-zone");
  if (!zone) return;
  event.preventDefault();
  zone.classList.remove("drag-over");
  const files = [...event.dataTransfer.files];
  if (!files.length) return;
  const input = zone.querySelector("input");
  const accepted = input.accept.split(",");
  if (!input.multiple && files.length > 1) return message("Choose one file for this upload.");
  if (files.some(file => !accepted.some(type => type.startsWith(".") ? file.name.toLowerCase().endsWith(type) : file.type === type))) {
    return message("This upload has an unsupported file format.");
  }
  selectUploadFiles(input, files);
});

export const fileUrl = (c, f) => "/api/classes/" + c.id + "/files/" + f.id;
export const isMarkdownFile = (file) => /\.(md|markdown|txt)$/i.test(file?.name ?? "") || file?.type === "text/markdown";
const fileKind = (f) =>
  isMarkdownFile(f) ? "markdown" : f.type.startsWith("image/") ? "image" : f.type.startsWith("video/") ? "video" : f.type === "application/pdf" ? "pdf" : "other";
const kindIcon = { markdown: "article", image: "image", video: "movie", pdf: "picture_as_pdf", other: "draft" };

// Imports historically included the filesystem size in the caption.
export function materialLabel(file) {
  const label = (file.caption || file.name).replace(/\s*·\s*[\d,.\s]+\s+bytes?$/i, "").trim();
  if (!/\.(?:md|markdown)$/i.test(label)) return label;
  const title = label.split("/").pop().replace(/\.(?:md|markdown)$/i, "").replace(/[-_]+/g, " ").trim();
  return title.charAt(0).toUpperCase() + title.slice(1);
}

// A file row. Images and videos show a picture; everything except PDFs opens in place under the row.
export function fileRow(c, f, { extra = "", lesson = "", libraryUrl = "" } = {}) {
  const url = libraryUrl || fileUrl(c, f);
  const kind = fileKind(f);
  const label = materialLabel(f);
  const thumb =
    kind === "image" && !libraryUrl
      ? `<i class="thumb"><img loading="lazy" src="${url}" alt=""></i>`
      : kind === "video" && !libraryUrl
        ? `<i class="thumb"><video src="${url}#t=0.5" preload="metadata" muted playsinline aria-hidden="true" tabindex="-1"></video>${ms("play_circle", true).replace('class="ms', 'class="ms play')}</i>`
        : `<i>${ms(kindIcon[kind])}</i>`;
  const ext = f.name.split(".").pop().toUpperCase();
  const credit = c?.materials?.some(material => material.id === f.id) ? teacherCredit(c) : "";
  const metadata = credit + (/^(md|markdown)$/i.test(ext) ? "" : meta("", ext)) + lesson;
  const facts = metadata ? `<small>${metadata}</small>` : "";
  const body = `${thumb}<div><b>${esc(label)}</b>${facts}</div>`;
  const opener =
    kind === "pdf" || kind === "other"
      ? `<a class="file" href="${url}" target="_blank" rel="noopener">${body}${ms("open_in_new")}<span class="sr">Opens in a new tab</span></a>`
      : `<button type="button" class="file" data-action="open-file:${esc(f.id)}" aria-expanded="false">${body}${ms("expand_more")}<span class="sr">Open here</span></button>`;
  return `<div class="file-item" data-file-id="${esc(f.id)}" data-file-kind="${kind}" data-file-url="${url}">${opener}${extra ? `<div class="file-extra">${extra}</div>` : ""}<div class="viewer" hidden></div></div>`;
}
export const fileList = (c, files, options) =>
  files.length ? `<div class="files">${files.map((f) => fileRow(c, f, options)).join("")}</div>` : "";

function formatHandout(handout) {
  const article = document.createElement("article");
  article.className = "handout";
  article.append(...Array.from(handout.childNodes));
  handout.append(article);
  for (const math of article.querySelectorAll(".katex")) {
    const formula = math.closest(".katex-display") || math;
    const line = document.createElement("span");
    line.className = "handout-equation";
    formula.replaceWith(line);
    line.append(formula);
    // Keep the sentence's comma or period on the formula line.
    const next = line.nextSibling;
    if (next?.nodeType === Node.TEXT_NODE) {
      const punctuation = /^[,.;:!?]+/.exec(next.data)?.[0];
      if (punctuation) {
        line.append(punctuation);
        next.deleteData(0, punctuation.length);
      }
    }
  }
  for (const block of article.querySelectorAll("p, div")) {
    const lead = block.firstElementChild;
    if (!lead?.matches("b, strong") || block.firstChild !== lead) continue;
    const label = lead.textContent.trim().replace(/:$/, "").toLowerCase();
    if (["rule", "example", "trap", "notation used throughout"].includes(label))
      block.dataset.lessonBlock = label.split(" ")[0];
  }
  const headings = [...article.querySelectorAll(":scope > h2")];
  if (headings.length < 3) return;
  const nav = document.createElement("nav");
  nav.className = "handout-contents";
  nav.setAttribute("aria-label", "Handout contents");
  const contents = document.createElement("details");
  const summary = document.createElement("summary");
  summary.dataset.track = "doc.toc_toggle";
  summary.textContent = "In this handout";
  contents.append(summary);
  for (const heading of headings) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.track = "doc.toc"; // a heading of the document is its text: named, not read out
    button.textContent = heading.textContent;
    button.addEventListener("click", () => {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: "start" });
    });
    contents.append(button);
  }
  contents.open = handout.ownerDocument.documentElement.clientWidth > 1000;
  nav.append(contents);
  handout.prepend(nav);
}

// A paragraph or heading stays recognizable when a different screen width reflows the text.
const handoutReaders = new WeakMap();
let readingFrame;
function recordVisiblePosition() {
  const line = Math.min(160, innerHeight / 3);
  for (const article of root.querySelectorAll(".viewer:not([hidden]) .handout")) {
    const reader = handoutReaders.get(article);
    if (!reader) continue;
    const bounds = article.getBoundingClientRect();
    if (bounds.top > line || bounds.bottom < line) continue;
    const block = reader.blocks.findLastIndex(el => el.getBoundingClientRect().top <= line);
    if (block >= 0 && block !== reader.current && (block > 0 || reader.saved == null || reader.saved === 0)) {
      reader.current = block;
      clearTimeout(reader.timer);
      reader.timer = setTimeout(() => reader.save(), 450);
    }
  }
}
window.addEventListener("scroll", () => {
  if (readingFrame) return;
  readingFrame = requestAnimationFrame(() => {
    readingFrame = 0;
    recordVisiblePosition();
  });
}, { passive: true });
function flushReadingPositions() {
  recordVisiblePosition();
  for (const article of root.querySelectorAll(".handout")) handoutReaders.get(article)?.save();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) flushReadingPositions();
});
window.addEventListener("pagehide", flushReadingPositions);
root.addEventListener("click", event => {
  if (event.target.closest("a[href], button.file")) flushReadingPositions();
}, true);

function readingLabels(blocks, block) {
  const heading = blocks.slice(0, block + 1).reverse().find(el => /^H[2-6]$/.test(el.tagName));
  return { title: blocks.find(el => el.tagName === "H1")?.textContent || "", section: heading?.textContent || "" };
}

export async function showContinueReading(slot, classes) {
  const entries = classes.flatMap(c => c.materials.filter(f => f.readingPosition != null).map(f => ({ c, f })));
  entries.sort((a, b) => (b.f.readingPosition.readAt || 0) - (a.f.readingPosition.readAt || 0));
  if (!entries.length) return;
  const { c, f } = entries[0];
  const position = f.readingPosition;
  let labels = position;
  // Older bookmarks only stored a block index. Recover their labels from the same handout.
  if (typeof position === "number") {
    const url = fileUrl(c, f);
    const doc = await renderMarkdown(await apiText(url.slice(5)), url);
    labels = readingLabels(Array.from(doc.children), position);
    if (f.readingPosition !== position || !slot.isConnected) return;
  }
  slot.innerHTML = `<a class="reading-card" href="#/lesson/${esc(c.id)}/resume/${esc(f.id)}">
    ${ms("menu_book")}<span><small>Continue reading</small><strong>${esc(labels.title || materialLabel(f))}</strong>${labels.section ? `<span>${esc(labels.section)}</span>` : ""}</span>${ms("arrow_forward")}</a>`;
}

async function attachReadingPosition(viewer, url, resume) {
  const article = viewer.querySelector(".handout");
  const blocks = Array.from(article.children);
  if (!blocks.length) return;
  const endpoint = url + "/position";
  const { block } = await api(endpoint.slice(5));
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.track = "doc.reader";
  button.className = "btn ghost";
  const reader = {
    blocks, current: block ?? 0, timer: null, saved: block, saving: false,
    async save(force = false) {
      clearTimeout(reader.timer);
      if (reader.saving || reader.current === null || (!force && reader.current === reader.saved)) return;
      const value = reader.current;
      reader.saving = true;
      try {
        const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ block: value, ...readingLabels(blocks, value) }), keepalive: true });
        if (!response.ok) return;
        const position = await response.json();
        root.dispatchEvent(new CustomEvent("handout-read", { detail: { url, position } }));
        reader.saved = value;
        updateButton();
      } catch { return; }
      finally { reader.saving = false; }
      if (reader.current !== value) reader.save();
    },
  };
  function updateButton() {
    button.hidden = !blocks[reader.saved] || reader.saved === 0;
    const heading = blocks.slice(0, reader.saved + 1).reverse().find(el => /^H[1-6]$/.test(el.tagName));
    button.textContent = heading ? "Resume · " + heading.textContent : "Resume reading";
  }
  updateButton();
  button.addEventListener("click", () => {
    const target = blocks[reader.saved];
    if (target) window.scrollBy({ top: target.getBoundingClientRect().top - 90, behavior: "instant" });
  });
  handoutReaders.set(article, reader);
  viewer.prepend(button);
  if (resume) button.click();
  reader.save(true);
}

export async function openFile(fileId, resume = false) {
  const item = [...root.querySelectorAll("[data-file-id]")].find((el) => el.dataset.fileId === fileId);
  if (!item) return;
  const viewer = item.querySelector(".viewer");
  const opener = item.querySelector("button.file");
  const open = viewer.hidden;
  viewer.hidden = !open;
  opener?.setAttribute("aria-expanded", String(open));
  if (!open || viewer.dataset.loaded) return;
  viewer.dataset.loaded = "true";
  const url = item.dataset.fileUrl;
  const kind = item.dataset.fileKind;
  if (kind === "image") viewer.innerHTML = `<img src="${url}" alt="${esc(item.querySelector("b").textContent)}">`;
  else if (kind === "video") viewer.innerHTML = `<video src="${url}" controls playsinline preload="metadata"></video>`;
  else if (kind === "markdown") {
    viewer.textContent = "Opening…";
    try {
      const handout = await renderMarkdown(await apiText(url.replace(/^\/api\//, "")), url);
      formatHandout(handout);
      viewer.replaceChildren(handout);
      if (!url.startsWith("/api/library/")) await attachReadingPosition(viewer, url, resume).catch(error => { if (resume) message(error.message); });
    } catch (error) {
      viewer.innerHTML = `<p class="markdown-error">${esc(error.message)}</p>`;
    }
  }
}

// Small picture chips for files attached to an answer.
export const attachmentChips = (c, files) =>
  files.length
    ? `<div class="attach">${files
        .map((f) => {
          const url = fileUrl(c, f);
          const picture = f.type.startsWith("image/") ? `<img src="${url}" alt="">` : ms(kindIcon[fileKind(f)]);
          return `<a class="chip pic${f.diagram ? " diagram-preview" : ""}" href="${url}" target="_blank" rel="noopener" title="${esc(materialLabel(f))}" data-attachment="${esc(f.name)}">${picture}<span class="sr">${esc(materialLabel(f))}</span></a>`;
        })
        .join("")}</div>`
    : "";

export const kinds = { working: "Show your working", blank: "Fill in the blank", math: "Math fill-in", choice: "Single choice", multi: "Multiple select", short: "Short response", extended: "Extended response" };
export const kindIcons = { working: "functions", blank: "edit", math: "calculate", choice: "radio_button_checked", multi: "checklist", short: "short_text", extended: "notes" };

// The option numbers a student chose: ticked ones for multiple answer, the chosen option's number for single answer.
export const chosenOptions = (q, a) =>
  !a ? [] : q.kind === "multi" ? a.selected || [] : q.kind === "choice" && a.text && q.options.includes(a.text) ? [q.options.indexOf(a.text)] : [];

// Options read only, with the student's choice and, once known, the correct options. Icons and names, not colour.
export function readOnlyChoices(q, chosen = [], correct = null) {
  const tag = (cls, icon, label) => `<span class="st ${cls}" role="img" aria-label="${label}" title="${label}">${ms(icon)}</span>`;
  return `<ol type="A" class="read-choices">${q.options
    .map((option, i) => {
      const picked = chosen.includes(i);
      const right = Boolean(correct?.includes(i));
      const wrong = picked && correct !== null && !right;
      const missed = right && !picked && q.kind === "multi";
      let marker = "";
      if (missed) marker = tag("over", "check_box_outline_blank", "Missed correct answer");
      else if (right) marker = tag("ok", "check", picked ? "Correct answer, selected" : "Correct answer, not selected");
      else if (wrong) marker = tag("over", "close", "Incorrect answer, selected");
      else if (picked) marker = tag("in", "radio_button_checked", "Chosen answer");
      return `<li class="${picked ? "chosen" : ""}"${picked ? " data-chosen" : ""}${right ? " data-correct" : ""}${wrong ? " data-incorrect" : ""}${missed ? " data-missed" : ""}>${richText(option, "option-copy")}${marker}</li>`;
    })
    .join("")}</ol>`;
}

export const classRecordHref = (o) => o.record ? `#/write/${o.record.id}` :
  `#/new/${o.student}/${o.date}/${o.minutes}/${o.subject || "-"}/${o.slot}/${o.key}`;
