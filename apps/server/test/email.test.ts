// The shared email footer, unsubscribe tokens, one-click handling and the Resend webhook signature (no database).
// The database side (canSend, preferences, suppressions) is apps/classes-server/email-core.test.mjs.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import {
  emailFooter, emailHash, handleEmailPage, signEmailToken, verifyEmailToken, verifyResendWebhook,
} from '../../classes-server/email-core.mjs';
import { playInviteMail } from '../src/lib/email';

const env = { EMAIL_PREFS_SECRET: 'test-only-secret' };

test('tokens verify, name the address hash and category, and reject tampering or another secret', () => {
  const token = signEmailToken('Kim@Example.com ', 'reminders', env.EMAIL_PREFS_SECRET)!;
  const claim = verifyEmailToken(token, env.EMAIL_PREFS_SECRET)!;
  assert.equal(claim.hash, emailHash('kim@example.com'));
  assert.equal(claim.category, 'reminders');
  assert.equal(claim.masked, 'k**@example.com');
  assert.equal(verifyEmailToken(token, 'another-secret'), null);
  const [v, payload, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ h: emailHash('x@example.com'), c: 'reminders', m: 'x', i: 1 })).toString('base64url');
  assert.equal(verifyEmailToken(`${v}.${forged}.${sig}`, env.EMAIL_PREFS_SECRET), null);
  assert.equal(verifyEmailToken(`${v}.${payload}`, env.EMAIL_PREFS_SECRET), null);
  assert.equal(verifyEmailToken(undefined, env.EMAIL_PREFS_SECRET), null);
  assert.equal(signEmailToken('a@b.co', 'security', undefined), null);
});

test('every footer has the locked copy and Reply-To; reminders and account emails have an unsubscribe link and one-click headers', () => {
  for (const category of ['security', 'invitations', 'family_requests', 'reminders'] as const) for (const product of ['classes', 'play'] as const) {
    const optional = category === 'reminders' || category === 'security';
    const f = emailFooter({ product, to: 'kim@example.com', category, reason: 'Why you got this.', env });
    for (const body of [f.html, f.text]) {
      for (const part of ['Why you got this.', 'Help', 'Privacy Policy', 'Terms of Use',
        'Questions? Reply to this email or write to hello@stemina.com.au.',
        'Stemina is a business name of Vertile AI Pty Ltd (ABN 11 688 480 499).',
        '© ']) assert.ok(body.includes(part), `${product} ${category}: ${part}`);
      for (const part of ['Manage email preferences', 'https://stemina.com.au/email/unsubscribe?t=v1.'])
        assert.equal(body.includes(part), optional, `${product} ${category}: ${part}`);
      assert.equal(body.includes('Unsubscribe from reminders'), category === 'reminders', `${product} ${category}: reminders label`);
      assert.equal(/Unsubscribe/.test(body), optional, `${product} ${category}: unsubscribe link`);
      assert.doesNotMatch(body, optional ? /Stop invitations/ : /unsubscribe/i);
      assert.equal(body.includes('Stemina will never ask for your password'), category === 'security');
      assert.doesNotMatch(body, /PO Box|postal|South Australia/i);
    }
    assert.equal(f.replyTo, 'hello@stemina.com.au');
    if (optional) {
      assert.match(f.headers['List-Unsubscribe'], /^<https:\/\/stemina\.com\.au\/email\/unsubscribe\?t=v1\.[^>]+>$/);
      assert.equal(f.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    } else assert.deepEqual(f.headers, {});
  }
});

test('without EMAIL_PREFS_SECRET the footer still unsubscribes, by email to hello@', () => {
  const error = console.error;
  console.error = () => {};
  try {
    const f = emailFooter({ product: 'play', to: 'kim@example.com', category: 'reminders', reason: 'R', env: {} });
    assert.match(f.headers['List-Unsubscribe'], /^<mailto:hello@stemina\.com\.au\?subject=/);
    assert.equal(f.headers['List-Unsubscribe-Post'], undefined);
    assert.ok(f.html.includes('mailto:hello@stemina.com.au?subject=Unsubscribe'));
  } finally { console.error = error; }
});

test('the Play invite has no slogans or unsubscribe link, the footer and Reply-To', () => {
  const saved = process.env.EMAIL_PREFS_SECRET;
  process.env.EMAIL_PREFS_SECRET = env.EMAIL_PREFS_SECRET;
  try {
    const mail = playInviteMail({ inviterName: 'Jason Z', inviteUrl: 'https://play.stemina.com.au/invite/ABCD', recipientEmail: 'friend@example.com' });
    for (const body of [mail.html, mail.text]) {
      assert.doesNotMatch(body, /played like a game|Play to learn|learn via play|Learn more at/);
      assert.doesNotMatch(body, /unsubscribe|Stop invitations|Manage email preferences/i);
      assert.ok(body.includes("invited friend@example.com to Stemina Play. We haven't added this address to any mailing list."));
    }
    assert.ok(mail.text.includes('Jason Z invited you to Stemina Play.'));
    assert.ok(mail.html.includes('<strong>Jason Z</strong> invited you to Stemina Play.'));
    assert.equal(mail.replyTo, 'hello@stemina.com.au');
    assert.deepEqual(mail.headers, {});
    assert.equal(mail.category, 'invitations');
  } finally { if (saved === undefined) delete process.env.EMAIL_PREFS_SECRET; else process.env.EMAIL_PREFS_SECRET = saved; }
});

// A stand-in for the postgres tag: records each statement, returns no rows.
function fakeSql() {
  const calls: string[] = [];
  const sql = ((strings: TemplateStringsArray) => { calls.push(strings.join('?')); return Promise.resolve([]); }) as unknown as import('postgres').Sql;
  (sql as unknown as { json: (v: unknown) => unknown }).json = (v) => v;
  return { sql, calls };
}

test('one-click POST answers a blank 200 (no redirect); GET only shows the confirm page; a bad token is refused', async () => {
  const token = signEmailToken('kim@example.com', 'reminders', env.EMAIL_PREFS_SECRET)!;
  const get = fakeSql();
  const page = await handleEmailPage(get.sql, { page: 'unsubscribe', method: 'GET', token, env });
  assert.equal(page.status, 200);
  assert.match(page.body, /Stop sending reminders to k\*\*@example\.com\?/);
  assert.equal(get.calls.length, 0, 'GET never unsubscribes (link scanners)');
  const post = fakeSql();
  const oneClick = await handleEmailPage(post.sql, { page: 'unsubscribe', method: 'POST', token, form: { 'List-Unsubscribe': 'One-Click' }, env });
  assert.deepEqual([oneClick.status, oneClick.body], [200, '']);
  assert.ok(post.calls.some((c) => /insert into email_preferences/.test(c)));
  const bad = await handleEmailPage(fakeSql().sql, { page: 'preferences', method: 'GET', token: token + 'x', env });
  assert.equal(bad.status, 400);
});

test('an old unsubscribe link for a required category writes nothing and shows the preferences page', async () => {
  const token = signEmailToken('pat@example.com', 'invitations', env.EMAIL_PREFS_SECRET)!;
  for (const [method, form] of [['GET', {}], ['POST', {}], ['POST', { 'List-Unsubscribe': 'One-Click' }]] as const) {
    const db = fakeSql();
    const res = await handleEmailPage(db.sql, { page: 'unsubscribe', method, token, form, env });
    assert.equal(res.status, 200);
    if ('List-Unsubscribe' in form) assert.equal(res.body, '');
    else assert.match(res.body, /<h1[^>]*>Email preferences<\/h1>[\s\S]*action="https:\/\/[^"]*\/preferences\?t=/);
    assert.ok(!db.calls.some((c) => /insert|update/i.test(c)), `${method} writes nothing`);
  }
});

test('the preferences page lists only what can be turned off: account emails and reminders', async () => {
  const token = signEmailToken('kim@example.com', 'reminders', env.EMAIL_PREFS_SECRET)!;
  const { body } = await handleEmailPage(fakeSql().sql, { page: 'preferences', method: 'GET', token, env });
  assert.match(body, /<input class="switch" type="checkbox" role="switch" name="reminders" value="on" checked>/);
  assert.match(body, /<input class="switch" type="checkbox" role="switch" name="security" value="on" checked>/);
  assert.equal((body.match(/<input /g) ?? []).length, 2);
  assert.doesNotMatch(body, /Invitations|Parent access requests|Always/);
});

test('Resend webhooks verify with the Svix signature and refuse forged or stale ones', () => {
  const secret = 'whsec_' + Buffer.from('test-only-webhook-key').toString('base64');
  const body = JSON.stringify({ type: 'email.bounced', data: { to: ['kim@example.com'] } });
  const now = Date.now();
  const ts = String(Math.floor(now / 1000));
  const sig = createHmac('sha256', Buffer.from('test-only-webhook-key')).update(`msg_1.${ts}.${body}`).digest('base64');
  const headers = { 'svix-id': 'msg_1', 'svix-timestamp': ts, 'svix-signature': `v1,bogus v1,${sig}` };
  assert.equal(verifyResendWebhook(body, headers, secret, now), true);
  assert.equal(verifyResendWebhook(body + ' ', headers, secret, now), false);
  assert.equal(verifyResendWebhook(body, headers, secret, now + 10 * 60_000), false);
  assert.equal(verifyResendWebhook(body, headers, undefined, now), false);
});
