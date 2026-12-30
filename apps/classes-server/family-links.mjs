import { randomInt, randomUUID } from "node:crypto";
import { hashKey } from "./database.mjs";
import { check, fail, field } from "./assessment.mjs";
import { CLASSES_EMAILS } from "./email.mjs";

const lifetime = 10 * 60_000;
const normalize = value => value.trim().toLowerCase();
const eligible = student => student.role === "student" && !student.disabled &&
  student.identityId && student.contactEmail;
const active = request => request?.expires > Date.now();
export const pendingFamilyRequests = (roster, student) => roster.filter(parent => {
  const request = parent.familyRequest;
  return parent.role === "parent" && !parent.disabled && active(request) &&
    request.method === "email" && request.student === student.id && request.email === student.contactEmail;
}).map(parent => ({ id: parent.id, name: parent.name, email: parent.contactEmail }));

export async function requestFamilyLink(sql, parent, input, deliver, origin) {
  if (parent.role !== "parent") fail(403, "Parent access required.");
  const method = input.method;
  check(["email", "details"].includes(method), "Choose a lookup method.");
  let match;
  if (method === "email") {
    const email = normalize(field(input.email, 254));
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Enter a valid email address.");
    match = sql`lower(profile->>'contactEmail') = ${email}`;
  } else {
    const first = normalize(field(input.firstName, 100)), last = normalize(field(input.lastName, 100));
    check(/^\d{4}-\d{2}-\d{2}$/.test(input.dob), "Enter a date of birth.");
    match = sql`lower(profile->>'firstName') = ${first} and lower(profile->>'lastName') = ${last} and profile->>'dob' = ${input.dob}`;
  }
  const now = Date.now();
  await sql.begin(async tx => {
    const [{ profile }] = await tx`select profile from classes_accounts where id = ${parent.id} for update`;
    if (profile.familyRequest?.sent > now - 60_000) fail(429, "Wait a minute before requesting again.");
    const rows = await tx`select profile from classes_accounts where profile->>'role' = 'student'
      and profile ? 'identityId' and coalesce(profile->>'disabled','false') <> 'true' and ${match} order by id limit 2 for update`;
    const student = rows.length === 1 && rows[0].profile;
    const request = { method, sent: now, expires: now + lifetime };
    if (student && eligible(student) && !(profile.students || []).includes(student.id) && !(student.familyMailAt > now - 60_000)) {
      const code = String(randomInt(100000, 1000000));
      const nonce = randomUUID();
      Object.assign(request, { student: student.id, email: student.contactEmail });
      if (method === "details") Object.assign(request, { nonce, digest: hashKey(nonce + code), attempts: 0 });
      try {
        const mail = CLASSES_EMAILS.familyRequest({ method, requester: profile.contactEmail || profile.name,
          studentEmail: student.contactEmail, code, url: origin });
        await deliver(student.contactEmail, mail.subject, mail.message, mail.options);
      } catch {
        // Keep mailbox and delivery status private on the parent-facing endpoint.
        console.error("Family link email delivery failed.");
        delete request.student;
      }
      await tx`update classes_accounts set profile = profile || ${tx.json({ familyMailAt: now })} where id = ${student.id}`;
    }
    await tx`update classes_accounts set profile = profile || ${tx.json({ familyRequest: request })} where id = ${parent.id}`;
  });
}

export async function confirmFamilyLink(sql, user, input, method) {
  const byCode = method === "details";
  if (user.role !== (byCode ? "parent" : "student")) fail(403, "This account cannot confirm the request.");
  const parentId = byCode ? user.id : field(input.parent, 160);
  if (byCode) check(/^\d{6}$/.test(input.code), "Enter the six-digit code.");
  const linked = await sql.begin(async tx => {
    const [row] = await tx`select profile from classes_accounts where id = ${parentId} for update`;
    const parent = row?.profile, request = parent?.familyRequest;
    if (!parent || parent.disabled || parent.role !== "parent" || !active(request) || request.method !== method || !request.student) return false;
    if (byCode && (request.attempts >= 5 || hashKey(request.nonce + input.code) !== request.digest)) {
      if (request.attempts < 5) await tx`update classes_accounts set profile = jsonb_set(profile, '{familyRequest,attempts}', ${tx.json(request.attempts + 1)}) where id = ${parentId}`;
      return false;
    }
    if (!byCode && request.student !== user.id) return false;
    const [student] = await tx`select profile from classes_accounts where id = ${request.student} for share`;
    if (!student || !eligible(student.profile) || student.profile.contactEmail !== request.email) return false;
    const students = [...new Set([...(Array.isArray(parent.students) ? parent.students : []), request.student])];
    await tx`update classes_accounts set profile = (profile - 'familyRequest') || ${tx.json({ students })} where id = ${parentId}`;
    return true;
  });
  if (!linked) fail(400, "Request or code is invalid or expired.");
}
