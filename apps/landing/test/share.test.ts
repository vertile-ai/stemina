import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decodeState, encodeState } from '../src/lib/share.ts';

describe('share encoding', () => {
  it('round-trips a calculator payload', () => {
    const data = {
      rows: [
        { course: 'English Advanced', mark: 88 },
        { course: 'Chemistry', mark: 90 },
      ],
      school: 'Sydney Grammar School',
    };
    assert.deepEqual(decodeState(encodeState(data)), data);
  });

  it('is URL-safe', () => {
    const encoded = encodeState({ n: 1, s: 'a+b/c=d' });
    assert.equal(encoded.includes('+'), false);
    assert.equal(encoded.includes('/'), false);
    assert.equal(encoded.includes('='), false);
  });

  it('returns null for a corrupt payload', () => {
    assert.equal(decodeState('%%%not-base64%%%'), null);
  });
});
