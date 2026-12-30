// Homework cadences: a tutor's recurring homework for one student, e.g. GAMSAT every Monday and Saturday at 08:00
// Adelaide time. Publishing is lazy: there is no timer. When a student's homework (or their tutor's view of the student)
// is read, catchUpCadences publishes the latest due occurrence that has not been published, as an ordinary Classes
// homework record. Dates are YYYY-MM-DD in the cadence's timezone.
import { randomUUID } from "node:crypto";
import { check, fail, field, readQuestions } from "./assessment.mjs";
import { SUBJECTS, isSubject } from "./subjects.mjs";

const datePattern = /^\d{4}-\d\d-\d\d$/;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function validTimezone(timeZone) {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone });
    return typeof timeZone === "string" && timeZone.length > 0;
  } catch {
    return false;
  }
}

// The calendar date, ISO weekday (Monday = 1) and HH:MM wall-clock time of an instant in a timezone.
export function localParts(now, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now).map((p) => [p.type, p.value]));
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return { date, weekday: weekday(date), time: `${parts.hour}:${parts.minute}` };
}

export function weekday(date) {
  const day = new Date(date + "T00:00:00Z").getUTCDay();
  return day === 0 ? 7 : day;
}

export function addDays(date, days) {
  return new Date(Date.parse(date + "T00:00:00Z") + days * 86400000).toISOString().slice(0, 10);
}

// The most recent occurrence due at `now`, or null: the latest cadence day (today once the publish time has passed,
// otherwise an earlier day) inside the cadence's date range, looking back one week. Only this one is ever published, so
// a student who was away comes back to the latest set, not a pile of old ones. Homework is due on the next cadence day.
export function latestOccurrence(cadence, now) {
  const { daysOfWeek, publishTime, timezone } = cadence.config;
  const local = localParts(now, timezone);
  for (let back = 0; back < 7; back++) {
    const date = addDays(local.date, -back);
    if (!daysOfWeek.includes(weekday(date))) continue;
    if (back === 0 && local.time < publishTime) continue;
    if (date < cadence.startsOn || (cadence.endsOn && date > cadence.endsOn)) continue;
    let due = addDays(date, 1);
    while (!daysOfWeek.includes(weekday(due))) due = addDays(due, 1);
    return { date, due };
  }
  return null;
}

// A tutor's cadence form. Throws a 400 with a message the tutor can act on.
export function readCadence(b, { students, subjectsOf, today }) {
  check(b && typeof b === "object", "Check the cadence.");
  check(students.includes(b.student), "Choose a student from your roster.");
  check(isSubject(b.subject), "Choose a subject.");
  check((subjectsOf[b.student] || []).includes(b.subject), "Choose a subject this student is enrolled in.");
  const days = Array.isArray(b.daysOfWeek) ? b.daysOfWeek.map(Number) : [];
  check(days.length && days.every((d) => Number.isInteger(d) && d >= 1 && d <= 7), "Choose at least one day.");
  check(timePattern.test(b.publishTime), "Choose a publish time.");
  check(validTimezone(b.timezone), "Choose a timezone.");
  const questionCount = Number(b.questionCount);
  check(Number.isInteger(questionCount) && questionCount >= 1 && questionCount <= 60, "Use 1–60 questions.");
  const startsOn = b.startsOn || today;
  check(datePattern.test(startsOn), "Choose a start date.");
  const endsOn = b.endsOn || null;
  check(endsOn === null || (datePattern.test(endsOn) && endsOn >= startsOn), "Choose an end date after the start date.");
  const title = b.title ? field(b.title, 120) : `${SUBJECTS.find((s) => s.key === b.subject).label} homework`;
  return {
    student: b.student, subject: b.subject, startsOn, endsOn,
    config: { daysOfWeek: [...new Set(days)].sort(), publishTime: b.publishTime, timezone: b.timezone, questionCount, title },
  };
}

const columns = (sql) => sql`c.id, c.teacher_id as "teacher", c.student_id as "student", c.subject, c.config,
  c.starts_on as "startsOn", c.ends_on as "endsOn", c.paused`;

// Teacher routes: GET /api/cadences[?student=], POST /api/cadences, POST /api/cadences/:id {paused}.
// `now` is the clock (the real time unless the local E2E server pins it).
// Returns undefined for paths that are not cadence routes.
export async function cadenceRoute(sql, { path, method, url, user, body, today, now }) {
  if (path !== "/api/cadences" && !path.startsWith("/api/cadences/")) return undefined;
  if (user.role !== "teacher") fail(403, "Teacher access required.");
  if (path === "/api/cadences" && method === "GET") {
    const student = url.searchParams.get("student");
    // Opening a student's cadences is a tutor's view of that student: publish anything now due first.
    await catchUpCadences(sql, { studentIds: student ? user.students.filter((id) => id === student) : user.students, now });
    const rows = await sql`select ${columns(sql)} from classes_cadences c where c.teacher_id = ${user.id}
      ${student ? sql`and c.student_id = ${student}` : sql``} order by c.created_at`;
    return { cadences: rows };
  }
  if (path === "/api/cadences" && method === "POST") {
    const c = readCadence(await body(), { students: user.students, subjectsOf: user.subjectsOf, today });
    const id = randomUUID();
    await sql`insert into classes_cadences (id, teacher_id, student_id, subject, config, starts_on, ends_on)
      values (${id}, ${user.id}, ${c.student}, ${c.subject}, ${sql.json(c.config)}, ${c.startsOn}, ${c.endsOn})`;
    return { id };
  }
  const [, id] = /^\/api\/cadences\/([^/]+)$/.exec(path) || [];
  if (id && method === "POST") {
    const b = await body();
    check(typeof b?.paused === "boolean", "Choose pause or resume.");
    const updated = await sql`update classes_cadences set paused = ${b.paused}, updated_at = now()
      where id = ${id} and teacher_id = ${user.id} returning id`;
    if (!updated.length) fail(404, "Cadence not found.");
    return { ok: true };
  }
  fail(404, "Not found.");
}

// The next questions of the subject this student has not been set before, in bank order.
async function nextQuestions(tx, { teacher, student, subject, questionCount }) {
  const rows = await tx`select question from classes_questions q
    where question->>'subject' = ${subject} and (question->>'owner' is null or question->>'owner' = ${teacher})
      and not exists (select 1 from classes_records r,
          jsonb_array_elements(case when jsonb_typeof(r.record->'questions') = 'array' then r.record->'questions' else '[]'::jsonb end) s
        where r.record->>'student' = ${student} and s->>'bankId' = q.id)
    order by question->>'file', (question->>'order')::numeric nulls last, id limit ${questionCount}`;
  return readQuestions(rows.map(({ question: b }) => ({
    kind: b.kind, prompt: b.prompt, marks: b.marks, options: b.options,
    ...(b.correct ? { correct: b.correct } : {}), ...(b.parts ? { parts: b.parts } : {}),
    ...(b.answer ? { answer: b.answer } : {}), ...(b.solution ? { solution: b.solution } : {}),
    bankId: b.id, subject: b.subject, topic: b.topic, ...(b.source ? { source: b.source } : {}),
  })));
}

// Publishes, for each active cadence of the given students, its latest due occurrence if nobody has yet. Safe to call on
// every read and from concurrent requests: the (cadence, date) row is claimed with `on conflict do nothing`, so each
// date is published at most once. Dates a cadence passed over before anyone looked are not back-filled.
export async function catchUpCadences(sql, { studentIds, now = new Date() }) {
  const result = { published: 0, skipped: 0, empty: 0, failed: 0 };
  if (!studentIds.length) return result;
  const cadences = await sql`select ${columns(sql)}, s.profile as "studentProfile", t.profile as "teacherProfile"
    from classes_cadences c join classes_accounts s on s.id = c.student_id join classes_accounts t on t.id = c.teacher_id
    where not c.paused and c.student_id in ${sql(studentIds)}`;
  for (const cadence of cadences) {
    let due;
    try {
      due = latestOccurrence(cadence, now);
    } catch (error) {
      console.error("Cadence", cadence.id, "has an unreadable schedule:", error?.message);
      result.failed++;
      continue;
    }
    if (!due) continue;
    const { studentProfile: s, teacherProfile: t } = cadence;
    if (!s || !t || s.disabled || t.disabled || !(t.students || []).includes(cadence.student) || !(s.subjects || []).includes(cadence.subject)) {
      result.skipped++;
      continue;
    }
    try {
      const outcome = await sql.begin(async (tx) => {
        const id = randomUUID();
        const [claimed] = await tx`insert into classes_cadence_runs (cadence_id, publish_date, record_id)
          values (${cadence.id}, ${due.date}, ${id}) on conflict do nothing returning record_id`;
        if (!claimed) return "done";
        const questions = await nextQuestions(tx, { ...cadence, questionCount: cadence.config.questionCount });
        // Nothing left to set: give up the claim so a later read can publish once the bank has new questions.
        if (!questions.length) {
          await tx`delete from classes_cadence_runs where cadence_id = ${cadence.id} and publish_date = ${due.date}`;
          return "empty";
        }
        const c = {
          id, teacher: cadence.teacher, student: cadence.student, subject: cadence.subject,
          title: `${cadence.config.title} · ${due.date}`, date: due.date, notes: "", next: "", covered: "", minutes: null,
          topic: "", privateNote: "", assessmentType: "homework", reviewMode: "final", due: due.due, questions,
          publication: "published", status: "Assigned", materials: [], paper: [],
          answers: questions.map(() => ({ text: "", files: [] })), review: null, cadence: cadence.id,
        };
        await tx`insert into classes_records values (${id}, ${tx.json(c)})`;
        return "published";
      });
      if (outcome === "published") result.published++;
      if (outcome === "empty") result.empty++;
    } catch (error) {
      console.error("Cadence", cadence.id, "could not publish", due.date, error?.message);
      result.failed++;
    }
  }
  return result;
}
