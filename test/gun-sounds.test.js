import { test } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SHOTS } from '../public/js/audio.js';
import { FAR_TAKE, TAKES, onsetOf, takeNames, takesFor } from '../public/js/gunsounds.js';

test('every gun that is heard has recordings, near and far, two of each, and they are small', () => {
  assert.deepEqual(Object.keys(TAKES).sort(), Object.keys(SHOTS).sort());
  let bytes = 0; for (const n of takeNames()) { const f = new URL(`../public/sounds/${n}.mp3`, import.meta.url); assert.ok(fs.existsSync(f), n); bytes += fs.statSync(f).size; }
  assert.ok(bytes < 700_000, `${bytes} bytes for a phone to fetch`); assert.equal(new Set(takeNames()).size, takeNames().length, 'no file twice');
  const credits = fs.readFileSync(new URL('../public/sounds/CREDITS.md', import.meta.url), 'utf8'); assert.match(credits, /Free Firearm Sound Library/); assert.match(credits, /CC0/);
});
test('close by it is the near take, far away the far one, and in between a bit of both', () => {
  const at = d => Object.fromEntries(takesFor('rifle', d, () => 0).map(t => [t.name.replace(/\d$/, ''), t.part]));
  assert.deepEqual(at(0), { 'gun-rifle-n': 1 }); assert.deepEqual(at(FAR_TAKE + 5), { 'gun-rifle-f': 1 });
  const mid = at(FAR_TAKE * 0.6); assert.ok(mid['gun-rifle-n'] > 0.1 && mid['gun-rifle-f'] > 0.1); assert.ok(Math.abs(mid['gun-rifle-n'] ** 2 + mid['gun-rifle-f'] ** 2 - 1) < 1e-9, 'as loud as either alone');
  assert.equal(takesFor('knife', 0), null); assert.equal(takesFor('bow', 0), null);
});
test('the same gun does not sound the same twice, and the big revolver is deeper than the small one', () => {
  const pitch = r => takesFor('revolver', 0, () => r)[0].rate; assert.notEqual(pitch(0.1), pitch(0.9)); assert.ok(Math.abs(pitch(0) - pitch(1)) < 0.12, 'but nearly');
  assert.notEqual(takesFor('revolver', 0, () => 0)[0].name, takesFor('revolver', 0, () => 0.9)[0].name);
  assert.ok(takesFor('walker', 0, () => 0.5)[0].rate < takesFor('revolver', 0, () => 0.5)[0].rate - 0.1);
});
test('the silence that packing puts before a shot is skipped, so the shot does not lag behind the flash', () => {
  const data = new Float32Array(4410); for (let i = 1200; i < 4410; i++) data[i] = i % 2 ? 0.8 : -0.8; data[300] = 0.004;
  assert.ok(Math.abs(onsetOf(data, 44100) - 1200 / 44100) < 0.0015); assert.equal(onsetOf(new Float32Array(100), 44100), 0);
});
