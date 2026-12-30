// Product account emails: the recipient's address fills {{email}} in the HTML (escaped) and the text, and the
// action or code fills its own placeholder. Templates are served by the Classes site; fetch is stubbed here.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { createHmac } from 'node:crypto';
import { accountMail, fromAddress, optedOut, signEmailToken } from './email';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const unsubscribeTemplate = (action: 'otp' | 'verify') => ({
  ...template(action),
  html: `<p>Use ${action === 'otp' ? '{{code}}' : '{{action_url}}'}</p><p>for {{email}}</p><a href="{{unsubscribe_url}}">Unsubscribe</a><a href="{{preferences_url}}">Manage email preferences</a>`,
  text: `Use ${action === 'otp' ? '{{code}}' : '{{action_url}}'} for {{email}}\nUnsubscribe: {{unsubscribe_url}}\n`,
  headers: { 'List-Unsubscribe': '<{{unsubscribe_url}}>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click', 'X-Evil': 'x' },
});
const SECRET = 'test-only-email-prefs-secret';

const template = (action: 'otp' | 'verify') => {
  const tag = action === 'otp' ? '{{code}}' : '{{action_url}}';
  return {
    name: 'Stemina Classes', subject: 'Your code',
    text: `Use ${tag}\nYou're receiving this because someone asked for a sign-in code for {{email}}.\n`,
    html: `<p>Use ${tag}</p><p>You're receiving this because someone asked for a sign-in code for {{email}}.</p>`,
    replyTo: 'hello@stemina.com.au', headers: {},
  };
};
const serve = (action: 'otp' | 'verify', body = template(action)) => {
  globalThis.fetch = (async () => new Response(JSON.stringify(body), { status: 200 })) as typeof fetch;
};

test('the recipient fills {{email}} in the HTML and the text, and the code fills {{code}}', async () => {
  serve('otp');
  const mail = await accountMail('otp', '123456', 'Stemina Classes', 'stemina-classes-parent', 'exampleqa+classes-qa-parent@gmail.com');
  assert.match(mail.text, /sign-in code for exampleqa\+classes-qa-parent@gmail\.com\./);
  assert.match(mail.html, /sign-in code for exampleqa\+classes-qa-parent@gmail\.com\./);
  assert.ok(mail.text.includes('Use 123456') && mail.html.includes('Use 123456'));
  assert.doesNotMatch(mail.text + mail.html, /\{\{/);
});

test('the address is HTML-escaped in the HTML and left plain in the text; no $ pattern is expanded', async () => {
  serve('verify');
  const mail = await accountMail('verify', 'https://x.test/a?b=1&c=2', 'Stemina Classes', 'stemina-classes-teacher', `a"<b>$&@x.test`);
  assert.ok(mail.html.includes('a&quot;&lt;b&gt;$&amp;@x.test'));
  assert.ok(mail.text.includes('a"<b>$&@x.test'));
  assert.ok(mail.html.includes('https://x.test/a?b=1&amp;c=2'));
});

test('every Stemina client takes the same fill', async () => {
  for (const client of ['stemina-web', 'stemina-mobile', 'stemina-classes-student', 'stemina-classes-teacher', 'stemina-classes-parent']) {
    serve('otp');
    const mail = await accountMail('otp', '000111', 'Stemina', client, 'kid@example.com');
    assert.ok(mail.text.includes('code for kid@example.com.'), client);
  }
});

test('an unfilled placeholder is reported, not sent silently', async () => {
  serve('otp', { ...template('otp'), text: 'Use {{code}} {{surprise}} for {{email}}', html: '<p>{{code}} {{surprise}} {{email}}</p>' });
  const errors: string[] = [];
  const log = console.error;
  console.error = (...args: unknown[]) => { errors.push(args.join(' ')); };
  try { await accountMail('otp', '1', 'Stemina', 'stemina-web', 'a@b.test'); } finally { console.error = log; }
  assert.ok(errors.some((e) => e.includes('{{surprise}}')));
});

test('the unsubscribe and preferences links are Stemina\'s signed pages for the recipient, sent with one-click headers', async () => {
  serve('otp', unsubscribeTemplate('otp'));
  const mail = await accountMail('otp', '123456', 'Stemina Classes', 'stemina-classes-teacher', 'jexample01+teacher@gmail.com', { EMAIL_PREFS_SECRET: SECRET });
  const url = /href="(https:\/\/stemina\.com\.au\/email\/unsubscribe\?t=(v1\.[^"]+))"/.exec(mail.html);
  assert.ok(url, mail.html);
  assert.ok(mail.html.includes('href="https://stemina.com.au/email/preferences?t=' + url![2] + '"'));
  assert.ok(mail.text.includes('Unsubscribe: ' + url![1]));
  assert.deepEqual(mail.headers, { 'List-Unsubscribe': `<${url![1]}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }, 'only the two List-Unsubscribe headers pass');
  assert.doesNotMatch(mail.text + mail.html, /\{\{/);
  // The token is Stemina's v1 format: payload names the address hash and category, signed with the shared secret.
  const [v, payload, signature] = url![2].split('.');
  assert.equal(signature, createHmac('sha256', SECRET).update(`${v}.${payload}`).digest('base64url'));
  assert.equal(JSON.parse(Buffer.from(payload, 'base64url').toString()).c, 'security');
  assert.equal(signEmailToken('a@b.co', 'security', undefined), null);
  assert.equal(mail.optOutCheck, `https://api.stemina.com.au/api/email/status?t=${url![2]}`);
});

test('without EMAIL_PREFS_SECRET unsubscribing is by email to hello@: no one-click header, no status check', async () => {
  serve('verify', unsubscribeTemplate('verify'));
  const errors: string[] = [];
  const log = console.error;
  console.error = (...args: unknown[]) => { errors.push(args.join(' ')); };
  let mail;
  try { mail = await accountMail('verify', 'https://x.test/a', 'Stemina Classes', 'stemina-classes-parent', 'kid@example.com', {}); } finally { console.error = log; }
  assert.match(mail.headers!['List-Unsubscribe'], /^<mailto:hello@stemina\.com\.au\?subject=Unsubscribe%20kid%40example\.com>$/);
  assert.equal(mail.headers!['List-Unsubscribe-Post'], undefined);
  assert.equal(mail.optOutCheck, undefined);
  assert.ok(mail.html.includes('href="mailto:hello@stemina.com.au?subject=Unsubscribe%20kid%40example.com"'));
  assert.deepEqual(errors, []);
});

test('a template without unsubscribe placeholders (the old build) sends as before: no headers, no status check', async () => {
  serve('otp');
  const mail = await accountMail('otp', '1', 'Stemina Classes', 'stemina-classes-teacher', 'a@b.test', { EMAIL_PREFS_SECRET: SECRET });
  assert.equal(mail.headers, undefined);
  assert.equal(mail.optOutCheck, undefined);
});

test('a Macey client takes Macey\'s own template; Stemina\'s unsubscribe links are never filled into it', async () => {
  let fetched = '';
  globalThis.fetch = (async (url: string) => {
    fetched = url;
    return new Response(JSON.stringify(unsubscribeTemplate('otp')), { status: 200 });
  }) as typeof fetch;
  const mail = await accountMail('otp', '482913', 'Macey', 'macey-clinic', 'a@b.test', { EMAIL_PREFS_SECRET: SECRET });
  assert.equal(fetched, 'https://www.vertile.ai/products/macey/account-emails/clinic/otp.json');
  assert.match(mail.html, /482913/);
  assert.match(mail.html, /a@b\.test/);
  assert.match(mail.html, /\{\{unsubscribe_url\}\}/);
  assert.equal(mail.headers, undefined);
  assert.equal(mail.optOutCheck, undefined);
});

test('Stemina clients send from no-reply@stemina.com.au; Macey and noop keep the issuer\'s EMAIL_FROM', () => {
  const env = { EMAIL_FROM: process.env.EMAIL_FROM, PRODUCT_ID: process.env.PRODUCT_ID, STEMINA_EMAIL_FROM: process.env.STEMINA_EMAIL_FROM };
  try {
    process.env.EMAIL_FROM = 'Vertile <login@vertile.ai>';
    delete process.env.STEMINA_EMAIL_FROM;
    process.env.PRODUCT_ID = 'stemina-classes-teacher';
    for (const client of ['stemina-classes-teacher', 'stemina-classes-student', 'stemina-classes-parent', 'stemina-web', 'stemina-mobile'])
      assert.equal(fromAddress('Stemina Classes', client), 'Stemina Classes <no-reply@stemina.com.au>', client);
    assert.equal(fromAddress('stemina-classes-teacher'), 'stemina-classes-teacher <no-reply@stemina.com.au>', 'the alias code path has no client but a Stemina product');
    process.env.PRODUCT_ID = 'macey-clinic';
    assert.equal(fromAddress('Macey', 'macey-clinic'), 'Macey <login@vertile.ai>');
    process.env.PRODUCT_ID = 'noop';
    assert.equal(fromAddress('Noop', 'noop-web'), 'Noop <login@vertile.ai>');
  } finally {
    for (const [key, value] of Object.entries(env)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});

test('the opt-out check sends unless Stemina clearly says send:false', async () => {
  const answer = (body: unknown, status = 200) => { globalThis.fetch = (async () => new Response(JSON.stringify(body), { status })) as typeof fetch; };
  answer({ send: false }); assert.equal(await optedOut('https://x.test/status?t=1'), true);
  answer({ send: true }); assert.equal(await optedOut('https://x.test/status?t=1'), false);
  answer({ error: 'invalid_token' }, 400); assert.equal(await optedOut('https://x.test/status?t=1'), false);
  answer({}); assert.equal(await optedOut('https://x.test/status?t=1'), false);
  globalThis.fetch = (async () => { throw new Error('network'); }) as typeof fetch; assert.equal(await optedOut('https://x.test/status?t=1'), false);
});

test('STEMINA_ACCOUNT_EMAILS_DIR and STEMINA_ACCOUNT_EMAILS_URL avoid fetching stemina-classes.vercel.app', async () => {
  const seenUrls: string[] = [];
  globalThis.fetch = (async (url: string | URL | Request) => {
    seenUrls.push(String(url));
    return new Response(JSON.stringify(template('otp')), { status: 200 });
  }) as typeof fetch;

  const dir = mkdtempSync(join(tmpdir(), 'stemina-email-tpl-'));
  try {
    mkdirSync(join(dir, 'play'), { recursive: true });
    writeFileSync(join(dir, 'play', 'otp.json'), JSON.stringify(template('otp')));
    const fromDir = await accountMail('otp', '654321', 'Stemina', 'stemina-web', 'dir@example.test', { STEMINA_ACCOUNT_EMAILS_DIR: dir });
    assert.ok(fromDir.text.includes('654321'));
    assert.deepEqual(seenUrls, [], 'STEMINA_ACCOUNT_EMAILS_DIR does not invoke fetch');

    const fromUrl = await accountMail('otp', '112233', 'Stemina', 'stemina-web', 'url@example.test', { STEMINA_ACCOUNT_EMAILS_URL: 'http://127.0.0.1:4499/account-emails' });
    assert.ok(fromUrl.text.includes('112233'));
    assert.deepEqual(seenUrls, ['http://127.0.0.1:4499/account-emails/play/otp.json']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
