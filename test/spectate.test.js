import { test } from 'node:test'; import assert from 'node:assert/strict';
import { chooseSpectateTarget, nextTarget } from '../public/js/spectate.js';
const P = (id, team, alive = true) => ({ id, team, alive });
const list = [P(1, 'outlaws', false), P(2, 'outlaws'), P(3, 'lawmen'), P(4, 'outlaws'), P(5, 'lawmen', false)];
test('keeps preferred target while alive', () => assert.equal(chooseSpectateTarget(list, 'outlaws', 1, 4), 4));
test('preferred dead → first alive teammate by id', () => assert.equal(chooseSpectateTarget(list, 'outlaws', 1, 5), 2));
test('no preferred → first alive teammate', () => assert.equal(chooseSpectateTarget(list, 'outlaws', 1, null), 2));
test('no teammates alive → first alive anyone', () => assert.equal(chooseSpectateTarget([P(1, 'outlaws', false), P(3, 'lawmen')], 'outlaws', 1, null), 3));
test('nobody alive → null', () => assert.equal(chooseSpectateTarget([P(1, 'outlaws', false), P(3, 'lawmen', false)], 'outlaws', 1, null), null));
test('never picks self', () => assert.equal(chooseSpectateTarget([P(1, 'outlaws')], 'outlaws', 1, 1), null));
test('nextTarget cycles alive teammates with wrap-around', () => {
  assert.equal(nextTarget(list, 'outlaws', 1, 2), 4); assert.equal(nextTarget(list, 'outlaws', 1, 4), 2); assert.equal(nextTarget(list, 'outlaws', 1, null), 2);
});
test('nextTarget with nobody → null', () => assert.equal(nextTarget([P(1, 'outlaws', false)], 'outlaws', 1, null), null));
