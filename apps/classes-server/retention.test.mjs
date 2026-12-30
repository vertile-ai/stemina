// Client events are kept 30 days. One daily Vercel cron on the Classes project purges the table both apps write to;
// the same number lives in the tracker's server code, the SQL function default and the docs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LIMITS } from "./events-core.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("retention is 30 days in code and in the SQL function default", () => {
  assert.equal(LIMITS.retentionDays, 30);
  assert.match(read("../server/drizzle/0000_initial.sql"), /purge_client_events"\(keep_days integer DEFAULT 30\)/);
});

test("a daily cron calls the purge endpoint, which needs CRON_SECRET", () => {
  const { crons } = JSON.parse(read("../classes-web/vercel.json"));
  const purge = crons.filter((c) => c.path === "/api/events/purge");
  assert.equal(purge.length, 1);
  assert.match(purge[0].schedule, /^\d+ \d+ \* \* \*$/, "once a day (Hobby plan allows nothing more frequent)");
  assert.match(read("./server.mjs"), /\/api\/events\/purge[\s\S]{0,400}cronAuthorized\(req\.headers\)/);
  assert.match(read("./cron-auth.mjs"), /CRON_SECRET/);
});
