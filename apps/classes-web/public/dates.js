// Australian calendar dates in the Classes UI: shown as dd/mm/yyyy, stored and submitted as ISO yyyy-mm-dd.
export const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/;
export const auDate = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/;

export function validYmd(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function toIsoDate(year, month, day) {
  if (!validYmd(year, month, day)) return "";
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// Format an ISO calendar date (yyyy-mm-dd) as dd/mm/yyyy. Empty or invalid input stays empty.
export function formatAuDate(iso) {
  const match = isoDate.exec(String(iso || "").slice(0, 10));
  if (!match) return "";
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (!validYmd(year, month, day)) return "";
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${String(year).padStart(4, "0")}`;
}

// Parse a typed date. Accepts dd/mm/yyyy (also dots or dashes, and one-digit day/month) and ISO yyyy-mm-dd.
// Always day-month-year for numeric forms, never month-day-year. Returns "" for a blank, null if invalid.
export function parseAuDate(text) {
  const raw = String(text ?? "").trim();
  if (!raw) return "";
  const iso = isoDate.exec(raw);
  if (iso) return validYmd(Number(iso[1]), Number(iso[2]), Number(iso[3])) ? raw : null;
  const au = auDate.exec(raw);
  if (!au) return null;
  return toIsoDate(Number(au[3]), Number(au[2]), Number(au[1])) || null;
}

// ---------- Class times in a viewer's time zone ----------
// Slots are Adelaide wall clock (yyyy-mm-dd + HH:MM). A family account sees them in its own time zone.
export const CLASS_TIME_ZONE = "Australia/Adelaide";

/** The calendar date and HH:MM wall-clock time of an instant in a time zone. */
export function wallIn(instant, timeZone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(instant).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** The instant of a wall-clock date and time in a time zone, daylight saving included. */
export function wallInstant(date, time, timeZone) {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const offset = (at) => {
    const wall = wallIn(new Date(at), timeZone);
    return Date.parse(`${wall.date}T${wall.time}:00Z`) - Math.floor(at / 60000) * 60000;
  };
  return new Date(guess - offset(guess - offset(guess)));
}

/** A zone's short name at an instant: "AEDT", "ACST", or "GMT+8" for zones with no Australian name. */
export const zoneAbbr = (instant, timeZone) =>
  new Intl.DateTimeFormat("en-AU", { timeZone, timeZoneName: "short" }).formatToParts(instant).find((p) => p.type === "timeZoneName").value;

/** An Adelaide class date and time in another zone: { date, time, zone }. */
export function classTimeIn(date, time, timeZone) {
  const start = wallInstant(date, time, CLASS_TIME_ZONE);
  return { ...wallIn(start, timeZone), zone: zoneAbbr(start, timeZone) };
}
