import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio, SHOTS } from '../public/js/audio.js';
import { WEAPONS } from '../shared/weapons.js';

test('every gun has a bang of its own, and the silent one has none', () => {
  for (const w of Object.values(WEAPONS)) {
    if (w.kind === 'hitscan' && !w.silent) assert.ok(SHOTS[w.id], w.id);
    if (w.silent) assert.equal(SHOTS[w.id], undefined, w.id);
  }
});
test('smoke, fire and traps can be called without a sound card', () => {
  const audio = createAudio();
  for (const kind of ['blast', 'smoke', 'fire']) audio.cloud(kind, 5);
  audio.trap(true, 5); audio.trap(false, 5);
});
