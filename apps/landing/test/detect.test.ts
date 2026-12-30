import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { slugForTimeZone } from '../src/lib/detect.ts';

describe('slugForTimeZone', () => {
  it('maps Australian zones to their state', () => {
    assert.equal(slugForTimeZone('Australia/Melbourne'), 'vic');
    assert.equal(slugForTimeZone('Australia/Darwin'), 'sa');
    assert.equal(slugForTimeZone('Australia/Canberra'), 'act');
  });

  it('falls back to NSW', () => {
    assert.equal(slugForTimeZone('Europe/London'), 'nsw');
  });
});
