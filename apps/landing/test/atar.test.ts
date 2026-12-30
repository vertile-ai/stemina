import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  type ActRow,
  type SaceRow,
  actCalculate,
  saceAtar,
  saceCalculate,
} from '../src/lib/atar.ts';

const tas = (subject: string, credits: 10 | 20, scaled: number, area = '', year = 2026): SaceRow => ({
  subject,
  credits,
  scaled,
  kind: 'tas',
  year,
  area,
});
const rec = (subject: string, credits: 10 | 20, scaled: number): SaceRow => ({
  subject,
  credits,
  scaled,
  kind: 'recognised',
  year: 2026,
});

describe('saceCalculate', () => {
  it('matches the previous first-60 plus flexible total for three 20-credit TAS and a 10-credit subject', () => {
    const rows: SaceRow[] = [
      tas('Chemistry', 20, 17.3),
      tas('Biology', 20, 17.1),
      tas('Geography', 20, 15.9),
      tas('Mathematical Methods', 20, 15.7),
      tas('Activating Identities and Futures', 10, 9.5),
    ];
    const result = saceCalculate(rows);
    assert.equal(result.first60, 17.3 + 17.1 + 15.9);
    assert.equal(result.flexible, 15.7 + 9.5);
    assert.equal(result.aggregate, 17.3 + 17.1 + 15.9 + 15.7 + 9.5);
    assert.equal(result.use[0], 'first60');
    assert.equal(result.use[1], 'first60');
    assert.equal(result.use[2], 'first60');
    assert.equal(result.use[3], 'flexible');
    assert.equal(result.use[4], 'flexible');
    assert.equal(result.atar, saceAtar(result.aggregate!));
  });

  it('lets two 10-credit TAS in the same learning area form a valid pair in the first 60 credits', () => {
    const rows: SaceRow[] = [
      tas('Chemistry', 20, 16),
      tas('Biology', 20, 15),
      tas('English Literary Studies A', 10, 8.4, 'English'),
      tas('English Literary Studies B', 10, 8.2, 'English'),
      tas('Activating Identities and Futures', 10, 7),
      tas('Research Project', 10, 6),
      tas('Community Studies', 10, 5),
    ];
    const result = saceCalculate(rows);
    assert.ok(result.aggregate !== null);
    assert.equal(result.use[0], 'first60');
    assert.equal(result.use[1], 'first60');
    assert.equal(result.use[2], 'first60');
    assert.equal(result.use[3], 'first60');
    assert.equal(result.pairPartner[2], 3);
    assert.equal(result.pairPartner[3], 2);
    assert.equal(result.first60, 47.6);
  });

  it('counts Recognised Studies only in the flexible option, up to 20 credits', () => {
    const rows: SaceRow[] = [
      tas('Chemistry', 20, 18),
      tas('Biology', 20, 17),
      tas('Geography', 20, 16),
      tas('Activating Identities and Futures', 10, 8),
      rec('IB Chemistry', 20, 19),
      rec('Certificate III in something', 10, 8),
    ];
    const result = saceCalculate(rows);
    assert.equal(result.use[0], 'first60');
    assert.equal(result.use[1], 'first60');
    assert.equal(result.use[2], 'first60');
    assert.equal(result.use[3], 'flexible');
    assert.equal(result.use[4], 'flexible');
    assert.equal(result.use[5], null);
    assert.equal(result.recognisedCreditsCounted, 20);
    assert.equal(result.flexible, 19 + 8);
  });

  it('precludes a Recognised Studies subject that shares a name with a TAS, even if the Recognised score is higher', () => {
    const rows: SaceRow[] = [
      tas('Chemistry', 20, 14),
      tas('Biology', 20, 17),
      tas('Geography', 20, 16),
      tas('Physics', 20, 15),
      tas('Activating Identities and Futures', 10, 8),
      rec('Chemistry', 20, 19),
    ];
    const result = saceCalculate(rows);
    assert.equal(result.precluded[5], true);
    assert.equal(result.use[5], null);
    assert.ok(result.use.includes('flexible'));
  });

  it('keeps only one of a 10-credit and 20-credit version of the same TAS subject', () => {
    const rows: SaceRow[] = [
      tas('Music', 20, 16),
      tas('Music', 10, 9),
      tas('Chemistry', 20, 17),
      tas('Biology', 20, 16.5),
      tas('Geography', 20, 15),
      tas('Activating Identities and Futures', 10, 8),
    ];
    const result = saceCalculate(rows);
    assert.equal(result.precluded[1], true);
    assert.equal(result.use[0], 'first60');
    assert.equal(result.use[1], null);
  });

  it('treats unnamed rows as different subjects', () => {
    const rows: SaceRow[] = [tas('', 20, 18), tas('', 20, 18), tas('', 20, 18), tas('', 20, 18), tas('Activating Identities and Futures', 10, 9)];
    const result = saceCalculate(rows);
    assert.deepEqual(result.precluded, [false, false, false, false, false]);
    assert.equal(result.aggregate, 81);
  });

  it('returns no aggregate when there are not 60 credits of 20-credit TAS or valid pairs', () => {
    const rows: SaceRow[] = [
      tas('Chemistry', 20, 18),
      tas('Biology', 20, 17),
      tas('AIF', 10, 9),
      tas('Research', 10, 8, 'Cross-disciplinary'),
      rec('IB History', 20, 16),
    ];
    // Only two 20-credit TAS; the 10-credit subjects are in different areas (one has no area), so no third block.
    const result = saceCalculate(rows);
    assert.equal(result.aggregate, null);
  });
});

describe('actCalculate', () => {
  it('is the best three majors plus 0.6 of the next best course', () => {
    const rows: ActRow[] = [
      { course: 'Chemistry', type: 'Major', scaled: 80 },
      { course: 'English', type: 'Major', scaled: 75 },
      { course: 'Methods', type: 'Major', scaled: 90 },
      { course: 'Specialist', type: 'Major', scaled: 88 },
      { course: 'Music', type: 'Minor', scaled: 95 },
    ];
    const result = actCalculate(rows);
    // Best three majors: 90, 88, 80. Next best course overall not in those three: Music 95 (minor).
    assert.equal(result.aggregate, 90 + 88 + 80 + 95 * 0.6);
    assert.equal(result.weight[2], 1);
    assert.equal(result.weight[3], 1);
    assert.equal(result.weight[0], 1);
    assert.equal(result.weight[4], 0.6);
    assert.equal(result.weight[1], 0);
  });

  it('can use a fourth major for the 0.6 when it beats any minor', () => {
    const rows: ActRow[] = [
      { course: 'A', type: 'Major', scaled: 80 },
      { course: 'B', type: 'Major', scaled: 70 },
      { course: 'C', type: 'Major', scaled: 60 },
      { course: 'D', type: 'Major', scaled: 50 },
      { course: 'E', type: 'Minor', scaled: 40 },
    ];
    const result = actCalculate(rows);
    assert.equal(result.aggregate, 80 + 70 + 60 + 50 * 0.6);
    assert.equal(result.weight[3], 0.6);
    assert.equal(result.weight[4], 0);
  });

  it('needs three majors and one further course before it reports an aggregate', () => {
    const three: ActRow[] = [
      { course: 'A', type: 'Major', scaled: 80 },
      { course: 'B', type: 'Major', scaled: 70 },
      { course: 'C', type: 'Major', scaled: 60 },
    ];
    assert.equal(actCalculate(three).aggregate, null);
    const withMinor = [...three, { course: 'D', type: 'Minor' as const, scaled: 50 }];
    assert.equal(actCalculate(withMinor).aggregate, 80 + 70 + 60 + 50 * 0.6);
  });
});
