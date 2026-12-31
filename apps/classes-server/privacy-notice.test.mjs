// These notices ship in separate apps. Keep the terms and activity retention consistent.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LIMITS } from "./events-core.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\s+/g, " ");
const legal = read("../landing/src/LegalPage.tsx");
const play = read("../web/src/screens/auth/PrivacyNotice.tsx");
const classes = read("../classes-web/public/sign-in.html");
const summary = read("../web/src/screens/main/Privacy.tsx");

test("sign-in notices link the terms and policy and explain activity tracking", () => {
  const links = ["By continuing, you agree to the", "https://stemina.com.au/terms/", "https://stemina.com.au/privacy/", "mailto:hello@stemina.com.au"];
  const collection = ["United States and Japan", "access, corrections and complaints"];
  // The phone sign-in only links the terms and policy (Jason, 24 Dec 2026); the policy itself says where data goes.
  for (const [name, text, required] of [["Play", play, [...links, ...collection]], ["Classes", classes, [...links, ...collection]],
    ["Phone", read("../mobile/src/app/sign-in.tsx"), links], ["Privacy policy", legal, ["Japan", "United States"]]]) {
    for (const s of required) assert.ok(text.includes(s), `${name} is missing: ${s}`);
  }
  assert.ok(legal.includes("You can set up your own Play account."));
  assert.ok(read("../auth/app/stemina-notice.tsx").includes("By continuing, you agree to the"));
  for (const text of [play, classes, summary, legal]) {
    for (const s of ["what you type into a field or what is on your screen", "IP address and browser and device details",
      `deleted after ${LIMITS.retentionDays} days`, "Do Not Track or Global Privacy Control"]) {
      assert.ok(text.includes(s), `Activity notice is missing: ${s}`);
    }
  }
  assert.match(read("../web/src/screens/auth/Auth.tsx"), /<PrivacyNotice \/>/);
  assert.ok(classes.includes("https://stemina.com.au/privacy/#activity-and-usage-data"));
  assert.ok(legal.includes("'Activity and usage data'"));
  assert.doesNotMatch(legal + play, /never records what you type\b(?! into)/, "no blanket claim about typed text");
  assert.match(legal, /Last updated .*31 December 2026/);
});

test("AI notices distinguish what Play keeps from what Anthropic receives", () => {
  for (const s of ["Anthropic, PBC", "within 30 days", "prohibit using our content to train its models",
    "We do not add your real name, email address or account ID", "until you ask us to erase them", "After 30 days we permanently erase the account", "can only raise a mark",
    "email {contact} with the question and what you wrote", "'Automated decisions'", "Years 7 to 12"]) {
    assert.ok(legal.includes(s), `LegalPage is missing: ${s}`);
  }
  assert.doesNotMatch(legal, /OpenAI|api\.openai\.com|senior (secondary|STEM) students/);
  assert.match(play, /Mina is an AI tutor.*attachments to Anthropic in the United States/);
  assert.match(summary, /Anthropic .*We do not add your name, email or account ID/);
  assert.doesNotMatch(classes, /Mina|Anthropic/);
});

test("every deletion notice states the period after which a closed Play account is erased", () => {
  const days = read("../../packages/shared/src/api/profile.ts").match(/ACCOUNT_ERASE_DAYS = (\d+)/)[1];
  for (const text of [legal, summary]) assert.match(text, new RegExp(`After ${days} days we permanently erase`));
});
