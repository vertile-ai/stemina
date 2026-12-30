// Quiet hours for email nobody asked to be sent at a particular moment. A scheduled email whose send time is chosen by us
// (not by the recipient or a tutor's "N hours before" rule) goes out only from 07:00 up to, not including, 22:00 in the
// recipient's own time zone; anything due outside that window waits for the next 07:00 there. Emails the recipient's own
// action triggers (sign-in codes, invitations just sent) and reminders with a user-chosen lead time are exempt and never
// call this. Pure: no I/O. `now` is always an instant (Date), the zone an IANA name.
export const QUIET_HOURS = { from: 22, to: 7 }; // quiet from 22:00 to 07:00 local
export const FALLBACK_TIME_ZONE = "Australia/Adelaide"; // used when a recipient has no (valid) time zone

/** The zone to judge by: the recipient's when it is a real IANA name, else the fallback. */
export function quietZone(timeZone) {
  try {
    if (typeof timeZone === "string" && timeZone) {
      new Intl.DateTimeFormat("en-CA", { timeZone });
      return timeZone;
    }
  } catch {}
  return FALLBACK_TIME_ZONE;
}

// Calendar date and wall-clock hour/minute of an instant in a zone.
function wall(instant, timeZone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(instant).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute), second: Number(p.second) };
}
const addDays = (date, n) => new Date(Date.parse(date + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

/** True from 07:00 up to (not including) 22:00 on the recipient's clock. */
export function isSendAllowed(timeZone, now = new Date()) {
  const { hour } = wall(now, quietZone(timeZone));
  return hour >= QUIET_HOURS.to && hour < QUIET_HOURS.from;
}

// The instant at which `timeZone`'s wall clock reads `date` at HH:00. The zone's offset on that day is found by
// converting a first guess and correcting it by what the zone then reads (twice, to cross a daylight-saving change).
function instantAt(date, hour, timeZone) {
  const target = Date.parse(`${date}T${String(hour).padStart(2, "0")}:00:00Z`);
  let guess = target;
  for (let i = 0; i < 3; i++) {
    const w = wall(new Date(guess), timeZone);
    const read = Date.parse(`${w.date}T${String(w.hour).padStart(2, "0")}:${String(w.minute).padStart(2, "0")}:${String(w.second).padStart(2, "0")}Z`);
    if (read === target) break;
    guess += target - read;
  }
  return new Date(guess);
}

/** When a non-user-configured email due at `now` may go out: `now` itself inside 07:00-22:00 local, else the next 07:00
 *  local (this morning before 07:00, tomorrow morning from 22:00). */
export function nextAllowedSendTime(timeZone, now = new Date()) {
  const zone = quietZone(timeZone);
  if (isSendAllowed(zone, now)) return now;
  const { date, hour } = wall(now, zone);
  return instantAt(hour < QUIET_HOURS.to ? date : addDays(date, 1), QUIET_HOURS.to, zone);
}

/** `{ allowed, at }` for a scheduler's check: send now when `allowed`, else leave the email for a later run (`at` is
 *  the earliest instant it may go; the run after that instant sends it). */
export function sendWindow(timeZone, now = new Date()) {
  const at = nextAllowedSendTime(timeZone, now);
  return { allowed: at === now, at };
}
