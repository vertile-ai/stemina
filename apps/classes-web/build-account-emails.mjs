import { mkdir, writeFile } from "node:fs/promises";
import { workspaceMail } from "../classes-server/email.mjs";
import { REPLY_TO, checkMail, footerHtml, footerText } from "../classes-server/email-core.mjs";

// Account emails (verify, reset, sign-in code) are sent by Vertile auth, not by this repo: it reads these JSON files and
// fills the placeholders. docs/email.md lists what the sender must fill in: {{action_url}}, {{code}} and {{email}}, plus
// the `replyTo` and `headers` below on every send. Like every Stemina email they carry an unsubscribe link and RFC 8058
// one-click headers (Jason's rule of 2 Dec 2026): the sender signs the two URLs for the recipient ({{unsubscribe_url}},
// {{preferences_url}}), the same tokens email-core.mjs makes, and skips the send once that address has opted out.
const link = "{{action_url}}";
const unsubscribe = "{{unsubscribe_url}}";
const preferences = "{{preferences_url}}";
const headers = { "List-Unsubscribe": `<${unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
for (const audience of ["play", "student", "teacher", "parent"]) {
  const play = audience === "play";
  const name = play ? "Stemina Play" : "Stemina Classes";
  const directory = new URL(`./public/account-emails/${audience}/`, import.meta.url);
  await mkdir(directory, { recursive: true });
  for (const action of ["verify", "reset", "otp"]) {
    const otp = action === "otp";
    const reset = action === "reset";
    const subject = otp ? `Your ${name} sign-in code` : reset ? `Reset your ${name} password` : `Verify your ${name} email`;
    const label = reset ? "Choose a new password" : "Verify email address";
    const message = otp ? "Your sign-in code is {{code}}. It expires in five minutes." : reset ? `Use the link below to choose a new password for your ${name} account.` :
      `Confirm this email address to finish signing in to ${name}.`;
    const reason = otp ? `You're receiving this because someone asked for a ${name} sign-in code for {{email}}. If it wasn't you, ignore this email.`
      : reset ? "You're receiving this because a password reset was requested for {{email}}. If it wasn't you, ignore this email — your password hasn't changed."
        : `You're receiving this because {{email}} was used to create or sign in to a ${name} account.`;
    const parts = { product: play ? "play" : "classes", category: "security", reason, unsubscribe, preferences };
    const footer = { html: footerHtml(parts), text: footerText(parts), headers, replyTo: REPLY_TO };
    const text = (otp ? message : `${message}\n\n${label}: ${link}`) + `\n\n${footer.text}\n`;
    const html = play ? `<div style="max-width:560px;margin:24px auto;background:white;border:3px solid #46267a;color:#24242a;font:16px/1.55 Arial,sans-serif">
      <div style="padding:18px 24px;background:#f1e9ff;color:#6020bc;border-bottom:3px solid #6020bc;font:bold 16px Courier New,monospace">
      <img src="https://play.stemina.com.au/assets/wordmark-light.png" width="200" alt="Stemina Play" style="display:block;max-width:100%;height:auto;margin-bottom:10px">Play</div>
      <div style="padding:24px"><h1 style="margin:0;font: bold 24px Courier New,monospace">${subject}</h1>
      <p>${message}</p>${otp ? "" : `<a href="${link}" style="display:inline-block;padding:10px 18px;background:#6020bc;color:white;text-decoration:none;font-weight:bold">${label}</a>`}</div></div>${footer.html}` :
      workspaceMail(subject, message, { role: audience, url: otp ? undefined : link, action: label, footer }).html;
    const template = { name, subject, text, html, replyTo: REPLY_TO, headers };
    checkMail(template);
    await writeFile(new URL(action + ".json", directory), JSON.stringify(template));
  }
}
