import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createInput } from '../public/js/input.js';

const heard = {}, locks = [];
globalThis.document = { addEventListener: (type, fn) => { heard[type] = fn; }, pointerLockElement: null, exitPointerLock() {} };
globalThis.addEventListener = (type, fn) => { heard[type] = fn; };
const canvas = { addEventListener: (type, fn) => { heard['canvas-' + type] = fn; }, requestPointerLock: () => locks.push(1) };
const make = options => createInput(canvas, options);

test('a tap shorter than one input step still fires, jumps and uses once', () => {
  const input = make({ touch: true });
  for (const name of ['fire', 'jump', 'use']) { input.touch.button(name, true); input.touch.button(name, false); }
  const first = input.sample();
  assert.equal(first.fire, true); assert.equal(first.keys.j, true); assert.equal(first.use, true);
  const next = input.sample();
  assert.equal(next.fire, false); assert.equal(next.keys.j, false); assert.equal(next.use, false);
});
test('a held button stays held, and use is visible while held', () => {
  const input = make({ touch: true });
  input.touch.button('use', true); input.touch.button('alt', true);
  input.sample();
  assert.equal(input.sample().use, true); assert.equal(input.using(), true); assert.equal(input.sample().alt, true); assert.equal(input.aiming(), true);
  input.touch.button('use', false); input.touch.button('alt', false);
  assert.equal(input.sample().use, false); assert.equal(input.using(), false); assert.equal(input.aiming(), false);
});
test('the push of the stick travels with the keys', () => {
  const input = make({ touch: true });
  assert.deepEqual(input.sample().keys, { f: false, b: false, l: false, r: false, j: false, walk: false, c: false });
  input.touch.move({ x: 0.5, y: 0.8 });
  assert.deepEqual(input.sample().keys, { f: false, b: false, l: false, r: false, j: false, walk: false, c: false, x: 0.5, y: 0.8 });
  assert.equal(input.moveKeys().y, 0.8, 'the free camera flies with the stick too');
  input.touch.move({ f: true }); assert.equal(input.sample().keys.f, true, 'the locked run'); assert.equal('y' in input.sample().keys, false);
});
test('crouching stays on until the next press, a jump or a death', () => {
  const input = make({ touch: true }), low = () => input.sample().keys.c;
  input.toggleCrouch(); assert.equal(low(), true); assert.equal(input.crouched(), true); assert.equal(low(), true);
  input.toggleCrouch(); assert.equal(low(), false);
  input.toggleCrouch(); input.touch.button('jump', true); assert.equal(low(), false, 'a jump stands up'); input.touch.button('jump', false); assert.equal(low(), false);
  input.toggleCrouch(); input.stand(); assert.equal(low(), false);
});
test('swiping turns the view like the mouse does, slower through the sights', () => {
  const input = make({ touch: true });
  input.touch.turn(100, -50);
  const a = input.look(); assert.ok(a.yaw < -0.3 && a.yaw > -1, `yaw ${a.yaw}`); assert.ok(a.pitch > 0.15, `pitch ${a.pitch}`);
  assert.ok(input.takeMousePitch() > 0, 'recoil recovery knows the thumb pulled');
  input.setLook(0, 0); input.setZoomFactor(0.4); input.touch.turn(100, 0);
  assert.ok(Math.abs(input.look().yaw - a.yaw * 0.4) < 1e-9);
  input.setLook(0, 0); input.setZoomFactor(1); input.setTouchSensitivity(2); input.touch.turn(100, 0);
  assert.ok(Math.abs(input.look().yaw - a.yaw * 2) < 1e-9);
  input.touch.turn(0, -100000); assert.equal(input.look().pitch, 1.5, 'never over the top');
});
test('aim assist learns how far a finger has turned the view, and turns it further without that counting as a swipe', () => {
  const input = make({ touch: true });
  input.touch.turn(100, -50); input.touch.turn(20, 0); const { yaw, pitch } = input.look(), [dy, dp] = input.touch.swiped();
  assert.ok(Math.abs(dy - yaw) < 1e-9 && Math.abs(dp - pitch) < 1e-9, `${dy}, ${dp}`); assert.deepEqual(input.touch.swiped(), [0, 0], 'nothing is counted twice');
  input.takeMousePitch(); input.nudge(0.1, 0.02); assert.ok(Math.abs(input.look().yaw - yaw - 0.1) < 1e-9 && Math.abs(input.look().pitch - pitch - 0.02) < 1e-9);
  assert.deepEqual(input.touch.swiped(), [0, 0]); assert.equal(input.takeMousePitch(), 0, 'nor does recoil recovery take it for the thumb pulling');
  input.nudge(0, 99); assert.equal(input.look().pitch, 1.5, 'never over the top'); input.touch.turn(0, -100); assert.deepEqual(input.touch.swiped(), [0, 0], 'and a swipe against the stop turns nothing');
});
test('a mouse that drags the view on the touch page (?touch=1 on a computer) gets no help', () => {
  const input = make({ touch: true }); assert.equal(input.touch.byFinger(), true);
  input.touch.pointer('mouse'); input.touch.turn(100, 0); assert.ok(input.look().yaw < 0, 'it does turn the view'); assert.deepEqual(input.touch.swiped(), [0, 0]); assert.equal(input.touch.byFinger(), false);
  input.touch.pointer('touch'); input.touch.turn(100, 0); assert.ok(input.touch.swiped()[0] < 0); assert.equal(input.touch.byFinger(), true);
});
test('the sights button toggles, reload and whiskey go out once, weapon slots too', () => {
  const input = make({ touch: true });
  input.touch.toggleAim(); assert.equal(input.aimKey(), true); input.touch.toggleAim(); assert.equal(input.aimKey(), false);
  input.touch.reload(); input.touch.drink(); input.selectSlot(3);
  const s = input.sample(); assert.equal(s.reload, true); assert.equal(s.drink, true); assert.equal(s.slot, 3);
  const t = input.sample(); assert.equal(t.reload, false); assert.equal(t.drink, false); assert.equal(t.slot, 0);
});
test('leaving the game drops everything that was held', () => {
  const input = make({ touch: true });
  input.touch.move({ f: true }); input.touch.button('fire', true); input.touch.toggleAim(); input.sample();
  heard.blur();
  const s = input.sample();
  assert.equal(s.keys.f, false); assert.equal(s.fire, false); assert.equal(input.aimKey(), false);
});
test('a phone is never asked for the mouse; a laptop still is', () => {
  locks.length = 0;
  const phone = make({ touch: true }); heard['canvas-click'](); phone.lock(); assert.equal(locks.length, 0);
  const desk = make(); heard['canvas-click'](); desk.lock(); assert.equal(locks.length, 2);
});
