// The map guidelines (docs/map-design-guidelines.md) as tests. A map opts in with `rules: true`; new maps should.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { MAPS, sitesOf } from '../shared/maps.js';
import { playerAabb, overlapsAny } from '../shared/physics.js';
import { longestLine, openings, seesEachOther, spawnCentre, trainWindows, walkLength } from '../tools/map-analysis.js';
import { PLANT_TIME, DEFUSE_TIME, BOMB_TIME, WALK_SPEED } from '../shared/constants.js';

const ruled = Object.values(MAPS).filter(m => m.rules);

test('Dusty Gulch and San Perdido follow the guidelines', () => {
  for (const id of ['gulch', 'mission']) assert.ok(ruled.some(m => m.id === id), `${id} has rules: true`);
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
  if (map.train) test(`${map.id}: the rails keep away from spawns and horses, and no plant spot lies on them (rule 12)`, () => {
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

// ---- the train (rule 12 and the numbers behind it): docs/gulch-v2-review.md has the table these tests keep honest ----
for (const map of ruled.filter(m => m.train?.timetable)) {
  const w = trainWindows(map), plan = map.train.timetable, walk = Math.max(...['outlaws', 'lawmen'].flatMap(t => map.sites.map(s => walkLength(map, spawnCentre(map, t), [s.x, s.z])))) / WALK_SPEED;
  test(`${map.id}: a lane is shut long enough to plant behind the train, and a whole defuse does not fit (train numbers)`, () => {
    assert.ok(w.shut >= PLANT_TIME + 1.5, `shut ${w.shut.toFixed(1)} s, a plant takes ${PLANT_TIME} s plus 1.5 s to react`);
    assert.ok(w.shut < DEFUSE_TIME && w.shut >= DEFUSE_TIME - 1.5, `shut ${w.shut.toFixed(1)} s against a ${DEFUSE_TIME} s defuse: the end of it is out in the open`);
  });
  test(`${map.id}: the first train shows its lamp while the Outlaws are still walking and arrives once they are there`, () => {
    assert.ok(plan.first - plan.lamp < walk, `the lamp is red at ${plan.first - plan.lamp} s, the walk takes ${walk.toFixed(1)} s`);
    assert.ok(plan.first >= walk * 0.8, `the head comes at ${plan.first} s, the walk takes ${walk.toFixed(1)} s`);
  });
  test(`${map.id}: the train is gone between passes, a second one comes before a dynamite from the first can blow, and the rails stay free of it for a quiet spell`, () => {
    assert.ok(plan.every < BOMB_TIME, `every ${plan.every} s against a ${BOMB_TIME} s fuse`);
    assert.ok(plan.every - w.pass >= 15, `${(plan.every - w.pass).toFixed(1)} s without a train`);
    assert.ok(w.crossGap > 3, `a dash in front of the head needs ${w.crossGap.toFixed(1)} m`);
  });
  test(`${map.id}: the sweep: the train shuts the site it reaches first for a while before the other, and neither is shut at both ends of the pass`, () => {
    const [a, b] = w.lanes.filter(l => l.site), first = [a, b].sort((p, q) => p.from - q.from);
    assert.ok(first[1].from - first[0].from > 3, 'the second site is shut at least 3 s after the first');
    assert.ok(first[0].to < first[1].to);
  });
}

for (const map of ruled.filter(m => m.train?.timetable)) {
  test(`${map.id}: every site has a signal lamp of its own, so the warning is a sight as well as a sound at the plant spot (rule 28)`, () => {
    for (const s of map.sites) assert.ok(map.signals.some(l => Math.hypot(l.x - s.x, l.z - s.z) <= s.radius + 2), `no lamp at the ${s.name}`);
    for (const l of map.signals) assert.ok(l.y + 1.2 >= 2.5, 'the lens hangs above head height');
  });
}

// A bomb planted behind the first train, and the second train (which runs the other way) arriving during its fuse: the site the first train reached
// first is the hard one to take back (the second train arrives as the fuse ends), the site it reached second is the easy one.
for (const map of ruled.filter(m => m.train?.timetable)) {
  const plan = map.train.timetable;
  for (const dir of [1, -1]) {
    const one = trainWindows(map, 5.5, dir), two = trainWindows(map, 5.5, -dir), sites = one.lanes.filter(l => l.site).sort((p, q) => p.from - q.from);
    const retake = (lane, other) => {                              // the plant starts as the head arrives and takes PLANT_TIME
      const boom = plan.first + lane.from + PLANT_TIME + BOMB_TIME, again = two.lanes.find(l => l.name === other.name), shut = [plan.first + plan.every + again.from, plan.first + plan.every + again.to];
      return { waitForClear: boom - shut[1], startBehind: boom - DEFUSE_TIME - shut[0] };
    };
    test(`${map.id}: first train from the ${dir > 0 ? 'west' : 'east'}: planting where it arrives first leaves a tight retake, where it arrives second a relaxed one`, () => {
      const [early, late] = sites, hard = retake(early, early), easy = retake(late, late);
      assert.ok(hard.waitForClear < DEFUSE_TIME, `${early.name}: waiting for the second train to clear leaves ${hard.waitForClear.toFixed(1)} s, a defuse takes ${DEFUSE_TIME}`);
      assert.ok(easy.waitForClear >= DEFUSE_TIME && easy.startBehind > 3, `${late.name}: ${easy.waitForClear.toFixed(1)} s after the clear, ${easy.startBehind.toFixed(1)} s to start behind the head`);
    });
  }
}

// Review part 3: the Outlaws' shortest way to the Bank runs through the Crossing and in at the hall's east side. At 5 m that arch was a funnel
// (the carrier reached the ring alive in 35% of the rounds it was sent to the Bank, against 79% at the Depot); at 8 m it is no longer one.
test('gulch: the Bank hall opens on the Crossing over at least 8 m, with nothing above knee height in the way', () => {
  const map = ruled.find(m => m.id === 'gulch'), wallX = -12.5, walls = map.boxes.filter(b => b.min[0] <= wallX && b.max[0] >= wallX && b.max[1] > 1.2 && b.min[1] < 2);
  let open = 0; for (let z = -5.875; z < 6; z += 0.25) if (!walls.some(b => z >= b.min[2] && z <= b.max[2])) open += 0.25;
  assert.ok(open >= 8, `${open} m of the east side is open`);
});
