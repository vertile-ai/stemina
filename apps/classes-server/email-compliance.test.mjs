// Every email Classes sends (and the account emails Vertile sends from templates built here), rendered offline and
// checked against the email rules (docs/email.md): From no-reply@, Reply-To hello@, the shared English-only footer,
// no postal address, links only to Stemina, and the unsubscribe links and headers of its category. Nothing is sent:
// this replaces the production E2E's real-email checks for template content (Resend allows 100 emails a day).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { CLASSES_EMAILS, classesMail, templateMail } from "./email.mjs";
import { DEFAULT_TEMPLATE, renderTemplate, sampleVariables } from "./email-template.mjs";
import { checkMail, emailHash, handleEmailPage, handleEmailStatus, isOptional, REPLY_TO, signEmailToken, unsubscribeLinks, verifyEmailToken } from "./email-core.mjs";

const SECRET = "test-only-email-prefs-secret";
const origin = "https://classes.stemina.com.au";
const to = "learner@example.com";
const key = "a".repeat(64);

// One built email per kind, as the server builds it (server.mjs, family-links.mjs, class-reminders.mjs).
function build() {
  const mail = (name, args) => { const m = CLASSES_EMAILS[name](args); return { category: m.options.category, ...classesMail(to, m.subject, m.message, m.options) }; };
  const reminder = renderTemplate(DEFAULT_TEMPLATE, { ...sampleVariables(), class_link: origin + "/#/calendar" });
  const classReminder = (role) => ({ category: "reminders", ...templateMail(to, reminder, { role, category: "reminders", reason: `You're receiving this reminder because ${to} is enrolled in Stemina Classes.` }) });
  return {
    "student invitation": mail("familyInvitation", { email: to, role: "student", student: "Kim", url: `${origin}/#invite=${key}` }),
    "parent invitation": mail("familyInvitation", { email: to, role: "parent", student: "Kim", url: `${origin}/#invite=${key}` }),
    "parent invitation reminder": mail("familyInviteReminder", { email: to, student: "Kim", expires: "Tue, 15 Dec at 3:30 pm ACDT", url: `${origin}/#invite=${key}` }),
    "parent invitation last-day reminder": mail("familyInviteLastDay", { email: to, student: "Kim", expires: "tomorrow at 3:30 pm ACDT", url: `${origin}/#invite=${key}` }),
    "teacher invitation": mail("teacherInvitation", { email: to, url: `${origin}/#invite=${key}` }),
    "assessment due reminder": mail("dueReminder", { email: to, text: "Algebra 1 was due on 2026-12-06. Please hand in your homework.", url: `${origin}/#/lesson/rec-1` }),
    "parent access request (link)": mail("familyRequest", { method: "email", requester: "parent@example.com", studentEmail: to, url: origin }),
    "parent access request (code)": mail("familyRequest", { method: "details", requester: "parent@example.com", studentEmail: to, code: "123456", url: origin }),
    "class reminder to a student": classReminder("student"),
    "class reminder to a parent": classReminder("parent"),
    "tutor's test reminder": (() => { const m = classReminder("teacher"); return { ...m, subject: "[Test] " + m.subject }; })(),
  };
}
function withSecret(secret, fn) {
  const before = process.env.EMAIL_PREFS_SECRET;
  const beforeReminders = process.env.EMAIL_REMINDERS_SECRET;
  delete process.env.EMAIL_REMINDERS_SECRET;
  if (secret) process.env.EMAIL_PREFS_SECRET = secret; else delete process.env.EMAIL_PREFS_SECRET;
  try { return fn(); } finally {
    if (before === undefined) delete process.env.EMAIL_PREFS_SECRET; else process.env.EMAIL_PREFS_SECRET = before;
    if (beforeReminders !== undefined) process.env.EMAIL_REMINDERS_SECRET = beforeReminders;
  }
}

const CJK = /[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/;
const POSTAL = /Hay R(?:oa)?d|Linden Park|\bP\.?\s?O\.? Box\b|\b(?:SA|NSW|VIC|QLD|WA|TAS|ACT|NT)\s+\d{4}\b|\bGPO\b|\bStreet\b|\bSt\.? ,|\bRoad\b/i;
const hrefs = (html) => [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({ href: m[1].replaceAll("&amp;", "&"), text: m[2].replace(/<[^>]+>/g, "").trim() }));
const ALLOWED_LINK = /^(https:\/\/(classes\.|play\.)?stemina\.com\.au(\/|$)|mailto:hello@stemina\.com\.au(\?|$)|\{\{(action|unsubscribe|preferences)_url\}\}$)/;

function assertCommon(name, m, { product = "Stemina Classes" } = {}) {
  assert.equal(m.from ?? `${product} <no-reply@stemina.com.au>`, `${product} <no-reply@stemina.com.au>`, `${name}: From`);
  assert.equal(m.reply_to ?? m.replyTo, REPLY_TO, `${name}: Reply-To hello@stemina.com.au`);
  for (const [part, body] of [["html", m.html], ["text", m.text]]) {
    assert.match(body, /Questions\? Reply to this email or write to hello@stemina\.com\.au\./, `${name} ${part}: footer contact line`);
    assert.match(body, /Stemina is a business name of Vertile AI Pty Ltd \(ABN 11 688 480 499\)\./, `${name} ${part}: legal line`);
    assert.match(body, /Privacy Policy/, `${name} ${part}: Privacy Policy`);
    assert.match(body, /Terms of Use/, `${name} ${part}: Terms of Use`);
    assert.doesNotMatch(body, POSTAL, `${name} ${part}: no postal address`);
  }
  for (const [part, body] of [["subject", m.subject], ["html", m.html], ["text", m.text]])
    assert.doesNotMatch(body, CJK, `${name} ${part}: English only`);
  for (const { href } of hrefs(m.html)) assert.match(href, ALLOWED_LINK, `${name}: link ${href.slice(0, 60)} goes to Stemina`);
  assert.doesNotThrow(() => checkMail(m), `${name}: sending rules`);
}

test("every Classes email: From, Reply-To, English-only footer, no postal address, links only to Stemina", () => {
  for (const secret of [SECRET, null]) withSecret(secret, () => {
    for (const [name, m] of Object.entries(build())) assertCommon(`${name}${secret ? "" : " (no secret)"}`, m);
  });
});

test("reminders (optional) carry a signed one-click unsubscribe that matches the footer link", () => withSecret(SECRET, () => {
  for (const [name, m] of Object.entries(build()).filter(([, m]) => isOptional(m.category))) {
    const header = m.headers?.["List-Unsubscribe"] || "";
    const url = header.match(/^<(https:\/\/stemina\.com\.au\/email\/unsubscribe\?t=([^>]+))>$/);
    assert.ok(url, `${name}: List-Unsubscribe is one https link (${header})`);
    assert.equal(m.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click", `${name}: RFC 8058 one-click`);
    const links = hrefs(m.html);
    assert.equal(links.find((l) => l.text === "Unsubscribe from reminders")?.href, url[1], `${name}: footer unsubscribe = header`);
    assert.equal(links.find((l) => l.text === "Manage email preferences")?.href, `https://stemina.com.au/email/preferences?t=${url[2]}`, `${name}: preferences link`);
    assert.ok(m.text.includes(url[1]), `${name}: plain text has the unsubscribe link`);
    const claim = verifyEmailToken(url[2], SECRET);
    assert.deepEqual([claim?.hash, claim?.category], [emailHash(to), "reminders"], `${name}: token names the recipient and category`);
    assert.equal(verifyEmailToken(url[2], "another-secret"), null, `${name}: token only verifies with the shared secret`);
  }
}));

test("without a signing key reminders fall back to a mailto unsubscribe and no one-click header", () => withSecret(null, () => {
  for (const [name, m] of Object.entries(build()).filter(([, m]) => isOptional(m.category))) {
    assert.match(m.headers["List-Unsubscribe"], /^<mailto:hello@stemina\.com\.au\?subject=Unsubscribe%20/, name);
    assert.equal(m.headers["List-Unsubscribe-Post"], undefined, name);
    assert.ok(hrefs(m.html).some((l) => l.text === "Unsubscribe from reminders" && l.href.startsWith("mailto:hello@stemina.com.au")), name);
  }
}));

test("required emails (invitations, parent access) follow docs/email.md: no unsubscribe link or header", () => withSecret(SECRET, () => {
  for (const [name, m] of Object.entries(build()).filter(([, m]) => !isOptional(m.category))) {
    assert.deepEqual(m.headers, {}, `${name}: no List-Unsubscribe headers`);
    assert.ok(!hrefs(m.html).some((l) => /unsubscribe/i.test(l.text + l.href)), `${name}: no unsubscribe link`);
  }
}));

test("every email allows unsubscribe, verification and sign-in codes included (Jason's rule of 2 Dec 2026)", {
  todo: "Invitations and parent access are still required (329bb02, 6 Dec 2026) and carry no unsubscribe. Waiting for Jason's decision.",
}, () => withSecret(SECRET, () => {
  for (const [name, m] of Object.entries(build())) assert.ok(m.headers?.["List-Unsubscribe"], `${name}: has List-Unsubscribe`);
}));

test("action links: invitations open Classes with the key, reminders open the lesson or calendar", () => {
  const all = build();
  const button = (m, label) => hrefs(m.html).find((l) => l.text === label)?.href;
  for (const n of ["student invitation", "parent invitation"]) assert.equal(button(all[n], "Open invitation"), `${origin}/#invite=${key}`, n);
  for (const n of ["parent invitation reminder", "parent invitation last-day reminder"]) assert.equal(button(all[n], "Open invitation"), `${origin}/#invite=${key}`, n);
  assert.equal(button(all["teacher invitation"], "Accept teacher invitation"), `${origin}/#invite=${key}`);
  assert.equal(button(all["assessment due reminder"], "Open assessment"), `${origin}/#/lesson/rec-1`);
  assert.equal(button(all["parent access request (link)"], "Review request"), origin);
  assert.equal(button(all["parent access request (code)"], "Review request"), undefined, "the code request has no link");
  assert.match(all["parent access request (code)"].text, /123456/);
  for (const n of ["class reminder to a student", "class reminder to a parent"]) assert.equal(button(all[n], "Open calendar"), `${origin}/#/calendar`, n);
  assert.match(all["tutor's test reminder"].subject, /^\[Test\] Reminder: /);
});

// The unsubscribe and preference pages (served by the Play API at stemina.com.au/email/*) with a recording fake sql.
function fakeSql() {
  const calls = [];
  const sql = (strings, ...values) => { calls.push({ query: strings.join("?"), values }); return Promise.resolve([]); };
  return { sql, writes: () => calls.filter((c) => /insert|update|delete/i.test(c.query)) };
}
const tokenFor = (category) => withSecret(SECRET, () => {
  const m = build()["assessment due reminder"];
  return category === "reminders" ? m.headers["List-Unsubscribe"].match(/t=([^>]+)/)[1] : null;
});

test("unsubscribe page: GET only asks, a POST unsubscribes, one-click POST answers a blank 200, bad tokens are refused", async () => {
  const sender = { EMAIL_REMINDERS_SECRET: "test-only-reminder-key" };
  const env = { ...sender, EMAIL_PREFS_SECRET: SECRET };
  const { unsubscribe } = unsubscribeLinks(to, "reminders", sender);
  const token = new URL(unsubscribe).searchParams.get("t");
  let db = fakeSql();
  assert.equal((await handleEmailStatus(db.sql, { token, env })).status, 200);
  const get = await handleEmailPage(db.sql, { page: "unsubscribe", method: "GET", token, env });
  assert.equal(get.status, 200);
  assert.match(get.body, /<form method="post"/);
  assert.equal(db.writes().length, 0, "GET never unsubscribes (link scanners)");

  db = fakeSql();
  const oneClick = await handleEmailPage(db.sql, { page: "unsubscribe", method: "POST", token, form: { "List-Unsubscribe": "One-Click" }, env });
  assert.deepEqual([oneClick.status, oneClick.body], [200, ""], "RFC 8058: blank 200, no redirect");
  assert.equal(db.writes().length, 1);
  assert.ok(db.writes()[0].values.some((v) => typeof v === "string" && v.includes('"reminders":false')), "turns reminders off");
  assert.ok(db.writes()[0].values.includes(emailHash(to)), "for the recipient's hash only");

  db = fakeSql();
  const confirm = await handleEmailPage(db.sql, { page: "unsubscribe", method: "POST", token, env });
  assert.equal(confirm.status, 200);
  assert.match(confirm.body, /You're unsubscribed/);
  assert.equal(db.writes().length, 1);

  const wrongCategory = signEmailToken(to, "security", sender.EMAIL_REMINDERS_SECRET);
  for (const bad of ["", "v1.x.y", token.slice(0, -2) + "xx", token + ".extra", wrongCategory]) {
    db = fakeSql();
    const refused = await handleEmailPage(db.sql, { page: "unsubscribe", method: "POST", token: bad, form: { "List-Unsubscribe": "One-Click" }, env });
    assert.equal(refused.status, 400, `bad token ${bad.slice(0, 12)}`);
    assert.equal(db.writes().length, 0);
  }
  const noSecret = await handleEmailPage(fakeSql().sql, { page: "unsubscribe", method: "GET", token, env: {} });
  assert.equal(noSecret.status, 400, "a server without the signing key rejects the link");
});

test("preferences page: GET shows the reminders switch, POST saves it", async () => {
  // A reminder sent under the original key still works once Classes uses its own key.
  const env = { EMAIL_PREFS_SECRET: SECRET, EMAIL_REMINDERS_SECRET: "test-only-reminder-key" };
  const token = tokenFor("reminders");
  let db = fakeSql();
  const page = await handleEmailPage(db.sql, { page: "preferences", method: "GET", token, env });
  assert.equal(page.status, 200);
  assert.match(page.body, /name="reminders"/);
  assert.doesNotMatch(page.body, CJK);
  assert.equal(db.writes().length, 0);
  db = fakeSql();
  const saved = await handleEmailPage(db.sql, { page: "preferences", method: "POST", token, form: {}, env });
  assert.match(saved.body, /Saved\./);
  assert.equal(db.writes().length, 1);
});

test("account emails built for Vertile (verify, reset, sign-in code): footer, Reply-To, English only, no postal address", () => {
  const root = resolve(import.meta.dirname, "../classes-web");
  execFileSync(process.execPath, [join(root, "build-account-emails.mjs")], { cwd: root, stdio: "ignore" });
  for (const audience of ["play", "student", "teacher", "parent"]) for (const action of ["verify", "reset", "otp"]) {
    const m = JSON.parse(readFileSync(join(root, "public/account-emails", audience, action + ".json"), "utf8"));
    const product = audience === "play" ? "Stemina Play" : "Stemina Classes";
    assertCommon(`${audience}/${action}`, m, { product });
    assert.match(m.text, /Stemina will never ask for your password or sign-in code/, `${audience}/${action}: security line`);
    // Sign-in codes, verification and password resets allow unsubscribe like every other email (Jason's rule of 2 Dec 2026):
    // Vertile fills the two URLs per recipient (signed with EMAIL_PREFS_SECRET) and sends these headers.
    assert.deepEqual(m.headers, { "List-Unsubscribe": "<{{unsubscribe_url}}>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }, `${audience}/${action}: one-click headers`);
    assert.equal(hrefs(m.html).find((l) => l.text === "Unsubscribe")?.href, "{{unsubscribe_url}}", `${audience}/${action}: visible unsubscribe link`);
    assert.equal(hrefs(m.html).find((l) => l.text === "Manage email preferences")?.href, "{{preferences_url}}", `${audience}/${action}: preferences link`);
    assert.match(m.text, /Unsubscribe: \{\{unsubscribe_url\}\}/, `${audience}/${action}: plain text has the unsubscribe link`);
    assert.equal(m.replyTo, REPLY_TO);
    if (action === "otp") assert.match(m.text + m.html, /\{\{code\}\}/, `${audience}/otp has the code placeholder`);
    else assert.ok(hrefs(m.html).some((l) => l.href === "{{action_url}}"), `${audience}/${action} has the action link`);
  }
});
