// The scheduler's Authorization header: no secret set means no access (whatever the header says); a wrong, shorter or longer
// value is refused; only "Bearer <secret>" passes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cronAuthorized } from "./cron-auth.mjs";

test("CRON_SECRET unset or empty: nothing is authorised", () => {
  for (const secret of [undefined, ""]) {
    for (const authorization of [undefined, "", "Bearer ", "Bearer undefined", "Bearer null", "Bearer "]) assert.equal(cronAuthorized({ authorization }, secret), false);
  }
});

test("only the exact bearer value passes", () => {
  const ok = (authorization) => cronAuthorized({ authorization }, "s3cret-value");
  assert.equal(ok("Bearer s3cret-value"), true);
  for (const bad of [undefined, "", "s3cret-value", "bearer s3cret-value", "Bearer s3cret-valu", "Bearer s3cret-value2", "Bearer  s3cret-value", "Bearer S3CRET-VALUE"]) assert.equal(ok(bad), false, String(bad));
  assert.equal(cronAuthorized({}, "s3cret-value"), false);
});
