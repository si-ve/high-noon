import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { cmd, place, FAST, TEST_MAP } from './helpers.js';
import { TICK_DT } from '../shared/constants.js';
import { sitesOf } from '../shared/maps.js';
import { plantSpot, siteAt } from '../shared/sites.js';

const CFG = { ...FAST, plantTime: 0.5, defuseTime: 1, bombTime: 30, roundEndTime: 2 };
const { site: _single, ...rest } = TEST_MAP;
const TWO = { ...rest, sites: [{ id: 'A', name: 'Bank', x: -10, z: 0, radius: 5 }, { id: 'B', name: 'Depot', x: 10, z: 0, radius: 5 }], train: { z: 0, halfWidth: 1.1, height: 3, length: 16 } };
let seq = 5000;
const hold = (g, p, seconds, o = {}) => { for (let i = 0; i < Math.round(seconds / TICK_DT); i++) { g.queueInput(p.id, cmd(++seq, o)); g.tick(); } };
function setup(map = TWO) {
  const g = new Game({ config: CFG, map, rng: () => 0.5 });
  const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(n => g.addPlayer(n).player);
  g.startMatch(); g.bomb.carrier = a.id;
  for (let i = 0; i < 600 && g.phase !== 'live'; i++) g.tick();
  place(a, 0, 8); place(b, 20, 20); place(c, -20, 20); place(d, 20, -20); g.drainEvents();
  return { g, a, b, c, d };
}

test('a map names several sites or one; the list covers both', () => {
  assert.deepEqual(sitesOf(TWO).map(s => s.id), ['A', 'B']);
  assert.equal(sitesOf(TEST_MAP).length, 1);
  assert.equal(sitesOf({}).length, 0);
});
test('siteAt finds the ring a point lies in, plantSpot also refuses the rails', () => {
  assert.equal(siteAt(TWO, 10, 3).id, 'B'); assert.equal(siteAt(TWO, 0, 3), null);
  assert.equal(plantSpot(TWO, 10, 3).id, 'B'); assert.equal(plantSpot(TWO, 10, 0.5), null, 'on the rails');
  assert.equal(plantSpot(TEST_MAP, 0, 0).id, 'A', 'a map with one site');
});
test('the carrier plants in ring B; the bomb remembers the site and everyone is told its name', () => {
  const { g, a } = setup(); place(a, 10, 3); hold(g, a, 0.7, { use: true });
  assert.equal(g.bomb.state, 'planted'); assert.equal(g.bomb.site, 'B');
  const ev = g.events.find(e => e.type === 'planted'); assert.equal(ev.site, 'B'); assert.equal(ev.name, 'Depot');
  assert.equal(g.snapshotFor(a.id).bomb.site, 'B');
});
test('nobody plants between the rings, or on the rails', () => {
  const { g, a } = setup(); place(a, 0, 3); hold(g, a, 1, { use: true }); assert.equal(g.bomb.state, 'carried', 'between the rings');
  place(a, 10, 0.5); hold(g, a, 1, { use: true }); assert.equal(g.bomb.state, 'carried', 'on the rails');
});
test('a lawman in ring A cannot defuse a bundle planted in ring B', () => {
  const { g, a, b } = setup(); place(a, 10, 3); hold(g, a, 0.7, { use: true }); assert.equal(g.bomb.state, 'planted');
  place(a, 25, 25); place(b, -10, 3); hold(g, b, 1.5, { use: true }); assert.equal(g.bomb.state, 'planted');
  place(b, 10, 3.5); hold(g, b, 1.2, { use: true }); assert.equal(g.bomb.state, 'defused');
});
test('the blast reaches 15 m: hurts at 10 m, spares at 16 m', () => {
  const { g, a, b, c } = setup(); place(a, 10, 3); hold(g, a, 0.7, { use: true });
  place(a, 40 - 14, 25); place(b, 10, 13); place(c, 10, 19.5); g.bomb.explodeAt = g.time + 0.1; hold(g, a, 0.3);
  assert.equal(g.bomb.state, 'exploded'); assert.ok(b.hp < 100 || !b.alive, 'at 10 m'); assert.equal(c.hp, 100, 'at 16.5 m');
});
test('a map with a single site plants as before', () => {
  const { g, a } = setup(TEST_MAP); place(a, 0, -2); hold(g, a, 0.7, { use: true });
  assert.equal(g.bomb.state, 'planted'); assert.equal(g.snapshotFor(a.id).bomb.site, 'A');
  assert.equal(g.events.find(e => e.type === 'planted').name, null, 'a one-site map has no names to announce');
});
