import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { MAP } from '../shared/map.js';
import { movePlayer } from '../shared/physics.js';
import { parseClientMessage } from '../shared/protocol.js';
import { cmd, place, advance, newGame, liveGame, TEST_MAP, FAST } from './helpers.js';

let seq = 9000;
const send = (g, p, o = {}) => { g.queueInput(p.id, cmd(++seq, o)); g.tick(); };
const of = (events, type) => events.filter(e => e.type === type);
// An input that looks from one player at another one's chest.
const toward = (from, to) => ({ yaw: Math.atan2(-(to.x - from.x), -(to.z - from.z)), pitch: Math.atan2(to.y + 1.1 - (from.y + 1.6), Math.hypot(to.x - from.x, to.z - from.z)) });

// ---- lasso ----
function roping(gap = 8) {
  const live = liveGame(), { game, a, b } = live;
  a.money = 1000; place(a, 0, 0); place(b, 0, -gap); a.lasso = 1; game.drainEvents();
  send(game, a, toward(a, b));
  return live;
}
test('a lasso is bought once, free in the warm-up', () => {
  const g = newGame(); const a = g.addPlayer('A').player;
  a.money = 0; assert.equal(g.buy(a.id, 'lasso').ok, true); assert.equal(g.buy(a.id, 'lasso').reason, 'already-owned');
  assert.equal(g.snapshotFor(a.id).me.lasso, 1);
  const game = newGame(); const c = game.addPlayer('C').player; game.addPlayer('D'); game.startMatch(); c.money = 500;     // buy time
  assert.equal(game.buy(c.id, 'lasso').ok, true); assert.equal(c.money, 100);
});
test('a thrown lasso drags an enemy closer, who cannot shoot meanwhile', () => {
  const { game, a, b } = roping();
  game.lasso(a.id);
  assert.equal(game.snapshotFor(b.id).me.roped, true); assert.equal(a.lasso, 0);
  assert.equal(of(game.events, 'lasso')[0].target, b.id);
  send(game, b, { fire: true, keys: { b: true } });
  assert.equal(of(game.events, 'shot').length, 0);
  advance(game, 1);
  assert.ok(b.z > -5, `dragged to ${b.z}`); assert.equal(game.snapshotFor(b.id).me.roped, false);
});
test('a lasso misses what is too far, not aimed at, behind a wall or on your own side', () => {
  for (const [name, set] of [
    ['too far', ({ b }) => place(b, 0, -16)],
    ['not aimed at', ({ b }) => place(b, 6, -3)],
    ['behind a wall', ({ a, b }) => { place(a, 0, 8); place(b, 0, 1); a.yaw = 0; }],
    ['own side', ({ b, c }) => { place(b, 20, 20); place(c, 0, -8); }],
  ]) {
    const live = roping(), { game, a, b, c } = live;
    set(live);
    if (name === 'behind a wall') send(game, a, toward(a, b));
    a.lasso = 1; game.drainEvents(); game.lasso(a.id);
    assert.equal(b.roped ?? null, null, name); assert.equal(c.roped ?? null, null, name);
    assert.equal(of(game.events, 'lasso')[0].target, null, name); assert.equal(a.lasso, 0, `${name}: the throw is used up`);
  }
});

// ---- quick-draw duel ----
test('smoke hides you from a lasso and from a duel challenge', () => {
  const cloud = (g, z) => g.clouds.push({ id: 77, kind: 'smoke', x: 0, y: 0, z, r: 2, until: g.time + 60 });
  const { game, a, b } = liveGame(); place(a, 0, 0); place(b, 0, -8); a.lasso = 1; cloud(game, -4); game.lasso(a.id); assert.equal(b.roped, null);
  a.lasso = 1; game.clouds.length = 0; game.lasso(a.id); assert.equal(b.roped?.by, a.id, 'without the smoke it catches');
  const g = newGame(), p = g.addPlayer('P').player, q = g.addPlayer('Q').player; place(p, 0, 0); place(q, 0, -8); cloud(g, -4);
  g.challenge(p.id); assert.equal(g.challenges.size, 0); g.clouds.length = 0; p.challengeAt = 0; g.challenge(p.id); assert.equal(g.challenges.size, 1);
});
function challenge() {
  const g = new Game({ config: FAST, map: TEST_MAP, rng: () => 0.5 });
  const a = g.addPlayer('A').player, b = g.addPlayer('B').player, c = g.addPlayer('C').player;
  place(a, 0, -15); place(b, 0, -21); place(c, 20, 20); g.drainEvents();
  send(g, a, toward(a, b)); g.challenge(a.id);
  return { g, a, b, c };
}
function duel() {
  const d = challenge(); send(d.g, d.b, toward(d.b, d.a)); d.g.challenge(d.b.id);
  return d;
}
const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
test('looking at somebody and pressing the key challenges them; their press starts the duel', () => {
  const { g, a, b } = challenge();
  assert.deepEqual(of(g.events, 'challenge').map(e => [e.from, e.to]), [[a.id, b.id]]);
  assert.equal(g.duel, null);
  send(g, b, {}); g.challenge(b.id);
  assert.deepEqual([g.duel.a, g.duel.b], [a.id, b.id]);
  assert.ok(flat(a, b) > 9 && flat(a, b) < 15, `${flat(a, b)} m apart`);
  assert.ok(Math.abs(Math.atan2(-(b.x - a.x), -(b.z - a.z)) - a.yaw) < 1e-6, 'facing each other');
});
test('duellists stand still, and only they can hurt each other', () => {
  const { g, a, c } = duel(), x = a.x;
  send(g, a, { keys: { f: true } }); assert.equal(a.x, x);
  g.applyDamage(c, a, 50, false, 'revolver'); g.applyDamage(a, c, 50, false, 'revolver');
  assert.deepEqual([a.hp, c.hp], [100, 100]);
});
test('after DRAW the first hit that kills wins, even between team mates', () => {
  const { g, a, b } = duel(); b.team = a.team;
  advance(g, 6); assert.equal(of(g.events, 'duelDraw').length, 1);
  while (b.hp > 0 && b.alive && g.duel) { send(g, a, { ...toward(a, b), fire: true }); advance(g, 0.4); }
  const over = of(g.events, 'duelOver')[0];
  assert.deepEqual([over.winner, over.reason], [a.id, 'shot']); assert.equal(g.duel, null);
});
test('firing before DRAW loses the duel', () => {
  const { g, a, b } = duel();
  send(g, b, { fire: true });
  const over = of(g.events, 'duelOver')[0];
  assert.deepEqual([over.winner, over.reason], [a.id, 'early']); assert.equal(b.deaths, 1); assert.equal(g.duel, null);
});
test('a bot accepts a challenge, and starting the match ends a duel', () => {
  const g = new Game({ config: FAST, map: TEST_MAP, rng: () => 0.5 });
  const a = g.addPlayer('A').player, bot = g.addBot('lawmen').player;
  place(a, 0, -15); place(bot, 0, -21); send(g, a, toward(a, bot)); g.challenge(a.id); advance(g, 2);
  assert.ok(g.duel); g.startMatch(); g.tick(); assert.equal(g.duel, null);
});
test('the new actions come through from the browser', () => {
  for (const t of ['lasso', 'duel']) assert.deepEqual(parseClientMessage(JSON.stringify({ t })), { t });
});

// ---- train ----
const LINE = { z: -20, halfWidth: 1.1, height: 3, length: 16 };
const FRONTIER = { ...TEST_MAP, train: LINE, gatlings: [{ x: 0, y: 0, z: 0 }] };
function liveOn(map) {
  const game = new Game({ config: FAST, map, rng: () => 0.5 });
  const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(n => game.addPlayer(n).player);
  game.startMatch(); advance(game, 0.2);
  place(a, 0, 0); place(b, 0, -10); place(c, -25, 25); place(d, 25, 25); game.drainEvents();
  return { game, a, b, c, d };
}
test('the train whistles three seconds ahead, then runs over whoever stands on the rails', () => {
  const { game, a, b } = liveOn(FRONTIER);
  place(a, 0, LINE.z); place(b, 0, LINE.z + 2.5);
  game.train.next = game.time + 3.5;
  advance(game, 0.3); assert.equal(of(game.events, 'trainWhistle').length, 0);
  advance(game, 0.4); assert.equal(of(game.events, 'trainWhistle').length, 1);
  assert.equal(game.snapshotFor(a.id).train, null); assert.equal(a.alive, true);
  advance(game, 3.2); assert.ok(game.snapshotFor(a.id).train, 'the train is in town');
  advance(game, 3);
  assert.equal(a.alive, false); assert.equal(b.alive, true);
  assert.equal(of(game.events, 'kill')[0].weapon, 'train'); assert.equal(of(game.events, 'kill')[0].killer, null);
  advance(game, 5); assert.equal(game.snapshotFor(a.id).train, null, 'it has left town');
  assert.equal(of(game.events, 'trainWhistle').length, 1);
});
test('the train stops bullets', () => {
  const { game, a, b } = liveOn(FRONTIER);
  place(a, 0, -14); place(b, 0, -26);
  send(game, a, toward(a, b)); advance(game, 0.1);
  send(game, a, { ...toward(a, b), fire: true }); assert.ok(b.hp < 100, 'a clear shot hits');
  const hp = b.hp; a.nextFireAt = 0;
  game.train.x = 0; game.train.warned = true; game.train.next = game.time;
  send(game, a, { ...toward(a, b), fire: false }); send(game, a, { ...toward(a, b), fire: true });
  assert.equal(of(game.events, 'shot').length, 2); assert.equal(b.hp, hp);
});
test('a computer player steps off the rails when the whistle blows', () => {
  const game = new Game({ config: FAST, map: FRONTIER, rng: () => 0.5 });
  const bot = game.addBot('lawmen').player;
  game.addPlayer('A'); place(bot, 5, LINE.z);
  game.train.next = game.time + 3.5;
  advance(game, 0.6);
  advance(game, 2.6);
  assert.ok(bot.z - 0.4 > LINE.z + LINE.halfWidth, `still on the rails at z ${bot.z}`);
  assert.equal(bot.alive, true);
});
test('the rails of Dusty Gulch are clear of crates and kegs, from rock to rock', () => {
  const { z, halfWidth, height, span } = MAP.train;
  const inTheWay = MAP.boxes.filter(b => b.min[1] < height && b.max[0] > span[0] && b.min[0] < span[1] && b.max[2] > z - halfWidth && b.min[2] < z + halfWidth);
  assert.deepEqual(inTheWay, []);
});

// ---- Gatling gun ----
const useE = (g, p) => { send(g, p, { yaw: p.yaw, pitch: p.pitch }); send(g, p, { use: true, yaw: p.yaw, pitch: p.pitch }); send(g, p, { yaw: p.yaw, pitch: p.pitch }); };
function gunner() {
  const live = liveOn(FRONTIER);
  place(live.a, 1, 0); place(live.b, 0, -10); live.b.hp = 100000;
  useE(live.game, live.a);
  return live;
}
test('E mans the Gatling gun, one player at a time, and E leaves it', () => {
  const { game, a, c } = gunner();
  assert.deepEqual([a.x, a.z], [0, 0]); assert.equal(game.snapshotFor(a.id).gatlings[0].by, a.id);
  assert.equal(game.snapshotFor(a.id).me.gatling.rounds, 40);
  assert.equal(game.snapshotFor(a.id).players.find(p => p.id === a.id).weapon, 'gatling');
  place(c, 1, 0); useE(game, c); assert.equal(game.snapshotFor(a.id).gatlings[0].by, a.id);
  send(game, a, { keys: { f: true } }); assert.deepEqual([a.x, a.z], [0, 0], 'the gunner stays put');
  useE(game, a); assert.equal(game.snapshotFor(a.id).me.gatling, null);
});
test('the Gatling fires fast, then has to cool down', () => {
  const { game, a, b } = gunner(); game.drainEvents();
  const hold = seconds => { for (let i = 0; i < Math.round(seconds * 30); i++) send(game, a, { ...toward(a, b), fire: true }); };
  hold(1); const inOneSecond = of(game.events, 'shot').length;
  assert.ok(inOneSecond >= 8, `${inOneSecond} shots`); assert.equal(of(game.events, 'shot')[0].weapon, 'gatling');
  hold(4); assert.equal(of(game.events, 'shot').length, 40); assert.equal(game.snapshotFor(a.id).me.gatling.cooling, true);
  assert.ok(b.hp < 100000, 'it hits');
  hold(4.5); assert.ok(of(game.events, 'shot').length > 40, 'and fires again once cool');
});
test('a Gatling is free again when its gunner dies or the round starts over', () => {
  const { game, a, b } = gunner();
  game.applyDamage(b, a, 500, false, 'rifle'); game.tick();
  assert.equal(game.snapshotFor(b.id).gatlings[0].by, null);
  const next = gunner();
  next.a.x = 9; next.game.tick();
  assert.equal(next.game.snapshotFor(next.a.id).gatlings[0].by, null);
});
test('crate steps lead up to both Gatling roofs', () => {
  for (const gun of MAP.gatlings) {
    const side = Math.sign(gun.x), climber = { x: side * 19, y: 0, z: Math.sign(gun.z) * 20.4, vx: 0, vy: 0, vz: 0, onGround: true };
    const hop = yaw => movePlayer(climber, { f: true, j: climber.onGround }, yaw, 1 / 30, MAP.boxes);
    // Along the steps towards the middle of town until standing on the highest, then over the edge onto the roof.
    for (let i = 0; i < 90 && !(climber.onGround && climber.y === 3); i++) hop(side < 0 ? -Math.PI / 2 : Math.PI / 2);
    assert.equal(climber.y, 3, `side ${side}: on the steps at ${climber.x.toFixed(1)}, height ${climber.y}`);
    for (let i = 0; i < 25; i++) hop(side < 0 ? -Math.PI / 2 : Math.PI / 2);
    for (let i = 0; i < 40; i++) movePlayer(climber, {}, 0, 1 / 30, MAP.boxes);     // land
    assert.equal(climber.y, gun.y, `side ${side}: reached ${climber.y} at ${climber.x.toFixed(1)},${climber.z.toFixed(1)}`);
  }
});

// ---- findings of the branch review ----
const early = g => of(g.events, 'duelOver').map(e => e.reason);
test('the right mouse button cannot be used to shoot before DRAW', () => {
  const { g, a, b } = duel();
  send(g, a, { ...toward(a, b), alt: true }); advance(g, 1);
  assert.equal(of(g.events, 'shot').length, 0); assert.deepEqual(early(g), ['early']); assert.equal(a.deaths, 1); assert.equal(b.hp, 100);
});
test('a trigger held into the duel neither loses it nor shoots until it is pressed again', () => {
  const d = challenge(), { g, a, b } = d;
  send(g, b, { ...toward(b, a), fire: true }); g.drainEvents(); g.challenge(b.id);
  for (let i = 0; i < 180; i++) send(g, b, { ...toward(b, a), fire: true });       // held all the way past DRAW
  assert.equal(of(g.events, 'duelDraw').length, 1); assert.equal(of(g.events, 'shot').length, 0); assert.ok(g.duel);
  send(g, b, toward(b, a)); send(g, b, { ...toward(b, a), fire: true });
  assert.equal(of(g.events, 'shot').length, 1);
});
test('duellists can neither shop nor pick anything up', () => {
  const { g, a } = duel();
  assert.deepEqual(g.buy(a.id, 'shotgun'), { ok: false, reason: 'in-duel' }); assert.equal(g.buy(a.id, 'lasso').ok, false);
  g.drops.set(7, { id: 7, weapon: 'rifle', state: { mag: 8, reserve: 8 }, x: a.x, y: a.y, z: a.z, until: g.time + 20 });
  send(g, a, {});
  assert.equal(a.weapons.rifle, undefined); assert.equal(a.weapons.shotgun, undefined); assert.equal(g.drops.size, 1);
});
test('accepting a duel takes the gunner off the Gatling, which fires no more', () => {
  const g = new Game({ config: FAST, map: FRONTIER, rng: () => 0.5 });
  const a = g.addPlayer('A').player, b = g.addPlayer('B').player;
  place(a, 0, 0); place(b, 0, -10); useE(g, a);
  send(g, b, toward(b, a)); g.challenge(b.id);
  send(g, a, { ...toward(a, b), fire: true }); g.drainEvents(); g.challenge(a.id);
  send(g, a, { ...toward(a, b), fire: true });
  assert.ok(g.duel); assert.equal(g.gatlings[0].by, null); assert.equal(of(g.events, 'shot').length, 0);
});
test('a challenge cannot be sent over and over', () => {
  const { g, a } = challenge();
  for (let i = 0; i < 20; i++) g.challenge(a.id);
  assert.equal(of(g.events, 'challenge').length, 1);
  advance(g, 9); place(a, 0, -15); send(g, a, toward(a, g.players.get(2))); g.challenge(a.id);
  assert.equal(of(g.events, 'challenge').length, 2, 'once the first has lapsed he may ask again');
});
test('shuffling or moving teams ends a duel and frees both', () => {
  for (const change of [(g) => g.shuffleTeams(), (g, a) => g.moveToTeam(a.id, a.team === 'lawmen' ? 'outlaws' : 'lawmen'), (g, a) => g.switchTeam(a.id, a.team === 'lawmen' ? 'outlaws' : 'lawmen')]) {
    const { g, a, b } = duel(); assert.equal(change(g, a, b).ok, true);
    assert.equal(g.duel, null);
    const { x, z } = a; send(g, a, { keys: { f: true } }); assert.ok(a.x !== x || a.z !== z, 'can walk again');
  }
});
test('no lasso is thrown while the match is paused', () => {
  const { game, a, b } = liveGame();
  place(a, 0, 0); place(b, 0, -8); a.lasso = 1; send(game, a, toward(a, b)); game.setPaused(true);
  game.lasso(a.id);
  assert.equal(a.lasso, 1); assert.equal(b.roped ?? null, null);
});
test('somebody lassoed in mid-air still comes down', () => {
  const { game, a, b } = roping(1.5); game.lasso(a.id); assert.ok(b.roped);
  b.y = 1.2; b.onGround = false;
  for (let i = 0; i < 20; i++) send(game, b, {});
  assert.ok(b.roped, 'still caught'); assert.equal(b.y, 0);
});
test('pressing E to defuse or plant does not swap the gun for one lying there', () => {
  const { game, a, b } = liveGame();
  b.weapons.rifle = { mag: 8, reserve: 8 };
  Object.assign(game.bomb, { state: 'planted', carrier: null, x: b.x, y: 0, z: b.z, explodeAt: game.time + 30 });
  game.drops.set(1, { id: 1, weapon: 'shotgun', state: { mag: 2, reserve: 2 }, x: b.x, y: 0, z: b.z, until: Infinity });
  send(game, b, { use: true });
  assert.ok(b.weapons.rifle && !b.weapons.shotgun);
  place(a, 0, 3); a.weapons.rifle = { mag: 8, reserve: 8 }; Object.assign(game.bomb, { state: 'carried', carrier: a.id });
  game.drops.set(1, { id: 1, weapon: 'shotgun', state: { mag: 2, reserve: 2 }, x: 0, y: 0, z: 3, until: Infinity });
  send(game, a, { use: true });
  assert.ok(a.weapons.rifle && !a.weapons.shotgun, 'planting');
});
test('a gun dropped in mid-air lies on whatever is below', () => {
  const crate = { min: [5, 0, 5], max: [6, 1, 6], color: '#888888', kind: 'cover' };
  for (const [x, z, floor] of [[0, 0, 0], [5.5, 5.5, 1]]) {
    const { game, a, b } = liveOn({ ...TEST_MAP, boxes: [...TEST_MAP.boxes, crate] });
    place(a, x, z); a.y = floor + 1.1; a.weapons.rifle = { mag: 1, reserve: 1 };
    game.applyDamage(b, a, 999, false, 'rifle');
    assert.equal([...game.drops.values()][0].y, floor);
  }
});
