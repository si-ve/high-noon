import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server/index.js';
import { parseClientMessage } from '../shared/protocol.js';
import { newGame } from './helpers.js';

const count = (game, team, phonesOnly) => [...game.players.values()].filter(p => p.team === team && (!phonesOnly || p.touch)).length;
const gap = (game, phonesOnly) => Math.abs(count(game, 'outlaws', phonesOnly) - count(game, 'lawmen', phonesOnly));
const join = (game, kinds) => [...kinds].map((k, i) => game.addPlayer(k + i, undefined, undefined, { touch: k === 'T' }).player);
// Every order in which `phones` phones (T) and `computers` computers (C) can arrive.
const orders = (phones, computers) => (!phones || !computers ? ['T'.repeat(phones) + 'C'.repeat(computers)]
  : [...orders(phones - 1, computers).map(o => 'T' + o), ...orders(phones, computers - 1).map(o => 'C' + o)]);

test('the join message may say it comes from a touch screen; nothing else passes', () => {
  assert.equal(parseClientMessage(JSON.stringify({ t: 'join', name: 'a', touch: true })).touch, true);
  assert.equal('touch' in parseClientMessage(JSON.stringify({ t: 'join', name: 'a', touch: 'yes' })), false);
});

test('whatever the order of arrival, the match starts with even teams and the phones split', () => {
  for (const [phones, computers] of [[4, 4], [2, 6], [3, 3], [6, 2], [2, 2], [5, 4]]) for (const order of orders(phones, computers)) {
    const game = newGame(); join(game, order);
    assert.ok(gap(game) <= 1, `${order}: teams ${gap(game)} apart while joining`);
    game.startMatch();
    assert.ok(gap(game) <= 1, `${order}: teams ${gap(game)} apart`);
    assert.equal(count(game, 'outlaws', true) + count(game, 'lawmen', true), phones, `${order}: phones counted`);
    assert.ok(gap(game, true) <= 1, `${order}: phones ${gap(game, true)} apart`);
  }
});

test('after people left, the start of the match evens the phones out by swapping', () => {
  const game = newGame(), players = join(game, 'CCCCCC');
  for (const p of players) p.touch = false;
  const outlaws = players.filter(p => p.team === 'outlaws'); outlaws[0].touch = outlaws[1].touch = true;
  game.drainEvents(); game.startMatch();
  assert.equal(count(game, 'outlaws', true), 1); assert.equal(count(game, 'lawmen', true), 1);
  assert.equal(count(game, 'outlaws'), 3); assert.equal(count(game, 'lawmen'), 3);
  assert.equal(game.drainEvents().filter(e => e.type === 'moved').length, 2);
});

test('somebody who chose their side is left there', () => {
  const game = newGame(), [a, b, c, d] = join(game, 'CCCC');
  const to = team => [a, b, c, d].filter(p => p.team === team);
  const [x, y] = to('outlaws'); x.touch = y.touch = true;
  for (const p of [x, y]) p.chose = true;
  game.startMatch();
  assert.equal(x.team, 'outlaws'); assert.equal(y.team, 'outlaws');
});

test('switching team in the warm-up counts as choosing', () => {
  const game = newGame(), [a] = join(game, 'CC');
  game.removePlayer(2);
  assert.ok(game.switchTeam(a.id, a.team === 'outlaws' ? 'lawmen' : 'outlaws').ok);
  assert.equal(a.chose, true);
});

test('the roster marks phones, and only them', () => {
  const game = newGame(); join(game, 'TC');
  const [phone, computer] = game.rosterList();
  assert.equal(phone.touch, true); assert.ok(!('touch' in computer));
});

test('the mark arrives over the wire', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {} });
  try {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`);
    await new Promise(r => ws.on('open', r));
    ws.send(JSON.stringify({ t: 'join', name: 'Phone', touch: true }));
    await new Promise(r => setTimeout(r, 200));
    assert.equal(srv.game.rosterList()[0].touch, true);
    ws.close();
  } finally { await srv.close(); }
});

test('a player the host moved stays where the host put them', () => {
  const game = newGame(), [a, b, c, d] = join(game, 'CCCC');
  const [x, y] = [a, b, c, d].filter(p => p.team === 'outlaws'), [z] = [a, b, c, d].filter(p => p.team === 'lawmen');
  x.touch = y.touch = true;
  assert.ok(game.moveToTeam(z.id, 'lawmen').ok);
  assert.ok(game.moveToTeam(x.id, 'outlaws').ok); assert.ok(game.moveToTeam(y.id, 'outlaws').ok);
  game.startMatch();
  assert.equal(x.team, 'outlaws'); assert.equal(y.team, 'outlaws');
});

test('shuffling the teams deals the phones out evenly too, and forgets earlier choices', () => {
  for (const order of ['TTTTCCCC', 'CCTTTTCC', 'TCTCCC', 'TTTCC']) {
    const game = newGame(), players = join(game, order);
    for (const p of players) p.chose = true;
    for (let i = 0; i < 20; i++) {
      game.rng = Math.random;
      assert.ok(game.shuffleTeams().ok);
      assert.ok(gap(game) <= 1, `${order}: teams ${gap(game)} apart`);
      assert.ok(gap(game, true) <= 1, `${order}: phones ${gap(game, true)} apart`);
    }
    assert.ok(players.every(p => !p.chose), 'a new deal: nobody has chosen');
  }
});
