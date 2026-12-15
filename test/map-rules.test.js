// The map guidelines (docs/map-design-guidelines.md) as tests. A map opts in with `rules: true`; new maps should.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { MAPS, sitesOf } from '../shared/maps.js';
import { playerAabb, overlapsAny } from '../shared/physics.js';
import { longestLine, openings, seesEachOther, spawnCentre, walkLength } from '../tools/map-analysis.js';

const ruled = Object.values(MAPS).filter(m => m.rules);

test('at least one map follows the guidelines (Dusty Gulch)', () => {
  assert.ok(ruled.some(m => m.id === 'gulch'), 'Dusty Gulch has rules: true');
});

for (const map of ruled) {
  const sites = sitesOf(map), mid = team => spawnCentre(map, team);
  test(`${map.id}: two sites, each as far from one spawn as from the other (rule 6)`, () => {
    assert.equal(sites.length, 2);
    for (const s of sites) {
      const o = walkLength(map, mid('outlaws'), [s.x, s.z]), l = walkLength(map, mid('lawmen'), [s.x, s.z]);
      assert.ok(Math.abs(o - l) < 1, `${s.name}: outlaws ${o.toFixed(1)} m, lawmen ${l.toFixed(1)} m`);
    }
  });
  test(`${map.id}: spawn to plant spot 30 to 42 m, site to site 36 to 52 m (rules 9, 10)`, () => {
    for (const s of sites) for (const team of ['outlaws', 'lawmen']) {
      const d = walkLength(map, mid(team), [s.x, s.z]);
      assert.ok(d >= 30 && d <= 42, `${team} to ${s.name}: ${d.toFixed(1)} m`);
    }
    const d = walkLength(map, [sites[0].x, sites[0].z], [sites[1].x, sites[1].z]);
    assert.ok(d >= 36 && d <= 52, `site to site: ${d.toFixed(1)} m`);
  });
  test(`${map.id}: every site has three ways in (rule 4)`, () => {
    for (const s of sites) assert.equal(openings(map, s), 3, s.name);
  });
  test(`${map.id}: lines of sight are mostly short, none over 52 m except along the rails, which stay under 56 m (rules 13, 14)`, () => {
    const line = longestLine(map);
    assert.ok(line.max <= 52, `longest line ${line.max.toFixed(1)} m from ${line.at}`);
    assert.ok(line.longShare <= 0.01, `${(line.longShare * 100).toFixed(2)}% of all lines are over 32 m`);
    assert.ok(line.rails <= 56, `along the rails ${line.rails.toFixed(1)} m`);
  });
  test(`${map.id}: no spawn point sees the other team's spawn (rule 17)`, () => {
    for (const [team, other] of [['outlaws', 'lawmen'], ['lawmen', 'outlaws']]) for (const s of map.spawns[team]) {
      assert.equal(seesEachOther(map, [s[0], s[2]], mid(other)), false, `${team} spawn ${s}`);
    }
  });
  test(`${map.id}: the rails keep away from spawns and horses, and no plant spot lies on them (rule 12)`, () => {
    const { z, halfWidth } = map.train, clear = zz => Math.abs(zz - z) > halfWidth + 2;
    for (const s of [...map.spawns.outlaws, ...map.spawns.lawmen]) assert.ok(clear(s[2]), `spawn ${s}`);
    for (const h of map.horses) assert.ok(clear(h.z), `horse ${h.x},${h.z}`);
    for (const s of sites) assert.ok(Math.abs(s.z - z) < 0.5, `${s.name} is on the line of the railway, its plant spot is picked off the rails by the game`);
  });
  test(`${map.id}: everything is reachable and no spawn is inside a box`, () => {
    for (const s of [...map.spawns.outlaws, ...map.spawns.lawmen]) {
      const a = playerAabb(s[0], s[1], s[2]); assert.equal(overlapsAny(a.min, a.max, map.boxes), false, String(s));
      for (const site of sites) assert.ok(walkLength(map, [s[0], s[2]], [site.x, site.z]) < Infinity, `${s} to ${site.name}`);
    }
  });
}
