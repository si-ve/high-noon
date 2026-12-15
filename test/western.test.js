import { test } from 'node:test'; import assert from 'node:assert/strict';
import { cmd, place, advance, liveGame, newGame, FAST, TEST_MAP } from './helpers.js';
import { Game } from '../server/game.js';
import { BOUNTY, SHOWDOWN_BONUS, SHOWDOWN_HOLD, TICK_DT } from '../shared/constants.js';
import { MAP } from '../shared/map.js';
import { BUYABLE, ITEMS } from '../shared/weapons.js';
import { parseClientMessage } from '../shared/protocol.js';

let seq = 500;
const send = (g, p, o = {}) => { g.queueInput(p.id, cmd(++seq, o)); g.tick(); };
const kill = (g, by, who) => g.applyDamage(by, who, 999, false, 'revolver');
const types = g => g.events.map(e => e.type);

test('showdown: one against one holds fire for a moment, then DRAW, and the winner earns a bonus', () => {
  const { game: g, a, b, c, d } = liveGame(); kill(g, a, d); g.tick(); assert.equal(g.showdown.active, false, '2 against 1 is no showdown');
  kill(g, b, c); g.tick(); assert.ok(types(g).includes('showdown')); assert.equal(g.showdown.active, true);
  place(a, 0, 0); place(b, 0, -10); g.drainEvents();
  send(g, a, { fire: true }); assert.ok(!types(g).includes('shot'), 'nobody fires before the call');
  assert.deepEqual(g.snapshotFor(a.id).showdown.ids.sort(), [a.id, b.id].sort()); assert.ok(g.snapshotFor(a.id).showdown.hold > 2);
  advance(g, SHOWDOWN_HOLD); assert.ok(types(g).includes('draw'));
  send(g, a, {}); send(g, a, { fire: true }); assert.ok(types(g).includes('shot'));
  const money = a.money; kill(g, a, b); g.tick();
  assert.ok(a.money >= money + SHOWDOWN_BONUS + 300 + 3250, 'kill, round and showdown money: ' + (a.money - money));
});
test('no showdown when a team only ever had one player, or with the dynamite burning', () => {
  const g = newGame(); const a = g.addPlayer('A').player, b = g.addPlayer('B').player; g.startMatch(); advance(g, 0.3);
  assert.equal(g.showdown.active, false); assert.ok(a && b);
  const x = liveGame(); x.game.bomb.state = 'planted'; x.game.bomb.explodeAt = x.game.time + 30; kill(x.game, x.a, x.d); kill(x.game, x.b, x.c); x.game.tick();
  assert.equal(x.game.showdown.active, false);
});
test('wanted: three kills without dying put a bounty on your head; whoever gets you is paid', () => {
  const { game: g, a, b, c, d } = liveGame(); const e = g.addPlayer('E').player; e.alive = true; e.hp = 100; e.team = 'lawmen';
  kill(g, a, b); kill(g, a, d); assert.equal(a.wanted, false); kill(g, a, e); assert.equal(a.wanted, true);
  assert.ok(g.events.some(ev => ev.type === 'wanted' && ev.id === a.id));
  assert.equal(g.snapshotFor(c.id).players.find(p => p.id === a.id).wanted, true);
  b.alive = true; b.hp = 100; const money = b.money; kill(g, b, a);
  assert.equal(b.money, money + 300 + BOUNTY); assert.equal(a.wanted, false); assert.equal(a.streak, 0);
  assert.ok(g.events.some(ev => ev.type === 'bounty' && ev.id === b.id && ev.target === a.id));
});
test('whiskey: buy one, drink it for 50 health, no shooting meanwhile, then the view sways', () => {
  assert.ok(BUYABLE.includes('whiskey')); assert.equal(parseClientMessage(JSON.stringify({ t: 'input', seq: 1, yaw: 0, pitch: 0, drink: true })).drink, true);
  const g = newGame(); const a = g.addPlayer('A').player; g.addPlayer('B'); g.startMatch(); a.money = 1000;
  assert.equal(g.buy(a.id, 'whiskey').ok, true); assert.equal(a.money, 1000 - ITEMS.whiskey.price); assert.equal(g.buy(a.id, 'whiskey').ok, false);
  advance(g, 0.3); a.hp = 30; g.drainEvents();
  send(g, a, { drink: true }); assert.ok(g.snapshotFor(a.id).me.drinking);
  send(g, a, { fire: true }); assert.ok(!types(g).includes('shot'));
  for (let i = 0; i < Math.round(1.6 / TICK_DT); i++) send(g, a);
  assert.equal(a.hp, 80); assert.equal(a.whiskey, 0); assert.ok(g.snapshotFor(a.id).me.tipsy > 2);
});
test('whiskey is not wasted at full health', () => {
  const { game: g, a } = liveGame(); a.whiskey = 1; send(g, a, { drink: true }); assert.equal(g.snapshotFor(a.id).me.drinking, false);
});

const KEG = { min: [-0.5, 0, -5.5], max: [0.5, 1, -4.5], color: '#733', kind: 'keg' };
function kegGame() {
  const g = new Game({ config: FAST, map: { ...TEST_MAP, boxes: [...TEST_MAP.boxes, KEG] }, rng: () => 0.5 });
  const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(n => g.addPlayer(n).player);
  g.startMatch(); advance(g, 0.2); place(c, -25, 25); place(d, 25, 25); g.drainEvents();
  return { g, a, b, c, d };
}
test('powder keg: one shot blows it, it hurts both teams nearby and is back next round', () => {
  const { g, a, b, c } = kegGame();
  place(a, 0, 0); place(b, 2, -5); place(c, -1.5, -5);                 // b enemy, c teammate, both next to the keg
  send(g, a, { fire: true, pitch: -0.2 });
  assert.ok(types(g).includes('keg'), 'keg should blow'); assert.ok(b.hp < 100); assert.ok(c.hp < 100, 'teammates are hurt too');
  assert.deepEqual(g.snapshotFor(a.id).kegs, [0]);
  const before = b.hp; advance(g, 0.5); a.nextFireAt = 0; send(g, a, { fire: true, pitch: -0.2 }); assert.equal(b.hp, before, 'a blown keg cannot blow again');
  g.applyRoundEvents([{ type: 'phase', phase: 'freeze' }]); assert.deepEqual(g.snapshotFor(a.id).kegs, []);
});
test('a kill by powder keg is credited to whoever shot it, but never for hurting your own side', () => {
  const { g, a, b, c } = kegGame(); place(a, 0, 0); place(b, 1.2, -5); place(c, -1.2, -5); b.hp = 5; c.hp = 5;
  send(g, a, { fire: true, pitch: -0.2 });
  assert.equal(a.kills, 1); assert.ok(g.events.some(e => e.type === 'kill' && e.victim === c.id && e.killer === null && e.weapon === 'keg'));
});
test('the town has six kegs, mirrored north and south', () => {
  const kegs = MAP.boxes.filter(b => b.kind === 'keg'); assert.equal(kegs.length, 6);
  for (const k of kegs) assert.ok(kegs.some(o => o.min[0] === k.min[0] && o.min[2] === -k.max[2]));
});
