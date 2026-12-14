import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { createNav } from '../server/navmap.js';
import { createInterpolator } from '../public/js/interpolation.js';
import { MAP } from '../shared/map.js';
import { place, FAST } from './helpers.js';

function seeded(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function warmup() {
  const g = new Game({ config: FAST, rng: seeded(7) });
  const a = g.addPlayer('A').player, b = g.addPlayer('B').player;
  place(a, -34, -2); g.tick();
  return { g, a, b };
}
const kill = (g, a, b) => { g.applyDamage(a, b, 999, false, 'revolver'); g.tick(); };

test('warm-up: whoever is shot is back with the very next update', () => {
  const { g, a, b } = warmup();
  g.applyDamage(a, b, 999, false, 'revolver'); assert.equal(b.alive, false);
  g.tick();
  assert.equal(b.alive, true); assert.equal(b.hp, 100);
});
test('warm-up: the dead come back all over town, never inside a wall', () => {
  const { g, a, b } = warmup(), nav = createNav(MAP), spots = [];
  for (let i = 0; i < 40; i++) {
    kill(g, a, b);
    assert.ok(nav.walkable(b.x, b.z), `stuck at ${b.x}, ${b.z}`); assert.equal(b.y, 0);
    spots.push([b.x, b.z]);
  }
  assert.ok(new Set(spots.map(String)).size > 30, 'not the same few places');
  assert.ok(spots.some(([x]) => x < -15) && spots.some(([x]) => x > 15), 'both ends of town');
});
test('warm-up: nobody comes back right next to somebody', () => {
  const { g, a, b } = warmup();
  for (let i = 0; i < 40; i++) {
    kill(g, a, b);
    assert.equal(b.alive, true);
    assert.ok(Math.hypot(b.x - a.x, b.z - a.z) >= 8, `${Math.hypot(b.x - a.x, b.z - a.z)} m away`);
  }
});
test('a cowboy who respawns does not slide across the map on screen', () => {
  const P = (x, alive) => ({ id: 1, team: 'outlaws', alive, x, y: 0, z: 0, yaw: 0, pitch: 0 });
  const it = createInterpolator(0); it.push(0, [P(0, false)], 0); it.push(100, [P(30, true)], 100);
  assert.deepEqual([it.sample(50).get(1).x, it.sample(50).get(1).alive], [0, false]);
  assert.deepEqual([it.sample(100).get(1).x, it.sample(100).get(1).alive], [30, true]);
});
