// Lesson usage tracking: automatically count scheduled lessons toward tuition hours.
// When a lesson's end time passes, it becomes "pending". After 2 days, it becomes "completed".
// This runs lazily (on balance/lesson views), not on a cron.

import { randomUUID } from "node:crypto";

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;

// Convert Adelaide date + time to UTC, accounting for ACDT/ACST
// This is an approximation; for production, use a proper timezone library
// Returns null when the date or time is missing or malformed: an untimed lesson (a past lesson logged with no time,
// stored with time: null) has no end time to count, and must never throw into the request that evaluates usage.
function adelaideDateTimeToUtc(date, time) {
  if (typeof date !== "string" || typeof time !== "string") return null;
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  
  // Adelaide is UTC+9:30 (ACST) or UTC+10:30 (ACDT, Oct-Apr)
  // Simple heuristic: ACDT if month is Oct-Mar (10-12, 1-3)
  const isDST = month >= 10 || month <= 3;
  const offsetMinutes = isDST ? 10.5 * 60 : 9.5 * 60;
  
  const localMinutes = year * 525600 + month * 43800 + day * 1440 + hour * 60 + minute;
  const utcMinutes = localMinutes - offsetMinutes;
  
  // Convert back to date
  const utcDate = new Date(Date.UTC(year, month - 1, day, hour, minute) - offsetMinutes * 60 * 1000);
  return Number.isNaN(utcDate.getTime()) ? null : utcDate;
}

// The lesson dates a slot generates up to `until` (or a week past `now`), each "YYYY-MM-DD". A slot whose `from` or
// `until` is not a real date yields nothing rather than an Invalid Date loop, and the walk is capped.
const MAX_LESSON_DATES = 2000;
const realDate = (x) => typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x + "T00:00:00Z")) &&
  new Date(x + "T00:00:00Z").toISOString().slice(0, 10) === x;
export function lessonDates({ from, until, weekly }, now = new Date()) {
  if (!realDate(from)) return [];
  if (!weekly) return [from];
  const end = realDate(until) ? Date.parse(until + "T00:00:00Z") : now.getTime() + 7 * 24 * 60 * 60 * 1000;
  const dates = [];
  for (let t = Date.parse(from + "T00:00:00Z"); t <= end && dates.length < MAX_LESSON_DATES; t += 7 * 86400000)
    dates.push(new Date(t).toISOString().slice(0, 10));
  return dates;
}

/** What evaluateLessonUsage would write, without writing: the usage rows to insert, the pending ids to complete, and
 *  the slots that could not be evaluated. Pure. `existing` maps usage id -> stored status. A malformed slot is reported
 *  in `errors` and skipped; it never stops the other slots from counting. */
export function planLessonUsage({ slots, cutoverByStudent, existing, now = new Date() }) {
  const twoDaysAgo = new Date(now.getTime() - TWO_DAYS_MS);
  const toInsert = [];
  const toUpdate = [];
  const errors = [];
  for (const slot of slots) {
    try {
      if (!slot || typeof slot !== "object") throw new Error("Slot is not an object");
      const { id: slotId, student, time, minutes } = slot;
      const changes = slot.changes && typeof slot.changes === "object" && !Array.isArray(slot.changes) ? slot.changes : {};
      for (const date of lessonDates(slot, now)) {
        const change = changes[date] && typeof changes[date] === "object" ? changes[date] : {};
        if (change.cancelled) continue;

        const actualDate = change.date || date;
        const actualTime = change.time || time;
        const actualMinutes = Number(change.minutes || minutes);

        // Untimed lessons (no start time) are not counted automatically.
        if (!actualTime) continue;
        const startTime = adelaideDateTimeToUtc(actualDate, actualTime);
        if (!startTime || !Number.isInteger(actualMinutes) || actualMinutes <= 0) continue;
        const endTime = new Date(startTime.getTime() + actualMinutes * 60 * 1000);

        // Only process lessons that have ended AND are after the cutover timestamp
        const cutover = cutoverByStudent.get(student) || now;
        if (endTime > now || endTime <= cutover) continue;

        const usageId = `usage-${slotId}-${date}`;
        const status = endTime <= twoDaysAgo ? "completed" : "pending";
        const stored = existing.get(usageId);
        if (!stored) {
          toInsert.push({
            id: usageId,
            studentId: student,
            slotId,
            lessonDate: date,
            lessonEndTime: endTime.toISOString(),
            durationMinutes: actualMinutes,
            status,
          });
        } else if (stored === "pending" && status === "completed") {
          toUpdate.push(usageId);
        }
      }
    } catch (error) {
      errors.push({ slot: slot?.id ?? null, error: error?.message || String(error) });
    }
  }
  return { toInsert, toUpdate, errors };
}

// The inputs of planLessonUsage for these students, read with `tx`.
export async function lessonUsageInputs(tx, studentIds, now = new Date()) {
  const students = await tx`
    select id, profile->>'lessonUsageCutover' as cutover
    from classes_accounts
    where id in ${tx(studentIds)}
  `;
  const cutoverByStudent = new Map(students.map(s => {
    const cutover = s.cutover ? new Date(s.cutover) : now;
    return [s.id, Number.isNaN(cutover.getTime()) ? now : cutover];
  }));
  const slots = (await tx`
    select slot from classes_slots
    where slot->>'student' in ${tx(studentIds)}
  `).map(row => row.slot);
  const slotIds = [...new Set(slots.map(slot => slot?.id).filter(id => typeof id === "string"))];
  const existing = new Map(slotIds.length ? (await tx`
    select id, status from classes_lesson_usage
    where slot_id in ${tx(slotIds)}
  `).map(row => [row.id, row.status]) : []);
  return { slots, cutoverByStudent, existing };
}

// Lazily process pending/completed status for lessons. Call this before reading balance or schedule.
// Safe under concurrent requests: idempotent, no double-counting.
// Only creates usage records for lessons ending AFTER the student's lessonUsageCutover timestamp.
// One malformed slot is logged and skipped (planLessonUsage); the rest still count.
export async function evaluateLessonUsage(sql, studentIds = null) {
  if (!studentIds?.length) return;

  const now = new Date();

  await sql.begin(async tx => {
    const inputs = await lessonUsageInputs(tx, studentIds, now);
    const { toInsert, toUpdate, errors } = planLessonUsage({ ...inputs, now });
    for (const { slot, error } of errors) console.error("Lesson usage skipped slot", JSON.stringify({ slot }), error);

    // Insert new usage records
    if (toInsert.length) {
      const nowIso = now.toISOString();
      await tx`
        insert into classes_lesson_usage
        (id, student_id, slot_id, lesson_date, lesson_end_time, duration_minutes, status, created_at, updated_at)
        values ${tx(toInsert.map(u => [
          u.id,
          u.studentId,
          u.slotId,
          u.lessonDate,
          u.lessonEndTime,
          u.durationMinutes,
          u.status,
          nowIso,
          nowIso,
        ]))}
        on conflict (id) do nothing
      `;
    }

    // Update pending → completed
    if (toUpdate.length) {
      await tx`
        update classes_lesson_usage
        set status = 'completed', updated_at = now()
        where id in ${tx(toUpdate)} and status = 'pending'
      `;
    }
  });
}

// Get total hours from lesson usage for students
export async function getLessonUsageHours(sql, studentIds) {
  if (!studentIds?.length) return {};

  const rows = await sql`
    select
      student_id,
      status,
      sum(duration_minutes) as total_minutes
    from classes_lesson_usage
    where student_id in ${sql(studentIds)}
    group by student_id, status
  `;

  const result = {};
  for (const id of studentIds) {
    result[id] = { pending: 0, completed: 0 };
  }

  for (const row of rows) {
    const hours = Number(row.total_minutes) / 60;
    if (result[row.student_id] && (row.status === "pending" || row.status === "completed") && Number.isFinite(hours))
      result[row.student_id][row.status] = hours;
  }

  return result;
}

// Calculate effective tuition balance including lesson usage
export function calculateBalance(tuitionBalance, lessonUsage) {
  if (!tuitionBalance) return null;

  if (typeof tuitionBalance !== "object") return null;
  // Stored numbers may be strings or missing in older balances: count them as numbers, never concatenate.
  const hours = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
  const purchasedHours = hours(tuitionBalance.purchasedHours);
  const paidCents = tuitionBalance.paidCents == null || !Number.isFinite(Number(tuitionBalance.paidCents)) ? null : Number(tuitionBalance.paidCents);

  // Manual adjustment preserves pre-existing manually-entered hours
  const manualAdjustmentHours = hours(tuitionBalance.manualAdjustmentHours ?? tuitionBalance.completedHours ?? 0);

  const pendingHours = hours(lessonUsage?.pending ?? 0);
  const completedHours = hours(lessonUsage?.completed ?? 0);
  const totalUsedHours = manualAdjustmentHours + pendingHours + completedHours;

  return {
    purchasedHours,
    completedHours: totalUsedHours,
    paidCents,
    pendingHours,
    manualAdjustmentHours,
  };
}

// ---------- Hourly tuition rate ----------
// Each student may carry `hourlyRateCents` inside their tuitionBalance JSON (no migration). It is a price per hour of
// tuition, in cents, and nothing else: it is shown to the family and never multiplied into what is owed or paid.
// Unset means the default below. It is only ever sent to a student's parents and to the admin who edits it.
export const DEFAULT_HOURLY_RATE_CENTS = 7000;
export const MAX_HOURLY_RATE_CENTS = 1_000_000;
export const validHourlyRateCents = n => Number.isSafeInteger(n) && n > 0 && n <= MAX_HOURLY_RATE_CENTS;
export const hasCustomHourlyRate = tuitionBalance => validHourlyRateCents(tuitionBalance?.hourlyRateCents);
export const resolveHourlyRateCents = tuitionBalance =>
  hasCustomHourlyRate(tuitionBalance) ? tuitionBalance.hourlyRateCents : DEFAULT_HOURLY_RATE_CENTS;

// The tuition fields of one student in /api/home for one viewer. `viewer` is { role, admin } where admin means the
// teacher manages families. Students get nothing; other teachers get the balance but not the rate; parents (of this
// student only, since the caller lists just their own students) get the balance and the rate.
export function tuitionView(viewer, tuitionBalance, lessonUsage) {
  if (viewer.role !== "teacher" && viewer.role !== "parent") return {};
  const sees = viewer.role === "parent" || viewer.admin === true;
  return {
    ...(tuitionBalance ? { tuitionBalance: calculateBalance(tuitionBalance, lessonUsage) } : {}),
    ...(sees ? { hourlyRateCents: resolveHourlyRateCents(tuitionBalance) } : {}),
    ...(viewer.admin === true ? { hourlyRateIsDefault: !hasCustomHourlyRate(tuitionBalance) } : {}),
  };
}

// The tuitionBalance JSON to store after an admin edit. `rate` is undefined to keep the stored rate (an older page that
// does not send the field), null for blank (back to the default) or a number of cents. paidCents is passed through.
export function nextTuitionBalance(current, { purchasedHours, manualAdjustmentHours, paidCents }, rate) {
  const kept = rate === undefined ? (hasCustomHourlyRate(current) ? current.hourlyRateCents : null) : rate;
  return { purchasedHours, manualAdjustmentHours, paidCents, ...(kept == null ? {} : { hourlyRateCents: kept }) };
}
