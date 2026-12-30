import test from "node:test";
import assert from "node:assert/strict";
import { classTimeIn, formatAuDate, parseAuDate, toIsoDate, validYmd } from "./public/dates.js";

test("formatAuDate writes dd/mm/yyyy from ISO", () => {
  assert.equal(formatAuDate("2026-11-28"), "28/11/2026");
  assert.equal(formatAuDate("2026-01-05"), "05/01/2026");
  assert.equal(formatAuDate(""), "");
  assert.equal(formatAuDate("28/11/2026"), "");
  assert.equal(formatAuDate("2026-13-01"), "");
});

test("parseAuDate reads day-month-year and ISO, never month-day-year", () => {
  assert.equal(parseAuDate("28/11/2026"), "2026-11-28");
  assert.equal(parseAuDate("5/1/2026"), "2026-01-05");
  assert.equal(parseAuDate("05.01.2026"), "2026-01-05");
  assert.equal(parseAuDate("2026-11-28"), "2026-11-28");
  assert.equal(parseAuDate(""), "");
  assert.equal(parseAuDate("  "), "");
  // 13 November is valid as dd/mm; 13 as a month is not a US-style fallback.
  assert.equal(parseAuDate("13/11/2026"), "2026-11-13");
  assert.equal(parseAuDate("11/13/2026"), null);
  assert.equal(parseAuDate("31/11/2026"), null);
  assert.equal(parseAuDate("2026-11-31"), null);
  assert.equal(parseAuDate("28-11-2026"), "2026-11-28");
  assert.equal(parseAuDate("not a date"), null);
  assert.equal(parseAuDate("28/11/26"), null);
});

test("validYmd and toIsoDate reject impossible days", () => {
  assert.equal(validYmd(2026, 2, 28), true);
  assert.equal(validYmd(2026, 2, 29), false);
  assert.equal(validYmd(2024, 2, 29), true);
  assert.equal(toIsoDate(2026, 11, 28), "2026-11-28");
  assert.equal(toIsoDate(2026, 11, 31), "");
});

test("classTimeIn shows an Adelaide class in the viewer's zone, daylight saving included", () => {
  assert.deepEqual(classTimeIn("2026-12-08", "16:00", "Australia/Melbourne"), { date: "2026-12-08", time: "16:30", zone: "AEDT" });
  assert.deepEqual(classTimeIn("2026-12-08", "16:00", "Australia/Adelaide"), { date: "2026-12-08", time: "16:00", zone: "ACDT" });
  assert.deepEqual(classTimeIn("2026-07-07", "16:00", "Australia/Melbourne"), { date: "2026-07-07", time: "16:30", zone: "AEST" });
  assert.deepEqual(classTimeIn("2026-07-07", "16:00", "Australia/Perth"), { date: "2026-07-07", time: "14:30", zone: "AWST" });
  // Across midnight: 00:30 Tuesday in Adelaide is Monday evening in Perth; 23:45 Monday is Tuesday in Melbourne.
  assert.deepEqual(classTimeIn("2026-12-08", "00:30", "Australia/Perth"), { date: "2026-12-07", time: "22:00", zone: "AWST" });
  assert.deepEqual(classTimeIn("2026-12-07", "23:45", "Australia/Melbourne"), { date: "2026-12-08", time: "00:15", zone: "AEDT" });
});
