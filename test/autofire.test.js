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
  assert.equal(reachOf(WEAPONS.rifle, { aiming: false, loose: 0, sight: 24 }), 24, 'and in the dark no farther than one can see'); assert.ok(reachOf(WEAPONS.shotgun, { aiming: false, loose: 0, sight: 24 }) < 22);
  assert.ok(still('buffalo') < 10); assert.equal(reachOf(WEAPONS.buffalo, { aiming: true, loose: 0 }), 60, 'the buffalo rifle wants its sights');
});
const steps = (fires, from, to, on = true) => { let last = false; for (let t = from; t <= to; t += 100 / 3) last = fires(on, t); return last; };       // as the game asks, 30 times a second
test('a moment passes before the first shot, and it stops at once when the crosshair leaves', () => {
  const fires = createAutoFire();
  assert.equal(steps(fires, 1000, 1140), false, 'sweeping across somebody does not shoot, and nor does a runner who crosses a crosshair that is held still (109 ms)');
  assert.equal(fires(true, 1167), true); for (let t = 1200; t < 1500; t += 33) assert.equal(fires(true, t), true, 'and it keeps firing');
  assert.equal(fires(false, 1520), false);
});
test('a short slip off the enemy does not start the wait again, a longer one does', () => {
  const fires = createAutoFire(); steps(fires, 1000, 1167);
  assert.equal(fires(false, 1200), false, 'but nothing is fired into thin air'); assert.equal(fires(true, 1233), true, 'back after 66 ms');
  assert.equal(steps(fires, 1267, 1334, false), false); assert.equal(fires(true, 1367), false, 'after 134 ms it takes a moment again'); assert.equal(steps(fires, 1400, 1534), true);
});
test('whatever forbade it to fire also starts the wait again', () => {
  const fires = createAutoFire(); steps(fires, 1000, 1167);
  fires.reset(); assert.equal(fires(true, 1200), false);
});
test('some things a player has to do with their own thumb', () => {
  const me = { alive: true, current: 'revolver' }, may = (over = {}, more = {}) => autoFireAllowed({ me: { ...me, ...over }, phase: 'live', dueling: false, holding: false, ...more });
  assert.equal(may(), true); assert.equal(may({}, { phase: 'lobby' }), true, 'the warm-up is there to try it');
  for (const current of ['knife', 'dynamite', 'smokepot', 'firebottle', 'beartrap']) assert.equal(may({ current }), false, current);
  assert.equal(may({}, { dueling: true }), false, 'shooting before DRAW loses the duel'); assert.equal(may({}, { holding: true }), false, 'nor before the bell of a showdown');
  assert.equal(may({ bottle: 2 }), false, 'a burning bottle'); assert.equal(may({ gatling: 'west' }), false, 'the Gatling'); assert.equal(may({ alive: false }), false);
  assert.equal(may({}, { phase: 'freeze' }), false);
  assert.equal(may({}, { safe: true }), false, 'a shot ends the moment in which nobody can hurt you: that is for the player to decide');
});
test('the first hint on a phone says that the gun fires by itself', () => { assert.match(TOUCH_TIPS.welcome, /by itself/); });
