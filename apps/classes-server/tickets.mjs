import { createHmac, timingSafeEqual } from "node:crypto";

function mac(body) {
  const key = process.env.CLASSES_STORAGE_KEY?.trim();
  if (!key || key.length < 32) throw new Error("Missing storage signing key.");
  return createHmac("sha256", key).update(body).digest();
}
export function signTicket(data) {
  const body = Buffer.from(JSON.stringify({ ...data, expires: Date.now() + 5 * 60_000 })).toString("base64url");
  return body + "." + mac(body).toString("base64url");
}
export function verifyTicket(token) {
  const invalid = () => Object.assign(new Error("Invalid or expired file ticket."), { status: 403 });
  if (typeof token !== "string" || token.length > 12000) throw invalid();
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra !== undefined) throw invalid();
  const hash = Buffer.from(signature, "base64url");
  if (hash.length !== 32 || !timingSafeEqual(hash, mac(body))) throw invalid();
  const ticket = JSON.parse(Buffer.from(body, "base64url"));
  if (!Number.isFinite(ticket.expires) || ticket.expires <= Date.now()) throw invalid();
  return ticket;
}
