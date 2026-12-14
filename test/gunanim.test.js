import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createGunAnim } from '../public/js/gunanim.js';

const idle = { weapon: 'revolver', reloading: false, rounds: 0, moving: 0, yawRate: 0, pitchRate: 0, aiming: false };
// Runs the animation in 60 Hz steps and returns every pose.
function run(anim, seconds, state = {}) {
  const out = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) out.push(anim.update(1 / 60, { ...idle, ...state }));
  return out;
}
const settled = (state = {}) => { const a = createGunAnim(); run(a, 1, state); return a; };
const casings = poses => poses.reduce((n, p) => n + p.eject, 0);

test('a drawn gun comes up from below', () => {
  const a = settled(), rest = run(a, 0.02)[0].pos[1];
  const poses = run(a, 0.5, { weapon: 'rifle' });
  assert.ok(poses[0].pos[1] < rest - 0.15, 'starts low'); assert.ok(Math.abs(poses.at(-1).pos[1] - rest) < 0.01, 'ends at rest');
});
test('a revolver shot turns the cylinder one chamber and drops the hammer', () => {
  const a = settled(), before = run(a, 0.02)[0];
  a.shot('revolver');
  const poses = run(a, 0.6), after = poses.at(-1);
  assert.ok(Math.abs(after.cylinder - before.cylinder - Math.PI / 3) < 1e-6);
  assert.ok(poses[0].hammer > before.hammer + 0.3, 'hammer falls'); assert.ok(Math.abs(after.hammer - before.hammer) < 0.01, 'and is cocked again');
  assert.ok(poses.some(p => p.pos[2] > before.pos[2] + 0.05), 'kicks back'); assert.equal(casings(poses), 0);
});
test('the rifle lever cycles after a shot and throws out one shell', () => {
  const a = settled({ weapon: 'rifle' });
  a.shot('rifle');
  const poses = run(a, 1, { weapon: 'rifle' });
  assert.ok(Math.max(...poses.map(p => p.lever)) > 0.6, 'lever opens'); assert.ok(poses.at(-1).lever < 0.01, 'and closes');
  assert.equal(casings(poses), 1);
});
test('the shotgun breaks open, drops two shells, takes two in and closes', () => {
  const a = settled({ weapon: 'shotgun' });
  const poses = run(a, 2.6, { weapon: 'shotgun', reloading: true, reloadTime: 2.6, rounds: 2 });
  assert.ok(Math.min(...poses.map(p => p.barrels)) < -0.5, 'opens'); assert.equal(casings(poses), 2);
  assert.ok(poses.some(p => p.shells), 'new shells show'); assert.ok(Math.abs(run(a, 0.3, { weapon: 'shotgun' }).at(-1).barrels) < 0.01, 'closed');
});
test('reloading, the other hand brings one round at a time', () => {
  for (const [weapon, rounds, reloadTime] of [['revolver', 6, 2.2], ['revolver', 2, 2.2], ['rifle', 4, 3]]) {
    const a = settled({ weapon });
    const poses = run(a, reloadTime, { weapon, reloading: true, reloadTime, rounds });
    assert.ok(poses.slice(5).every(p => p.leftHand.visible));
    let pushes = 0, inside = false;
    for (const p of poses) { if (!inside && p.leftHand.push > 0.9) { pushes++; inside = true; } else if (p.leftHand.push < 0.5) inside = false; }
    assert.equal(pushes, rounds, `${weapon} with ${rounds}`);
  }
});
test('the gun bobs while walking and is still when standing', () => {
  const still = run(settled(), 1).map(p => p.pos[1]);
  assert.ok(Math.max(...still) - Math.min(...still) < 0.004);
  const walking = run(settled(), 1, { moving: 1 }).map(p => p.pos[1]);
  assert.ok(Math.max(...walking) - Math.min(...walking) > 0.015);
});
test('turning makes the gun trail behind, and it settles again', () => {
  const a = settled(), rest = run(a, 0.02)[0].pos[0];
  assert.ok(run(a, 0.3, { yawRate: 3 }).at(-1).pos[0] > rest + 0.02, 'turning left leaves it to the right');
  assert.ok(Math.abs(run(a, 1).at(-1).pos[0] - rest) < 0.003);
});
test('aiming brings the gun to the middle of the view', () => {
  assert.ok(Math.abs(run(settled(), 0.5, { aiming: true }).at(-1).pos[0]) < 0.005);
});
test('a knife swing and a dynamite throw move the arm and come back', () => {
  for (const weapon of ['knife', 'dynamite']) {
    const a = settled({ weapon }), rest = run(a, 0.02, { weapon })[0];
    a.shot(weapon);
    const poses = run(a, 0.8, { weapon });
    assert.ok(poses.some(p => Math.abs(p.rot[0] - rest.rot[0]) > 0.4 || Math.abs(p.pos[2] - rest.pos[2]) > 0.15), weapon);
    assert.ok(Math.abs(poses.at(-1).pos[2] - rest.pos[2]) < 0.01);
  }
});
