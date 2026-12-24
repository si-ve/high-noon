import { test } from 'node:test'; import assert from 'node:assert/strict';
import { autoFireAllowed, createAutoFire, onTarget, reachOf } from '../public/js/autofire.js';
import { TOUCH_TIPS } from '../public/js/tips.js';
import { WEAPONS } from '../shared/weapons.js';

const eye = [0, 1.6, 0], foe = { x: 0, y: 0, z: -10, alive: true };          // yaw 0 looks along -z
const hit = (over = {}) => onTarget({ eye, yaw: 0, pitch: -0.05, targets: [foe], boxes: [], clouds: [], reach: 60, ...over });

test('a phone fires by itself only while the crosshair is really on an enemy', () => {
  assert.equal(hit(), true);
  assert.equal(hit({ yaw: 0.08 }), false, '0.8 m beside him is a miss');
  assert.equal(hit({ yaw: Math.PI }), false); assert.equal(hit({ targets: [{ ...foe, alive: false }] }), false);
  assert.equal(hit({ pitch: 0 }), true, 'the head counts'); assert.equal(hit({ pitch: 0, targets: [{ ...foe, low: true }] }), false, 'who crouches is smaller');
});
test('it sees no more than the player does: not through walls and not through smoke', () => {
  assert.equal(hit({ boxes: [{ min: [-2, 0, -6], max: [2, 3, -5] }] }), false);
  assert.equal(hit({ boxes: [{ min: [-2, 0, -16], max: [2, 3, -15] }] }), true, 'a wall behind him does not matter');
  const cloud = { kind: 'smoke', x: 0, y: 0, z: -5, r: 4.5 };
  assert.equal(hit({ clouds: [cloud] }), false); assert.equal(hit({ clouds: [{ ...cloud, kind: 'fire' }] }), true, 'fire hides nobody');
});
test('it holds its fire where the gun would mostly miss', () => {
  assert.equal(hit({ reach: 9 }), false); assert.equal(hit({ reach: 11 }), true);
  const still = id => reachOf(WEAPONS[id], { aiming: false, loose: 0 });
  assert.equal(still('rifle'), 60, 'never from across the map'); assert.ok(still('shotgun') > 12 && still('shotgun') < 22); assert.ok(still('sawedoff') < still('shotgun'));
  assert.ok(reachOf(WEAPONS.revolver, { aiming: false, loose: 0.028 }) < still('revolver') / 2, 'running it waits until he is near');
  assert.ok(still('buffalo') < 10); assert.equal(reachOf(WEAPONS.buffalo, { aiming: true, loose: 0 }), 60, 'the buffalo rifle wants its sights');
});
test('a moment passes before the first shot, and it stops at once when the crosshair leaves', () => {
  const fires = createAutoFire();
  assert.equal(fires(true, 1000), false, 'sweeping across somebody does not shoot'); assert.equal(fires(true, 1100), false);
  assert.equal(fires(true, 1160), true); assert.equal(fires(true, 1400), true, 'and it keeps firing');
  assert.equal(fires(false, 1420), false); assert.equal(fires(true, 1440), false, 'the next one takes a moment again');
});
test('some things a player has to do with their own thumb', () => {
  const me = { alive: true, current: 'revolver' }, may = (over = {}, more = {}) => autoFireAllowed({ me: { ...me, ...over }, phase: 'live', dueling: false, holding: false, ...more });
  assert.equal(may(), true); assert.equal(may({}, { phase: 'lobby' }), true, 'the warm-up is there to try it');
  for (const current of ['knife', 'dynamite', 'smokepot', 'firebottle', 'beartrap']) assert.equal(may({ current }), false, current);
  assert.equal(may({}, { dueling: true }), false, 'shooting before DRAW loses the duel'); assert.equal(may({}, { holding: true }), false, 'nor before the bell of a showdown');
  assert.equal(may({ bottle: 2 }), false, 'a burning bottle'); assert.equal(may({ gatling: 'west' }), false, 'the Gatling'); assert.equal(may({ alive: false }), false);
  assert.equal(may({}, { phase: 'freeze' }), false);
});
test('the first hint on a phone says that the gun fires by itself', () => { assert.match(TOUCH_TIPS.welcome, /by itself/); });
