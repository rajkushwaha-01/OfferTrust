const test = require('node:test');
const assert = require('node:assert/strict');
const { assertSafeCleanupTarget } = require('../scripts/seed');

test('demo cleanup refuses production even when the database name looks safe', () => {
  assert.throws(
    () => assertSafeCleanupTarget('production', 'offertrust-demo'),
    /Refusing demo cleanup/
  );
});

test('demo cleanup refuses non-demo and non-test databases', () => {
  assert.throws(
    () => assertSafeCleanupTarget('development', 'offertrust'),
    /Refusing demo cleanup/
  );
});

test('demo cleanup permits a non-production demo or test database', () => {
  assert.doesNotThrow(() => assertSafeCleanupTarget('development', 'offertrust-demo'));
  assert.doesNotThrow(() => assertSafeCleanupTarget('test', 'offertrust_test'));
});
