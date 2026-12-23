// The browser's half of what players notice at once: flinching, impacts, the wind vane, cheaper fire, subtitles, the dead's mark.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { flinchLean, impactLook, subtitleOf, vane } from '../public/js/logic.js';
import { LINE_ENGLISH, TEXTS } from '../public/js/sayings.js';
import { DYING, SIGHS, createAudio } from '../public/js/audio.js';
import { createHazardView } from '../public/js/hazardview.js';
import { makeCowboy, walk } from '../public/js/cowboy.js';
import { LEVELS, preset } from '../public/js/quality.js';
import { spotAhead } from '../shared/marking.js';

test('a hit cowboy is pushed away from where it came from, and stands straight again a moment later', () => {
  const at = { x: 0, z: 0 }, yaw = 0;                                   // looks along -z
  const front = flinchLean(yaw, at, [0, 1, -10], 50, 0.06), back = flinchLean(yaw, at, [0, 1, 10], 50, 0.06), left = flinchLean(yaw, at, [-10, 1, 0], 50, 0.06);
  assert.ok(front.x > 0.1, 'from ahead: thrown back'); assert.ok(back.x < -0.1, 'from behind: forward');
  assert.ok(left.z < -0.1 && Math.abs(left.x) < 1e-6, 'from the left: to the right');
  assert.ok(flinchLean(yaw, at, [0, 1, -10], 10, 0.06).x < front.x, 'a scratch less than a rifle');
  assert.deepEqual(flinchLean(yaw, at, [0, 1, -10], 50, 1), { x: 0, z: 0 });
  assert.deepEqual(flinchLean(yaw, at, null, 50, 0.06), { x: 0, z: 0 }, 'from nowhere');
  const c = makeCowboy('outlaws', 0, 0, 'revolver'); walk(c, false, 1); const straight = c.userData.upper.rotation.x;
  walk(c, false, 1.02, { lean: front }); assert.ok(c.userData.upper.rotation.x > straight + 0.1);
  walk(c, false, 1.04); assert.ok(Math.abs(c.userData.upper.rotation.x - straight) < 0.01);
});
test('what a bullet hits can be told from what flies off', () => {
  const looks = ['sand', 'wood', 'metal', 'stone'].map(impactLook);
  assert.equal(new Set(looks.map(l => JSON.stringify(l))).size, 4);
  const [sand, wood, metal, stone] = looks;
  assert.equal(sand.pieces, 0); assert.ok(sand.puffs >= 2, 'sand is all dust');
  assert.ok(metal.sparks && !metal.puffs, 'metal only sparks'); assert.ok(!wood.sparks && !stone.sparks); assert.notEqual(wood.piece, stone.piece);
  assert.deepEqual(impactLook(null), wood, 'anything else splinters');
});
test('the vane on the map points where the wind blows to', () => {
  const east = vane(0, 100, 50, 10), south = vane(Math.PI / 2, 100, 50, 10);
  assert.deepEqual(east.tip.map(Math.round), [110, 50]); assert.deepEqual(east.tail.map(Math.round), [90, 50]);
  assert.deepEqual(south.tip.map(Math.round), [100, 60], 'the map has south at the bottom, and so has z');
});
test('fire and smoke cost less on the lower settings, and smoke still hides', () => {
  const [low, medium, high] = LEVELS.map(l => preset(l, { touch: true, dpr: 2 }).fire);
  assert.ok(low < medium && medium < high && high === 1);
  const drawn = share => {
    const view = createHazardView(new THREE.Scene()); view.setDetail(share);
    view.syncClouds([{ id: 1, kind: 'fire', x: 0, y: 0, z: 0, r: 3 }]); view.update(1); const flames = view.stats().flames, glow = view.stats().glow;
    view.syncClouds([{ id: 2, kind: 'smoke', x: 0, y: 0, z: 0, r: 4.5 }]); view.update(4);
    return { flames, glow, smoke: view.stats().smoke, inside: view.smokeAt([0, 1.6, 0]) };
  };
  const full = drawn(high), some = drawn(medium), least = drawn(low);
  assert.ok(some.flames <= full.flames * 0.7 && some.flames > full.flames * 0.4); assert.ok(least.flames <= full.flames * 0.45); assert.ok(least.flames > 20);
  assert.equal(least.glow, 0); assert.ok(full.glow > 0);
  assert.ok(least.smoke >= full.smoke * 0.55, 'the hiding place stays thick'); assert.equal(least.inside, full.inside);
});
test('every recorded saying has its text and an English line, in the order of the lists they were recorded from', () => {
  const list = f => fs.readFileSync(f, 'utf8').split(/\r?\n/).filter(l => l.trim() && !l.startsWith('#'));
  const usual = list('tools/smoke-sayings.txt'), dying = list('tools/smoke-sayings-dying.txt');
  assert.deepEqual(SIGHS.map(n => TEXTS[n][0]), usual); assert.deepEqual(DYING.map(n => TEXTS[n][0]), dying);
  for (const [name, [german, english]] of Object.entries(TEXTS)) assert.ok(english.length > 3 && english !== german, name);
  assert.ok(LINE_ENGLISH.line && LINE_ENGLISH.horse);
  assert.equal(subtitleOf('Billy', 'Gönn dir.', 'Treat yourself.'), 'Billy: “Gönn dir.” – Treat yourself.');
});
test('the subtitle comes with the saying that is really played', () => {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }), node = extra => ({ connect() {}, ...extra });
  class Ctx {
    constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 100; this.destination = {}; }
    createGain() { return node({ gain: param() }); } createDynamicsCompressor() { return node({ threshold: param(), ratio: param() }); }
    createBuffer(ch, length, rate) { return { duration: length / rate, getChannelData: () => new Float32Array(length) }; }
    createWaveShaper() { return node({}); } createBiquadFilter() { return node({ Q: param(), frequency: param() }); }
    createOscillator() { return node({ frequency: param(), start() {}, stop() {} }); } createBufferSource() { return node({ playbackRate: param(), start() {} }); }
    decodeAudioData() { return Promise.resolve({ duration: 2 }); }
  }
  globalThis.window = { AudioContext: Ctx };
  const asked = []; globalThis.fetch = url => { asked.push(url); return Promise.resolve({ arrayBuffer: () => Promise.resolve(null) }); };
  const audio = createAudio(); audio.unlock();
  return new Promise(r => setTimeout(r, 20)).then(() => {
    const heard = []; audio.smoke('x', { onSay: (name, at, seconds) => heard.push([name, at, seconds]) });
    assert.equal(heard[0][0], 'smoke-line'); assert.equal(heard[0][1], 0);
    assert.ok(SIGHS.includes(heard[1][0])); assert.ok(heard[1][1] > 2, 'after the line and the drag'); assert.equal(heard[1][2], 2);
    const horse = []; audio.smoke('x', { horse: true, onSay: name => horse.push(name) }); assert.deepEqual(horse, ['smoke-horse']);
  });
});
test('a mark goes on the first thing in the line of sight, and nowhere in the sky', () => {
  const box = { min: [-1, 0, -6], max: [1, 3, -5] };
  assert.deepEqual(spotAhead([0, 1.6, 0], 0, 0, [box]).map(v => Math.round(v * 10) / 10), [0, 1.6, -5]);
  assert.equal(spotAhead([0, 1.6, 0], 0, 0.5, []), null);
  assert.ok(Math.abs(spotAhead([0, 10, 0], 0, -1, [])[1]) < 1e-6, 'the ground');
});
