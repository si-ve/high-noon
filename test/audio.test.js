import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createAudio } from '../public/js/audio.js';

// Just enough WebAudio to see how long each noise burst is asked to play.
const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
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
  createBufferSource() { const s = node({ buffer: null, loop: false, start(when, offset, duration) { started.push({ s, offset, duration }); } }); return s; }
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
