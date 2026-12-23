import { test } from 'node:test'; import assert from 'node:assert/strict';
import { chooseSpectateTarget, nextTarget, orbit } from '../public/js/spectate.js';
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
test('the big screen circles the whole map, a large one farther out and higher, and always looks at its middle', () => {
  const town = { minX: -40, maxX: 40, minZ: -30, maxZ: 30 }, creek = { minX: -80, maxX: 80, minZ: -60, maxZ: 60 };
  const at = (size, angle) => orbit(size, angle), near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≈ ${b}`);
  near(at(town, 0).x, 27); near(at(town, Math.PI / 2).z, 20); near(at(town, 0).y, 17);                        // as it always was in town
  near(at(creek, 0).x, 54); near(at(creek, Math.PI / 2).z, 40); assert.ok(at(creek, 0).y > 25);
  const o = at({ minX: 0, maxX: 80, minZ: 0, maxZ: 60 }, 0); near(o.x, 40 + 27); near(o.z, 30); near(o.yaw, Math.PI / 2); assert.ok(o.pitch < 0);
});
