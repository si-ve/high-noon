import { test } from 'node:test'; import assert from 'node:assert/strict';
import { aimFriction, assistLevel, isTouchMode, needsHomeScreen, runLocks, stickPush, touchText } from '../public/js/touch.js';
import { readFileSync } from 'node:fs';
import { TIPS, TOUCH_TIPS } from '../public/js/tips.js';
import { guideContent } from '../public/js/calls.js';

const R = 60;

test('a finger as the main pointer switches the touch controls on; the address can overrule it', () => {
  assert.equal(isTouchMode('', true), true); assert.equal(isTouchMode('', false), false);
  assert.equal(isTouchMode('?touch=1', false), true); assert.equal(isTouchMode('?debug=1&touch=0', true), false);
});

test('the stick: nothing near its middle, then as fast as it is pushed, up to a full run', () => {
  assert.deepEqual(stickPush(0, 0, R), {}); assert.deepEqual(stickPush(6, -6, R), {}, 'a resting thumb does not walk');
  assert.deepEqual(stickPush(0, -0.45 * R, R), { x: 0, y: 0.5 });
  assert.deepEqual(stickPush(0, -R, R), { x: 0, y: 1 }); assert.deepEqual(stickPush(0, -5 * R, R), { x: 0, y: 1 }, 'past the rim it is still running');
});
test('the stick: any direction, up on the screen is forward', () => {
  const at = degrees => { const p = stickPush(Math.sin(degrees * Math.PI / 180) * R, -Math.cos(degrees * Math.PI / 180) * R, R); return [p.x, p.y]; };
  assert.deepEqual([0, 90, 180, 270].map(at), [[0, 1], [1, 0], [0, -1], [-1, 0]]);
  assert.deepEqual(at(20), [0.34, 0.94]); assert.deepEqual(at(5), [0, 1], 'nearly straight ahead is straight ahead');
});
test('dragging far up locks the run; up and aside does not', () => {
  assert.equal(runLocks(0, -2 * R, R), true); assert.equal(runLocks(0, -R, R), false);
  assert.equal(runLocks(1.5 * R, -2 * R, R), false); assert.equal(runLocks(0, 2 * R, R), false);
});

const eye = [0, 1.6, 0], foe = { x: 0, y: 0, z: -10, alive: true };          // yaw 0 looks along -z
test('aim assist slows the view on an enemy in the crosshair, and only there', () => {
  assert.ok(aimFriction(eye, 0, -0.04, [foe], []) < 0.6);
  assert.equal(aimFriction(eye, 0.4, -0.04, [foe], []), 1, 'looking past him');
  assert.equal(aimFriction(eye, Math.PI, -0.04, [foe], []), 1, 'looking the other way');
  assert.ok(aimFriction(eye, -Math.PI / 2, -0.04, [{ ...foe, x: 10, z: 0 }], []) < 0.6, 'yaw turns the same way as the game does');
});
test('aim assist has three levels: off does nothing, mid is what the game always had, high is far stronger and catches a wider zone', () => {
  const aim = (level, yaw = 0) => aimFriction(eye, yaw, -0.04, [foe], [], level);
  assert.equal(aim('off'), 1);
  assert.equal(aim('mid'), 0.45, 'mid is the old strength');
  assert.equal(aimFriction(eye, 0, -0.04, [foe], []), aim('mid'), 'and the default');
  assert.ok(aim('high') <= aim('mid') / 2, 'high slows the view at least twice as much');
  // 10 m away: mid catches up to atan(0.7 / 10) = 4.0 degrees off the enemy, high up to atan(1.5 / 10) = 8.5 degrees
  const off = deg => (deg * Math.PI) / 180;
  assert.equal(aim('mid', off(6)), 1);
  assert.equal(aim('high', off(6)), aim('high'));
  assert.equal(aim('high', off(10)), 1, 'still a zone, not the whole screen');
  assert.equal(aim('nonsense'), aim('mid'), 'an unknown level falls back to mid');
});
test('an old settings file with aim assist true or false still means mid or off', () => {
  assert.deepEqual([true, false, 'high', 'off', undefined, 'x'].map(assistLevel), ['mid', 'off', 'high', 'off', 'mid', 'mid']);
});
test('aim assist never works through a wall or on the dead, and not from across the map', () => {
  const wall = [{ min: [-2, 0, -6], max: [2, 3, -5] }];
  assert.equal(aimFriction(eye, 0, -0.04, [foe], wall), 1);
  assert.equal(aimFriction(eye, 0, -0.04, [{ ...foe, alive: false }], []), 1);
  assert.equal(aimFriction(eye, 0, -0.01, [{ ...foe, z: -90 }], []), 1);
});
test('a rider is aimed at where he sits', () => {
  assert.ok(aimFriction(eye, 0, 0.045, [{ ...foe, riding: true }], []) < 0.6);
  assert.equal(aimFriction(eye, 0, 0.2, [foe], []), 1, 'on foot nothing is that high');
});

test('texts name the buttons on a phone, not the keys', () => {
  const cases = {
    'Hold E to plant (stand still)': 'Hold PLANT (stand still)',
    'Hold E to defuse (stand still)': 'Hold DEFUSE (stand still)',
    'E: take the Winchester Rifle': 'TAKE: the Winchester Rifle',
    'E: ride the horse · E again to get off': 'RIDE the horse',
    'Gatling: 40 rounds · E: leave it': 'Gatling: 40 rounds',
    'Gatling cooling down… · E: leave it': 'Gatling cooling down…',
    'Warm-up – waiting for the host (B: free guns)': 'Warm-up – waiting for the host (🛒 free guns)',
    'Ada challenges you to a duel – press G': 'Ada challenges you to a duel – tap ⚔',
    'Spectating Bo – click for next, F to fly': 'Spectating Bo – tap for next, 🕊 to fly',
    'Free camera – F to follow your team again': 'Free camera – 🕊 to follow your team again',
  };
  for (const [desk, phone] of Object.entries(cases)) assert.equal(touchText(desk), phone);
  assert.equal(touchText('Draw!'), 'Draw!'); assert.equal(touchText(''), '');
});

// Anything that only makes sense with a keyboard or a mouse.
const KEYS = /\b(WASD|Shift|Tab|Esc|[Rr]ight-click|[Mm]iddle|[Cc]lick|mouse|wheel|press|number)\b|\b[BCEFGHMOQRTVXZ]\b|1–4/;
test('every first-time tip has a phone version that names no key', () => {
  assert.deepEqual(Object.keys(TOUCH_TIPS).sort(), Object.keys(TIPS).sort());
  for (const [id, text] of Object.entries(TOUCH_TIPS)) { assert.doesNotMatch(text, KEYS, id); assert.doesNotMatch(text, /⚙|, \? /, `${id}: these buttons are behind the ☰ now`); }
});
test('the trail guide on a phone explains the same features with buttons', () => {
  const desk = guideContent(false), phone = guideContent(true);
  assert.deepEqual(phone.features.map(f => f[0]), desk.features.map(f => f[0]));
  for (const [name, text] of [...phone.features, ...phone.keys]) assert.doesNotMatch(text, KEYS, `${name}: ${text}`);
  for (const [name] of phone.keys) assert.doesNotMatch(name, KEYS, name);
  assert.match(desk.keys.map(k => k[0]).join(' '), /WASD/, 'a laptop still sees its keys');
});

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
test('only an iPhone in a browser is told to use the home screen: elsewhere a page can fill the screen by itself', () => {
  assert.equal(needsHomeScreen(IPHONE, false), true);
  assert.equal(needsHomeScreen(IPHONE, true), false, 'opened from the home screen there are no bars');
  assert.equal(needsHomeScreen('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36', false), false);
  assert.equal(needsHomeScreen('Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', false), false);
});

test('the home screen gets its own icon, 180 points square', () => {
  const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(page, /<link rel="apple-touch-icon" href="\/icon\.png">/);
  const png = readFileSync(new URL('../public/icon.png', import.meta.url));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [180, 180]);
});
