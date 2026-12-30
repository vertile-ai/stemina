// Every Classes account has a time zone, so no email is ever timed without one. It starts as Australia/Adelaide (the
// zone slots are written in), the first signed-in visit replaces it with the visitor's IP location when the host
// reports one, and the person can change it in Profile settings. Pure: no I/O.
import { validTimezone } from "./cadences.mjs";

export const DEFAULT_TIME_ZONE = "Australia/Adelaide";

/** The visitor's IANA zone from the host's geolocation headers (Vercel `x-vercel-ip-timezone`, Cloudflare `cf-timezone`),
 *  or null when there is none or it is not a real zone. Vercel URL-encodes the value ("Australia%2FAdelaide"). */
export function zoneFromHeaders(headers) {
  for (const name of ["x-vercel-ip-timezone", "cf-timezone"]) {
    const raw = [].concat(headers?.[name] ?? [])[0];
    if (typeof raw !== "string" || !raw || raw.length > 64) continue;
    let zone = raw;
    try { zone = decodeURIComponent(raw); } catch { continue; }
    if (validTimezone(zone)) return zone;
  }
  return null;
}

/** The profile change a signed-in request makes, or null. A profile whose zone the person chose (`timeZoneSource` "user")
 *  or that the IP already set ("ip") is left alone. Otherwise the IP zone is taken when the host gives one; with none,
 *  a missing zone becomes Australia/Adelaide and a present one stays, so a later visit can still be located. */
export function timeZonePatch(profile, headers) {
  if (profile.timeZoneSource === "user" || profile.timeZoneSource === "ip") return validTimezone(profile.timeZone) ? null : { timeZone: DEFAULT_TIME_ZONE };
  const ip = zoneFromHeaders(headers);
  if (ip) return { timeZone: ip, timeZoneSource: "ip" };
  return validTimezone(profile.timeZone) ? null : { timeZone: DEFAULT_TIME_ZONE };
}
