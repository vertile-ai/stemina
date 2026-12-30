// Invite email and limits (no database). The flow against a running server is scripts/invites-e2e.mjs (pnpm test:invites).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playInviteMail, sendEmail } from '../src/lib/email';
import { RULES } from '../src/lib/rate-limit';

const url = 'https://play.stemina.com.au/sign-up?invite=ABCD2345';
const mail = playInviteMail({ inviterName: 'Jason Z', inviteUrl: url, recipientEmail: 'friend@example.com' });

test('the invite email is Stemina Play, from the Play sender, with the link in HTML and text', () => {
  assert.equal(mail.from, 'Stemina Play <no-reply@stemina.com.au>');
  assert.equal(mail.subject, 'Jason Z invited you to Stemina Play');
  for (const body of [mail.html, mail.text]) {
    assert.ok(body.includes(url));
    assert.ok(body.includes('friend@example.com'));
    assert.match(body, /Stemina Play/);
  }
  assert.match(mail.html, /^<!DOCTYPE html>/);
  assert.match(mail.html, /Accept invitation/);
  assert.ok(mail.html.includes('src="https://play.stemina.com.au/assets/wordmark-light.png"'));
  assert.equal('attachments' in mail, false);
});

test('the invite email carries no Classes branding', () => {
  assert.doesNotMatch(mail.html + mail.text, /classes|tutor|homework|parent/i);
  assert.doesNotMatch(mail.html + mail.text, /classes\.stemina|no-reply@classes/i);
});

test('names and addresses are escaped in the HTML, not in the plain text', () => {
  const hostile = playInviteMail({ inviterName: '<script>alert(1)</script> "Eve"', inviteUrl: `${url}&x="1"`, recipientEmail: 'a<b>@example.com' });
  assert.doesNotMatch(hostile.html, /<script>/);
  assert.ok(hostile.html.includes('&lt;script&gt;alert(1)&lt;/script&gt; &quot;Eve&quot;'));
  assert.ok(hostile.html.includes('&quot;1&quot;'));
  assert.ok(hostile.text.includes('<script>'));
});

test('without RESEND_API_KEY sending reports false instead of throwing', async () => {
  const saved = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  const warn = console.warn;
  console.warn = () => {};
  try { assert.equal(await sendEmail('friend@example.com', mail), false); } finally { console.warn = warn; if (saved) process.env.RESEND_API_KEY = saved; }
});

test('sending refuses an email that breaks the sending rules, before any configuration check', async () => {
  await assert.rejects(sendEmail('a@example.com', { ...mail, attachments: [{ filename: 'logo.png', content: 'x' }] } as never),
    /Email breaks the sending rules/);
});

test('creating email invites has its own hourly cap, ahead of the general write limit', () => {
  const i = RULES.findIndex((r) => r.method === 'POST' && r.pattern.test('/api/invites/create'));
  assert.ok(i >= 0 && RULES[i].bucket === 'invites');
  assert.equal(RULES[i].rule.max, 20);
  assert.equal(RULES[i].rule.windowMs, 60 * 60_000);
  assert.ok(i < RULES.findIndex((r) => r.bucket === 'writes'));
});
