import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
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
  const { g, a, b, c } = duel(), x = a.x;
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
