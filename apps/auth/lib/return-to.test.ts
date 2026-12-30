import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allowedReturnTo } from './return-to';

const uris = ['http://localhost:4340/api/auth/oauth2/callback/vertile', 'https://business-macey.vertile.ai/api/auth/oauth2/callback/vertile'];

test('a return_to on a registered redirect origin is kept', () => {
  assert.equal(allowedReturnTo('https://business-macey.vertile.ai', uris), 'https://business-macey.vertile.ai/');
  assert.equal(allowedReturnTo('http://localhost:4340/settings', uris), 'http://localhost:4340/settings');
});

test('any other origin, scheme or value is refused', () => {
  assert.equal(allowedReturnTo('https://evil.example', uris), null);
  assert.equal(allowedReturnTo('http://localhost:4341', uris), null);
  assert.equal(allowedReturnTo('http://business-macey.vertile.ai', uris), null);
  assert.equal(allowedReturnTo('javascript:alert(1)', uris), null);
  assert.equal(allowedReturnTo('/relative', uris), null);
  assert.equal(allowedReturnTo('', uris), null);
  assert.equal(allowedReturnTo(undefined, uris), null);
});
