import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes } from "node:crypto";

function key(purpose) {
  const secret = process.env.PDF_WATERMARK_KEY;
  if (!/^[0-9a-f]{64}$/i.test(secret || "")) throw new Error("Configure PDF_WATERMARK_KEY (32 random bytes in hex).");
  return hkdfSync("sha256", Buffer.from(secret, "hex"), "", "stemina/pdf/v1/" + purpose, 32);
}
function invalid() {
  return Object.assign(new Error("Invalid worksheet watermark."), { status: 400 });
}
export function openCopy(token, workspace) {
  const secret = key("copy");
  if (typeof token !== "string" || token.length > 2000 || !/^[\w-]+$/.test(token)) throw invalid();
  const raw = Buffer.from(token, "base64url");
  if (raw.length < 29 || raw.toString("base64url") !== token) throw invalid();
  try {
    const cipher = createDecipheriv("aes-256-gcm", secret, raw.subarray(0, 12));
    cipher.setAuthTag(raw.subarray(-16));
    const data = JSON.parse(Buffer.concat([cipher.update(raw.subarray(12,-16)), cipher.final()]).toString());
    if (workspace && data.workspace !== workspace) throw invalid();
    return { ...data, reference: raw.subarray(0, 6).toString("hex").toUpperCase() };
  } catch { throw invalid(); }
}
export function sealDigest(token, digest) {
  if (typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest)) throw invalid();
  return createHmac("sha256", key("file")).update(token + "." + digest).digest("hex");
}
export async function watermarkRequest(sql, workspace, account, body) {
  if (body?.token !== undefined) {
    if (openCopy(body.token, workspace).account !== account) throw invalid();
    const seal = sealDigest(body.token, body.digest);
    const tokenHash = createHash("sha256").update(body.token).digest("hex");
    const saved = await sql`insert into worksheet_copies (token_hash,digest) values (${tokenHash},${body.digest})
      on conflict (token_hash) do nothing returning token_hash`;
    if (!saved.length) throw invalid();
    return { seal };
  }
  if (typeof body?.title !== "string" || !body.title.trim() || body.title.length > 500) throw invalid();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key("copy"), iv);
  const data = { workspace, account, title: Array.from(body.title).slice(0, 96).join(""), issued: new Date().toISOString() };
  const token = Buffer.concat([iv, cipher.update(JSON.stringify(data)), cipher.final(), cipher.getAuthTag()]).toString("base64url");
  return { token, reference: iv.subarray(0, 6).toString("hex").toUpperCase() };
}
export async function paperReceipt(sql, token, workspace) {
  const { title, reference, issued } = openCopy(token, workspace);
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const [saved] = await sql`select 1 from worksheet_copies where token_hash = ${tokenHash}`;
  if (!saved) throw invalid();
  return ["STEMINA  /  COPY RECORD", "", title, "Copy " + reference, "Issued " + issued, "", "Match this reference to the printed page. This confirms the copy code only."].join("\n");
}
export function verifyPdf(bytes) {
  const end = Buffer.from("%%EOF");
  const start = bytes.lastIndexOf(Buffer.from("\n%STEMINA-1 "));
  if (start === -1) throw invalid();
  const match = /^\n%STEMINA-1 ([\w-]+) ([a-f0-9]{64})\n%%EOF$/.exec(bytes.subarray(start).toString("latin1"));
  if (!match) throw invalid();
  const [, token, signature] = match;
  const digest = createHash("sha256").update(bytes.subarray(0, start + 1)).update(end).digest("hex");
  if (sealDigest(token, digest) !== signature) throw invalid();
  return openCopy(token);
}
