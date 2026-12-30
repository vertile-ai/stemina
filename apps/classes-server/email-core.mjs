// Email footer, unsubscribe tokens and send preferences shared by Stemina Classes (classes-server) and Stemina Play
// (apps/server). Every email carries the same footer copy (docs/email.md) and Reply-To hello@stemina.com.au; emails in an
// optional category also carry a visible unsubscribe link and RFC 8058 one-click List-Unsubscribe headers. Preferences and suppressions live in the shared
// Postgres (apps/server/src/schema/email.ts), keyed by a hash of the address so the tables hold no plain addresses.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const REPLY_TO = "hello@stemina.com.au";
export const LEGAL_ENTITY = "Vertile AI Pty Ltd";
export const ABN = "11 688 480 499";
export const PRIVACY_URL = "https://stemina.com.au/privacy/";
export const TERMS_URL = "https://stemina.com.au/terms/";
/** Email categories and their labels. Invitations and family requests are always sent; the optional ones (account and
 *  sign-in emails, reminders) can be turned off by the recipient. */
export const CATEGORIES = {
  security: "Account and sign-in emails",
  invitations: "Invitations",
  family_requests: "Parent access requests",
  reminders: "Reminders",
};
/** One line under each optional category's label on the preferences page (required categories are not listed there). */
const DESCRIPTIONS = {
  security: "Sign-in codes, email verification and password resets. If you turn these off you cannot get a sign-in code by email.",
  reminders: "Class reminders from your tutor, a reminder when a Classes assessment is overdue, and reminders when a parent invitation has not been opened.",
};
export const REQUIRED_CATEGORIES = new Set(["invitations", "family_requests"]);
const PRODUCTS = { classes: "Stemina Classes", play: "Stemina Play" };
const SKINS = {
  classes: { font: "Arial,Helvetica,sans-serif", text: "#5f6170", link: "#20212a", rule: "#dedee4", background: "#ffffff" },
  play: { font: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif", text: "#63646e", link: "#17181c",
    rule: "#e7e7e3", background: "#f6f6f4", accent: "#ff7a45" },
};

const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const b64 = value => Buffer.from(value).toString("base64url");

export const isCategory = value => Object.hasOwn(CATEGORIES, value);
export const isOptional = value => isCategory(value) && !REQUIRED_CATEGORIES.has(value);
export const emailHash = email => createHash("sha256").update(String(email).trim().toLowerCase()).digest("hex");
export function maskEmail(email) {
  const [name = "", domain = ""] = String(email).trim().toLowerCase().split("@");
  return `${name.slice(0, 1)}${"*".repeat(Math.max(1, Math.min(name.length - 1, 6)))}@${domain}`;
}
/** Where the unsubscribe and preference pages live. stemina.com.au rewrites /email/* to the Play API (apps/landing). */
export const linksBase = (env = process.env) => (env.EMAIL_LINKS_BASE || "https://stemina.com.au/email").replace(/\/$/, "");

// v1.<payload>.<signature>: HMAC-SHA256 over "v1.<payload>". The payload names the address hash,
// the category and a masked address for the confirm page. No expiry: the Spam Act needs the link to work for 30 days.
export function signEmailToken(email, category, secret = process.env.EMAIL_PREFS_SECRET, now = Date.now()) {
  if (!secret) return null;
  if (!isCategory(category)) throw new Error(`Unknown email category: ${category}`);
  const payload = b64(JSON.stringify({ h: emailHash(email), c: category, m: maskEmail(email), i: Math.floor(now / 1000) }));
  return `v1.${payload}.${createHmac("sha256", secret).update(`v1.${payload}`).digest("base64url")}`;
}
export function verifyEmailToken(token, secret = process.env.EMAIL_PREFS_SECRET) {
  if (!secret || typeof token !== "string" || token.length > 1000) return null;
  const [version, payload, signature, extra] = token.split(".");
  if (version !== "v1" || !payload || !signature || extra !== undefined) return null;
  const expected = createHmac("sha256", secret).update(`v1.${payload}`).digest();
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const { h, c, m, i } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!/^[0-9a-f]{64}$/.test(h) || !isCategory(c)) return null;
    return { hash: h, category: c, masked: String(m || ""), issuedAt: Number(i) || 0 };
  } catch { return null; }
}

// Classes and the Play API share a key for reminders. Keep the original key valid for
// already-sent links, and never accept the reminder key for account or other categories.
function verifyPreferenceLink(token, env) {
  const original = verifyEmailToken(token, env.EMAIL_PREFS_SECRET);
  if (original || !env.EMAIL_REMINDERS_SECRET) return original;
  const reminder = verifyEmailToken(token, env.EMAIL_REMINDERS_SECRET);
  return reminder?.category === "reminders" ? reminder : null;
}

let warned = false;
/** The unsubscribe and preference links (and headers) for one recipient and category. A required category has none.
 *  Without a signing key the links fall back to emailing hello@ and there is
 *  no one-click header. */
export function unsubscribeLinks(email, category, env = process.env) {
  if (!isOptional(category)) return { unsubscribe: null, preferences: null, headers: {} };
  const secret = category === "reminders" ? env.EMAIL_REMINDERS_SECRET || env.EMAIL_PREFS_SECRET : env.EMAIL_PREFS_SECRET;
  const token = signEmailToken(email, category, secret);
  if (!token) {
    if (!warned) { warned = true; console.error("No email signing key configured for this category. Using mailto unsubscribe links."); }
    const mailto = `mailto:${REPLY_TO}?subject=${encodeURIComponent("Unsubscribe " + email)}`;
    return { unsubscribe: mailto, preferences: mailto, headers: { "List-Unsubscribe": `<${mailto}>` } };
  }
  const base = linksBase(env);
  const unsubscribe = `${base}/unsubscribe?t=${token}`;
  return { unsubscribe, preferences: `${base}/preferences?t=${token}`,
    headers: { "List-Unsubscribe": `<${unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } };
}

const unsubscribeLabel = category => category === "reminders" ? "Unsubscribe from reminders" : "Unsubscribe";
/** Sign-in codes cannot reach someone who turned them off: say so on the confirm page. */
const UNSUBSCRIBE_NOTES = { security: "You will not get sign-in codes or password-reset emails from Stemina until you turn them back on in your email preferences." };

/** The footer as lines, so the HTML and plain text say the same thing. */
export function footerLines({ product, category, reason, unsubscribe, preferences, year = new Date().getFullYear() }) {
  if (!PRODUCTS[product]) throw new Error(`Unknown product: ${product}`);
  return [
    { kind: "text", text: reason },
    ...(category === "security" ? [{ kind: "text", text: "Stemina will never ask for your password or sign-in code by email, text or phone." }] : []),
    ...(isOptional(category) ? [{ kind: "links", links: [[unsubscribeLabel(category), unsubscribe, true], ["Manage email preferences", preferences]] }] : []),
    { kind: "links", links: [["Help", `mailto:${REPLY_TO}`], ["Privacy Policy", PRIVACY_URL], ["Terms of Use", TERMS_URL]] },
    { kind: "text", text: `Questions? Reply to this email or write to ${REPLY_TO}.` },
    { kind: "legal", text: `Stemina is a business name of ${LEGAL_ENTITY} (ABN ${ABN}).` },
    { kind: "legal", text: `© ${year} ${PRODUCTS[product]}` },
  ];
}
export function footerHtml(options) {
  const s = SKINS[options.product];
  const link = ([label, href, strong]) =>
    `<a href="${escape(href)}" style="color:${s.link};text-decoration:underline;${strong ? "font-weight:bold;" : ""}">${escape(label)}</a>`;
  const rows = footerLines(options).map(line => line.kind === "links"
    ? `<p style="margin:0 0 10px">${line.links.map(link).join(`<span style="color:${s.rule}">&nbsp;&nbsp;|&nbsp;&nbsp;</span>`)}</p>`
    : `<p style="margin:0 0 ${line.kind === "legal" ? 2 : 10}px${line.kind === "legal" ? ";font-size:12px" : ""}">${escape(line.text)}</p>`).join("");
  const accent = s.accent ? `<div style="width:40px;height:3px;background:${s.accent};margin:0 0 14px"></div>` : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:${s.background}"><tr>` +
    `<td style="padding:20px 24px 32px;font:13px/1.6 ${s.font};color:${s.text};text-align:left">${accent}${rows}</td></tr></table>`;
}
export function footerText(options) {
  return "—\n" + footerLines(options).map(line => line.kind === "links"
    ? line.links.map(([label, href]) => `${label}: ${href.replace(/^mailto:([^?]*).*$/, "$1")}`).join("\n") : line.text).join("\n");
}

/** Everything a send needs for one recipient: footer HTML and text, headers and Reply-To. */
export function emailFooter({ product, to, category, reason, env = process.env }) {
  const { unsubscribe, preferences, headers } = unsubscribeLinks(to, category, env);
  const options = { product, category, reason, unsubscribe, preferences };
  return { html: footerHtml(options), text: footerText(options), headers, replyTo: REPLY_TO };
}

/** Throws when a built email breaks the sending rules. Called where mail leaves (Classes and Play sends) or is built
 *  for another sender (account emails for Vertile). */
export function checkMail(mail) {
  const problems = [];
  // DMARC is p=reject and only stemina.com.au is DKIM-signed, so every From is no-reply@stemina.com.au.
  if (mail.from !== undefined && !String(mail.from).endsWith("<no-reply@stemina.com.au>")) problems.push(`From ${mail.from} is not <no-reply@stemina.com.au>`);
  // Gmail shows attachments (inline cid: logos included) as files, and blocks data: images: images are hosted on Stemina.
  if (mail.attachments !== undefined && !(Array.isArray(mail.attachments) && mail.attachments.length === 0)) problems.push("has attachments");
  for (const part of ["html", "text"]) if (typeof mail[part] !== "string" || !mail[part]) problems.push(`${part} is empty`);
  const html = typeof mail.html === "string" ? mail.html : "";
  // Only as a URL: a reminder's own words may say "amino acid: ...".
  if (/(?:\b(?:src|background)\s*=\s*["']?|url\(\s*["']?)\s*(?:cid|data):/i.test(html)) problems.push("html embeds a cid: or data: image");
  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
    const src = tag.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const url = src && (src[1] ?? src[2]);
    if (!url || !/^https:\/\/(classes\.|play\.)?stemina\.com\.au\//.test(url)) problems.push(`image ${url || tag.slice(0, 60)} is not https on stemina.com.au`);
  }
  if (problems.length) throw new Error(`Email breaks the sending rules (docs/email.md): ${problems.join("; ")}`);
}

// Play's client is wrapped by drizzle, which hands jsonb back as text; Classes' plain client parses it.
const jsonObject = value => (typeof value === "string" ? JSON.parse(value) : value) || {};

/** False when the address bounced or complained, or, for an optional category, unsubscribed from everything or turned
 *  the category off. A database error does not block the send (logged): a failing lookup must not stop sign-in or invitation mail. */
export const canSend = (sql, email, category) => canSendHash(sql, emailHash(email), category);
export async function canSendHash(sql, hash, category) {
  try {
    const [row] = await sql`select
        exists(select 1 from email_suppressions where email_hash = ${hash}) as suppressed,
        (select unsubscribed_all from email_preferences where email_hash = ${hash}) as "all",
        (select categories from email_preferences where email_hash = ${hash}) as categories`;
    if (row?.suppressed) return false;
    return !isOptional(category) || !(row?.all || jsonObject(row?.categories)[category] === false);
  } catch (error) {
    console.error("Email preference lookup failed:", error?.message);
    return true;
  }
}
export async function readPreferences(sql, hash) {
  const [row] = await sql`select unsubscribed_all, categories from email_preferences where email_hash = ${hash}`;
  const stored = jsonObject(row?.categories);
  const categories = Object.fromEntries(Object.keys(CATEGORIES).map(c => [c, !isOptional(c) || (!row?.unsubscribed_all && stored[c] !== false)]));
  return { all: Boolean(row?.unsubscribed_all), categories };
}
/** Write a preference change. `categories` maps an optional category to true (send) or false (do not send); required
 *  categories are dropped. `clearAll` drops an old "unsubscribe from everything" (no longer offered): the preferences
 *  page sets every optional category itself, so its save replaces that flag. The JSON goes in as text cast to jsonb:
 *  Play's client is wrapped by drizzle, which replaces postgres.js's json serializer. */
export async function savePreferences(sql, hash, { categories = {}, clearAll = false }, via) {
  const clean = Object.fromEntries(Object.entries(categories).filter(([c]) => isOptional(c)).map(([c, on]) => [c, Boolean(on)]));
  await sql`insert into email_preferences (email_hash, categories, updated_via, updated_at)
    values (${hash}, ${JSON.stringify(clean)}::text::jsonb, ${via}, now())
    on conflict (email_hash) do update set categories = email_preferences.categories || excluded.categories,
      unsubscribed_all = email_preferences.unsubscribed_all and not ${clearAll},
      updated_via = excluded.updated_via, updated_at = now()`;
}
export async function suppress(sql, email, reason) {
  await sql`insert into email_suppressions (email_hash, reason) values (${emailHash(email)}, ${reason})
    on conflict (email_hash) do update set reason = excluded.reason, created_at = now()`;
}

// Resend webhooks are signed by Svix: HMAC-SHA256 over "<svix-id>.<svix-timestamp>.<body>" with the base64 part of the
// whsec_ secret; svix-signature lists one or more "v1,<base64>" signatures.
export function verifyResendWebhook(body, headers, secret = process.env.RESEND_WEBHOOK_SECRET, now = Date.now()) {
  const id = headers["svix-id"], timestamp = headers["svix-timestamp"], signatures = headers["svix-signature"];
  if (!secret || !id || !timestamp || !signatures) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  return String(signatures).split(" ").some(entry => {
    const [version, value] = entry.split(",");
    const given = Buffer.from(value || "", "base64");
    return version === "v1" && given.length === expected.length && timingSafeEqual(given, expected);
  });
}
/** Apply one verified Resend event: hard bounces and spam complaints suppress the address. Returns what it did. */
export async function applyResendEvent(sql, event) {
  const to = [event?.data?.to].flat().filter(v => typeof v === "string");
  const transient = /transient|temporary|soft/i.test(String(event?.data?.bounce?.type || ""));
  const reason = event?.type === "email.complained" ? "complaint" : event?.type === "email.bounced" && !transient ? "bounce" : null;
  if (!reason) return { suppressed: 0 };
  for (const email of to) await suppress(sql, email, reason);
  return { suppressed: to.length };
}

// The no-login pages behind the footer links. Plain server-rendered HTML in the Stemina site's neutral style.
function page(title, body, style = "") {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escape(title)} · Stemina</title>${style ? `<style>${style}</style>` : ""}</head>
<body style="margin:0;padding:0 16px;background:#f6f6f4;color:#17181c;font:16px/1.55 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif">
<main style="max-width:480px;margin:48px auto;padding:28px;background:#fff;border-radius:16px;border:1px solid #e7e7e3">
<p style="margin:0 0 16px;font-weight:700;letter-spacing:.02em">Stemina</p><h1 style="font-size:22px;margin:0 0 12px">${escape(title)}</h1>${body}
<p style="margin:24px 0 0;font-size:13px;color:#63646e">Questions? Write to <a href="mailto:${REPLY_TO}" style="color:#17181c">${REPLY_TO}</a>.
<a href="${PRIVACY_URL}" style="color:#17181c">Privacy Policy</a></p></main></body></html>`;
}
const button = label => `<button type="submit" style="font:inherit;font-weight:700;padding:10px 18px;border:0;border-radius:10px;background:#17181c;color:#fff;cursor:pointer">${escape(label)}</button>`;
export const invalidLinkPage = () => page("This link doesn't work", `<p>The link is incomplete or has been changed. Use the link in a recent Stemina email, or write to ${REPLY_TO} and we will unsubscribe you.</p>`);
/** The confirm and done pages for an unsubscribe link of an optional category. */
export function unsubscribePage({ masked, category, token, done, preferencesUrl }) {
  const manage = `<p><a href="${escape(preferencesUrl)}" style="color:#17181c">Manage email preferences</a></p>`;
  const name = CATEGORIES[category].toLowerCase();
  return done
    ? page("You're unsubscribed", `<p>${escape(masked)} will no longer get ${escape(name)} from Stemina. It can take a few minutes to apply.</p>${manage}`)
    : page("Unsubscribe", `<p>Stop sending ${escape(name)} to ${escape(masked)}?</p>${UNSUBSCRIBE_NOTES[category] ? `<p>${escape(UNSUBSCRIBE_NOTES[category])}</p>` : ""}<form method="post" action="?t=${escape(token)}">${button("Unsubscribe")}</form>${manage}`);
}
const preferencesStyle = `.row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0;border-bottom:1px solid #e7e7e3}
label.row{cursor:pointer}
.name{display:block;font-weight:600}
.desc{display:block;font-size:14px;line-height:1.45;color:#63646e}
.switch{appearance:none;-webkit-appearance:none;flex:none;position:relative;width:46px;height:28px;margin:0;border-radius:14px;background:#c9c9c4;cursor:pointer}
.switch::before{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.3)}
.switch:checked{background:#17181c}
.switch:checked::before{left:21px}
.switch:focus-visible{outline:2px solid #17181c;outline-offset:3px}`;
export function preferencesPage({ masked, token, prefs, saved, action = `?t=${token}` }) {
  const text = c => `<span><span class="name">${escape(CATEGORIES[c])}</span><span class="desc">${escape(DESCRIPTIONS[c])}</span></span>`;
  const optional = Object.keys(CATEGORIES).filter(isOptional).map(c =>
    `<label class="row">${text(c)}<input class="switch" type="checkbox" role="switch" name="${c}" value="on"${prefs.categories[c] ? " checked" : ""}></label>`).join("");
  return page("Email preferences", `${saved ? `<p role="status" style="background:#eef7ee;padding:8px 12px;border-radius:8px">Saved.</p>` : ""}
<p>Choose which emails Stemina sends to ${escape(masked)}.</p><form method="post" action="${escape(action)}">
${optional}
<p style="margin:20px 0 0">${button("Save preferences")}</p></form>`, preferencesStyle);
}

/** One request to /email/unsubscribe or /email/preferences, independent of the web framework. `form` is the parsed
 *  urlencoded body for POST. RFC 8058: a one-click POST gets a blank 200 and never a redirect. A required category's
 *  token (an email sent before the category became required) never writes anything and shows the preferences page. */
export async function handleEmailPage(sql, { page: which, method, token, form = {}, env = process.env }) {
  const claim = verifyPreferenceLink(token, env);
  const html = body => ({ status: 200, type: "text/html; charset=utf-8", body });
  if (!claim) return { status: 400, type: "text/html; charset=utf-8", body: invalidLinkPage() };
  const preferencesUrl = `${linksBase(env)}/preferences?t=${token}`;
  if (which === "unsubscribe") {
    const oneClick = method === "POST" && form["List-Unsubscribe"] === "One-Click";
    if (method === "POST" && isOptional(claim.category))
      await savePreferences(sql, claim.hash, { categories: { [claim.category]: false } }, oneClick ? "one-click" : "page");
    if (oneClick) return { status: 200, type: "text/plain; charset=utf-8", body: "" };
    if (isOptional(claim.category)) return html(unsubscribePage({ ...claim, token, preferencesUrl, done: method === "POST" }));
    // An unsubscribe link from an email sent before its category became required: show the preferences page instead.
    return html(preferencesPage({ ...claim, token, prefs: await readPreferences(sql, claim.hash), action: preferencesUrl }));
  }
  if (method === "POST") {
    const categories = Object.fromEntries(Object.keys(CATEGORIES).filter(isOptional).map(c => [c, form[c] === "on"]));
    await savePreferences(sql, claim.hash, { categories, clearAll: true }, "preferences");
  }
  return html(preferencesPage({ ...claim, token, prefs: await readPreferences(sql, claim.hash), saved: method === "POST" }));
}

/** Whether Stemina may still send this recipient's emails of the token's category: the answer Vertile auth asks for
 *  before it sends a sign-in code (GET /api/email/status?t=). Only a holder of a signed token (the recipient, or a sender
 *  that knows the signing key) can ask, and only about that one address, so it cannot be used to look addresses up.
 *  A database error answers "send": a failing lookup must not stop sign-in. */
export async function handleEmailStatus(sql, { token, env = process.env }) {
  const claim = verifyPreferenceLink(token, env);
  if (!claim) return { status: 400, type: "application/json; charset=utf-8", body: JSON.stringify({ error: "invalid_token" }) };
  return { status: 200, type: "application/json; charset=utf-8", body: JSON.stringify({ send: await canSendHash(sql, claim.hash, claim.category) }) };
}
