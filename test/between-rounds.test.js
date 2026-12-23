// What players notice at once: traps you have to look for, a purchase taken back, a gun for a friend, the man of the round,
// and one last mark from the dead.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FAST, advance, liveGame, newGame, place } from './helpers.js';
import { roundMvp } from '../server/awards.js';
import { parseClientMessage } from '../shared/protocol.js';
import { WEAPONS } from '../shared/weapons.js';

const buyTime = () => {
  const game = newGame({ ...FAST, freezeTime: 5 });
  const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(n => game.addPlayer(n).player);
  game.startMatch(); advance(game, 0.1);
  for (const p of [a, b, c, d]) p.money = 5000;
  return { game, a, b, c, d };
};
const trapAt = (game, by, x, z) => game.traps.push({ id: game.nextDynId++, x, y: 0, z, owner: by.id, team: by.team, until: Infinity });

// ---- #27 ----
test('an enemy bear trap is only seen close by, a little farther off when sneaking; your own side sees it always', () => {
  const { game, a, b, c } = liveGame();
  trapAt(game, b, 0, -20);
  const seen = p => game.snapshotFor(p.id).traps.length;
  assert.equal(seen(b), 1); assert.equal(seen(a), 0, 'twenty metres off');
  place(a, 0, -13.5); assert.equal(seen(a), 0, '6.5 m, upright');
  a.sneaking = true; assert.equal(seen(a), 1, '6.5 m, sneaking'); a.sneaking = false;
  place(a, 0, -16.5); assert.equal(seen(a), 1, '3.5 m');
  assert.equal(seen(c), 0, 'his comrade across the town still has to look');
  a.alive = false; assert.equal(seen(a), 0, 'the dead do not scout for traps');
  assert.equal(game.spectatorSnapshot().traps.length, 0, 'everybody in the room can read the big screen');
});

// ---- #25 ----
test('a purchase can be taken back in the same buy time for the full price', () => {
  const { game, a } = buyTime();
  game.buy(a.id, 'walker'); game.buy(a.id, 'rifle'); game.buy(a.id, 'whiskey');
  assert.deepEqual(game.snapshotFor(a.id).me.bought, ['walker', 'rifle', 'whiskey']);
  assert.ok(game.undoBuy(a.id, 'walker').ok); assert.ok(a.weapons.revolver, 'the free revolver is back'); assert.ok(!a.weapons.walker);
  assert.ok(game.undoBuy(a.id, 'rifle').ok); assert.ok(!a.weapons.rifle); assert.equal(a.current, 'revolver');
  assert.ok(game.undoBuy(a.id, 'whiskey').ok); assert.equal(a.whiskey, 0);
  assert.equal(a.money, 5000);
  assert.equal(game.undoBuy(a.id, 'rifle').ok, false, 'only once');
});
test('what was bought in an earlier round, or once the guns are live, stays bought', () => {
  const { game, a, c } = buyTime();
  game.buy(a.id, 'rifle'); advance(game, 5.2);
  assert.equal(game.phase, 'live'); assert.equal(game.undoBuy(a.id, 'rifle').reason, 'not-buy-time');
  assert.deepEqual(game.snapshotFor(a.id).me.bought, []);
  for (const p of game.players.values()) if (p.team !== a.team) game.applyDamage(a, p, 500, false, 'rifle');
  advance(game, 0.4);
  assert.equal(game.phase, 'freeze'); assert.ok(a.weapons.rifle); assert.equal(game.undoBuy(a.id, 'rifle').ok, false);
  assert.ok(c);
});
test('the warm-up has nothing to take back: everything is free', () => {
  const game = newGame(), a = game.addPlayer('A').player;
  game.buy(a.id, 'rifle'); assert.equal(game.undoBuy(a.id, 'rifle').ok, false); assert.equal(a.money, 800);
});

// ---- #26 ----
test('a long gun goes straight to the comrade you look at who has none, in buy time too', () => {
  const { game, a, b, c } = buyTime();
  place(a, 0, 0, 0); place(c, 0, -5); place(b, 0, -3);
  game.buy(a.id, 'rifle'); a.weapons.rifle.mag = 5;
  game.giveGun(a.id);
  assert.ok(!a.weapons.rifle); assert.equal(c.weapons.rifle.mag, 5, 'with the rounds in it'); assert.equal(c.current, 'rifle');
  assert.equal(b.weapons.rifle, undefined, 'never to the other side');
  assert.equal(game.undoBuy(a.id, 'rifle').ok, false, 'given away is not sold back');
  assert.equal(game.undoBuy(c.id, 'rifle').ok, false);
  const e = game.drainEvents().find(x => x.type === 'gift'); assert.deepEqual([e.id, e.to, e.weapon], [a.id, c.id, 'rifle']);
});
test('with nobody there it lands two metres ahead, and is not picked up again by itself until you have stepped away', () => {
  const { game, a, c } = liveGame();
  a.weapons.rifle = { mag: 8, reserve: 32 }; a.current = 'rifle'; a.yaw = Math.PI / 2;
  game.giveGun(a.id);
  const [drop] = game.drops.values();
  assert.ok(Math.abs(Math.hypot(drop.x - a.x, drop.z - a.z) - 2.2) < 0.1); assert.ok(!a.weapons.rifle);
  place(c, drop.x, drop.z); advance(game, 0.1); assert.ok(c.weapons.rifle, 'a comrade walks over it');
  // Thrown at a wall it stays at his feet.
  c.weapons = { knife: {} }; a.weapons.rifle = { mag: 8, reserve: 32 }; place(c, -25, 25); place(a, 0, 3.6, Math.PI);
  game.giveGun(a.id); advance(game, 0.5); assert.ok(!a.weapons.rifle, 'not back at once');
  place(a, 0, 0); advance(game, 0.1); place(a, 0, 3.4); advance(game, 0.1); assert.ok(a.weapons.rifle, 'he came back for it');
});
test('no gun to give in the warm-up, dead, or with empty hands', () => {
  const { game, a, c } = liveGame();
  place(a, 0, 0, 0); place(c, 0, -3);
  game.giveGun(a.id); assert.equal(game.drops.size, 0, 'a revolver stays');
  a.weapons.rifle = { mag: 8, reserve: 32 }; a.alive = false; game.giveGun(a.id); assert.ok(a.weapons.rifle);
  const warm = newGame(), w = warm.addPlayer('W').player; warm.buy(w.id, 'rifle'); warm.giveGun(w.id); assert.ok(w.weapons.rifle);
});

// ---- #42 ----
test('the man of the round: who did the job, else the most kills on the side that won', () => {
  const p = (id, team, o = {}) => ({ id, name: `P${id}`, team, roundKills: 0, roundDamage: 0, roundJob: null, ...o });
  const list = [p(1, 'outlaws', { roundKills: 2, roundDamage: 180 }), p(2, 'outlaws', { roundKills: 2, roundDamage: 220 }), p(3, 'lawmen', { roundKills: 3 }), p(4, 'lawmen', { roundJob: 'defused' })];
  assert.deepEqual(roundMvp(list, 'outlaws', 'elimination'), { id: 2, name: 'P2', why: '2 kills' });
  assert.deepEqual(roundMvp(list, 'lawmen', 'defused'), { id: 4, name: 'P4', why: 'defused the dynamite' });
  assert.deepEqual(roundMvp(list, 'lawmen', 'elimination'), { id: 3, name: 'P3', why: '3 kills' });
  assert.equal(roundMvp([p(1, 'lawmen')], 'lawmen', 'timeout'), null, 'nobody did anything');
  assert.equal(roundMvp([p(1, 'outlaws', { roundJob: 'planted', roundKills: 1 })], 'outlaws', 'explosion').why, 'planted the dynamite');
  assert.equal(roundMvp([p(1, 'outlaws', { roundKills: 1 })], 'outlaws', 'elimination').why, '1 kill');
});
test('the round’s result carries him, and the next round counts from nought', () => {
  const { game, a, b, d } = liveGame();
  game.applyDamage(a, b, 500, false, 'rifle'); game.applyDamage(a, d, 500, true, 'rifle'); game.drainEvents(); advance(game, 0.04);
  assert.deepEqual(game.drainEvents().find(e => e.type === 'roundWon').mvp, { id: a.id, name: 'A', why: '2 kills' });
  advance(game, 0.2); assert.equal(a.roundKills, 0);
});

// ---- #43 ----
test('the dead have one mark a round, where they look, for their own side', () => {
  const { game, a, c } = liveGame();
  game.applyDamage(null, a, 500, false, 'bomb'); game.drainEvents();
  assert.equal(game.snapshotFor(a.id).me.mark, true);
  game.ping(a.id); assert.equal(game.drainEvents().length, 0, 'without a place there is nothing to mark');
  game.ping(a.id, [500, 0, 0]); assert.equal(game.drainEvents().length, 0, 'not off the map');
  game.ping(a.id, [5, 1, -8]);
  const [e] = game.drainEvents(); assert.deepEqual([e.type, e.only, e.id, e.dead, e.pos], ['ping', a.team, a.id, true, [5, 1, -8]]);
  assert.equal(game.snapshotFor(a.id).me.mark, false);
  advance(game, 2); game.drainEvents(); game.ping(a.id, [5, 1, -8]); assert.equal(game.drainEvents().length, 0, 'once');
  game.ping(c.id, [9, 9, 9]); const [mine] = game.drainEvents();
  if (mine) assert.notDeepEqual(mine.pos, [9, 9, 9], 'the living mark what they look at, whatever the message says');
});
test('the messages for all this', () => {
  const parse = o => parseClientMessage(JSON.stringify(o));
  assert.deepEqual(parse({ t: 'ping', at: [1, 2, 3] }), { t: 'ping', at: [1, 2, 3] });
  assert.deepEqual(parse({ t: 'ping', at: [1, 'x', 3] }), { t: 'ping' }); assert.deepEqual(parse({ t: 'ping' }), { t: 'ping' });
  assert.deepEqual(parse({ t: 'unbuy', item: 'rifle' }), { t: 'unbuy', item: 'rifle' }); assert.equal(parse({ t: 'unbuy', item: 'horse' }), null);
  assert.deepEqual(parse({ t: 'give' }), { t: 'give' });
  assert.ok(WEAPONS.rifle);
});
