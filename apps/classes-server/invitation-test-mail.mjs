// Test-only preload: records Resend requests instead of sending them.
import { appendFileSync } from "node:fs";
import { join } from "node:path";

const send = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (url !== "https://api.resend.com/emails") return send(url, options);
  appendFileSync(join(process.env.CLASSES_DATA, "mail.jsonl"), options.body + "\n");
  return Response.json({ id: "test-mail" });
};
