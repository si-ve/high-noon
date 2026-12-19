// The ten new weapons and what they need on the server: the shop rules, headshots, single shots, throwing, smoke,
// fire and the bear trap.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { BUYABLE, ITEMS, SHOP, WEAPONS } from '../shared/weapons.js';
import { buyProblem } from '../shared/shop.js';
import { predictThrow, trapSpot } from '../shared/throwing.js';
import { tryBuy } from '../server/economy.js';
import { createPlayer, resetLoadout } from '../server/player.js';
import { parseClientMessage } from '../shared/protocol.js';
import { EYE_HEIGHT, TICK_DT } from '../shared/constants.js';
import { advance, cmd, liveGame, place, TEST_MAP } from './helpers.js';

const NEW = ['walker', 'sawedoff', 'colts', 'bow', 'carbine', 'evans', 'buffalo', 'smokepot', 'firebottle', 'beartrap'];
const P = (money = 16000) => { const p = createPlayer(1, 'A', 'outlaws'); resetLoadout(p); p.alive = true; p.money = money; return p; };
let seq = 9000;
const send = (game, p, o = {}) => { game.queueInput(p.id, cmd(++seq, o)); game.tick(); };
const arm = (p, id) => {
  const w = WEAPONS[id];
  for (const o of Object.keys(p.weapons)) if (WEAPONS[o].slot === w.slot) delete p.weapons[o];
  p.weapons[id] = w.kind === 'hitscan' ? { mag: w.mag, reserve: w.reserve } : { count: 1 };
  p.current = id;
};

test('all ten are there and on the shelves of the shop, once each', () => {
  for (const id of NEW) assert.ok(WEAPONS[id], `${id} is missing`);
  const listed = SHOP.flatMap(c => c.items);
  assert.deepEqual(listed, BUYABLE);
  assert.equal(new Set(listed).size, listed.length);
  for (const id of [...NEW, 'rifle', 'shotgun', 'dynamite', 'whiskey', 'lasso', 'revolver']) assert.ok(listed.includes(id), `${id} not for sale`);
  assert.ok(SHOP.length <= 4 && SHOP.every(c => c.items.length >= 1 && c.items.length <= 9), 'two number keys reach everything');
  for (const id of listed) assert.ok((WEAPONS[id] ?? ITEMS[id]).blurb, `${id} has no description`);
});
test('the browser may buy every one of them', () => {
  for (const id of BUYABLE) assert.deepEqual(parseClientMessage(JSON.stringify({ t: 'buy', item: id })), { t: 'buy', item: id });
});
test('the first round has a gun to buy', () => {
  assert.ok(BUYABLE.some(id => WEAPONS[id]?.kind === 'hitscan' && WEAPONS[id].price > 0 && WEAPONS[id].price <= 800));
});
test('a better sidearm replaces the free revolver, but not another one that was paid for', () => {
  const p = P();
  assert.equal(tryBuy(p, 'walker', 'freeze').ok, true);
  assert.equal(p.weapons.revolver, undefined); assert.equal(p.current, 'walker'); assert.equal(p.money, 15300);
  assert.deepEqual(tryBuy(p, 'colts', 'freeze'), { ok: false, reason: 'slot-taken' });
  assert.deepEqual(tryBuy(p, 'revolver', 'freeze'), { ok: false, reason: 'slot-taken' });
  assert.equal(tryBuy(p, 'colts', 'lobby').ok, true, 'the warm-up swaps freely');
  assert.equal(tryBuy(p, 'revolver', 'lobby').ok, true);
});
test('only one kind of thing to throw at a time', () => {
  const p = P(); assert.equal(tryBuy(p, 'smokepot', 'freeze').ok, true);
  assert.deepEqual(tryBuy(p, 'firebottle', 'freeze'), { ok: false, reason: 'slot-taken' });
  assert.deepEqual(tryBuy(p, 'smokepot', 'freeze'), { ok: false, reason: 'already-owned' });
});
test('the shop in the browser uses the same rules as the server', () => {
  assert.equal(buyProblem(['knife', 'revolver'], 800, 'walker'), null);
  assert.equal(buyProblem(['knife', 'revolver'], 800, 'carbine'), 'no-money');
  assert.equal(buyProblem(['knife', 'walker'], 9000, 'bow'), 'slot-taken');
  assert.equal(buyProblem(['knife', 'walker'], 9000, 'walker'), 'already-owned');
  assert.equal(buyProblem(['knife', 'revolver', 'whiskey'], 9000, 'whiskey'), 'already-owned');
  assert.equal(buyProblem(['knife', 'walker'], 0, 'bow', true), null, 'warm-up');
});

// ---- shooting ----
const hitsFrom = game => game.drainEvents().filter(e => e.type === 'hit');
// Straight at the middle of the head or the chest from 8 m, every random number in the middle: no spread at all.
function shootAt(id, height, { riding = false } = {}) {
  const { game, a, b } = liveGame(); arm(a, id); a.riding = riding; place(b, 0, -8);
  game.rng = () => 0.5; game.drainEvents(); advance(game, 0.05); game.drainEvents();
  const pitch = Math.atan2(height - (EYE_HEIGHT + (riding ? 0.85 : 0)), 8);
  send(game, a, { pitch, fire: true, aim: true });
  return { game, a, b, hits: hitsFrom(game) };
}
test('the Walker kills with one shot to the head, not with one to the chest', () => {
  assert.equal(shootAt('walker', 1.6).b.alive, false);
  const chest = shootAt('walker', 1.1); assert.equal(chest.b.hp, 100 - WEAPONS.walker.damage);
});
test('the Buffalo Rifle kills with one shot to the chest and loads the next by itself', () => {
  const { a, b, game } = shootAt('buffalo', 1.1);
  assert.equal(b.alive, false); assert.equal(a.weapons.buffalo.mag, 0); assert.ok(a.reloadUntil > game.time, 'reloading');
  advance(game, WEAPONS.buffalo.reloadTime + 0.1);
  assert.equal(a.weapons.buffalo.mag, 1);
});
test('without the sights the Buffalo Rifle is all over the place', () => {
  const wild = aim => {
    const { game, a } = liveGame(); arm(a, 'buffalo'); game.rng = () => 1; place(a, 0, -20);
    for (let i = 0; i < 20; i++) send(game, a, { aim });
    game.drainEvents();
    send(game, a, { fire: true, aim });
    const end = game.drainEvents().find(e => e.type === 'shot').ends[0];
    return Math.abs(Math.atan2(end[0] - a.x, -(end[2] - a.z)));
  };
  assert.ok(wild(false) > 10 * wild(true), `${wild(false)} vs ${wild(true)}`);
});
test('the carbine shoots as true from the saddle as on foot, the rifle does not', () => {
  const spreadOf = (id, riding) => {
    const { game, a } = liveGame(); arm(a, id); game.rng = () => 1; place(a, 0, -20); a.riding = riding; game.drainEvents();
    game.tryFire(a);
    const end = game.drainEvents().find(e => e.type === 'shot').ends[0];
    return Math.abs(Math.atan2(end[0] - a.x, -(end[2] - a.z)));
  };
  assert.ok(Math.abs(spreadOf('carbine', true) - spreadOf('carbine', false)) < 1e-9);
  assert.ok(spreadOf('rifle', true) > spreadOf('rifle', false) + 0.005);
});
test('only the revolver fans', () => {
  for (const id of ['walker', 'colts', 'revolver']) {
    const { game, a } = liveGame(); arm(a, id); send(game, a, { alt: true });
    assert.equal(a.fanning, id === 'revolver', id);
  }
});
test('long guns drop where their owner falls, all five of them', () => {
  for (const id of ['rifle', 'shotgun', 'carbine', 'evans', 'buffalo']) {
    const { game, a, b } = liveGame(); arm(b, id); game.applyDamage(a, b, 999, false, 'revolver');
    assert.deepEqual([...game.drops.values()].map(d => d.weapon), [id], id);
  }
});

// ---- throwing ----
test('the throw helper shows exactly where the stick ends up', () => {
  for (const [id, yaw, pitch] of [['dynamite', 0, 0.2], ['smokepot', 1.1, 0.5], ['firebottle', Math.PI, 0]]) {
    const { game, a } = liveGame(); arm(a, id); place(a, 0, 15);
    const shown = predictThrow([a.x, a.y + EYE_HEIGHT, a.z], yaw, pitch, WEAPONS[id], TEST_MAP.boxes);
    game.drainEvents();
    send(game, a, { yaw, pitch, fire: true });
    assert.equal(game.dynamites.size, 1, id);
    let last = null;
    for (let i = 0; i < 120 && game.dynamites.size; i++) { const d = [...game.dynamites.values()][0]; last = [d.x, d.y, d.z]; game.tick(TICK_DT); }
    const end = game.drainEvents().find(e => e.type === 'explode' || e.type === 'cloud')?.pos ?? last;
    for (let i = 0; i < 3; i += 2) assert.ok(Math.abs(end[i] - shown.end[i]) < 0.05, `${id}: ${end} vs ${shown.end}`);
    assert.ok(shown.points.length > 3);
  }
});
test('a smoke pot leaves a cloud that goes away again, and hurts nobody', () => {
  const { game, a, b } = liveGame(); arm(a, 'smokepot'); place(a, 0, 0); place(b, 0, -8);
  send(game, a, { pitch: -0.3, fire: true }); advance(game, 2.6);
  const cloud = game.publicSnapshot(a).clouds[0];
  assert.equal(cloud.kind, 'smoke'); assert.equal(cloud.r, WEAPONS.smokepot.radius);
  assert.equal(b.hp, 100);
  advance(game, WEAPONS.smokepot.duration);
  assert.equal(game.publicSnapshot(a).clouds.length, 0);
});
test('fire burns whoever stands in it, and stops burning', () => {
  const { game, a, b, d } = liveGame(); arm(a, 'firebottle'); place(a, 6, 8); place(b, 6, 4); place(d, 16, 4);
  send(game, a, { pitch: -0.2, fire: true }); advance(game, 1.5);
  assert.equal(game.publicSnapshot(a).clouds[0]?.kind, 'fire');
  const hp = b.hp; advance(game, 1);
  assert.ok(hp - b.hp >= 25 && hp - b.hp <= 40, `${hp - b.hp} a second (the patch, and alight)`);
  assert.equal(d.hp, 100, 'out of reach');
  advance(game, 6);
  assert.equal(b.alive, false, 'who stays in it dies');
  assert.equal(game.publicSnapshot(a).clouds.length, 0);
  assert.equal(a.kills, 1);
});
test('fire does not reach through a wall', () => {
  const { game, a, b } = liveGame(); arm(a, 'firebottle');
  game.clouds.push({ id: 1, kind: 'fire', x: 0, y: 0, z: 3.6, r: 3.5, until: game.time + 3, nextBurnAt: game.time, owner: a.id, team: a.team });
  place(b, 0, 5.4);                                   // the test map has a wall from z 4 to 5
  advance(game, 1);
  assert.equal(b.hp, 100);
});

// ---- the bear trap ----
function trapped() {
  const l = liveGame(), { game, a, b } = l; arm(a, 'beartrap'); place(a, 0, 0); place(b, 0, -8);
  send(game, a, { fire: true });
  return l;
}
test('a bear trap is set in front of you and waits', () => {
  const { game, a } = trapped();
  const trap = game.publicSnapshot(a).traps[0];
  assert.ok(trap.z < -0.6 && trap.z > -2); assert.equal(trap.team, 'outlaws');
  assert.equal(a.weapons.beartrap, undefined); assert.notEqual(a.current, 'beartrap');
  const spot = trapSpot({ x: 0, y: 0, z: 0 }, 0, TEST_MAP.boxes);
  assert.ok(Math.abs(spot[2] - trap.z) < 0.01, 'the helper points at the same spot');
});
test('it lets your own side walk over it', () => {
  const { game, c } = trapped(); place(c, 0, -1.2); advance(game, 0.2);
  assert.equal(game.traps.length, 1); assert.equal(c.hp, 100);
});
test('an enemy is bitten and held, can still shoot, and gets free again', () => {
  const { game, b } = trapped(); place(b, 0, -1.2); advance(game, 0.1);
  assert.equal(b.hp, 100 - WEAPONS.beartrap.damage); assert.equal(game.traps.length, 0);
  assert.equal(game.snapshotFor(b.id).me.trapped, true);
  const at = b.z, mag = b.weapons.revolver.mag;
  for (let i = 0; i < 20; i++) send(game, b, { keys: { f: true }, fire: i === 0 });
  assert.equal(b.z, at, 'held fast'); assert.equal(b.weapons.revolver.mag, mag - 1, 'but still shooting');
  advance(game, WEAPONS.beartrap.hold);
  for (let i = 0; i < 10; i++) send(game, b, { keys: { f: true } });
  assert.ok(b.z < at - 0.5, 'free'); assert.equal(game.snapshotFor(b.id).me.trapped, false);
});
test('traps, clouds and throws are gone with the next round', () => {
  const { game, a } = trapped();
  game.clouds.push({ id: 9, kind: 'smoke', x: 0, y: 0, z: 0, r: 4, until: game.time + 99 });
  game.applyRoundEvents([{ type: 'phase', phase: 'freeze' }]);
  assert.equal(game.publicSnapshot(a).traps.length + game.publicSnapshot(a).clouds.length, 0);
});

// ---- what the balance run asked for ----
test('buckshot loses its punch with distance', () => {
  for (const id of ['shotgun', 'sawedoff']) {
    const w = WEAPONS[id], [near, far] = w.falloff;
    const pellet = distance => {
      const { game, a, b } = liveGame(); arm(a, id); place(a, 0, 3); place(b, 0, 3 - distance); game.rng = () => 0.5; b.hp = 1000; game.drainEvents();
      a.pitch = Math.atan2(1.1 - EYE_HEIGHT, distance); game.tryFire(a);
      return (1000 - b.hp) / w.pellets;
    };
    assert.ok(Math.abs(pellet(near - 1) - w.damage) < 0.01, `${id} full up close`);
    assert.ok(pellet((near + far) / 2) < w.damage * 0.75, `${id} less halfway`);
  }
});
test('the Buffalo scope needs a moment before it is true', () => {
  const miss = held => {
    const { game, a } = liveGame(); arm(a, 'buffalo'); game.rng = () => 1; place(a, 0, -20);
    for (let i = 0; i < held; i++) send(game, a, { aim: true });
    game.drainEvents(); send(game, a, { aim: true, fire: true });
    const end = game.drainEvents().find(e => e.type === 'shot').ends[0];
    return Math.abs(Math.atan2(end[0] - a.x, -(end[2] - a.z)));
  };
  const settle = WEAPONS.buffalo.settle / TICK_DT;
  assert.ok(miss(0) > 0.03, 'snapped off');
  assert.ok(miss(Math.ceil(settle) + 1) < 0.003, 'held');
});
