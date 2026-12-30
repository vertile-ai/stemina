// Skin unlock rules (packages/shared, used by lib/progress.ts). Run: pnpm --filter server test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { skinCatalog, skinDays } from '@app/shared';

const rule = (id: string) => skinCatalog(true).releases.find((s) => s.id === id)!.rule;
const study = (minutes: number, ...days: string[]) => days.map((day) => ({ day, minutes }));

test('Sunrail Island needs 5 minutes a day for 3 days in a row, and stays earned', () => {
  const island = rule('island');
  const run = study(5, '2026-12-31', '2027-01-01', '2027-01-02');
  assert.equal(skinDays(island, run, '2027-01-02'), 3);
  assert.equal(skinDays(island, run, '2027-06-01'), 3);
  assert.equal(skinDays(island, run.slice(0, 2), '2027-01-02'), 2); // today is still open
  assert.equal(skinDays(island, run.slice(0, 2), '2027-01-03'), 0); // missed a day
  assert.equal(skinDays(island, study(5, '2027-01-01', '2027-01-03', '2027-01-04'), '2027-01-04'), 2);
  assert.equal(skinDays(island, study(4, '2026-12-31', '2027-01-01', '2027-01-02'), '2027-01-02'), 0);
});

test('Aussie Christmas needs 10 minutes on any 3 days, 23 December to the end of 4 January', () => {
  const christmas = rule('christmas');
  assert.equal(skinDays(christmas, study(10, '2026-12-23', '2026-12-28', '2027-01-04'), '2027-03-01'), 3);
  assert.equal(skinDays(christmas, study(10, '2026-12-22', '2026-12-23', '2027-01-05'), '2027-01-05'), 1);
  assert.equal(skinDays(christmas, study(9, '2026-12-23', '2026-12-24', '2026-12-25'), '2026-12-25'), 0);
});
