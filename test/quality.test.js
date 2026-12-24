import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAutoQuality, createPacer, preset } from '../public/js/quality.js';

test('the presets get cheaper from high to low', () => {
  for (const touch of [false, true]) for (const dpr of [1, 1.5, 3]) {
    const [low, medium, high] = ['low', 'medium', 'high'].map(l => preset(l, { touch, dpr }));
    assert.ok(low.ratio <= medium.ratio && medium.ratio <= high.ratio, `${touch} ${dpr}: ${low.ratio} ${medium.ratio} ${high.ratio}`);
    assert.ok(low.ratio < high.ratio || dpr === 1 && touch, 'low draws fewer pixels than high');
    assert.ok(!low.fancy && high.fancy && high.post && !medium.post && !low.post);
    assert.ok(high.art && medium.art && !low.art, 'the painted look goes only at the lowest setting, on a phone too');
    assert.ok(high.ratio <= 2 && low.ratio >= 0.6);
  }
});

test('a computer keeps shadows at medium; a phone starts without them but keeps the painted look', () => {
  assert.equal(preset('medium', { touch: false, dpr: 1 }).fancy, true);
  assert.deepEqual(preset('medium', { touch: true, dpr: 3 }), { ratio: 1.5, fancy: false, art: true, post: false, fire: 0.6, people: false });
  assert.deepEqual(preset('high', { touch: false, dpr: 1 }), { ratio: 1, fancy: true, art: true, post: true, fire: 1, people: true });
});

// Feeds `ms`-long frames for `seconds`; returns the levels it stepped to.
function run(auto, ms, seconds, from = 0) {
  const steps = [];
  for (let t = from; t < from + seconds * 1000; t += ms) { const level = auto.frame(ms, t); if (level) steps.push(level); }
  return steps;
}

test('smooth frames change nothing', () => {
  assert.deepEqual(run(createAutoQuality('high'), 16.7, 60), []);
});
test('slow frames step down from high to medium and then stop: auto never picks low by itself', () => {
  const auto = createAutoQuality('high');
  assert.deepEqual(run(auto, 40, 12), ['medium']);
  assert.deepEqual(run(auto, 40, 120, 12000), [], 'however slow it stays');
  assert.equal(auto.level(), 'medium');
  assert.deepEqual(run(createAutoQuality('medium'), 40, 60), [], 'a phone starts at medium and stays there');
});
test('a floor of low can still be asked for', () => {
  const auto = createAutoQuality('high', 'low');
  assert.deepEqual(run(auto, 40, 12), ['medium']);
  assert.deepEqual(run(auto, 40, 60, 12000), ['low']);
});
test('the first seconds are loading and do not count; a short hiccup does not either', () => {
  assert.deepEqual(run(createAutoQuality('high'), 80, 4.5), []);
  const auto = createAutoQuality('high');
  run(auto, 16.7, 20);
  assert.deepEqual(run(auto, 90, 1, 20000).concat(run(auto, 16.7, 20, 21000)), []);
});
test('a stall of seconds, as after a hidden tab, is left out', () => {
  const auto = createAutoQuality('high');
  run(auto, 16.7, 10);
  for (let t = 10000; t < 40000; t += 1000) assert.equal(auto.frame(1000, t), null);
});
test('with a frame limit of 30 the frames are meant to be long', () => {
  const auto = createAutoQuality('high');
  auto.setCap(30);
  assert.deepEqual(run(auto, 33.4, 30), []);
  assert.deepEqual(run(auto, 60, 20, 30000).slice(0, 1), ['medium']);
});

// How many frames get drawn in a second on a screen that offers `hz`.
function drawn(hz, cap, seconds = 4) {
  const pacer = createPacer(); let n = 0;
  for (let i = 0; i < hz * seconds; i++) if (pacer.due(1000 + i * 1000 / hz, cap)) n++;
  return n / seconds;
}
test('the frame limit holds on common screens, and no limit draws every frame', () => {
  assert.equal(drawn(60, 0), 60); assert.equal(drawn(144, 0), 144);
  for (const [hz, cap] of [[60, 30], [60, 60], [144, 60], [120, 60], [90, 30]]) assert.ok(Math.abs(drawn(hz, cap) - cap) <= 1, `${hz} Hz capped to ${cap}: ${drawn(hz, cap)}`);
});
