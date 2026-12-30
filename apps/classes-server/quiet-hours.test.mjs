// Quiet hours: 07:00-22:00 in the recipient's own time zone, later sends wait for the next 07:00 there.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isSendAllowed, nextAllowedSendTime, quietZone, sendWindow } from "./quiet-hours.mjs";

const at = (iso) => new Date(iso);
const next = (zone, iso) => nextAllowedSendTime(zone, at(iso)).toISOString();

test("the window is 07:00 up to, not including, 22:00 local", () => {
  // Adelaide in December is UTC+10:30.
  const adelaide = (utc) => isSendAllowed("Australia/Adelaide", at(utc));
  assert.equal(adelaide("2026-12-05T20:29:00Z"), false); // 06:59
  assert.equal(adelaide("2026-12-05T20:30:00Z"), true); // 07:00
  assert.equal(adelaide("2026-12-06T11:29:00Z"), true); // 21:59
  assert.equal(adelaide("2026-12-06T11:30:00Z"), false); // 22:00
  assert.equal(adelaide("2026-12-06T13:30:00Z"), false); // 00:00 (the old midnight timer)
});

test("inside the window the send time is now itself", () => {
  const now = at("2026-12-06T02:00:00Z"); // 12:30 Adelaide
  assert.equal(nextAllowedSendTime("Australia/Adelaide", now), now);
  assert.deepEqual(sendWindow("Australia/Adelaide", now), { allowed: true, at: now });
});

test("outside the window it waits for the next 07:00 local", () => {
  // Before 07:00: the same morning. From 22:00: the next morning.
  assert.equal(next("Australia/Adelaide", "2026-12-06T13:30:00Z"), "2026-12-06T20:30:00.000Z"); // 00:00 Mon -> 07:00 Mon
  assert.equal(next("Australia/Adelaide", "2026-12-06T11:30:00Z"), "2026-12-06T20:30:00.000Z"); // 22:00 Sun -> 07:00 Mon
  assert.equal(next("Australia/Adelaide", "2026-12-05T18:00:00Z"), "2026-12-05T20:30:00.000Z"); // 04:30 Sat -> 07:00 Sat
  const w = sendWindow("Australia/Adelaide", at("2026-12-06T13:30:00Z"));
  assert.equal(w.allowed, false);
  assert.equal(w.at.toISOString(), "2026-12-06T20:30:00.000Z");
});

test("it is the recipient's clock, not the server's", () => {
  const now = at("2026-12-06T14:30:00Z"); // 01:00 Adelaide, 22:30 Perth and Shanghai, 14:30 London, 09:30 New York
  assert.equal(isSendAllowed("Australia/Adelaide", now), false);
  assert.equal(isSendAllowed("Australia/Perth", now), false);
  assert.equal(isSendAllowed("Asia/Shanghai", now), false);
  assert.equal(isSendAllowed("Europe/London", now), true);
  assert.equal(isSendAllowed("America/New_York", now), true);
  assert.equal(isSendAllowed("Asia/Shanghai", at("2026-12-06T13:30:00Z")), true); // 21:30 Shanghai
});

test("daylight saving: 07:00 is the local 07:00 on the day it is sent", () => {
  // Adelaide DST ends Sun 5 Apr 2026 (03:00 ACDT -> 02:00 ACST). Saturday 22:30 ACDT -> Sunday 07:00 ACST (UTC+9:30).
  assert.equal(next("Australia/Adelaide", "2026-04-04T12:00:00Z"), "2026-04-04T21:30:00.000Z"); // Sat 22:30 ACDT -> Sun 07:00 ACST
  // DST starts Sun 4 Oct 2026 (02:00 ACST -> 03:00 ACDT). Sat 23:00 ACST -> Sun 07:00 ACDT = Sat 20:30Z.
  assert.equal(next("Australia/Adelaide", "2026-10-03T13:30:00Z"), "2026-10-03T20:30:00.000Z");
  // New York, fall back on 1 Nov 2026: Sat 23:00 EDT -> Sun 07:00 EST = 12:00Z.
  assert.equal(next("America/New_York", "2026-11-01T03:00:00Z"), "2026-11-01T12:00:00.000Z");
  // Spring forward on 8 Mar 2026: Sat 23:00 EST -> Sun 07:00 EDT = 11:00Z.
  assert.equal(next("America/New_York", "2026-03-08T04:00:00Z"), "2026-03-08T11:00:00.000Z");
});

test("a half-hour zone and a zone ahead of Adelaide", () => {
  assert.equal(next("Asia/Kolkata", "2026-12-06T17:00:00Z"), "2026-12-07T01:30:00.000Z"); // 22:30 IST -> 07:00 IST
  assert.equal(next("Pacific/Auckland", "2026-12-06T09:00:00Z"), "2026-12-06T18:00:00.000Z"); // 22:00 NZDT -> 07:00 NZDT
});

test("a missing or invalid zone falls back to Adelaide", () => {
  for (const zone of [undefined, null, "", "Not/AZone", 42]) {
    assert.equal(quietZone(zone), "Australia/Adelaide");
    assert.equal(next(zone, "2026-12-06T13:30:00Z"), "2026-12-06T20:30:00.000Z");
  }
  assert.equal(quietZone("Australia/Perth"), "Australia/Perth");
});

test("the result is always sendable and never earlier than now", () => {
  for (const zone of ["Australia/Adelaide", "Australia/Perth", "America/New_York", "Asia/Kolkata", "Pacific/Auckland", "Europe/London"]) {
    for (let h = 0; h < 24 * 14; h++) {
      const now = new Date(Date.parse("2026-03-01T00:00:00Z") + h * 3600000 * 3.7);
      const result = nextAllowedSendTime(zone, now);
      assert.ok(result >= now, `${zone} ${now.toISOString()}`);
      assert.ok(isSendAllowed(zone, result), `${zone} ${now.toISOString()} -> ${result.toISOString()}`);
      assert.ok(result - now < 10 * 3600000 + 1, "waits at most until the next morning");
    }
  }
});
