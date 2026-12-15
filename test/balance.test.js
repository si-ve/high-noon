// The guns keep to the balance found with `npm run balance`. Change a number and this says what it did.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { complaints, judge, measure } from '../tools/balance.js';

test('no gun is pointless, none rules everywhere', () => {
  assert.deepEqual(complaints(judge(measure({ trials: 150 }))), []);
});
