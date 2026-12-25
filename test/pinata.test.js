// The Almighty Piñata (server/pinata.js): it hangs in the middle, the knife breaks it, and whoever does is MEGA until they blow up.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { FAST, TEST_MAP, advance, cmd, liveGame, newGame, place } from './helpers.js';
import { BLAST_RADIUS, FIRST, HITS, NEXT, hangPinata, neutralSpot } from '../server/pinata.js';
import { MEGA_ARMOR, MEGA_DAMAGE, MEGA_TIME } from '../shared/pinata.js';
import { createDecoder, createEncoder } from '../shared/wire.js';
import { createPredictor } from '../public/js/prediction.js';
import { createHost } from '../server/host.js';
import { navFor } from '../server/navmap.js';
import { MAPS } from '../shared/maps.js';
import { Game } from '../server/game.js';
import { movePlayer } from '../shared/physics.js';
import { TICK_DT } from '../shared/constants.js';

const DM = { ...FAST, mode: 'deathmatch', killsToWin: 50, matchTime: 600 }, GG = { ...FAST, mode: 'gungame', matchTime: 600 };
const said = game => game.drainEvents().filter(e => e.type === 'pinata').map(e => e.what);
let seq = 1;
const input = (game, p, o) => game.queueInput(p.id, cmd(seq++, o));
const strike = (game, p, o = {}) => { input(game, p, { slot: 3, fire: true, ...o }); advance(game, 0.65); };
// a stands one metre south of the piñata and looks at it.
function hung(config = DM) {
  const all = liveGame(config); hangPinata(all.game, { x: 0, z: -1, hits: 3 }); place(all.a, 0, 0.2); place(all.b, 20, -20); all.game.drainEvents(); return all;
}
function mega(config = DM) { const all = hung(config); for (let i = 0; i < 3; i++) strike(all.game, all.a); assert.equal(all.game.pinata.holder?.id, all.a.id, 'a is MEGA'); return all; }

test('it appears by itself a while after the draw, on open neutral ground, and everybody sees where', () => {
  const { game, b } = liveGame(DM);
  assert.equal(game.snapshotFor(b.id).pinata, null); advance(game, FIRST[0] - 1); assert.deepEqual(said(game), []);
  advance(game, FIRST[1] - FIRST[0] + 2); assert.deepEqual(said(game), ['up']);
  const { x, z } = game.snapshotFor(b.id).pinata; assert.ok(navFor(TEST_MAP).walkable(x, z)); assert.ok(Math.abs(Math.hypot(x + 10, z) - Math.hypot(x - 10, z)) < 4);
});
test('there is none in the dynamite rounds, in the warm-up, or when the host has switched it off', () => {
  const rounds = liveGame({ ...FAST, roundTime: 300 }).game; advance(rounds, FIRST[1] + 5); assert.equal(rounds.pinata.up, null);
  const lobby = newGame(DM); lobby.addPlayer('A'); advance(lobby, FIRST[1] + 5); assert.equal(lobby.pinata.up, null);
  const off = liveGame({ ...DM, pinata: false }).game; advance(off, FIRST[1] + 5); assert.equal(off.pinata.up, null);
});
test('the host switches it off and on in the middle of a match: what hangs is gone, and the wait begins again', () => {
  const { game } = hung();
  assert.equal(game.setConfig({ pinata: 'no' }).ok, false); assert.equal(game.setConfig({ pinata: false }).ok, true); advance(game, 0.1);
  assert.equal(game.pinata.up, null); assert.deepEqual(said(game), ['gone']);
  game.setConfig({ pinata: true }); advance(game, FIRST[0] - 2); assert.equal(game.pinata.up, null); advance(game, FIRST[1] - FIRST[0] + 4); assert.ok(game.pinata.up);
});
test('the host page remembers the switch', async () => {
  const { mkdtempSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path');
  const file = join(mkdtempSync(join(tmpdir(), 'pinata-')), 's.json');
  createHost(newGame({}), { file }).config({ pinata: false }); const g = newGame({}); assert.equal(g.cfg.pinata, true); createHost(g, { file }); assert.equal(g.cfg.pinata, false);
});
test('the last stroke of the knife breaks it, not one sooner, and it takes three to five', () => {
  const { game, a } = hung();
  strike(game, a); strike(game, a); assert.deepEqual(said(game), ['hit', 'hit']); assert.equal(game.pinata.holder, null);
  strike(game, a); assert.deepEqual(said(game), ['pop']); assert.equal(game.pinata.up, null); assert.equal(game.pinata.holder.id, a.id); assert.equal(a.pinatas, 1);
  const seen = new Set(); let n = 0; game.rng = () => (n = (n * 16807 + 11) % 2147483647) / 2147483647;
  for (let i = 0; i < 200; i++) { hangPinata(game); seen.add(game.pinata.up.hits); } assert.deepEqual([...seen].sort(), [HITS[0], 4, HITS[1]]);
});
test('neither a bullet, nor a knife from afar, with the back turned or through a wall touches it', () => {
  const { game, a } = hung(), miss = why => { strike(game, a, why.o); assert.deepEqual(said(game), [], why.t); };
  miss({ t: 'a bullet', o: { slot: 2 } }); place(a, 0, 6); miss({ t: 'from afar' }); place(a, 0, 0.2); miss({ t: 'the back turned', o: { yaw: Math.PI } });
  hangPinata(game, { x: 0, z: 5.9, hits: 3 }); game.drainEvents(); place(a, 0, 3.6); miss({ t: 'through the wall', o: { yaw: Math.PI } });
});
test('a stroke that meets an enemy is for the enemy', () => {
  const { game, a, b } = hung(); place(b, 0, -1); b.safeUntil = 0; strike(game, a); assert.ok(b.hp < 100); assert.deepEqual(said(game), []);
});
test('MEGA: armor over the health, the best of every slot, five times the damage, for half a minute', () => {
  const { game, a, b } = mega();
  assert.deepEqual([a.hp, a.armor], [100, MEGA_ARMOR]); assert.deepEqual(Object.keys(a.weapons).sort(), ['colts', 'dynamite', 'evans', 'knife']); assert.equal(a.weapons.evans.mag, 28);
  game.applyDamage(b, a, 150, false, 'rifle'); assert.deepEqual([a.hp, a.armor], [100, 50]); game.applyDamage(b, a, 80, false, 'rifle'); assert.deepEqual([a.hp, a.armor], [70, 0]);
  game.applyDamage(a, b, 10, false, 'evans'); assert.equal(b.hp, 100 - 10 * MEGA_DAMAGE); game.applyDamage(a, b, 10, false, 'gatling'); assert.equal(b.hp, 90 - 10 * MEGA_DAMAGE, 'not on the Gatling');
  game.applyDamage(b, a, 10, false, 'revolver'); assert.equal(a.hp, 60, 'the others hit as usual');
  assert.equal(MEGA_TIME, 30);
});
test('in a Gun Game the holder keeps the gun of the step, and the blast moves nobody up', () => {
  const { game, a, b } = mega(GG); assert.deepEqual(Object.keys(a.weapons).sort(), ['knife', 'rifle']); assert.equal(a.armor, MEGA_ARMOR);
  place(b, 2, 0); b.safeUntil = 0; advance(game, MEGA_TIME + 0.2); assert.equal(b.alive, false); assert.equal(a.step ?? 0, 0);
});
test('when the time is up the holder goes off: enemies near by fall and count, the own side is spared, and no point is lost', () => {
  const { game, a, b, c, d } = mega(); place(b, 2, 0); place(c, 1, 1); place(d, BLAST_RADIUS + 1, 0); b.safeUntil = 0;
  advance(game, MEGA_TIME - 3); assert.equal(a.alive, true); game.drainEvents(); place(b, 2, 0); advance(game, 3.2);
  assert.deepEqual([a.alive, b.alive, c.alive, d.hp], [false, false, true, 100]); assert.deepEqual(game.rounds.score, { outlaws: 1, lawmen: 0 }); assert.equal(a.kills, 1);
  const events = game.drainEvents(); assert.equal(events.filter(e => e.type === 'pinata' && e.what === 'boom').length, 1);
  assert.deepEqual(events.filter(e => e.type === 'kill').map(e => [e.killer, e.victim, e.weapon]), [[a.id, b.id, 'pinata'], [null, a.id, 'pinata']]);
  assert.equal(game.pinata.holder, null);
});
test('a holder who is killed goes off where they fell, once', () => {
  const { game, a, b, d } = mega(); place(d, 2, 0); place(b, 20, -20); game.applyDamage(b, a, 999, false, 'rifle');
  assert.deepEqual([a.alive, d.alive], [false, false]); assert.deepEqual(game.rounds.score, { outlaws: 1, lawmen: 1 }); assert.deepEqual(said(game).filter(w => w === 'boom'), ['boom']);
  advance(game, 4); assert.equal(a.alive, true); assert.deepEqual([a.armor, a.floaty, a.weapons.colts], [0, false, undefined], 'and stands up as anybody else'); advance(game, MEGA_TIME); assert.equal(a.alive, true);
});
test('the blast takes the powder kegs near by with it', () => {
  const { game, a } = mega(); game.map = { ...TEST_MAP, boxes: [...TEST_MAP.boxes, { min: [3, 0, 3], max: [3.8, 1, 3.8], color: '#a00', kind: 'keg' }] }; place(a, 1, 1);
  advance(game, MEGA_TIME + 0.1); assert.ok(game.blownKegs.has(0));
});
test('a holder who leaves or falls asleep takes it along without a bang, and the next one comes', () => {
  for (const go of [(g, a) => g.removePlayer(a.id), (g, a) => g.fallAsleep(a.id)]) {
    const { game, a } = mega(); game.drainEvents(); go(game, a); advance(game, 0.1); assert.equal(game.pinata.holder, null); assert.deepEqual(said(game), ['end']);
    advance(game, NEXT[1] + 1); assert.ok(game.pinata.up);
  }
});
test('the match ends with the holder still MEGA: nothing goes off, and the next match starts without', () => {
  const { game, a, b } = mega({ ...DM, matchEndTime: 5 }); game.rounds.timeLeft = 0; game.rounds.score.outlaws = 9; advance(game, 0.2);
  assert.equal(game.phase, 'matchEnd'); assert.deepEqual([game.pinata.up, game.pinata.holder, a.floaty, a.alive, b.alive], [null, null, false, true, true]);
});
test('light feet jump about four times as high, but not off the map', () => {
  const top = floaty => { const p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true, floaty }; let y = 0; for (let i = 0; i < 90; i++) { movePlayer(p, { j: i === 0 }, 0, TICK_DT, TEST_MAP.boxes); y = Math.max(y, p.y); } return y; };
  assert.ok(top(true) > 3.5 * top(false) && top(true) < 6, `${top(true)}`);
  for (const map of Object.values(MAPS)) {
    const { minX, maxX, minZ, maxZ } = map.size; let n = 5; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let run = 0; run < 12; run++) {
      const s = map.spawns.outlaws[run % 8], p = { x: s[0], y: s[1], z: s[2], vx: 0, vy: 0, vz: 0, onGround: true, floaty: true }; let yaw = rnd() * 6.3;
      if (run % 3 === 0) p.y = 7;
      for (let i = 0; i < 1200; i++) { if (i % 90 === 0) yaw = rnd() * 6.3; movePlayer(p, { f: true, j: true }, yaw, TICK_DT, map.boxes); assert.ok(p.x > minX && p.x < maxX && p.z > minZ && p.z < maxZ, `${map.id}: ${p.x}, ${p.y}, ${p.z}`); }
    }
  }
});
test('the browser predicts the light feet: it lands where the server does', () => {
  const { game, a } = mega(), predictor = createPredictor(), at = o => cmd(seq++, { keys: { f: true, b: false, l: false, r: false, j: true }, ...o });
  predictor.reconcile(game.snapshotFor(a.id).me, a.lastSeq, { boxes: game.boxes, canMove: true });
  for (let i = 0; i < 20; i++) { const c = at({ yaw: 1 }); predictor.apply(c, { boxes: game.boxes, canMove: true }); game.queueInput(a.id, c); game.tick(); }
  assert.ok(a.y > 2); assert.ok(Math.hypot(a.x - predictor.body.x, a.y - predictor.body.y, a.z - predictor.body.z) < 0.01);
});
test('it travels to the browsers: where it hangs, who is MEGA and how long, also for somebody who comes later', () => {
  const see = (game, p) => createDecoder()(JSON.parse(JSON.stringify(createEncoder()(game.snapshotFor(p.id)))));
  const up = hung(); assert.deepEqual(see(up.game, up.b).pinata, { x: 0, z: -1 }); assert.equal('hits' in see(up.game, up.b).pinata, false, 'nobody is told how many strokes');
  const { game, a, b } = mega(), seen = see(game, b); assert.deepEqual(seen.pinata, { holder: a.id, left: 30 });
  assert.equal(seen.players.find(p => p.id === a.id).mega, true); assert.equal(seen.players.find(p => p.id === b.id).mega, undefined); assert.equal(see(game, a).me.armor, MEGA_ARMOR);
});
test('every arena map has room for it: neutral, on foot from both camps, off the rails and under the open sky', () => {
  for (const map of Object.values(MAPS)) {
    const game = new Game({ map, config: DM }), nav = navFor(map), camp = t => map.spawns[t].reduce(([x, z], p) => [x + p[0] / 8, z + p[2] / 8], [0, 0]), A = camp('outlaws'), B = camp('lawmen');
    for (let i = 0; i < 15; i++) {
      const s = neutralSpot(game), d = (c) => Math.hypot(s.x - c[0], s.z - c[1]); assert.ok(s, map.id);
      assert.ok(Math.abs(d(A) - d(B)) / Math.hypot(A[0] - B[0], A[1] - B[1]) < 0.2); for (const c of [A, B]) assert.ok(nav.path(c, [s.x, s.z]), map.id);
      assert.ok(!map.train || Math.abs(s.z - map.train.z) > map.train.halfWidth); assert.ok(!map.boxes.some(b => b.max[1] > 1 && s.x > b.min[0] && s.x < b.max[0] && s.z > b.min[2] && s.z < b.max[2]), map.id);
    }
  }
});
test('bots go for it, but let people try first', () => {
  const g = newGame(DM), me = g.addPlayer('Me').player; for (let i = 0; i < 2; i++) g.addBot('outlaws');
  g.startMatch(); advance(g, 0.2); hangPinata(g, { x: 0, z: -8, hits: 3 }); g.drainEvents(); place(me, 25, 25);
  const bots = [...g.players.values()].filter(p => p.bot); bots.forEach((p, i) => place(p, -4 + i, -4));
  let popped = null; for (let t = 0; t < 40 && popped === null; t += 0.5) { me.safeUntil = Infinity; me.idle = 0; place(me, 25, 25); advance(g, 0.5); if (said(g).includes('hit')) popped = t; }
  assert.ok(popped !== null, 'a bot struck it'); assert.ok(popped > 11, `not in the first seconds: ${popped}`);
});
test('the award for the match counts who broke one', async () => {
  const { computeAwards } = await import('../server/awards.js'); const { a } = mega();
  assert.ok(computeAwards([a]).some(x => x.unit === 'piñata' && x.value === 1));
});
