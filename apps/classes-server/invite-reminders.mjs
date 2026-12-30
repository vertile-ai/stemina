// Reminders for a parent invitation nobody has claimed. Use the same family lifetime as server.mjs.
// Two reminders follow it, each at most once:
//   - "first": 3 days after the invitation was sent (gentle);
//   - "final": in the last 24 hours before it expires (the last-day email).
// The send time is ours, so both honour quiet hours (quiet-hours.mjs): outside 07:00-22:00 in the parent's time zone the
// reminder waits for a later run, and the final one still goes out before the invitation expires (the quiet window is 9
// hours, the final window 24). If a run finds both due (the scheduler was down), only the final one is sent.
//
// State is on the parent's profile, next to invitationHash/invitationExpires (profile.invitationReminders =
// { first?: ms, final?: ms, hashes: [sha256 of each reminder's link token] }), so a revoke, a new invitation or a claim,
// which already rewrite those fields, end the reminders with them. The invitation token itself is stored only as a hash,
// so a reminder carries a fresh token of its own: its hash is added to `hashes`, which the claim lookups accept beside
// invitationHash, and the invitation's first link keeps working too.
import { randomBytes } from "node:crypto";
import { hashKey } from "./database.mjs";
import { CLASSES_EMAILS, INVITATION_DAYS } from "./email.mjs";
import { quietZone, sendWindow } from "./quiet-hours.mjs";

const DAY = 86400000;
export const INVITE_TTL_MS = INVITATION_DAYS.family * DAY;
export const FIRST_REMINDER_AFTER_MS = 3 * DAY; // after the invitation was sent (expiry minus the lifetime)
export const FINAL_REMINDER_WINDOW_MS = DAY; // before the expiry

/** A parent profile that still has a live, unclaimed invitation this module may remind about. */
export function remindable(profile, now = Date.now()) {
  return profile?.role === "parent" && !profile.disabled && !profile.identityId && !profile.playUserId &&
    Boolean(profile.invitationHash) && Boolean(profile.invitedEmail) && Number(profile.invitationExpires) > now;
}

/** Which reminder is due for this profile at `now`: "final", "first" or null. Pure. */
export function reminderDue(profile, now = Date.now()) {
  if (!remindable(profile, now)) return null;
  const expires = Number(profile.invitationExpires);
  const sent = profile.invitationReminders || {};
  if (sent.final) return null;
  if (now >= expires - FINAL_REMINDER_WINDOW_MS) return "final";
  if (!sent.first && now >= expires - INVITE_TTL_MS + FIRST_REMINDER_AFTER_MS) return "first";
  return null;
}

/** The expiry in words, in the parent's time zone: "today at 3:42 pm ACDT", "tomorrow at …", or "Fri 11 Dec at …". */
export function expiryText(expires, timeZone, now = Date.now()) {
  const zone = quietZone(timeZone);
  const day = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
  const clock = new Intl.DateTimeFormat("en-AU", { timeZone: zone, hour: "numeric", minute: "2-digit", hour12: true, timeZoneName: "short" })
    .format(expires).replace(/\s?([ap])m/i, (_, m) => ` ${m.toLowerCase()}m`);
  const date = day(expires);
  if (date === day(now)) return `today at ${clock}`;
  if (date === day(now + DAY)) return `tomorrow at ${clock}`;
  return `${new Intl.DateTimeFormat("en-AU", { timeZone: zone, weekday: "short", day: "numeric", month: "short" }).format(expires)} at ${clock}`;
}

/** Sends every due reminder. `send(email, subject, message, options)` is server.mjs deliverMail (true when sent, false
 *  when the recipient opted out or bounced, throws when delivery failed). Returns { sent, failed, deferred }. */
export async function sendInviteReminders(sql, { send, now = new Date(), appOrigin }) {
  const t = now.getTime();
  // Select unexpired invitations at least three days old. Recheck each row under lock.
  const rows = await sql`select id from classes_accounts
    where profile->>'role' = 'parent' and profile ? 'invitationHash' and profile ? 'invitedEmail'
      and not (profile ?| array['identityId','playUserId']) and coalesce(profile->>'disabled','false') <> 'true'
      and (profile->>'invitationExpires')::bigint > ${t}
      and (profile->>'invitationExpires')::bigint <= ${t + INVITE_TTL_MS - FIRST_REMINDER_AFTER_MS}`;
  let sent = 0, failed = 0, deferred = 0;
  for (const { id } of rows) {
    try {
      await sql.begin(async (tx) => {
        const [row] = await tx`select profile from classes_accounts where id = ${id} for update`;
        const kind = row && reminderDue(row.profile, t);
        if (!kind) return;
        if (!sendWindow(row.profile.timeZone, now).allowed) { deferred++; return; }
        const { invitedEmail: email, invitationExpires: expires, invitationReminders: before = {} } = row.profile;
        const names = row.profile.students?.length
          ? (await tx`select profile->>'firstName' as first, profile->>'name' as name from classes_accounts
              where id in ${tx(row.profile.students)} and profile->>'role' = 'student' order by profile->>'name'`)
              .map((s) => s.first || String(s.name || "").split(" ")[0]).filter(Boolean)
          : [];
        const student = names.length === 1 ? names[0] : "your children";
        const token = randomBytes(32).toString("hex");
        // Recorded before the send, in the same transaction: a failed send rolls both back and the next run retries.
        await tx`update classes_accounts set profile = profile || ${tx.json({
          invitationReminders: { ...before, hashes: [...(before.hashes || []), hashKey(token)], [kind]: t } })} where id = ${id}`;
        const mail = CLASSES_EMAILS[kind === "final" ? "familyInviteLastDay" : "familyInviteReminder"]({
          email, student, expires: expiryText(Number(expires), row.profile.timeZone, t), url: `${appOrigin}/#invite=${token}` });
        const delivered = await send(email, mail.subject, mail.message, { ...mail.options,
          deliveryKey: "invite-reminder-" + hashKey(`${id}:${expires}:${kind}`) });
        if (delivered) sent++;
      });
    } catch (error) {
      failed++;
      console.error("Invitation reminder failed:", error?.message);
    }
  }
  return { sent, failed, deferred };
}
