// Account time zones: IP-derived default, Adelaide fallback, and never overwriting the person's own choice.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_TIME_ZONE, timeZonePatch, zoneFromHeaders } from "./time-zone.mjs";

test("the zone comes from the host's geolocation header", () => {
  assert.equal(zoneFromHeaders({ "x-vercel-ip-timezone": "Australia%2FPerth" }), "Australia/Perth");
  assert.equal(zoneFromHeaders({ "x-vercel-ip-timezone": "Asia/Shanghai" }), "Asia/Shanghai");
  assert.equal(zoneFromHeaders({ "cf-timezone": "Europe/London" }), "Europe/London");
  assert.equal(zoneFromHeaders({ "x-vercel-ip-timezone": ["Australia/Sydney"] }), "Australia/Sydney");
  assert.equal(zoneFromHeaders({ "x-vercel-ip-timezone": "Bad%Zone", "cf-timezone": "Europe/Paris" }), "Europe/Paris");
});

test("no header, an empty or invalid one gives no zone", () => {
  for (const headers of [{}, undefined, { "x-vercel-ip-timezone": "" }, { "x-vercel-ip-timezone": "Not/AZone" },
    { "x-vercel-ip-timezone": "x".repeat(200) }, { "x-vercel-ip-timezone": "%E0%A4%A" }]) assert.equal(zoneFromHeaders(headers), null);
});

test("a first visit takes the IP zone and records where it came from", () => {
  assert.deepEqual(timeZonePatch({ timeZone: DEFAULT_TIME_ZONE }, { "x-vercel-ip-timezone": "Australia%2FPerth" }),
    { timeZone: "Australia/Perth", timeZoneSource: "ip" });
  assert.deepEqual(timeZonePatch({}, { "x-vercel-ip-timezone": "Australia/Perth" }), { timeZone: "Australia/Perth", timeZoneSource: "ip" });
});

test("with no IP zone a missing or invalid zone becomes Adelaide; a present one stays", () => {
  assert.deepEqual(timeZonePatch({}, {}), { timeZone: DEFAULT_TIME_ZONE });
  assert.deepEqual(timeZonePatch({ timeZone: "" }, {}), { timeZone: DEFAULT_TIME_ZONE });
  assert.deepEqual(timeZonePatch({ timeZone: "Nope" }, {}), { timeZone: DEFAULT_TIME_ZONE });
  assert.equal(timeZonePatch({ timeZone: "Australia/Perth" }, {}), null);
});

test("a zone the person chose, or the IP already set, is never replaced", () => {
  const headers = { "x-vercel-ip-timezone": "Asia/Tokyo" };
  assert.equal(timeZonePatch({ timeZone: "Australia/Melbourne", timeZoneSource: "user" }, headers), null);
  assert.equal(timeZonePatch({ timeZone: "Australia/Perth", timeZoneSource: "ip" }, headers), null);
  assert.deepEqual(timeZonePatch({ timeZoneSource: "user" }, headers), { timeZone: DEFAULT_TIME_ZONE }, "never empty, even then");
});
