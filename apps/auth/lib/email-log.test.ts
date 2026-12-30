// lib/email-log.ts: the pure row and classification, and that logging never throws. The database path (migration,
// insert, account lookup, /api/health counts) is exercised against local issuers in docs/email-log.md.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanError, emailHash, emailHealth, isTestAddress, logEmailSend, maskEmail, resendFailure, sendLogRow } from './email-log';

process.env.PRODUCT_ID ??= 'stemina-classes-student';

test('Resend failures: only the quota counts as rejected_quota', () => {
  assert.deepEqual(resendFailure({ statusCode: 429, name: 'daily_quota_exceeded', message: 'You have reached your daily email sending quota.' }),
    { status: 'rejected_quota', errorCode: '429 daily_quota_exceeded', errorMessage: 'You have reached your daily email sending quota.' });
  assert.equal(resendFailure({ name: 'monthly_quota_exceeded' }).status, 'rejected_quota');
  assert.equal(resendFailure({ statusCode: 429, name: 'rate_limit_exceeded', message: 'Too many requests' }).status, 'failed');
  assert.equal(resendFailure({ statusCode: 422, name: 'validation_error', message: 'Invalid `to` field: a@@b.co' }).status, 'failed');
  assert.equal(resendFailure(null).errorCode, 'no_response');
});

test('hash and mask match Stemina (emailHash / maskEmail in apps/classes-server/email-core.mjs)', () => {
  assert.equal(emailHash(' Kim@Example.com'), '5d9a0087d4ccdb9bc50e88c4713479119e48a326fd360d647cf1643f3cae13e7'); // Stemina emailHash('kim@example.com')
  assert.equal(maskEmail('Kim@Example.com'), 'k**@example.com');
  assert.equal(maskEmail('jexample01+x@example.invalid'), 'j******@example.invalid');
  assert.equal(cleanError('to Kim.Lee@Example.com\nfailed'), 'to k******@example.com failed');
});

test('test addresses: the Stemina test mailbox plus addresses and QA addresses only', () => {
  for (const a of ['jexample01+f2-student@example.invalid', 'exampleqa+classes-qa-parent@gmail.com']) assert.ok(isTestAddress(a), a);
  for (const a of ['jexample01@example.invalid', 'patient@clinic.example', '', null]) assert.ok(!isTestAddress(a), String(a));
});

test('the row names the product, keeps a hash and a mask, never the address', () => {
  const row = sendLogRow({ to: 'Kim@Example.com', template: 'otp', category: 'security', provider: 'resend', status: 'rejected_quota',
    errorCode: '429 daily_quota_exceeded', errorMessage: 'quota for kim@example.com', requestId: 'syd1::x' });
  assert.equal(row.app, 'vertile:' + process.env.PRODUCT_ID);
  assert.equal(row.recipient_hash, emailHash('kim@example.com'));
  assert.ok(!JSON.stringify(row).includes('kim@example.com'));
  assert.throws(() => sendLogRow({ to: 'a@b.co', provider: 'resend', status: 'lost' as never }));
  assert.throws(() => sendLogRow({ to: 'a@b.co', provider: 'pigeon' as never, status: 'sent' }));
});

test('logging never throws: a missing table, a hanging database or a bad row only warns', async () => {
  const warnings: string[] = [];
  const warn = console.warn;
  console.warn = (...a: unknown[]) => { warnings.push(a.join(' ')); };
  const fake = (result: () => Promise<unknown>) => ((() => result()) as unknown) as never;
  try {
    const missing = fake(() => Promise.reject(Object.assign(new Error('relation "email_send_log" does not exist'), { code: '42P01' })));
    assert.equal(await logEmailSend({ to: 'a@b.co', provider: 'resend', status: 'sent', requestId: null }, { sql: missing }), false);
    const hanging = fake(() => new Promise(() => {}));
    assert.equal(await logEmailSend({ to: 'a@b.co', provider: 'resend', status: 'sent', requestId: null }, { sql: hanging, timeoutMs: 20 }), false);
    assert.equal(await logEmailSend({ to: 'a@b.co', provider: 'resend', status: 'bogus' as never, requestId: null }, { sql: missing }), false);
    assert.equal(await emailHealth({ sql: missing }), null);
  } finally {
    console.warn = warn;
  }
  assert.equal(warnings.length, 3);
  assert.ok(warnings.every((w) => w.startsWith('email_send_log write failed:')));
});
