import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createAudio } from '../public/js/audio.js';

// Just enough WebAudio to see how long each noise burst is asked to play.
const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
const node = extra => ({ connect() {}, ...extra });
const started = [];
class FakeContext {
  constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 100; this.destination = {}; }
  createGain() { return node({ gain: param() }); }
  createDynamicsCompressor() { return node({ threshold: param(), ratio: param() }); }
  createBuffer(ch, length, rate) { return { duration: length / rate, getChannelData: () => new Float32Array(length) }; }
  createWaveShaper() { return node({}); }
  createBiquadFilter() { return node({ Q: param(), frequency: param() }); }
  createOscillator() { return node({ frequency: param(), start() {}, stop() {} }); }
  createBufferSource() { const s = node({ buffer: null, loop: false, playbackRate: param(), start(when, offset, duration) { started.push({ s, offset, duration }); } }); return s; }
}

test('noise bursts longer than the noise buffer loop instead of cutting off (big explosion rumble)', () => {
  globalThis.window = { AudioContext: FakeContext };
  const audio = createAudio(); audio.unlock(); audio.bigExplosion();
  assert.ok(started.some(b => b.duration > 3), 'the long rumble was started');
  for (const b of started) assert.ok(b.s.loop || b.offset + b.duration <= b.s.buffer.duration, `burst of ${b.duration}s from ${b.offset}s stops at the buffer end`);
});

test('a tap wakes sound that the phone had interrupted, and the music can use the same context', () => {
  let resumed = 0;
  class Interrupted extends FakeContext { resume() { resumed++; } }
  globalThis.window = { AudioContext: Interrupted };
  const audio = createAudio();
  assert.equal(audio.context(), null, 'no context before the first tap');
  audio.unlock(); audio.context().state = 'interrupted'; audio.unlock();
  assert.equal(resumed, 1);
});
test('the smoker\'s clips are loaded a few at a time, the next ones when some were played, and played ones are let go', async () => {
  const asked = []; class Ctx extends FakeContext { constructor() { super(); this.state = 'running'; } decodeAudioData() { return Promise.resolve({ duration: 1, sampleRate: 100, getChannelData: () => new Float32Array(1) }); } }
  let guns = 0; const real = globalThis.fetch; globalThis.window = { AudioContext: Ctx }; globalThis.fetch = async url => { if (url.includes('/gun-')) guns++; else asked.push(url); return { arrayBuffer: async () => new ArrayBuffer(1) }; };
  try {
    const settle = () => new Promise(r => setTimeout(r, 5)), audio = createAudio(); audio.unlock(); await settle();
    assert.ok(asked.length <= 8, `${asked.length} clips on the first tap`); assert.ok(asked.includes('sounds/smoke-line.mp3')); assert.ok(asked.some(u => u.includes('smoke-dying')));
    const before = asked.length; audio.smoke('x'); await settle(); assert.equal(asked.length, before + 1, 'one played, one more loaded');
    for (let i = 0; i < 60; i++) { audio.smoke('x'); await settle(); } assert.equal(new Set(asked.filter(u => u.includes('smoke-ahh'))).size, 55, 'every saying had its turn'); assert.ok(audio.clipsHeld() - guns <= 9, `held: ${audio.clipsHeld()}`); assert.equal(guns, 32, 'the guns once, and they stay');
  } finally { globalThis.fetch = real; }
});
