import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { createNav } from '../server/navmap.js';
import { materialAt } from '../public/js/soundscape.js';
import { inWater, movePlayer, overlapsAny, playerAabb } from '../shared/physics.js';
import { rayWorld } from '../shared/raycast.js';
import { MAPS, mapById } from '../shared/maps.js';
import { sitesOf } from '../shared/sites.js';
import { advance, FAST } from './helpers.js';

const clear = (map, x, z) => { const a = playerAabb(x, 0, z); return !overlapsAny(a.min, a.max, map.boxes); };

test('there are five maps, the town first and its V2 next; the creek is twice as long and twice as wide, the mission is the small one', () => {
  assert.deepEqual(Object.keys(MAPS), ['gulch', 'gulch2', 'mine', 'creek', 'mission']);
  const area = m => (m.size.maxX - m.size.minX) * (m.size.maxZ - m.size.minZ); assert.ok(area(MAPS.mission) < area(MAPS.gulch) * 0.75, 'for four to eight people');
  assert.deepEqual(MAPS.creek.size, { minX: -80, maxX: 80, minZ: -60, maxZ: 60 });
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
    for (const s of sitesOf(map)) assert.ok(nav.path([first[0], first[2]], [s.x, s.z - s.radius * 0.55]), `site ${s.id}`);
    // The town has always had one long lane along the street's edge; the mine has no line from spawn to spawn at all.
    const middle = list => [[list.reduce((s, p) => s + p[0], 0) / list.length, 0, list.reduce((s, p) => s + p[2], 0) / list.length]];
    const [from, to] = id.startsWith('gulch') ? [middle(map.spawns.outlaws), middle(map.spawns.lawmen)] : [map.spawns.outlaws, map.spawns.lawmen];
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
test('the creek: wading is slow, the bridges are dry, and the computer players fight it out there too', () => {
  const { creek } = MAPS, g = new Game({ config: FAST, map: creek, rng: () => 0.5 }), a = g.addPlayer('A').player;
  const run = (x, z) => { Object.assign(a, { x, y: 0, z, vx: 0, vy: 0, vz: 0, onGround: true }); const from = a.x; for (let i = 0; i < 30; i++) movePlayer(a, { f: false, b: false, l: false, r: true, j: false }, 0, 1 / 30, creek.boxes); return Math.abs(a.x - from); };
  const dry = run(-60, 45), wet = run(4, 31.5), bridge = run(-12, 0);
  assert.ok(inWater(creek.water, 6, 31.5) && !inWater(creek.water, -11, 0) && !inWater(creek.water, 0, 0), 'water, bridge, island');
  assert.ok(wet < dry * 0.65 && wet > dry * 0.4, `${wet} of ${dry}`); assert.ok(Math.abs(bridge - dry) < 0.2, `bridge ${bridge}`);
  let seed = 5; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const m = new Game({ config: { ...FAST, roundTime: 150, roundsToWin: 3 }, map: creek, rng });
  for (let i = 0; i < 8; i++) m.addBot(i % 2 ? 'lawmen' : 'outlaws');
  m.startMatch(); advance(m, 150);
  const events = m.drainEvents();
  assert.ok(events.filter(e => e.type === 'kill').length > 3, 'nobody died'); assert.ok(events.some(e => e.type === 'roundWon'), 'no round ended');
});
test('the creek: computer players keep their feet dry and take the bridges', () => {
  const { creek } = MAPS, nav = createNav(creek), dryPath = (from, to) => {
    const path = nav.path(from, to); assert.ok(path, 'no way'); let at = from;
    for (const next of path) { for (let s = 0; s <= 20; s++) { const x = at[0] + (next[0] - at[0]) * s / 20, z = at[1] + (next[1] - at[1]) * s / 20; assert.ok(!inWater(creek.water, x, z), `wet at ${x.toFixed(1)},${z.toFixed(1)}`); } at = next; }
  };
  dryPath([-66, 5], [0, 3]); dryPath([66, -5], [0, -3]);                    // fort to the island
  dryPath([-40, 30], [40, 30]); dryPath([-30, -50], [30, -50]); dryPath([-66, 5], [66, -5]);   // bank to bank
  assert.ok(nav.path([6, 31.5], [-40, 30]), 'out of the water again');
  let seed = 3; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const g = new Game({ config: { ...FAST, roundTime: 150, roundsToWin: 9 }, map: creek, rng });
  for (let i = 0; i < 8; i++) g.addBot(i % 2 ? 'lawmen' : 'outlaws');
  g.startMatch(); let wet = 0, alive = 0;
  for (let t = 0; t < 30 * 120; t++) { g.tick(); for (const p of g.players.values()) if (p.alive) { alive++; if (inWater(creek.water, p.x, p.z)) wet++; } }
  assert.ok(wet < alive * 0.02, `${wet} of ${alive} ticks in the water`);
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

test('the path search keeps its tables between calls and still answers the same every time', () => {
  const map = MAPS.gulch, nav = createNav(map), a = [map.spawns.outlaws[0][0], map.spawns.outlaws[0][2]], b = [map.spawns.lawmen[0][0], map.spawns.lawmen[0][2]];
  const first = nav.path(a, b);
  assert.ok(first && first.length > 1);
  for (let i = 0; i < 5; i++) { nav.path(b, a); nav.path(a, [map.sites[0].x, map.sites[0].z]); assert.deepEqual(nav.path(a, b), first); }
});

test('wheel ruts lie inside their map and no rut lies on the rails or inside a building', () => {
  for (const map of Object.values(MAPS)) {
    for (const line of map.ruts ?? []) for (const [x, z] of line) {
      assert.ok(x >= map.size.minX && x <= map.size.maxX && z >= map.size.minZ && z <= map.size.maxZ, `${map.id}: rut point ${x},${z} outside`);
      if (map.train) assert.ok(Math.abs(z - map.train.z) > map.train.halfWidth + 1, `${map.id}: rut on the rails at ${x},${z}`);
      assert.ok(!(map.interiors ?? []).some(r => x > r.min[0] && x < r.max[0] && z > r.min[2] && z < r.max[2]), `${map.id}: rut inside a building at ${x},${z}`);
    }
  }
  assert.ok(MAPS.gulch.ruts.length > 0 && !MAPS.mine.ruts);
});

test('the town says where its piano, horses and tumbleweeds are, and weeds roll in free corridors', () => {
  const { ambient } = MAPS.gulch;
  assert.ok(ambient.piano && ambient.horses.length === 4 && ambient.weeds.length > 0);
  for (const w of ambient.weeds) {
    assert.ok(w.x1 - w.x0 > 10);
    for (let x = w.x0; x <= w.x1; x += 0.5) assert.ok(!overlapsAny([x - 0.4, 0.1, w.z - 0.4], [x + 0.4, 0.9, w.z + 0.4], MAPS.gulch.boxes), `weed lane z ${w.z} blocked at x ${x}`);
  }
  assert.ok(!MAPS.mine.ambient, 'the mine has nothing of it');
  for (const w of MAPS.creek.ambient.weeds) assert.ok(w.x0 >= MAPS.creek.size.minX && w.x1 <= MAPS.creek.size.maxX);
});

// ---- Dusty Gulch V2: one horse a side in the open, and Gatling guns that rest pointing at the middle of the map ----
test('gulch2 has one horse for each team, in the open and not at a wall, and nothing grazing', () => {
  const map = MAPS.gulch2;
  assert.equal(map.horses.length, 2);
  assert.deepEqual(map.horses.map(h => Math.sign(h.z)).sort(), [-1, 1], 'one in the north court, one in the south');
  assert.equal(map.ambient.horses.length, 2);
  assert.deepEqual(map.ambient.idleHorses, []);
  for (const h of map.horses) {
    const body = { min: [h.x - 0.4, 0.55, h.z - 1.1], max: [h.x + 0.4, 1.5, h.z + 1.1] };
    assert.ok(!overlapsAny(body.min, body.max, map.boxes), `the horse at ${h.x},${h.z} stands in something`);
    for (const dz of [-1, 1]) for (const dx of [-1, 1]) assert.ok(clear(map, h.x + dx * 2.5, h.z + dz * 2.5), `a wall within 2.5 m of the horse at ${h.x},${h.z}`);
    assert.ok(map.spawns.outlaws.concat(map.spawns.lawmen).every(([x, , z]) => Math.hypot(x - h.x, z - h.z) >= 3), 'a spawn too close to the horse');
  }
  assert.equal(MAPS.gulch.horses.length, 4, 'the first Gulch keeps its four');
});
test('gulch2: every Gatling gun rests pointing at the middle of the map, a little down', () => {
  for (const g of MAPS.gulch2.gatlings) {
    const forward = [-Math.sin(g.yaw), -Math.cos(g.yaw)], toMiddle = [-g.x, -g.z], d = Math.hypot(...toMiddle);
    assert.ok(Math.abs(forward[0] * toMiddle[0] / d + forward[1] * toMiddle[1] / d - 1) < 1e-9, `gun at ${g.x},${g.z} looks elsewhere`);
    assert.ok(g.pitch < 0 && g.pitch > -0.5, 'down at the street, not at the ground');
  }
  assert.ok(MAPS.gulch.gatlings.every(g => g.yaw === undefined), 'the first Gulch keeps the old rest');
});
test('San Perdido: the flat roof of the terrace is reached over steps nobody has to be a horse to climb, and the way down hurts nobody', () => {
  const { mission } = MAPS, nav = createNav(mission);
  for (const side of [-1, 1]) {
    const top = mission.boxes.filter(b => b.terrace && Math.sign(b.min[2] + b.max[2]) === side); assert.ok(top.length, 'a terrace on this side');
    const steps = mission.boxes.filter(b => b.step && Math.sign(b.min[2] + b.max[2]) === side).map(b => b.max[1]).sort((a, b) => a - b);
    let at = 0; for (const h of [...steps, top[0].max[1]]) { assert.ok(h - at <= 1, `a step of ${(h - at).toFixed(2)} m`); at = h; }
    assert.ok(top[0].max[1] <= 2.5, 'a jump down of at most 2.5 m');
  }
  assert.ok(nav.path([0, -20], [0, 20]), 'and the middle goes through');
});
for (const id of ['gulch', 'mission', 'mine']) test(`${id}: a computer player that goes round the houses never makes for a spawn, the enemy's or its own`, () => {
  const map = MAPS[id]; let seed = 11; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const g = new Game({ config: { ...FAST, roundTime: 30, roundsToWin: 99 }, map, rng }), ways = new Map();
  for (let i = 0; i < 8; i++) g.addBot(i % 2 ? 'lawmen' : 'outlaws');
  g.startMatch();
  for (let t = 0; t < 30 * 120; t++) { g.tick(); for (const p of g.players.values()) for (const v of p.brain.vias ?? []) ways.set(v.join(), v); }
  assert.ok(ways.size, 'somebody goes round');
  const middle = list => [list.reduce((s, p) => s + p[0], 0) / list.length, list.reduce((s, p) => s + p[2], 0) / list.length];
  for (const team of ['outlaws', 'lawmen']) { const [x, z] = middle(map.spawns[team]); for (const v of ways.values()) assert.ok(Math.hypot(v[0] - x, v[1] - z) > 10, `${v} is ${team} spawn`); }
});
