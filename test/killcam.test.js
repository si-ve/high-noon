import { test } from 'node:test'; import assert from 'node:assert/strict';
import { REPLAY, WAIT, createKillcam } from '../public/js/killcam.js';

const at = (x, extra = {}) => ({ x, y: 0, z: 0, yaw: 0, pitch: 0, alive: true, ...extra });
// Everybody walks along x at 1 m a second; player 1 is me and dies at 5000 ms.
function record(cam, { until = 9000, died = 5000, killer = 2 } = {}) {
  let first = null, last = null, shots = 0; const seen = [];
  for (let t = 0; t <= until; t += 16) {
    cam.note(t, new Map([[1, at(t / 1000, { alive: t < died })], [2, at(10 + t / 1000)]]));
    if (Math.abs(t - (died - 100)) < 8) cam.shot(t, { id: 2, from: [0, 0, 0], ends: [[1, 1, 1]] });
    if (t >= died && t < died + 16) cam.died(t, killer);
    const v = cam.view(t); if (v) { first ??= t; last = t; shots += v.shots.length; seen.push([t, v]); }
  }
  return { first, last, shots, seen };
}
test('after a death the last moments are shown again through the eyes of whoever did it', () => {
  const { first, last, seen, shots } = record(createKillcam());
  assert.ok(Math.abs(first - (5000 + WAIT)) < 40, `starts ${first}`); assert.ok(last - first <= REPLAY + 40 && last - first > REPLAY - 60, `lasts ${last - first}`);
  const [t0, v0] = seen[0]; assert.equal(v0.killer, 2); assert.ok(v0.players.get(2).x < 10 + 5 - 1.5, 'from before the death'); assert.equal(v0.players.get(1).alive, true, 'I still stand');
  assert.equal(seen.at(-1)[1].players.get(1).alive, false, 'and fall at the end'); assert.equal(shots, 1, 'the shot is fired again, once'); assert.ok(t0);
});
test('no replay without a killer, by one’s own hand, or of somebody who was not in sight of the record', () => {
  for (const killer of [null, 1, 99]) { const cam = createKillcam(); let any = false; for (let t = 0; t < 8000; t += 16) { cam.note(t, new Map([[1, at(0)], [2, at(5)]])); if (t >= 5000 && t < 5016) cam.died(t, killer, 1); any ||= !!cam.view(t); } assert.equal(any, false, String(killer)); }
});
test('it can be stopped, and does not come back by itself', () => {
  const cam = createKillcam(); let after = 0;
  for (let t = 0; t < 9000; t += 16) { cam.note(t, new Map([[1, at(0)], [2, at(5)]])); if (t >= 5000 && t < 5016) cam.died(t, 2, 1); const v = cam.view(t); if (t > 6200) { cam.stop(); if (t > 6220 && v) after++; } }
  assert.equal(after, 0); assert.equal(cam.on(), false);
});
test('the record does not grow', () => { const cam = createKillcam(); for (let t = 0; t < 60000; t += 5) cam.note(t, new Map([[1, at(0)]])); assert.ok(cam.size() < 220, String(cam.size())); });
