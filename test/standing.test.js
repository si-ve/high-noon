import { test } from 'node:test'; import assert from 'node:assert/strict';
import { standingBoxes } from '../shared/standing.js';
import { MAPS } from '../shared/maps.js';
import { kegBoxes, blowKeg } from '../server/kegs.js';
import { movePlayer } from '../shared/physics.js';
import { Game } from '../server/game.js';
import { FAST } from './helpers.js';

const keys = f => ({ f, b: false, l: false, r: false, jump: false });

test('a blown keg leaves the box list, the others and the water stay', () => {
  const map = MAPS.gulch, all = kegBoxes(map);
  assert.ok(all.length >= 2, 'the test needs a map with kegs');
  assert.equal(standingBoxes(map.boxes, []), map.boxes);
  const left = standingBoxes(map.boxes, [1]);
  assert.equal(left.length, map.boxes.length - 1);
  assert.ok(left.includes(all[0]) && !left.includes(all[1]));
  assert.equal(left.water, map.boxes.water);
  assert.equal(standingBoxes(map.boxes, [1]), left, 'the same answer is kept while nothing changes');
});

test('you can walk through the place where a keg stood once it has blown', () => {
  const g = new Game({ config: FAST, map: MAPS.gulch }), keg = kegBoxes(g.map)[0];
  const cx = (keg.min[0] + keg.max[0]) / 2, cz = (keg.min[2] + keg.max[2]) / 2;
  const walk = () => {
    const body = { x: keg.min[0] - 1.5, y: 0, z: cz, vx: 0, vy: 0, vz: 0, onGround: true, riding: false };
    for (let i = 0; i < 90; i++) movePlayer(body, keys(true), -Math.PI / 2, 1 / 30, g.boxes);
    return body.x;
  };
  assert.ok(g.boxes.includes(keg));
  assert.ok(walk() < cx, 'blocked by the standing keg');
  blowKeg(g, 0, null);
  assert.ok(!g.boxes.includes(keg), 'gone for the server');
  assert.ok(walk() > keg.max[0], 'walks on through where it stood');
  g.blownKegs.clear();
  assert.ok(g.boxes.includes(keg), 'back after the round');
});
