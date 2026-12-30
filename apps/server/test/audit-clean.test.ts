// The values a refused request carried are kept in an audit row only when they have the shape the field should have.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditEnum, auditId, auditInt, auditMs } from '../src/lib/audit-clean';

test('integers, milliseconds, ids and enums: a value of the wrong shape is left out, never cleaned up and kept', () => {
  assert.deepEqual([auditInt(3, 1, 5), auditInt(0, 1, 5), auditInt(6, 1, 5), auditInt(2.5, 1, 5), auditInt('3', 1, 5), auditInt(NaN, 1, 5), auditInt(null, 1, 5)], [3, undefined, undefined, undefined, undefined, undefined, undefined]);
  assert.deepEqual([auditMs(3000), auditMs(3000.6), auditMs(-5), auditMs(1e12), auditMs(Infinity), auditMs(NaN), auditMs('5'), auditMs({})], [3000, 3001, 0, 600_000, undefined, undefined, undefined, undefined]);
  assert.deepEqual([auditId('MX24.1'), auditId('3f2a9c1e-5b7d-4e1a-9c3d-0a1b2c3d4e5f'), auditId('q:12_a-b')], ['MX24.1', '3f2a9c1e-5b7d-4e1a-9c3d-0a1b2c3d4e5f', 'q:12_a-b']);
  assert.deepEqual([auditId('my answer is 42'), auditId('<script>x</script>'), auditId('a'.repeat(81)), auditId(''), auditId(7), auditId({ a: 1 })], [undefined, undefined, undefined, undefined, undefined, undefined]);
  assert.deepEqual([auditEnum('mcq', ['mcq', 'numeric'] as const), auditEnum('The answer is B', ['mcq', 'numeric'] as const), auditEnum(undefined, ['mcq'] as const)], ['mcq', undefined, undefined]);
});
