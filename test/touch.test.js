import { test } from 'node:test'; import assert from 'node:assert/strict';
import { isTouchMode, needsHomeScreen, runLocks, stickPush, touchText } from '../public/js/touch.js';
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
