// Entry: sign-in, the app shell (icon rail on desktop, tab bar on a phone), hash routes and event handling.
import {
  api, clearFileUpload, showDegraded, emptyState, enrolmentText, esc, firstUnanswered, hydrateRichText, iconButton, inViewZone, isOpen, message, ms, openFile, renderMarkdown, root, setSubjects, setViewZone, showContinueReading,
} from "./ui.js";
import {
  addStudentPage, familyApprovals, filesPage, homeworkList, homeworkView, lessonPage, lessonsList, parentWeek, setHomeworkTab, studentHome,
} from "./family.js";
import { askHandIn, cancelHandIn, clearInk, doing, doingHomework, handInWhole, saveAnswer, unsaved } from "./homework.js";
import { downloadLesson, returnToQuestion, saveBeforeDrawing, saveSectionAnswers } from "./sections.js";
import {
  cadencesPage, readCadenceForm, lessonsPage, libraryPage, markPage, questionEditor, readMarks, refreshPreview, saveEnrolment,
  setLibraryStudent, setPreviewAs, schedulePage, scheduleAction, unscheduleAction, studentPage, studentsPage, teachersPage, todayPage, waitingCount, writeAction, writeUp,
} from "./teacher.js";
import { emailAction, emailEditor, emailsPage } from "./emails.js";
import { calendarAction, calendarSubmit, calendarWarnings, familyCalendar, resetCalendar, showLessonDetails, slotSubjects, tutorCalendar } from "./calendar.js";

import { subjectDirectory, topicManager } from "./topics.js";

const rail = document.querySelector("#rail");
const ptop = document.querySelector("#ptop");
const tabbar = document.querySelector("#tabbar");
let home;
let invitationKey;
let diagram;
let shownHash = ""; // the route the screen shows, to step back to when leaving it fails

const navs = {
  pending: [["home", "home", "Home"]],
  student: [["home", "home", "To do"], ["subjects", "school", "Subjects"], ["lessons", "menu_book", "Classes"], ["inbox", "inbox", "Inbox"], ["calendar", "calendar_month", "Calendar"], ["homework", "assignment", "Homework"], ["files", "folder", "Files"]],
  parent: [["week", "calendar_view_week", "This week"], ["calendar", "calendar_month", "Calendar"], ["lessons", "menu_book", "Classes"], ["homework", "assignment", "Homework"]],
  teacher: [["today", "dashboard", "Dashboard"], ["calendar", "calendar_month", "Calendar"], ["students", "group", "Students"], ["lessons", "menu_book", "Classes"], ["library", "folder", "Library"], ["emails", "mail", "Emails"]],
};
const navFor = { lesson: "lessons", write: "lessons", new: "lessons", prepare: "lessons", schedule: "lessons", mark: "today" };
const route = () => {
  const [screen, id, step, ...rest] = location.hash.replace(/^#\/?/, "").split("/");
  return { screen: screen || navs[home.user.role][0][0], id, step: Number(step) || 0, parts: [step, ...rest] };
};
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

// The parent's chosen child, remembered on this device.
let selectedChild;
function child() {
  if (selectedChild === undefined) {
    try { selectedChild = localStorage.getItem("classes-child"); } catch {}
  }
  return home.students.find(s => s.id === selectedChild) || home.students[0];
}
const scoped = () => (home.user.role === "parent" ? home.classes.filter((c) => c.student === child()?.id) : home.classes);

// The desktop rail is open (labels, full wordmark) or closed (icons), remembered on this device. Set before the
// first render so nothing animates on load.
{
  let stored;
  try { stored = localStorage.getItem("classes-rail"); } catch {}
  document.documentElement.dataset.rail = stored === "open" || stored === "closed" ? stored : window.innerWidth >= 1000 ? "open" : "closed";
}
const railToggleParts = (open) => [open ? "left_panel_close" : "left_panel_open", open ? "Collapse sidebar" : "Expand sidebar", open ? "Collapse" : "Expand"];
function toggleRail(button) {
  const open = document.documentElement.dataset.rail !== "open";
  document.documentElement.dataset.rail = open ? "open" : "closed";
  try { localStorage.setItem("classes-rail", open ? "open" : "closed"); } catch {}
  const [icon, name, label] = railToggleParts(open);
  button.querySelector(".ms").textContent = icon;
  button.querySelector(".nav-label").textContent = label;
  button.setAttribute("aria-label", name);
  button.setAttribute("title", name);
  button.setAttribute("aria-expanded", String(open));
}
// The S glyph of the Stemina Classes wordmarks (brands/*.svg, first path), drawn white over the brand tile.
const brandS = "M80 26H32C23 26 23 41 32 41H48C69 41 81 52 81 70C81 88 68 100 47 100H0V89C0 79 6 74 16 74H47C59 74 59 60 47 60H31C12 60 0 49 0 32C0 14 13 2 32 2H53Q57 2 60 0H68Q80 0 80 12Z M9 95V88Q9 81 18 81H47C67 81 68 53 47 53H31C10 53 10 16 31 16H61V13H55L65 3L75 13H69V23H31C19 23 19 46 31 46H47C77 46 77 88 47 88H20Q16 88 16 92V95Z";

function renderShell(active) {
  const role = home.user.role;
  document.documentElement.dataset.role = role;
  // A count on one tab: the student's open homework, or what is waiting on the tutor today.
  const [countKey, open, countWord] =
    role === "student" ? ["homework", home.classes.filter(isOpen).length, "to do"]
    : role === "teacher" ? ["today", waitingCount(home), "waiting"] : ["", 0, ""];
  const link = ([key, icon, label], cls) => {
    const on = key === active;
    const count = key === countKey && open ? `<span class="count num" aria-hidden="true">${open}</span>` : "";
    const name = count ? `${label}, ${open} ${countWord}` : label;
    const text = cls !== "tab" ? `<span class="nav-label">${esc(label)}</span>` : role === "teacher" ? `<span class="tab-label">${esc(label)}</span>` : "";
    return `<a class="${cls}${on ? " on" : ""}" href="#/${key}" aria-label="${esc(name)}" title="${esc(name)}"${on ? ' aria-current="page"' : ""}>${ms(icon, on)}${text}${count}</a>`;
  };
  // A student's avatar also names their year and subjects.
  const enrolment = role === "student" ? enrolmentText(home.students.find((s) => s.id === home.user.id)) : "";
  const whoLabel = [home.user.name, role, enrolment].filter(Boolean).join(", ");
  const who = (withName) => `<a class="who" href="#/settings" aria-label="Profile settings for ${esc(whoLabel)}" title="Profile settings"${active === "settings" ? ' aria-current="page"' : ""}><span class="who-av">${esc(initials(home.user.name))}</span>${withName ? `<span class="nav-label">${esc(home.user.name)}</span>` : ""}</a>`;
  const brandIcon = role === "teacher" ? "/teacher-icon.svg" : "/classes-icon.svg";
  document.querySelector('link[rel="icon"]').setAttribute("href", brandIcon);
  // Tile with a white S when closed; opening fades both away to reveal the role's coloured wordmark.
  const word = `/brands/stemina-classes-${role === "pending" ? "student" : role}`;
  const wordImg = `<img class="brand-word" src="${word}-light.svg" width="679" height="100" alt="">`;
  const wordmark = role === "parent" || role === "pending"
    ? `<picture><source srcset="${word}-dark.svg" media="(prefers-color-scheme: dark)">${wordImg}</picture>` : wordImg;
  const brand = `<a class="brand" href="#/" aria-label="Stemina Classes, home" title="Stemina Classes"><span class="brand-mark"><span class="brand-tile"></span>${wordmark}<svg class="brand-s" viewBox="0 0 81 100" aria-hidden="true"><path fill-rule="evenodd" d="${brandS}"/></svg></span></a>`;
  const [toggleIcon, toggleName, toggleLabel] = railToggleParts(document.documentElement.dataset.rail === "open");
  const toggle = `<button type="button" class="nav rail-toggle" data-action="rail" aria-label="${toggleName}" title="${toggleName}" aria-expanded="${document.documentElement.dataset.rail === "open"}">${ms(toggleIcon)}<span class="nav-label">${toggleLabel}</span></button>`;
  const periodic = ["periodic-table", "grid_on", "Periodic table"];
  rail.innerHTML = `${brand}<nav class="rail-nav" aria-label="Sections">${navs[role].map((n) => link(n, "nav")).join("")}</nav><div class="rail-foot">${role === "pending" ? "" : link(periodic, "nav")}${toggle}${who(true)}</div>`;
  ptop.innerHTML = `${brand}<div class="p-top-end">${role === "pending" ? "" : link(periodic, "periodic-link")}${who(false)}</div>`;
  tabbar.innerHTML = navs[role].length > 1 ? navs[role].map((n) => link(n, "tab")).join("") : "";
  document.body.classList.add("signed-in");
  document.body.classList.toggle("no-tabs", navs[role].length < 2);
}

function childSwitcher() {
  if (home.user.role !== "parent" || home.students.length < 2) return "";
  const current = child();
  const buttons = home.students.map(s => `<button type="button" data-action="child:${esc(s.id)}" aria-pressed="${s.id === current.id}" title="${esc(enrolmentText(s) || s.name)}">${esc(s.name)}${s.year ? ` <span class="num">Year ${esc(s.year)}</span>` : ""}</button>`).join("");
  return `<div class="child-picker"><div class="seg child-switch" role="group" aria-label="Students">${buttons}</div>
    <details class="child-menu"><summary data-track="family.switch_student" aria-label="Switch student: ${esc(current.name)}">${esc(current.name)}${ms("expand_more")}</summary>
      <div class="child-panel"><input type="search" aria-label="Search students" placeholder="Search students" autocomplete="off">
        <div class="child-options" role="group" aria-label="Students">${buttons}</div><p hidden>No matching students</p></div>
    </details></div>`;
}

function fitChildPicker() {
  const picker = root.querySelector(".child-picker");
  if (!picker) return;
  const tabs = picker.querySelector(".child-switch");
  const compact = tabs.scrollWidth > tabs.clientWidth;
  if (compact === picker.hasAttribute("data-compact")) return;
  const hadFocus = picker.contains(document.activeElement);
  picker.toggleAttribute("data-compact", compact);
  if (!compact) picker.querySelector("details").open = false;
  if (hadFocus) focusChildPicker(picker);
}
function focusChildPicker(picker) {
  picker?.querySelector(picker.hasAttribute("data-compact") ? "summary" : '.child-switch [aria-pressed="true"]')?.focus({ preventScroll: true });
}
const pickerResize = new ResizeObserver(fitChildPicker);
document.fonts.addEventListener("loadingdone", fitChildPicker);
root.addEventListener("toggle", event => {
  const menu = event.target;
  if (!menu.matches(".child-menu") || !menu.open) return;
  const input = menu.querySelector("input");
  input.value = "";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.focus({ preventScroll: true });
  const list = menu.querySelector(".child-options");
  const active = list.querySelector('[aria-pressed="true"]');
  list.scrollTop += active.getBoundingClientRect().top - list.getBoundingClientRect().top;
}, true);
root.addEventListener("input", event => {
  if (!event.target.matches(".child-panel input")) return;
  const panel = event.target.closest(".child-panel");
  const query = event.target.value.trim().toLowerCase();
  for (const button of panel.querySelectorAll("button"))
    button.hidden = !button.textContent.toLowerCase().includes(query);
  panel.querySelector("p").hidden = !!panel.querySelector("button:not([hidden])");
});
document.addEventListener("click", event => {
  const menu = root.querySelector(".child-menu[open]");
  if (menu && !menu.contains(event.target)) menu.open = false;
});
root.addEventListener("focusout", event => {
  const menu = event.target.closest(".child-menu[open]");
  if (menu && event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
});
root.addEventListener("keydown", event => {
  const menu = event.target.closest(".child-menu[open]");
  if (menu && event.key === "Escape") {
    menu.open = false;
    menu.querySelector("summary").focus();
  }
});

const backHome = '<a class="btn ghost sm" href="#/">Back to home</a>';
const unavailable = (title) => emptyState({ art: "missing", icon: "search_off", title, body: "It may have been removed, or you may not have access.", action: backHome });
const notFound = unavailable("Lesson not available");

const tourSteps = {
  student: [
    ["home", "To do", "See your next lesson and upcoming homework deadlines."],
    ["subjects", "Your subjects", "Open an enrolled subject to see its topics and lessons."],
    ["files", "Class materials", "Find handouts your tutor shared for each lesson."],
    ["homework", "Your homework", "Check due dates in To do and feedback in Handed in."],
    ["calendar", "Your timetable", "See class times and deadlines for homework and exams."],
  ],
  parent: [
    ["week", "Your child’s week", "See the next lesson, outstanding homework and new tutor reports."],
    ["homework", "Your child’s homework", "Check due dates, submissions and feedback."],
    ["lessons", "Lesson reports", "See what your child covered and what to practise next."],
    ["calendar", "Classes and exams", "Check your child’s next class time and exam deadlines."],
  ],
};

const tourTargets = {
  home: ".agenda-list li, .student-agenda .blank",
  subjects: ".subject-link, .subject-grid",
  files: ".files > *, .blank",
  homework: ".rows .row, .blank",
  week: ".parent-homework, #family-lookup",
  lessons: ".rows .row, .blank",
  calendar: ".cc:has(.ci), .cal-h",
};

function positionTour() {
  const dialog = root.querySelector(".product-tour[open]");
  if (!dialog) return;
  const target = document.querySelector("[data-tour-target]");
  if (!target) return;
  const rect = target.getBoundingClientRect();
  const ring = dialog.querySelector(".tour-ring");
  const card = dialog.querySelector(".tour-card");
  const left = Math.max(4, rect.left - 5);
  const top = Math.max(4, rect.top - 5);
  const bottom = Math.min(innerHeight - 4, rect.bottom + 5);
  Object.assign(ring.style, { left: left + "px", top: top + "px",
    width: Math.min(innerWidth - 4, rect.right + 5) - left + "px", height: bottom - top + "px" });
  const below = bottom + 12;
  const above = top - 12 - card.offsetHeight;
  card.style.top = Math.max(8, Math.min(innerHeight - card.offsetHeight - 8,
    below + card.offsetHeight <= innerHeight - 8 || above < 8 ? below : above)) + "px";
  card.style.left = Math.max(8, Math.min(left, innerWidth - card.offsetWidth - 8)) + "px";
}
window.addEventListener("resize", positionTour);
window.addEventListener("scroll", positionTour, true);

function showTour(screen, id) {
  const steps = tourSteps[home.user.role];
  if (!steps || home.user.productTour) return;
  const index = id ? -1 : steps.findIndex(([key]) => key === screen);
  const step = steps[index];
  const target = (step && root.querySelector(tourTargets[screen])) || root.querySelector("h1") ||
    [...document.querySelectorAll(`nav a[href="#/${step?.[0] || steps[0][0]}"]`)].find(a => a.offsetWidth);
  if (!target) return;
  target.setAttribute("data-tour-target", "");
  target.scrollIntoView({ block: "nearest" });
  root.insertAdjacentHTML("beforeend", `<dialog class="product-tour" aria-labelledby="tour-title" aria-describedby="tour-copy">
    <div class="tour-ring" aria-hidden="true"></div><section class="tour-card">
    <small>Classes tour${step ? ` · ${index + 1} of ${steps.length}` : ""}</small>
    <h2 id="tour-title">${step?.[1] || "Welcome to Classes"}</h2><p id="tour-copy">${step?.[2] || "Take a short tour of your workspace."}</p>
    <p class="tour-error" role="alert"></p><div class="tour-actions"><button type="button" data-tour="skipped" data-track="tour.skip">Skip tour</button>
    ${index > 0 ? `<a class="btn ghost sm" href="#/${steps[index - 1][0]}">Back</a>` : ""}
    ${index === steps.length - 1 ? '<button autofocus type="button" class="btn sm" data-tour="completed" data-track="tour.finish">Finish tour</button>' :
      `<a autofocus class="btn sm" href="#/${steps[index + 1][0]}">${step ? "Next" : "Start tour"}</a>`}</div></section></dialog>`);
  const dialog = root.querySelector(".product-tour");
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    dialog.querySelector('[data-tour="skipped"]').click();
  });
  dialog.showModal();
  positionTour();
}

root.addEventListener("click", event => {
  const button = event.target.closest("[data-tour]");
  if (!button) return;
  run(async () => {
    const dialog = button.closest("dialog");
    try {
      await api("product-tour", { outcome: button.dataset.tour });
    } catch (error) {
      dialog.querySelector(".tour-error").textContent = error.message;
      throw error;
    }
    home.user.productTour = button.dataset.tour;
    document.querySelector("[data-tour-target]")?.removeAttribute("data-tour-target");
    dialog.close();
    dialog.remove();
    const heading = root.querySelector("h1");
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  });
});

// Profile settings' time zone choices: Australian capitals by city, plus the stored or browser zone if it is another.
const CITY_ZONES = ["Adelaide", "Brisbane", "Darwin", "Hobart", "Melbourne", "Perth", "Sydney"].map((city) => "Australia/" + city);
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
function timeZoneSelect(stored) {
  const zones = [...new Set([...CITY_ZONES, stored, browserZone()].filter(Boolean))];
  const selected = stored || "Australia/Adelaide";
  const label = (zone) => zone.split("/").pop().replaceAll("_", " ");
  return `<select data-time-zone aria-labelledby="tz-label" aria-describedby="tz-hint">${zones.map((zone) =>
    `<option value="${esc(zone)}"${zone === selected ? " selected" : ""}>${esc(label(zone))}</option>`).join("")}</select>`;
}

async function render() {
  const previousRoute = shownHash.split("/");
  const routeChanged = !root.dataset.screen || shownHash !== location.hash;
  shownHash = location.hash;
  const { screen, id, step, parts } = route();
  const role = home.user.role;
  const classes = scoped();
  const c = id ? classes.find((x) => x.id === id) || (role === "teacher" ? home.prepared?.find((x) => x.id === id) : undefined) : null;
  renderShell(navFor[screen] || screen);
  const previous = root.dataset.screen;
  root.dataset.screen = screen + (id ? "/" + id : "");
  if (screen === "calendar" && !previous?.startsWith("calendar")) resetCalendar();
  if (screen === "diagram" && role === "student" && c) {
    root.innerHTML = '<p role="status">Opening diagram…</p>';
    try {
      const { openDiagram } = await import("./diagram.js");
      diagram = await openDiagram(c, parts);
    } catch (error) {
      root.innerHTML = `<h1>Diagram unavailable</h1><p>${esc(error.message)}</p><a href="#/lesson/${esc(c.id)}">Back to lesson</a>`;
    }
    return;
  }
  if (screen === "periodic-table" && role !== "pending") {
    const { tableMarkup, activateTable } = await import("./periodic-table.js");
    root.innerHTML = `<h1>Periodic table</h1>
      <p class="sub">Select an element to explore it, or drag symbols into a formula.</p>${tableMarkup()}`;
    activateTable(root, { account: home.user.id });
  } else if (screen === "settings") {
    root.innerHTML = `<h1>Profile settings</h1>
      <section class="box profile-settings">
        <h2>${esc(home.user.name)}</h2><p class="sub">${esc(role.charAt(0).toUpperCase() + role.slice(1))}</p>
        ${home.accountEmailsUrl ? `<a class="row" href="${esc(home.accountEmailsUrl)}" target="_blank" rel="noreferrer">${ms("alternate_email")}<b>Manage sign-in emails</b>${ms("open_in_new")}</a>` : ""}
        <a class="row" href="/api/profile?role=${encodeURIComponent(role)}">${ms("manage_accounts")}<b>Manage Stemina account</b>${ms("chevron_right")}</a>
        <div class="row">${ms("schedule")}<div><b id="tz-label">Time zone</b><small id="tz-hint">${role === "teacher" ? "Class times in emails use this time zone." : "Class times here and in emails use this time zone."}</small></div>${timeZoneSelect(home.user.timeZone)}</div>
        ${role === "parent" ? `<a class="row" href="#/add-student">${ms("person_add")}<b>Add a student</b>${ms("chevron_right")}</a>` : ""}
        <button class="btn ghost" type="button" data-action="signout">${ms("logout")}Sign out</button>
        <p class="sub"><a href="https://stemina.com.au/terms/">Terms</a> · <a href="https://stemina.com.au/privacy/">Privacy</a> ·
          <a href="mailto:hello@stemina.com.au">Contact</a> · <a href="https://stemina.com.au/privacy/#access-correction-deletion-and-complaints">Request account deletion</a></p>
      </section>`;
  } else if (role === "pending") {
    root.innerHTML = `<h1>Welcome to Classes</h1><p>Your Stemina account is signed in. You haven’t enrolled in a class yet.</p><p>Ask your tutor to invite the email address you signed in with, then open the invitation to link your learner profile or your child.</p>${home.accountEmailsUrl ? `<p><a href="${esc(home.accountEmailsUrl)}" target="_blank" rel="noreferrer">Manage sign-in emails</a></p>` : ""}`;
  } else if (role === "teacher") {
    const student = home.students.find((s) => s.id === id);
    // #/new/:student/:date/:minutes/:subject starts a write-up from a calendar lesson.
    if (screen === "new") writeUp(home, null, id, { date: parts[0], minutes: parts[1], subject: parts[2], slot: parts[3], key: parts[4] });
    else if (screen === "prepare") writeUp(home, null, id, { prepared: true });
    else if (screen === "schedule") {
      if (c?.prepared && !c.calendarLinked) schedulePage(home, c);
      else root.innerHTML = notFound;
    }
    else if (screen === "teachers" && home.teachers) teachersPage(home);
    else if (screen === "calendar") await tutorCalendar(home, root);
    else if (screen === "write" || screen === "mark") {
      if (!c) root.innerHTML = notFound;
      else if (screen === "write") writeUp(home, c);
      else markPage(home, c);
    } else if (screen === "students" && id) {
      if (student && parts[0] === "cadences") await cadencesPage(home, student);
      else if (student && parts[0] === "topics") root.innerHTML = topicManager(student, parts[1]);
      else if (student) studentPage(home, student);
      else root.innerHTML = unavailable("Student not available");
    } else if (screen === "students") studentsPage(home);
    else if (screen === "lessons") lessonsPage(home);
    else if (screen === "library") await libraryPage(home);
    else if (screen === "emails") await (id === "class_reminder" ? emailEditor() : emailsPage());
    else todayPage(home);
  } else {
    const name = role === "parent" ? child()?.name || "" : home.user.name;
    let html;
    if (role === "parent" && (screen === "add-student" || (!child() && screen === "week"))) html = addStudentPage(home.lookupMethod);
    else if (screen === "subjects" && role === "student") html = subjectDirectory(child(), id, classes);
    else if (screen === "inbox" && role === "student") {
      const messages = classes.filter(c => c.reminder).sort((a, b) => b.reminder.date.localeCompare(a.reminder.date));
      html = `<h1>Inbox</h1>${messages.length ? messages.map(c => `<a class="row" href="#/lesson/${esc(c.id)}"><div><b>${esc(c.title)}</b><p>${esc(c.reminder.text)}</p><small>${esc(c.reminder.date)}</small></div></a>`).join("") : emptyState({ art: "inbox", icon: "inbox", title: "Inbox is empty", body: "Reminders from your tutor appear here." })}`;
    } else if (screen === "lessons") html = lessonsList(classes);
    else if (screen === "calendar") html = child() ? await familyCalendar(home, classes, role === "parent" ? child().id : home.user.id) : "";
    else if (screen === "lesson") html = c ? lessonPage(c, role) : notFound;
    else if (screen === "homework" && id) {
      if (c && role === "student" && isOpen(c)) doingHomework(c, step ? step - 1 : firstUnanswered(c));
      else html = c && c.state !== "none" ? homeworkView(c, role) : notFound;
    } else if (screen === "homework") html = homeworkList(classes, role, name);
    else if (screen === "files" && role === "student") html = filesPage(classes);
    else if (role === "parent") html = child() ? parentWeek(classes, child(), home.schedule)
      : emptyState({ art: "people", icon: "family_restroom", title: "No student linked yet", body: "Add your child to see their lessons and homework.", action: iconButton("person_add", "Add a student", { href: "#/add-student", primary: true, small: false, text: "Add a student" }) });
    else html = studentHome(classes, home.schedule, home.user.id);
    if (html !== undefined) root.innerHTML = (role === "parent" && child() && screen !== "add-student"
      ? `<div class="family-actions">${childSwitcher()}${iconButton("person_add", "Add a student", { href: "#/add-student", primary: true, small: false })}</div>` : childSwitcher()) +
      (role === "student" ? familyApprovals(home.familyRequests || []) : "") + html;
  }
  pickerResize.disconnect();
  const picker = root.querySelector(".child-picker");
  if (picker) {
    fitChildPicker();
    pickerResize.observe(picker);
  }
  if (role === "teacher") {
    const heading = root.querySelector("h1");
    document.title = (heading?.textContent || "Classes") + " · Stemina Classes";
    if (routeChanged && heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  } else if (previous !== root.dataset.screen) window.scrollTo(0, 0);
  showDegraded([...(home.warnings || []), ...(screen === "calendar" ? calendarWarnings() : [])]);
  await hydrateRichText();
  if (screen === "lesson" && previousRoute[1] === "diagram" && previousRoute[2] === id)
    returnToQuestion(previousRoute[3], previousRoute[4]);
  showTour(screen, id);
  const slot = root.querySelector("[data-continue-reading]");
  if (slot) showContinueReading(slot, classes).catch(error => message(error.message));
  if (screen === "lesson" && c && parts[0] === "resume" && c.materials.some(f => f.id === parts[1]))
    await openFile(parts[1], true);
}

root.addEventListener("handout-read", ({ detail }) => {
  const [, , , lesson, , file] = detail.url.split("/");
  const material = home?.classes.find(c => c.id === lesson)?.materials.find(f => f.id === file);
  if (!material) return;
  material.readingPosition = detail.position;
  const slot = root.querySelector("[data-continue-reading]");
  if (slot) showContinueReading(slot, scoped()).catch(error => message(error.message));
});

async function refresh() {
  home = await api("home");
  setSubjects(home.catalogue);
  // Families see class times in their own zone; tutors keep the Adelaide wall clock they schedule in.
  const family = ["student", "parent"].includes(home.user.role);
  setViewZone(family ? home.user.timeZone : "");
  if (family) home.schedule = home.schedule.map(inViewZone);
}

// Every action and navigation runs one at a time, in order. A click or submit while another action is still running
// waits its turn; it used to be dropped silently (e.g. "Release marks" clicked while the mark screen was still
// rendering did nothing). A second click on the same control while its action is waiting or running is ignored, so
// nothing is sent twice. While anything runs the page is marked busy (aria-busy on <body>, a progress cursor).
let chain = Promise.resolve();
let running = 0;
const pendingSources = new Set();
// The control behind the event being dispatched, seen by run() when a click or submit handler calls it.
let eventSource = null;
for (const type of ["click", "submit"])
  document.addEventListener(type, (event) => {
    eventSource = type === "submit" ? event.submitter || event.target : event.target.closest?.("[data-action], button, a, [data-tour]") || null;
    setTimeout(() => (eventSource = null));
  }, true);
function run(fn, { queue = false } = {}) {
  const source = queue ? null : eventSource;
  if (source) {
    if (pendingSources.has(source)) return;
    pendingSources.add(source);
  }
  running++;
  document.body.setAttribute("aria-busy", "true");
  chain = chain.then(fn).catch((e) => {
    // An expired session goes straight to the signed-out screen instead of leaving the old screen up.
    if (e.status === 401) {
      home = undefined;
      return signedOut("Your session has ended. Sign in again to continue.");
    }
    // While a student page edit dialog is open the page behind it is inert, so the error shows inside the dialog.
    const sheetError = root.querySelector("dialog.edit-sheet[open] [data-sheet-error]");
    if (sheetError) sheetError.textContent = e.message;
    else message(e.message);
  }).finally(() => {
    if (source) pendingSources.delete(source);
    if (!--running) document.body.removeAttribute("aria-busy");
  });
}

// Student page: a row's pencil opens its edit dialog with the first field focused; the dialog's close button closes it.
root.addEventListener("click", event => {
  const opener = event.target.closest("[data-open-dialog]");
  if (opener) {
    const dialog = document.getElementById(opener.dataset.openDialog);
    dialog.querySelector("[data-sheet-error]").textContent = "";
    dialog.showModal();
    dialog.querySelector("input, select, textarea")?.focus();
  }
  if (event.target.closest("[data-close-dialog]")) event.target.closest("dialog").close();
});
// Scrolling the page with the pointer over a focused number field would step its value (a mark, a fee) unnoticed:
// the field gives up focus first, so the wheel only scrolls.
document.addEventListener("wheel", event => {
  if (event.target === document.activeElement && event.target.type === "number") event.target.blur();
}, { passive: true });
// Esc closes the calendar drawer, as its close button does.
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
  root.querySelector('.cal-side [data-action="cal-dismiss"]')?.click();
});
const go = (hash) => {
  if (location.hash === hash) run(render, { queue: true });
  else location.hash = hash;
};

root.addEventListener("click", event => {
  if (!event.target.closest("[data-family-refresh]")) return;
  event.preventDefault();
  run(async () => {
    await refresh();
    history.replaceState(null, "", "#/week");
    await render();
  });
});

root.addEventListener("click", event => {
  const button = event.target.closest("[data-cadence-pause]");
  if (!button) return;
  const paused = button.dataset.paused !== "true";
  run(async () => {
    await api("cadences/" + encodeURIComponent(button.dataset.cadencePause), { paused });
    message(paused ? "Homework cadence paused." : "Homework cadence resumed.");
    await render();
  });
});

// The write-up spans the lesson, files and homework sections. View-only controls do not edit it.
const teacherEditor = () => root.querySelector("#write, #mark, #email-edit");
root.addEventListener("input", event => {
  if (event.target.closest("#write, #mark, #files-section, #hw-form") && !event.target.closest("#bank-panel, .file-search"))
    teacherEditor().dataset.dirty = "true";
});
root.addEventListener("click", event => {
  if (event.target.closest("#sections-section, .section-bank")) return;
  if (event.target.closest('[data-action="add"], [data-action="remove"], [data-bank-add], [data-bank-add-file]'))
    teacherEditor().dataset.dirty = "true";
}, true);
const hasTeacherEdits = () => !!teacherEditor()?.dataset.dirty || !!root.querySelector("#sections-section[data-dirty]");
const canLeaveEditor = () => !hasTeacherEdits() || window.confirm("Discard your unsaved changes? Cancel to keep editing.");

window.addEventListener("hashchange", () => {
  if (/^#(?:key|invite)=/.test(location.hash)) return location.reload();
  if (!home) return;
  // Leaving a homework question saves it first, so nothing typed is lost. If that fails, the address goes back
  // to the question still on screen.
  run(async () => {
    if (!canLeaveEditor()) {
      history.replaceState(null, "", shownHash || location.pathname);
      return;
    }
    try {
      if (diagram) {
        await diagram.flush();
        await refresh();
        diagram.close();
        diagram = undefined;
      } else {
        if (["diagram", "periodic-table"].includes(route().screen) && home.user.role === "student") await saveBeforeDrawing();
        if (await saveAnswer()) await refresh();
      }
    } catch (e) {
      history.replaceState(null, "", shownHash);
      throw e;
    }
    await render();
  }, { queue: true });
});
// Reloading or closing the tab with an unsaved answer asks first.
window.addEventListener("beforeunload", (e) => {
  if (!hasTeacherEdits() && !unsaved() && !diagram?.dirty()) return;
  e.preventDefault();
  e.returnValue = "";
});

document.body.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const [action, arg] = el.dataset.action.split(":");
  if (action === "rail") return toggleRail(el);
  const c = () => home.classes.find((x) => x.id === route().id) || home.prepared?.find((x) => x.id === route().id);
  if (action === "draw") return (root.querySelector(".ink").hidden = !root.querySelector(".ink").hidden);
  if (action === "toggle-whole") return (root.querySelector(".whole").hidden = !root.querySelector(".whole").hidden);
  if (action === "clear") return clearInk();
  if (action === "remove") {
    el.closest("fieldset").remove();
    return refreshPreview();
  }
  if (action === "toggle") return (document.getElementById(arg).hidden = !document.getElementById(arg).hidden);
  if (action === "preview") return setPreviewAs(arg);
  if (action === "cal-pick" && !el.closest("dialog") && (home.user.role !== "teacher" || matchMedia("(max-width: 600px)").matches))
    return showLessonDetails(home, arg, el);
  if (action.startsWith("cal-"))
    return run(async () => {
      const changed = await calendarAction(action, arg);
      if (changed) await refresh();
      await render();
      if (changed) message(changed);
    });
  if (action === "unschedule") return run(async () => {
    if (!(await unscheduleAction(route().id))) return;
    await refresh();
    location.hash = `#/write/${route().id}`;
    await render();
    message("Lesson returned to Prepared lessons.");
  });
  if (action === "revoke-invite") return run(async () => {
    const { role, parent, email } = el.dataset;
    if (!window.confirm(`Revoke the invitation sent to ${email}? The link in that email will stop working.`)) return;
    await api(`students/${encodeURIComponent(route().id)}/invitations/revoke`, role === "parent" ? { role, parent } : { role });
    await refreshStudentPage(); message("Invitation revoked.");
  });
  if (action === "step") return go(`#/homework/${doing.id}/${Number(arg) + 1}`);
  if (action === "next") return go(`#/homework/${doing.id}/${doing.step + 2}`);
  if (action === "prev") return go(`#/homework/${doing.id}/${doing.step}`);
  if (action === "submit" || action === "whole") return askHandIn(action);
  if (action === "hand-in-cancel") return cancelHandIn();
  run(async () => {
    if (action === "lesson-pdf") return downloadLesson(c(), el);
    if (action === "worksheet") {
      const { downloadHomework } = await import("./worksheet.js");
      return downloadHomework(c(), renderMarkdown);
    }
    if (action === "play-link") {
      // A one-time link code for this student (server.mjs /api/play-link); Play links the account it signs in with.
      const { url } = await api("play-link", {});
      return location.assign(url);
    }
    if (action === "signout") {
      if (!canLeaveEditor()) return;
      await api("logout", {});
      teacherEditor()?.removeAttribute("data-dirty");
      home = undefined;
      return signedOut("Sign in to return to Classes.");
    }
    if (action === "child") {
      selectedChild = el.dataset.action.slice("child:".length);
      try { localStorage.setItem("classes-child", selectedChild); } catch {}
      await render();
      return focusChildPicker(root.querySelector(".child-picker"));
    }
    if (action === "hw-tab") {
      setHomeworkTab(arg);
      return render();
    }
    if (action === "library") {
      setLibraryStudent(arg);
      return render();
    }
    if (action === "write") {
      if (route().screen === "write" && !c()) await refresh();
      const record = c();
      if (route().screen === "write" && !record) throw Error("This lesson is no longer available.");
      let created = false;
      try {
        const id = await writeAction(arg, record, savedId => {
          created = true;
          shownHash = "#/write/" + savedId;
          history.replaceState(null, "", shownHash);
        });
        if (!id) return;
      } catch (error) {
        if (!created) throw error;
        // Keep the failed file and remaining library selections on the saved draft.
        const panels = ["library-panel", "upload-panel"].map(id => document.getElementById(id));
        await refresh();
        await render();
        for (const panel of panels) document.getElementById(panel.id).replaceWith(panel);
        teacherEditor().dataset.dirty = "true";
        throw Error("Draft saved. " + error.message + " Retry on this lesson.");
      }
      await refresh();
      await render();
      return message(arg === "file-homework" ? "File homework published." : arg === "publish" ? "Published to the family." : arg === "homework" ? "Homework set." : "Saved.");
    }
    if (action === "section-save") {
      const record = c();
      const saved = await saveSectionAnswers(record, arg);
      return message(saved ? "Answers saved." : "No changes to save.");
    }
    if (action === "mark-save") {
      const record = c();
      await api(`classes/${record.id}/review-draft`, { review: readMarks(root.querySelector("#mark"), record, true) });
      await refresh();
      await render();
      return message("Marking draft saved. Release the marks when you’re ready to share this feedback.");
    }
    if (action.startsWith("email-")) return emailAction(action);
    if (action === "open-file") return openFile(arg);
    if (action === "add") return questionEditor();
    if (action === "withdraw") {
      if (!canLeaveEditor()) return;
      await api(`classes/${c().id}/withdraw`, {});
      await refresh();
      message("Lesson moved to drafts. The family can no longer see it.");
      return render();
    }
    if (action === "vote-up" || action === "vote-down") {
      const record = c();
      const index = Number(arg);
      const vote = action.slice("vote-".length);
      if (record.feedback?.[index]?.vote === vote) return;
      await api(`classes/${record.id}/feedback/${index}`, { vote });
      await refresh();
      await render();
      if (vote === "down") askFeedbackReasons(record.id, index);
      return;
    }
    if (action === "check-answer") {
      await saveAnswer();
      await api(`classes/${doing.id}/check-answer/${doing.step}`, {});
      await refresh();
      return render();
    }
    if (action === "save") {
      await saveAnswer();
      await refresh();
      await render();
      return message("Saved.");
    }
    if (action === "hand-in") {
      const record = c();
      await saveAnswer();
      if (arg === "whole") await handInWhole(record);
      try {
        await api(`classes/${record.id}/submit`, {});
      } catch (e) {
        // Refused (a question unanswered): show what the server now holds, uploads and steps included.
        await refresh();
        await render();
        throw e;
      }
      doing.id = null;
      await refresh();
      if (location.hash !== `#/homework/${record.id}`) history.replaceState(null, "", `#/homework/${record.id}`);
      await render();
      return message("Handed in.");
    }
  });
});

// After a thumbs down: why. Send saves the reasons and comment onto the down vote; Skip, Esc or Close keep just the
// vote. Codes as FEEDBACK_REASONS in apps/classes-server/server.mjs (labels as packages/shared/src/api/practice.ts).
const feedbackReasons = [
  ["wrong_answer", "The answer or marking is wrong"],
  ["unclear", "The question is unclear"],
  ["bad_solution", "The solution doesn't help"],
  ["display", "Something displays wrong (maths, image, typo)"],
  ["difficulty", "Too hard or too easy for this level"],
  ["other", "Something else"],
];
function askFeedbackReasons(id, index) {
  const dialog = document.createElement("dialog");
  dialog.className = "feedback-sheet";
  dialog.setAttribute("aria-labelledby", "feedback-sheet-title");
  dialog.innerHTML = `<form method="dialog"><header><h2 id="feedback-sheet-title">Report a problem with this question</h2>
    <button type="button" class="btn ib ghost" data-close data-track="feedback.close" aria-label="Close" title="Close">${ms("close")}</button></header>
    <fieldset class="feedback-reasons"><legend class="sr">Report a problem with this question</legend>
      ${feedbackReasons.map(([code, label]) => `<label><input type="checkbox" name="reason" value="${code}">${esc(label)}</label>`).join("")}</fieldset>
    <label class="field">Comment <small>(optional)</small><textarea name="comment" class="ta" maxlength="1000"></textarea></label>
    <div class="row-actions"><button type="button" class="btn ghost" data-close data-track="feedback.skip">Skip</button><button type="submit" class="btn" data-track="feedback.send">Send</button></div></form>`;
  document.body.append(dialog);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => dialog.close()));
  dialog.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.target;
    const reasons = [...form.querySelectorAll("[name=reason]:checked")].map((el) => el.value);
    const comment = form.comment.value.trim();
    if (!reasons.length && !comment) return dialog.close();
    run(async () => {
      await api(`classes/${id}/feedback/${index}`, { vote: "down", reasons, comment });
      dialog.close();
      message("Thanks — noted");
    });
  });
  dialog.showModal();
}

// The add-a-lesson form offers only the chosen student's subjects.
root.addEventListener("change", (e) => {
  if (e.target.matches("#cal-add [name=student]")) slotSubjects(home, e.target.form);
  if (e.target.matches("[data-time-zone]")) {
    const timeZone = e.target.value;
    run(async () => {
      await api("time-zone", { timeZone });
      await refresh();
      message("Time zone saved.");
    }, { queue: true });
  }
});

async function refreshStudentPage(savedForm) {
  const studentScreen = root.dataset.screen;
  const editing = [...root.querySelectorAll(".edit-sheet form[data-edited]")].filter(form => form !== savedForm);
  const sheet = root.querySelector("dialog.edit-sheet[open]")?.id;
  await refresh();
  await render();
  if (root.dataset.screen === studentScreen) {
    for (const form of editing) document.getElementById(form.id)?.replaceWith(form);
    // The saved dialog is gone with the old page; keyboard focus goes back to its row's pencil.
    if (sheet) root.querySelector(`[data-open-dialog="${sheet}"]`)?.focus();
  }
}

// Enter in the write-up saves it; the mark form's submit is Release.
root.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.id === "create-cadence")
    return run(async () => {
      await api("cadences", readCadenceForm(form));
      message("Homework cadence created.");
      await render();
    });
  if (form.dataset.familyMethod || form.id === "family-code" || form.dataset.approveFamily || form.id === "student-identity")
    return run(async () => {
      const fields = Object.fromEntries(new FormData(form));
      if (form.dataset.familyMethod) await api("family/request", { ...fields, method: form.dataset.familyMethod });
      else if (form.id === "family-code") await api("family/verify", fields);
      else if (form.dataset.approveFamily) await api("family/approve", { parent: form.dataset.approveFamily });
      else {
        await api("students/identity", { ...fields, student: form.dataset.student });
        await refreshStudentPage(form);
        return message("Lookup details saved.");
      }
      await refresh();
      if (form.id === "family-code") history.replaceState(null, "", "#/week");
      await render();
      if (!form.dataset.familyMethod) message("Student linked.");
    });
  if (form.id === "topic-order") {
    const button = e.submitter;
    const move = Number(button?.dataset.move);
    const name = move ? button.dataset.name : form.elements.namedItem("name").value.trim();
    if (!name) return form.elements.namedItem("name").focus();
    return run(async () => {
      await api("topic-order", {student: form.dataset.student, subject: form.dataset.subject, name, ...(move ? {move} : {})});
      await refresh();
      await render();
      message("Topic order saved.");
    });
  }
  if (form.dataset.teacher) return run(async () => {
    const op = e.submitter?.value || "students";
    if (op === "disable" && !window.confirm("Disable this teacher's sign-in and remove their student assignments?")) return;
    await api(`teachers/${encodeURIComponent(form.dataset.teacher)}/${op}`, { students: new FormData(form).getAll("students") });
    await refresh();
    await render();
    message(op === "disable" ? "Teacher access disabled." : "Teacher roster saved.");
  });
  if (form.id === "import-questions") return run(async () => {
    const file = form.elements.file.files[0];
    const status = form.querySelector("[data-import-result]");
    if (!file) return;
    if (file.size > 300000) return status.textContent = "Choose a Markdown file under 300 KB.";
    try {
      const result = await api("question-bank/import", { file: file.name, source: await file.text() });
      status.textContent = `Imported ${result.count} questions for Year ${result.year}, ${result.topic}. Open Homework in a lesson to select them.`;
      clearFileUpload(form.elements.file);
    } catch (error) { status.textContent = error.message; }
  });
  if (form.id === "add-student") return run(async () => {
    const { id } = await api("students", Object.fromEntries(new FormData(form)));
    await refresh();
    location.hash = "#/students/" + id;
  });
  if (form.id === "student-contact") return run(async () => {
    await api(`students/${encodeURIComponent(route().id)}/contact`, Object.fromEntries(new FormData(form)));
    await refreshStudentPage(form); message("Student email saved.");
  });
  // A parent who already has a profile is linked to this student instead of getting a second one.
  const showExisting = (error) => {
    const student = home.students.find(s => s.id === route().id)?.name || "this student";
    form.querySelector("[role=status]").innerHTML = `${esc(error.message)} ${iconButton("link", `Link ${error.existing.name} to ${student}`,
      { type: "submit", attrs: `formnovalidate data-link-parent="${esc(error.existing.id)}"` })}`;
  };
  if (e.submitter?.dataset.linkParent) return run(async () => {
    await api(`students/${encodeURIComponent(route().id)}/parents`, { link: e.submitter.dataset.linkParent });
    await refreshStudentPage(form); message("Parent linked.");
  });
  if (form.id === "add-parent") return run(async () => {
    try {
      await api(`students/${encodeURIComponent(route().id)}/parents`, Object.fromEntries(new FormData(form)));
    } catch (error) {
      if (!error.existing) throw error;
      return showExisting(error);
    }
    await refreshStudentPage(form); message("Parent added.");
  });
  if (form.id === "prepared-schedule") return run(async () => {
    const status = form.querySelector("[data-schedule-status]");
    status.textContent = "";
    try {
      const done = await scheduleAction(form, home);
      if (!done) return;
      await refresh();
      location.hash = `#/write/${form.dataset.record}`;
      message(done);
    } catch (error) {
      status.textContent = error.message;
    }
  });
  if (form.id === "invite-family" || form.dataset.inviteParent) return run(async () => {
    const { email } = Object.fromEntries(new FormData(form));
    const status = form.querySelector("[data-invite-status]");
    const button = form.querySelector("button");
    button.disabled = true;
    status.textContent = "Sending invitation…";
    try {
      await api(`students/${encodeURIComponent(route().id)}/invitations`,
        form.dataset.inviteParent ? { role: "parent", parent: form.dataset.inviteParent, email } : { role: "student", email });
      await refreshStudentPage(form); message(`Invitation sent to ${email}.`);
    } catch (error) {
      if (error.existing) showExisting(error);
      else status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  if (form.id === "invite-teacher") return run(async () => {
    const { email } = Object.fromEntries(new FormData(form));
    await api("teachers/invitations", { email });
    await refresh();
    await render();
    message(`Teacher invitation sent to ${email}.`);
  });
  if (form.id.startsWith("cal-"))
    return run(async () => {
      const changed = await calendarSubmit(form, e.submitter);
      if (changed) await refresh();
      await render();
      if (changed) message(changed);
    });
  if (form.id === "write") {
    const save = root.querySelector('[data-action="write:save"]');
    if (save) save.click();
    else root.querySelector('[data-action="write:publish"]').focus();
    return;
  }
  if (form.id === "tuition-balance") return run(async () => {
    const fields = form.elements;
    await api(`students/${encodeURIComponent(route().id)}/tuition-balance`, {
      purchasedHours: fields.purchasedHours.valueAsNumber, completedHours: fields.completedHours.valueAsNumber,
      paidCents: fields.paid.value === "" ? null : Math.round(fields.paid.valueAsNumber * 100),
      hourlyRateCents: fields.hourlyRate.value === "" ? null : Math.round(fields.hourlyRate.valueAsNumber * 100),
    });
    await refreshStudentPage(form);
    message("Tuition saved.");
  });
  if (form.id === "enrolment")
    return run(async () => {
      await saveEnrolment(form, route().id);
      await refreshStudentPage(form);
      message("Year and subjects saved.");
    });
  if (form.id !== "mark") return;
  run(async () => {
    const record = home.classes.find((x) => x.id === route().id);
    await api(`classes/${record.id}/review`, record.questions.length
      ? { review: readMarks(form, record) }
      : { feedback: form.elements.feedback.value });
    await refresh();
    await render();
    message(record.questions.length ? "Marks and feedback released." : "Feedback released.");
  });
});

root.addEventListener("input", (event) => {
  const input = event.target;
  if (input.id === "family-verification-code" && /[^0-9]/.test(input.value)) {
    const caret = input.value.slice(0, input.selectionStart).replace(/[^0-9]/g, "").length;
    input.value = input.value.replace(/[^0-9]/g, "");
    input.setSelectionRange(caret, caret);
  }
  const form = input.form;
  if (form?.closest(".edit-sheet") && root.dataset.screen?.startsWith("students/")) form.dataset.edited = "true";
  if (form?.id !== "invite-family") return;
  form.querySelector("button").disabled = !form.elements.email.validity.valid;
});

function signedOut(text, role) {
  const params = new URLSearchParams();
  if (text) params.set("notice", text);
  if (role && invitationKey) {
    params.set("role", role);
    params.set("invite", invitationKey);
  }
  location.replace("/sign-in.html#" + params);
}

const entryParams = new URLSearchParams(location.hash.slice(1));
try {
  const params = entryParams;
  const key = params.get("key");
  invitationKey = params.get("invite");
  if (key) {
    // The key leaves the address bar whether or not it works.
    history.replaceState(null, "", "/");
    await api("login", { key });
  }
  let registration;
  if (invitationKey) {
    history.replaceState(null, "", "/");
    registration = await api("join", { key: invitationKey });
  }
  if (registration) {
    signedOut(`Sign in with ${registration.email} to accept your invitation.`, registration.role);
  } else {
    invitationKey = undefined;
    await refresh();
    await render();
  }
} catch (e) {
  signedOut(e.status === 401 && !entryParams.has("key") && !entryParams.has("invite") ? "" : e.message || "Sign in to continue.");
}
