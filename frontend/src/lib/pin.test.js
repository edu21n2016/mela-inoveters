import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lockoutMinutes } from './pin.js';

test('wrong-PIN waits grow: 5, 5, 15, 30, then 60 minutes', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(lockoutMinutes), [5, 5, 15, 30, 60, 60, 60]);
});
