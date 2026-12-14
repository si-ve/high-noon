import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { createNav } from '../server/navmap.js';
import { materialAt } from '../public/js/soundscape.js';
import { overlapsAny, playerAabb } from '../shared/physics.js';
import { rayWorld } from '../shared/raycast.js';
import { MAPS, mapById } from '../shared/maps.js';
import { advance, FAST } from './helpers.js';

const clear = (map, x, z) => { const a = playerAabb(x, 0, z); return !overlapsAny(a.min, a.max, map.boxes); };

test('there are two maps of the same size, the town first', () => {
  assert.deepEqual(Object.keys(MAPS), ['gulch', 'mine']);
  for (const [id, map] of Object.entries(MAPS)) assert.equal(map.id, id);
  assert.deepEqual(MAPS.mine.size, MAPS.gulch.size);
  assert.equal(mapById('nowhere'), MAPS.gulch);
});
for (const [id, map] of Object.entries(MAPS)) {
  test(`${id}: eight clear spawns a side, everything reachable, no shooting from spawn to spawn`, () => {
    for (const b of map.boxes) { for (let i = 0; i < 3; i++) assert.ok(b.min[i] < b.max[i], JSON.stringify(b)); assert.match(b.color, /^#[0-9a-f]{6}$/i); }
    const nav = createNav(map), [first] = map.spawns.outlaws;
    for (const team of ['outlaws', 'lawmen']) {
      assert.equal(map.spawns[team].length, 8);
      for (const [x, , z] of map.spawns[team]) { assert.ok(clear(map, x, z), `${x},${z}`); assert.ok(nav.path([first[0], first[2]], [x, z]), `unreachable ${x},${z}`); }
    }
    assert.ok(nav.path([first[0], first[2]], [map.site.x, map.site.z - map.site.radius * 0.55]), 'site');
    // The town has always had one long lane along the street's edge; the mine has no line from spawn to spawn at all.
    const middle = list => [[list.reduce((s, p) => s + p[0], 0) / list.length, 0, list.reduce((s, p) => s + p[2], 0) / list.length]];
    const [from, to] = id === 'gulch' ? [middle(map.spawns.outlaws), middle(map.spawns.lawmen)] : [map.spawns.outlaws, map.spawns.lawmen];
    for (const [ax, , az] of from) for (const [bx, , bz] of to) {
      const d = Math.hypot(bx - ax, bz - az);
      assert.ok(rayWorld([ax, 1.6, az], [(bx - ax) / d, 0, (bz - az) / d], map.boxes, d) < d, `${ax},${az} sees ${bx},${bz}`);
    }
  });
  test(`${id}: the two duel spots are clear and see each other`, () => {
    const [[ax, az], [bx, bz]] = map.duel;
    assert.ok(clear(map, ax, az) && clear(map, bx, bz));
    const d = Math.hypot(bx - ax, bz - az);
    assert.ok(d <= 20 && rayWorld([ax, 1.6, az], [(bx - ax) / d, 0, (bz - az) / d], map.boxes, d) >= d - 1e-6);
  });
}
test('the mine is made of rock and has neither train nor Gatling', () => {
  const { mine } = MAPS, rock = mine.boxes.find(b => b.kind === 'rock');
  assert.equal(materialAt([rock.min[0], 0.5, (rock.min[2] + rock.max[2]) / 2], [rock]), 'stone');
  assert.equal(mine.train, undefined); assert.equal(mine.gatlings, undefined);
  assert.ok(mine.boxes.some(b => b.kind === 'keg'));
});
test('the host picks the map in the lobby and everybody moves there', () => {
  const g = new Game({ config: FAST, rng: () => 0.5 }); const a = g.addPlayer('A').player; const bot = g.addBot('lawmen').player;
  assert.equal(g.snapshotFor(a.id).map, 'gulch');
  g.blownKegs.add(0); a.x = 0; bot.brain.path = [[0, 0]];
  assert.deepEqual(g.setConfig({ map: 'moon' }), { ok: false, reason: 'invalid' });
  assert.deepEqual(g.setConfig({ map: 'mine' }), { ok: true });
  assert.equal(g.snapshotFor(a.id).map, 'mine'); assert.equal(g.gatlings.length, 0); assert.equal(g.blownKegs.size, 0); assert.equal(bot.brain.path, null);
  assert.ok(MAPS.mine.spawns[a.team].some(([x, , z]) => x === a.x && z === a.z), 'respawned at a mine spawn');
  g.startMatch();
  assert.deepEqual(g.setConfig({ map: 'gulch', roundTime: 90 }), { ok: false, reason: 'not-in-lobby' });
  assert.equal(g.snapshotFor(a.id).map, 'mine'); assert.notEqual(g.cfg.roundTime, 90);
});
test('computer players fight it out in the mine', () => {
  let seed = 11; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const g = new Game({ config: { ...FAST, roundTime: 120, roundsToWin: 3 }, map: MAPS.mine, rng });
  for (let i = 0; i < 8; i++) g.addBot(i % 2 ? 'lawmen' : 'outlaws');
  g.startMatch(); advance(g, 90);
  const events = g.drainEvents();
  assert.ok(events.filter(e => e.type === 'kill').length > 3, 'nobody died'); assert.ok(events.some(e => e.type === 'roundWon'), 'no round ended');
});
