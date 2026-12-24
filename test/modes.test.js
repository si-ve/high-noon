import { test } from 'node:test'; import assert from 'node:assert/strict';
import { FAST, TEST_MAP, advance, cmd, liveGame, newGame, place } from './helpers.js';
import { LADDER, MODES } from '../shared/modes.js';
import { createDecoder, createEncoder } from '../shared/wire.js';
import { PROTECT_TIME, RESPAWN_TIME, SHOP_TIME, respawnSpot } from '../server/modes.js';
import { createHost } from '../server/host.js';
import { roundText } from '../public/js/logic.js';
import { modeGoal } from '../public/js/modes.js';

const DEATHMATCH = { ...FAST, mode: 'deathmatch', killsToWin: 3, matchTime: 60 }, GUNGAME = { ...FAST, mode: 'gungame', matchTime: 60 };
const kill = (game, by, victim, weapon = by.current) => { victim.safeUntil = 0; game.applyDamage(by, victim, 999, false, weapon); };
const wait = game => advance(game, RESPAWN_TIME + 0.2);
const events = (game, type) => game.drainEvents().filter(e => e.type === type);

test('the mode is a setting of the lobby: an unknown one is refused, and so is a change in the middle of a match', () => {
  const g = newGame();
  assert.equal(g.setConfig({ mode: 'checkers' }).ok, false);
  assert.equal(g.setConfig({ mode: 'deathmatch', killsToWin: 25, matchTime: 300 }).ok, true);
  assert.deepEqual([g.cfg.mode, g.cfg.killsToWin, g.cfg.matchTime], ['deathmatch', 25, 300]);
  assert.equal(g.setConfig({ killsToWin: 0 }).ok, false); assert.equal(g.setConfig({ matchTime: 5 }).ok, false);
  g.addPlayer('A'); g.startMatch();
  assert.deepEqual(g.setConfig({ mode: 'gungame' }), { ok: false, reason: 'not-in-lobby' });
  assert.deepEqual(Object.keys(MODES), ['dynamite', 'deathmatch', 'gungame']);
});
test('the usual game is played when nobody chose a mode', () => {
  const { game } = liveGame(); assert.equal(game.cfg.mode, 'dynamite'); assert.equal(game.bomb.state, 'carried');
});

// ---- Team Deathmatch ----
test('Team Deathmatch: a kill is a point for the side, and nobody carries dynamite to plant', () => {
  const { game, a, b } = liveGame(DEATHMATCH);
  assert.equal(game.bomb.state, 'none');
  kill(game, a, b);
  assert.deepEqual(game.rounds.score, { outlaws: 1, lawmen: 0 });
  game.applyDamage(null, a, 999, false, 'train'); assert.deepEqual(game.rounds.score, { outlaws: 1, lawmen: 0 }, 'the train scores for nobody');
});
test('Team Deathmatch: a side that is wiped out has not lost, its people are back after a moment', () => {
  const { game, a, b, d } = liveGame(DEATHMATCH);
  kill(game, a, b); kill(game, a, d); advance(game, RESPAWN_TIME - 0.5);
  assert.equal(game.phase, 'live'); assert.equal(b.alive, false);
  advance(game, 0.7); assert.equal(b.alive && d.alive, true); assert.equal(b.hp, 100); assert.equal(game.phase, 'live');
});
test('Team Deathmatch: the kill that reaches the target ends the match at once', () => {
  const { game, a, b } = liveGame(DEATHMATCH);
  for (let i = 0; i < 3; i++) { kill(game, a, b); if (i < 2) wait(game); }
  advance(game, 0.05);
  assert.equal(game.phase, 'matchEnd'); const [won] = events(game, 'matchWon'); assert.equal(won.team, 'outlaws'); assert.ok(won.awards);
});
test('Team Deathmatch: when time runs out whoever is ahead wins; a tie goes on until the next kill', () => {
  const { game, a, b } = liveGame({ ...DEATHMATCH, matchTime: 8 });
  advance(game, 8.5); assert.equal(game.phase, 'live', 'nil all is a tie');
  kill(game, b, a); advance(game, 0.05); assert.equal(game.phase, 'matchEnd'); assert.equal(events(game, 'matchWon')[0].team, 'lawmen');
  const other = liveGame({ ...DEATHMATCH, matchTime: 8 }); kill(other.game, other.a, other.b); advance(other.game, 8.2);
  assert.equal(events(other.game, 'matchWon')[0].team, 'outlaws');
});
test('a tie nobody breaks ends some time', () => {
  const { game } = liveGame({ ...DEATHMATCH, matchTime: 5 }); advance(game, 5 + 125); assert.notEqual(game.phase, 'live');
});
test('Team Deathmatch: the shop is open for a moment after standing up, and there is always enough for a long gun', () => {
  const { game, a, b } = liveGame(DEATHMATCH);
  b.money = 0; kill(game, a, b); assert.equal(game.buy(b.id, 'carbine').ok, false, 'not while dead');
  wait(game); assert.equal(game.snapshotFor(b.id).me.shop, true); assert.equal(game.buy(b.id, 'carbine').ok, true); assert.deepEqual(game.snapshotFor(b.id).me.bought, ['carbine']);
  assert.equal(game.undoBuy(b.id, 'carbine').ok, true);
  advance(game, SHOP_TIME); assert.equal(game.snapshotFor(b.id).me.shop, false); assert.deepEqual(game.buy(b.id, 'carbine'), { ok: false, reason: 'not-buy-time' });
});
test('somebody who has just stood up cannot be hurt, until they fire or the moment is over', () => {
  const { game, a, b } = liveGame(DEATHMATCH);
  kill(game, a, b); wait(game);
  assert.equal(game.snapshotFor(a.id).players.find(p => p.id === b.id).safe, true);
  game.applyDamage(a, b, 50, false, 'revolver'); assert.equal(b.hp, 100);
  game.queueInput(b.id, cmd(1, { fire: true })); advance(game, 0.05); game.applyDamage(a, b, 50, false, 'revolver'); assert.equal(b.hp, 50, 'firing gives it up');
  kill(game, a, b); wait(game); advance(game, PROTECT_TIME); game.applyDamage(a, b, 50, false, 'revolver'); assert.equal(b.hp, 50, 'and it runs out');
});
test('the protection travels to the browsers', () => {
  const { game, a, b } = liveGame(DEATHMATCH); kill(game, a, b); wait(game);
  const seen = createDecoder()(JSON.parse(JSON.stringify(createEncoder()(game.snapshotFor(a.id)))));
  assert.equal(seen.players.find(p => p.id === b.id).safe, true); assert.equal(seen.players.find(p => p.id === a.id).safe, undefined);
  assert.deepEqual([seen.mode, seen.target], ['deathmatch', 3]);
});
test('people stand up away from their enemies and out of their sight', () => {
  const { game, a, b, c, d } = liveGame(DEATHMATCH); let n = 0; game.rng = () => (n = (n * 16807 + 11) % 2147483647) / 2147483647;
  place(b, 25, 25); place(d, 20, 20); place(c, 0, 0); kill(game, b, a);
  for (let i = 0; i < 20; i++) { const [x, , z] = respawnSpot(game, a); assert.ok(Math.min(Math.hypot(x - 25, z - 25), Math.hypot(x - 20, z - 20)) > 15, `${x}, ${z}`); }
});
test('who joins in the middle of it plays right away', () => {
  const { game } = liveGame(DEATHMATCH); const { player } = game.addPlayer('Late'); advance(game, 0.1); assert.equal(player.alive, true);
});
test('there is no showdown and no half-time, and what lies about does not stay for the whole match', () => {
  const { game, a, b, c, d } = liveGame(DEATHMATCH);
  a.weapons.rifle = { mag: 8, reserve: 8 }; kill(game, b, a); assert.equal(game.drops.size, 1);
  kill(game, b, c); wait(game); kill(game, a, d); advance(game, 0.1); assert.equal(events(game, 'showdown').length, 0);
  place(a, -20, -20); place(c, -25, -25); place(b, 25, 25); advance(game, 21); assert.equal(game.drops.size, 0);
});
test('the match after a Team Deathmatch starts from nil', () => {
  const { game, a, b } = liveGame({ ...DEATHMATCH, killsToWin: 1 }); kill(game, a, b); advance(game, 0.5);
  assert.equal(game.phase, 'lobby'); assert.deepEqual(game.rounds.score, { outlaws: 0, lawmen: 0 }); assert.ok([...game.players.values()].every(p => p.alive));
});

// ---- Gun Game ----
test('Gun Game: everybody starts with the first gun of the list and the knife, and there is nothing to buy', () => {
  const { game, a, b } = liveGame(GUNGAME);
  for (const p of [a, b]) { assert.deepEqual(Object.keys(p.weapons).sort(), [LADDER[0], 'knife'].sort()); assert.equal(p.current, LADDER[0]); }
  assert.equal(game.buy(a.id, 'whiskey').ok, false); assert.equal(game.snapshotFor(a.id).me.shop, false);
});
test('Gun Game: a kill with your gun gives the next one, a kill with anything else does not', () => {
  const { game, a, b } = liveGame(GUNGAME);
  kill(game, a, b, 'keg'); assert.equal(a.step, 0);
  wait(game); kill(game, a, b); assert.equal(a.step, 1); assert.equal(a.current, LADDER[1]); assert.ok(!a.weapons[LADDER[0]]);
  assert.deepEqual(game.rounds.score, { outlaws: 1, lawmen: 0 }, 'a side is as far as its best');
  assert.equal(game.rosterList().find(p => p.id === a.id).step, 1); assert.equal(game.snapshotFor(a.id).me.step, 1);
  assert.deepEqual(events(game, 'gunstep').map(e => [e.id, e.step]), [[a.id, 1]]);
});
test('Gun Game: the knife moves you up at any step and sends the other one a step down', () => {
  const { game, a, b } = liveGame(GUNGAME); b.step = 3;
  kill(game, a, b, 'knife'); assert.equal(a.step, 1); assert.equal(b.step, 2);
  wait(game); assert.equal(b.current, LADDER[2]);
  b.step = 0; kill(game, a, b, 'knife'); assert.equal(b.step, 0, 'nobody falls below the first');
});
test('Gun Game: the kill with the last thing on the list, the knife, wins the match for your side', () => {
  const { game, a, b } = liveGame(GUNGAME); assert.equal(LADDER.at(-1), 'knife');
  a.step = LADDER.length - 1; kill(game, a, b, 'knife'); advance(game, 0.05);
  assert.equal(game.phase, 'matchEnd'); const [won] = events(game, 'matchWon'); assert.equal(won.team, 'outlaws'); assert.deepEqual(won.hero, { id: a.id, name: 'A' });
});
test('Gun Game: ammunition does not run out, dynamite comes back, and no gun is dropped or given away', () => {
  const { game, a, b } = liveGame(GUNGAME);
  a.weapons[LADDER[0]].reserve = 1; advance(game, 0.05); assert.ok(a.weapons[LADDER[0]].reserve > 1);
  kill(game, a, b); assert.equal(game.drops.size, 0); game.giveGun(a.id); assert.equal(game.drops.size, 0);
  a.step = LADDER.indexOf('dynamite'); advance(game, 0.05); assert.equal(a.current, 'dynamite');
  game.queueInput(a.id, cmd(1, { fire: true, pitch: 0.4 })); advance(game, 0.05); assert.equal(game.dynamites.size, 1); advance(game, 0.05); assert.equal(a.weapons.dynamite.count, 1); assert.equal(a.current, 'dynamite');
});
test('Gun Game: the Gatlings are gone, and back afterwards', () => {
  const g = newGame(GUNGAME); g.map = { ...TEST_MAP, gatlings: [{ x: 5, y: 0, z: 5 }] };
  g.addPlayer('A'); g.addPlayer('B'); g.startMatch(); assert.equal(g.gatlings.length, 0); g.stopMatch(); assert.equal(g.gatlings.length, 1);
});
test('Gun Game: somebody whose connection dropped comes back on the same step', () => {
  const { game, a } = liveGame(GUNGAME); a.token = 'tok'; a.step = 4; game.removePlayer(a.id);
  const back = game.addPlayer('A', 'tok').player; advance(game, 0.1); assert.equal(back.step, 4); assert.equal(back.current, LADDER[4]);
});

// ---- bots, host, texts ----
for (const [name, config] of [['Team Deathmatch', { mode: 'deathmatch', killsToWin: 6 }], ['Gun Game', { mode: 'gungame' }]])
  test(`bots look for a fight in a ${name}`, () => {
    let n = 7; const rng = () => (n = (n * 16807) % 2147483647) / 2147483647;
    const g = newGame({ ...FAST, matchTime: 600, ...config }); g.rng = rng; g.brainRandom = rng;
    for (let i = 0; i < 6; i++) g.addBot();
    g.players.values().next().value.bot = false;                    // a match without people stops
    g.startMatch(); advance(g, 90); const all = [...g.players.values()];
    assert.ok(all.reduce((s, p) => s + p.kills, 0) >= 5 || g.phase !== 'live', 'kills: ' + all.map(p => p.kills));
  });
test('the host remembers the mode', async () => {
  const { mkdtempSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path');
  const file = join(mkdtempSync(join(tmpdir(), 'mode-')), 's.json');
  createHost(newGame({}), { file }).config({ mode: 'gungame', killsToWin: 55, matchTime: 420 });
  const g = newGame({}); createHost(g, { file }); assert.deepEqual([g.cfg.mode, g.cfg.killsToWin, g.cfg.matchTime], ['gungame', 55, 420]);
});
test('the line under the score says what the match is about', () => {
  assert.match(modeGoal({ mode: 'dynamite', phase: 'live', round: 3, roundsToWin: 8 }), /Round 3 · first to 8/);
  assert.match(modeGoal({ mode: 'dynamite', phase: 'lobby', round: 0, roundsToWin: 8 }), /First to 8 rounds/);
  assert.match(modeGoal({ mode: 'deathmatch', phase: 'live', target: 40 }), /Team Deathmatch · first to 40 kills/);
  assert.match(modeGoal({ mode: 'gungame', phase: 'live', target: 11, step: 2 }), /gun 3 of 11/);
  assert.match(roundText('elimination', 'outlaws'), /Outlaws win/);
});
