import { createHash, timingSafeEqual } from "node:crypto";

/** The scheduler's call: `Authorization: Bearer $CRON_SECRET`. Compared as digests with timingSafeEqual (equal length, no
 *  early exit); with no secret set nobody is let in, whatever the header says. */
export function cronAuthorized(headers, secret = process.env.CRON_SECRET) {
  if (!secret) return false;
  const digest = (value) => createHash("sha256").update(String(value ?? "")).digest();
  return timingSafeEqual(digest(headers.authorization), digest("Bearer " + secret));
}
