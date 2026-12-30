// Pure Classes logic shared by the server (server.mjs) and the read-only data-health check
// (scripts/classes-data-health.mjs): stored-shape normalisation, the calendar expansion behind schedule(), and the
// record view sent to each role. No I/O here, so every function can run against any stored row, however old or odd.
//
// Stored JSON grows fields over time and older rows lack them; a few were written by hand or by import scripts. The rule
// is that one missing optional field must never take a whole response down: `normaliseSlot`, `normaliseRecord` and
// `normaliseAccount` give every reader the shape it expects (missing arrays become [], missing objects {}, a malformed
// time becomes null), and the writers store that same shape back.
import { assessmentSettings, autoMark, hasAnswer, publicQuestion } from "./assessment.mjs";

// ---------- Dates and times ----------
// Dates are YYYY-MM-DD and times HH:MM, both Adelaide wall-clock.
export const datePattern = /^\d{4}-\d\d-\d\d$/;
export const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
export const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
export const addDays = (iso, n) => new Date(utc(iso) + n * 86400000).toISOString().slice(0, 10);
export const dayDiff = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);
export const weekStart = (iso) => addDays(iso, -((new Date(utc(iso)).getUTCDay() + 6) % 7));
export const isDate = (x) => {
  if (typeof x !== "string" || !datePattern.test(x)) return false;
  const t = utc(x);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === x;
};
export const isTime = (x) => typeof x === "string" && timePattern.test(x);
export function adelaideToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" }).format(now);
}

const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const list = (x) => (Array.isArray(x) ? x : []);
const text = (x) => (typeof x === "string" ? x : x == null ? "" : String(x));

// ---------- Stored shapes ----------
/** A lesson slot as every reader expects it. Returns null for something that is not a slot at all.
 *  time: "HH:MM" or null (an untimed past lesson is a legitimate, allowed state); changes: an object of
 *  original date -> { cancelled: true } | { date, time }; minutes: a positive whole number or null. */
export function normaliseSlot(slot) {
  if (!isObject(slot)) return null;
  const changes = {};
  for (const [key, change] of Object.entries(isObject(slot.changes) ? slot.changes : {})) {
    if (!isDate(key) || !isObject(change)) continue;
    if (change.cancelled) changes[key] = { ...change, cancelled: true };
    else {
      const next = { ...change, time: isTime(change.time) ? change.time : null };
      if (!isDate(change.date)) delete next.date;
      if (next.date || next.time) changes[key] = next;
    }
  }
  const minutes = Number(slot.minutes);
  const out = {
    ...slot,
    weekly: Boolean(slot.weekly),
    from: text(slot.from),
    until: typeof slot.until === "string" && slot.until ? slot.until : null,
    time: isTime(slot.time) ? slot.time : null,
    minutes: Number.isInteger(minutes) && minutes > 0 ? minutes : null,
    changes,
  };
  if ("records" in slot) out.records = isObject(slot.records) ? slot.records : {};
  if ("reminded" in slot) out.reminded = isObject(slot.reminded) ? slot.reminded : {};
  return out;
}

const STATUSES = ["Class notes", "Assigned", "Submitted", "Reviewed"];
const normaliseFile = (f) => (isObject(f) ? f : null);
function normaliseAnswer(a) {
  if (!isObject(a)) return { text: "", files: [] };
  return { ...a, text: text(a.text), files: list(a.files).map(normaliseFile).filter(Boolean),
    ...(a.lines !== undefined ? { lines: list(a.lines) } : {}),
    ...(a.selected !== undefined ? { selected: list(a.selected).filter(Number.isInteger) } : {}),
    ...(a.parts !== undefined ? { parts: list(a.parts).map(text) } : {}) };
}
function normaliseQuestion(q) {
  if (!isObject(q)) return { kind: "short", prompt: "", marks: 0, options: [] };
  return { ...q, prompt: text(q.prompt), options: list(q.options).map(text),
    ...(q.correct !== undefined ? { correct: list(q.correct).filter(Number.isInteger) } : {}),
    ...(q.parts !== undefined ? { parts: list(q.parts).filter(isObject) } : {}),
    ...(q.criteria !== undefined ? { criteria: list(q.criteria).filter(isObject) } : {}) };
}
/** A lesson record as every reader expects it. Returns null for something that is not a record at all.
 *  questions/answers/materials/paper are arrays; there is one answer per question, each { text, files[] }. */
export function normaliseRecord(record) {
  if (!isObject(record)) return null;
  const questions = list(record.questions).map(normaliseQuestion);
  const stored = list(record.answers);
  const answers = questions.map((_, i) => normaliseAnswer(stored[i]));
  const status = STATUSES.includes(record.status) ? record.status : questions.length ? "Assigned" : "Class notes";
  const out = {
    ...record,
    title: text(record.title),
    date: text(record.date),
    notes: text(record.notes),
    next: text(record.next),
    status,
    questions,
    answers,
    materials: list(record.materials).map(normaliseFile).filter(Boolean),
    paper: list(record.paper).map(normaliseFile).filter(Boolean),
  };
  if (record.homeworkDraft !== undefined && record.homeworkDraft !== null)
    out.homeworkDraft = isObject(record.homeworkDraft)
      ? { ...record.homeworkDraft, questions: list(record.homeworkDraft.questions) } : null;
  if (out.homeworkDraft === null) delete out.homeworkDraft;
  return out;
}
/** An account profile as every reader expects it: `students` and `subjects` are arrays of strings. */
export function normaliseAccount(profile) {
  if (!isObject(profile) || typeof profile.id !== "string") return null;
  const strings = (x) => list(x).filter((v) => typeof v === "string");
  return { ...profile, students: strings(profile.students), ...(profile.subjects !== undefined ? { subjects: strings(profile.subjects) } : {}) };
}

// ---------- Visibility ----------
// A student and their parents see only the subjects the tutor enrolled the student in (`subjectsOf`, set per request
// from the roster). A record without a subject predates enrolment and stays visible.
export const enrolledIn = (user, student, subject) =>
  user.role === "teacher" || !subject || (user.subjectsOf?.[student] || []).includes(subject);
// A prepared lesson is teacher-only until it is scheduled on a student's timetable (linked to a calendar slot with a
// student). Unscheduled ones are always drafts, so this is a second guard on top of the draft rule.
export const unscheduledPrepared = (c) => Boolean(c.prepared) && !(c.calendarLinked || c.linked);
export function visible(user, c) {
  if (unscheduledPrepared(c))
    return user.role === "teacher" && c.teacher === user.id && (!c.student || user.students.includes(c.student));
  return (
    user.students.includes(c.student) &&
    enrolledIn(user, c.student, c.subject) &&
    (c.publication !== "draft" || user.role === "teacher") &&
    (user.role !== "teacher" || c.teacher === user.id)
  );
}

// ---------- Calendar ----------
// A slot repeats weekly on the weekday of `from` (or happens once), up to and including `until`; `changes` maps an
// original date to a cancel or a move.
export const isOriginal = (s, d) =>
  d >= s.from && (!s.until || d <= s.until) && (s.weekly ? dayDiff(s.from, d) % 7 === 0 : d === s.from);

/** Calendar order: by date, an untimed lesson first on its day (like an all-day event), then by start time. */
export function compareOccurrences(a, b) {
  return text(a.date).localeCompare(text(b.date)) ||
    Number(Boolean(a.time)) - Number(Boolean(b.time)) ||
    text(a.time).localeCompare(text(b.time));
}

// More weekly lessons than this in one range means the input is wrong (the calendar asks for at most 92 days).
const MAX_WEEKS = 600;

/** The lesson occurrences between `from` and `to` (inclusive; `from` null = since the first slot) for `user`, from the
 *  stored slots and the records' summary rows. One malformed slot is reported to `onError(error, slot)` and left out;
 *  it never takes the other lessons down. */
export function expandSchedule({ user, slots: storedSlots, records: storedRecords, from, to, onError = () => {} }) {
  const slots = [];
  for (const raw of storedSlots) {
    const s = normaliseSlot(raw);
    if (!s) { onError(new Error("Slot is not an object"), raw); continue; }
    if (!isDate(s.from)) { onError(new Error("Slot has no valid start date"), s); continue; }
    if ((user.role !== "teacher" || s.teacher === user.id) && enrolledIn(user, s.student, s.subject)) slots.push(s);
  }
  if (!slots.length) return [];
  from ??= slots.reduce((first, slot) => slot.from < first ? slot.from : first, to);
  if (!isDate(from) || !isDate(to)) return [];
  const records = storedRecords.filter((c) => c && visible(user, c));
  const recordsById = new Map(records.map(c => [c.id, c]));
  const slotsById = new Map(slots.map(s => [s.id, s]));
  const inRange = (d) => d >= from && d <= to;
  const out = [];
  for (const s of slots) {
    try {
      const dates = new Set(Object.keys(s.changes).filter((d) => isOriginal(s, d)));
      if (s.weekly) {
        const start = s.from > from ? s.from : from;
        const last = s.until && s.until < to ? s.until : to;
        let d = addDays(start, (7 - (dayDiff(s.from, start) % 7)) % 7);
        for (let weeks = 0; d <= last && weeks < MAX_WEEKS; weeks++, d = addDays(d, 7)) dates.add(d);
      } else if (isOriginal(s, s.from)) dates.add(s.from);
      for (const key of dates) {
        const change = s.changes[key] || {};
        const date = change.date || key;
        const time = change.time || s.time;
        const moved = Boolean(change.date);
        if (!inRange(date) && !(moved && inRange(key))) continue;
        const cancelled = Boolean(change.cancelled);
        const record = !cancelled && recordsById.get(s.records?.[key]);
        out.push({
          slot: s.id, key, student: s.student, subject: s.subject, weekly: s.weekly, slotTime: s.time,
          date, time, minutes: s.minutes, ...(s.history ? { history: s.history } : {}), cancelled, original: moved ? { date: key, time: s.time } : null,
          record: record ? { id: record.id, publication: record.publication || "published" } : null,
          state: cancelled ? "cancelled" : record ? (record.publication === "draft" ? "draft" : "done") : moved ? "moved" : s.history ? "held" : "planned",
        });
      }
    } catch (error) {
      onError(error, s);
    }
  }
  // Older write-ups have no occurrence ID. Only match a unique lesson and a unique report.
  for (const o of out) {
    if (o.record || o.cancelled) continue;
    const slot = slotsById.get(o.slot);
    if (!slot || slot.records?.[o.key]) continue;
    const teacher = slot.teacher;
    const sameDay = c => c.student === o.student && c.date === o.date;
    const matches = records.filter(c => !c.linked && c.teacher === teacher && sameDay(c) && (!c.subject || c.subject === o.subject));
    if (matches.length !== 1 || out.some(other => other !== o && !other.cancelled && sameDay(other) &&
        (!matches[0].subject || other.subject === o.subject) && slotsById.get(other.slot)?.teacher === teacher)) continue;
    o.record = { id: matches[0].id, publication: matches[0].publication || "published" };
    o.state = o.record.publication === "draft" ? "draft" : "done";
  }
  return out.sort(compareOccurrences);
}

/** The teacher's lessons that have ended with no write-up, newest first. `now` is the Adelaide wall clock "HH:MM". */
export function missingWriteUps(occurrences, today, now) {
  const [hour, minute] = now.split(":").map(Number);
  return occurrences.filter((o) => {
    if (o.record || o.cancelled) return false;
    if (o.date < today) return true;
    if (o.date !== today || !isTime(o.time)) return false;
    const [startHour, startMinute] = o.time.split(":").map(Number);
    return startHour * 60 + startMinute + (o.minutes || 0) <= hour * 60 + minute;
  }).reverse();
}

// ---------- Lesson sections ----------
// A lesson can hold teacher-defined sections (pre-class, in-class practice, after class, anything named), each a
// question set the family sees with the lesson. Homework keeps its own fields and workflow (due date, hand-in, marking)
// and is one section in the order: the marker { id: "homework", kind: "homework" }. A record without `sections` (every
// record before sections existed) is just its homework, exactly as before.
export const HOMEWORK_SECTION = "homework";
export const SECTION_LIMIT = 8;
/** How a section's questions are shown to the family: all on one page (the default, and what every section saved before
 *  this setting means) or one question per page with previous/next. */
export const SECTION_DISPLAYS = ["all", "single"];
function normaliseSection(s) {
  if (!isObject(s) || typeof s.id !== "string" || !s.id) return null;
  if (s.kind === "homework" || s.id === HOMEWORK_SECTION) return { id: HOMEWORK_SECTION, kind: "homework", title: text(s.title) };
  if (s.kind !== "questions") return null;
  const questions = list(s.questions).map((q, i) => ({ ...normaliseQuestion(q), id: q?.id || s.id + "-" + i }));
  const stored = list(s.answers);
  return { id: s.id, kind: "questions", title: text(s.title), questions,
    answers: questions.map((_, i) => normaliseAnswer(stored[i])), solutions: s.solutions === true,
    display: s.display === "single" ? "single" : "all" };
}
/** The lesson's sections in order, homework included exactly once (last, when the stored order leaves it out). */
export function normaliseSections(record) {
  const out = [];
  const seen = new Set();
  for (const raw of list(record?.sections)) {
    const s = normaliseSection(raw);
    if (!s || seen.has(s.id)) continue;
    seen.add(s.id);
    out.push(s);
  }
  if (!seen.has(HOMEWORK_SECTION)) out.push({ id: HOMEWORK_SECTION, kind: "homework", title: "" });
  return out;
}
/** The sections as `user` may see them. Correct answers and solutions reach the family only when the teacher shows
 *  them; a parent sees the student's answers then too. A student always sees their own answers. */
export function sectionsView(record, user) {
  const teacherView = user.role === "teacher";
  return normaliseSections(record).map((s) => {
    if (s.kind === "homework") return { id: s.id, kind: s.kind, title: s.title || "Homework" };
    const showKey = teacherView || s.solutions;
    const showAnswers = teacherView || user.role === "student" || s.solutions;
    return {
      id: s.id, kind: s.kind, title: s.title, solutions: s.solutions, display: s.display,
      questions: s.questions.map(q => {
        if (teacherView) return q;
        // Bank sources can contain the name or folder of the original learner.
        const { bankId, source, ...question } = q;
        return showKey ? question : publicQuestion(question);
      }),
      answered: s.answers.filter(hasAnswer).length,
      answers: showAnswers ? s.answers.map(({ text, selected, parts, lines, files, diagramDrafts }) => ({
        text, ...(selected && { selected }), ...(parts && { parts }), ...(lines && { lines }),
        ...(files.length && { files: files.map(publicFile) }),
        ...(user.role === "student" && diagramDrafts?.length && { diagramCount: diagramDrafts.length }),
      })) : [],
    };
  });
}

// ---------- Record views ----------
export const isFileHomework = (c) => c.status !== "Class notes" && list(c.questions).length === 0;
export function homeworkState(c, today = adelaideToday()) {
  if (c.status === "Class notes") return "none";
  if (c.status === "Submitted") return "handed_in";
  if (c.status === "Reviewed") return "marked";
  return c.due && c.due < today ? "overdue" : "todo";
}
/** The stored assessment type and review mode, or the defaults when an old or odd record has something else. A read
 *  never fails on them; writers validate with assessmentSettings(). */
export function storedSettings(c) {
  try { return assessmentSettings(c); } catch { return { assessmentType: "homework", reviewMode: "final" }; }
}
export function publicFile({ id, name, caption, type, diagramId }) {
  return { id, name, caption, type, ...(diagramId && { diagram: true }) };
}
/** One lesson record as `user` may see it. `c` may be any stored row: it is normalised first. */
export function view(record, user, teacherName, today = adelaideToday()) {
  const c = normaliseRecord(record);
  const {
    id, teacher, student, title, date, notes, next, questions, status, answers, review, materials, paper, subject,
    publication, covered = "", minutes = null, topic = "", privateNote = "", due = null, submittedAt = null,
    reviewedAt = null, reviewDraft = null, homeworkDraft = null,
  } = c;
  const teacherView = user.role === "teacher";
  const visibleAnswers =
    user.role === "student" ||
    status === "Reviewed" ||
    (teacherView && status === "Submitted");
  // Correct options, model answers and solutions reach the family only once marks are released.
  const showKey = teacherView || status === "Reviewed";
  return {
    ...(user.role === "teacher" && c.calendarLinked ? { calendarLinked: true } : {}),
    ...(user.role === "teacher" && c.prepared ? { prepared: true, scheduled: c.scheduled || null } : {}),
    id,
    teacher,
    teacherName,
    student,
    title,
    date,
    notes,
    next,
    ...storedSettings(c),
    questions: questions.map((q, i) => showKey || (user.role === "student" && q.kind !== "working" && answers[i]?.locked) ? q : publicQuestion(q)),
    status,
    state: homeworkState(c, today),
    ...(user.role === "student" && c.reminder && c.reminder.due === c.due ? { reminder: { date: c.reminder.date, text: c.reminder.text } } : {}),
    answered: answers.filter(hasAnswer).length,
    ...(teacherView && status === "Submitted" ? { autoMarks: questions.map((q, i) => autoMark(q, answers[i])) } : {}),
    covered,
    minutes,
    topic,
    due,
    submittedAt,
    reviewedAt,
    ...(teacherView ? { privateNote, reviewDraft, homeworkDraft } : {}),
    subject,
    publication: publication || "published",
    materials: materials
      .filter((f) => teacherView || !f.staffOnly)
      .map((f) => ({
        ...publicFile(f),
        ...(user.handoutPositions?.[id + "/" + f.id] != null ? { readingPosition: user.handoutPositions[id + "/" + f.id] } : {}),
        ...(teacherView ? { staffOnly: Boolean(f.staffOnly), published: publication !== "draft" && !f.staffOnly, reviewReason: f.reviewReason } : {}),
      })),
    paper: visibleAnswers ? paper.map(publicFile) : [],
    answers: visibleAnswers
      ? answers.map((a, i) => ({
          ...(a.locked ? { locked: true, mark: autoMark(questions[i], a) } : {}),
          text: a.text,
          files: a.files.map(publicFile),
          ...(user.role === "student" && a.diagramDrafts?.length && { diagramCount: a.diagramDrafts.length }),
          ...(a.lines ? { lines: a.lines } : {}),
          ...(a.selected ? { selected: a.selected } : {}),
          ...(a.parts ? { parts: a.parts } : {}),
        }))
      : [],
    review: status === "Reviewed" ? review ?? null : null,
    sections: sectionsView(c, user),
    ...(status === "Reviewed" && isFileHomework(c) ? { fileFeedback: c.fileFeedback } : {}),
  };
}

// Thumbs up / down on a question (table question_feedback, shared with Play).
export const feedbackQuestionId = (c, i) => c.questions[i]?.bankId || `${c.id}:${i}`;
// The student sees this question's correct answer or marking: released marks, or a question submitted in immediate
// review (`view` sends its key then, except for working questions).
export const answerRevealed = (c, i) => c.status === "Reviewed" || Boolean(c.answers[i]?.locked && c.questions[i]?.kind !== "working");
/** A student's votes on the questions they can rate in this record, by index. */
export function feedbackOf(record, votes) {
  const c = normaliseRecord(record);
  return Object.fromEntries(c.questions.flatMap((_, i) =>
    answerRevealed(c, i) ? [[i, { vote: votes.get(feedbackQuestionId(c, i)) || null }]] : []));
}

// ---------- Isolation ----------
/** Runs one section of a response. On failure, logs it with context and returns `fallback`, adding a warning naming the
 *  section, so one bad row degrades that section instead of failing the whole page. */
export async function section(name, warnings, fallback, run, context = {}) {
  try {
    return await run();
  } catch (error) {
    warnings.push(name);
    console.error("Classes section failed", JSON.stringify({ section: name, ...context }), error?.message, error?.stack);
    return fallback;
  }
}
/** Maps `items` through `fn`, leaving out (and logging, with a warning naming the section) any item that throws, so
 *  one bad row costs only itself. `fn` returning undefined leaves the item out quietly. */
export function collect(name, warnings, items, fn, context = {}) {
  const out = [];
  for (const item of items) {
    try {
      const value = fn(item);
      if (value !== undefined) out.push(value);
    } catch (error) {
      warnings.push(name);
      console.error("Classes item skipped", JSON.stringify({ section: name, ...context, item: item?.id ?? null }), error?.message, error?.stack);
    }
  }
  return out;
}
