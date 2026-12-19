import { test } from 'node:test'; import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server/index.js';
import { parseClientMessage } from '../shared/protocol.js';
import { liveGame, advance, place } from './helpers.js';
import { pickTip, TIPS } from '../public/js/tips.js';
import { createDecoder } from '../shared/wire.js';

const events = (game, type) => game.events.filter(e => e.type === type);

test('a ping lands where the player looks and is meant for their team only', () => {
  const { game, a } = liveGame();
  place(a, 0, 20, 0, 0); game.drainEvents();          // looking straight at the north wall
  game.ping(a.id);
  const [e] = events(game, 'ping');
  assert.equal(e.only, a.team); assert.equal(e.id, a.id);
  assert.ok(Math.abs(e.pos[2] - 5) < 0.01, 'stops on the wall block at z=5: ' + e.pos);
});
test('a ping on the ground stops at the ground; the open sky gives none', () => {
  const { game, a } = liveGame();
  place(a, -20, 0, 0, -0.6); game.drainEvents();
  game.ping(a.id);
  assert.ok(Math.abs(events(game, 'ping')[0].pos[1]) < 0.01);
  advance(game, 2); a.pitch = 1.2; game.drainEvents();
  game.ping(a.id); assert.equal(events(game, 'ping').length, 0);
});
test('pings and shouts are rate limited, and the dead stay silent', () => {
  const { game, a, b } = liveGame();
  place(a, -20, 0, 0, -0.6); game.drainEvents();
  game.ping(a.id); game.ping(a.id); assert.equal(events(game, 'ping').length, 1);
  game.shout(a.id, 1); game.shout(a.id, 2); assert.equal(events(game, 'shout').length, 1);
  advance(game, 2.1); game.drainEvents();
  game.shout(a.id, 2); assert.deepEqual(events(game, 'shout')[0], { type: 'shout', only: a.team, id: a.id, n: 2 });
  game.applyDamage(a, b, 999, false, 'revolver'); game.drainEvents();
  game.ping(b.id); game.shout(b.id, 1);
  assert.equal(events(game, 'ping').length + events(game, 'shout').length, 0, 'the dead must not give away positions');
});
test('protocol accepts ping and the four shouts', () => {
  const p = m => parseClientMessage(JSON.stringify(m));
  assert.deepEqual(p({ t: 'ping', pos: [1, 2, 3] }), { t: 'ping' });
  assert.deepEqual(p({ t: 'shout', n: 4 }), { t: 'shout', n: 4 });
  for (const n of [0, 5, 1.5, '1', undefined]) assert.equal(p({ t: 'shout', n }), null, String(n));
});
test('over the network only teammates receive a shout', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {} });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const join = name => new Promise(resolve => {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`), got = [], decode = createDecoder();
    ws.on('message', d => { const m = decode(JSON.parse(d.toString())); if (m.t === 'welcome') got.team = m.team; if (m.t === 'snap') got.push(...m.ev.filter(e => e.type === 'shout')); });
    ws.on('open', () => { ws.send(JSON.stringify({ t: 'join', name })); resolve({ ws, got }); });
  });
  try {
    const one = await join('one'), two = await join('two'), three = await join('three');
    await sleep(200);
    assert.notEqual(one.got.team, two.got.team); assert.equal(one.got.team, three.got.team);
    one.ws.send(JSON.stringify({ t: 'shout', n: 3 })); await sleep(300);
    assert.equal(one.got.length, 1); assert.equal(three.got.length, 1); assert.equal(two.got.length, 0, 'the enemy must not hear it');
  } finally { await srv.close(); }
});
test('each tip shows once, when it is useful', () => {
  const base = { phase: 'lobby', alive: true, team: 'outlaws', current: 'revolver', hp: 100, whiskey: 0, carrier: false, planted: false, deadCam: true };
  const seen = new Set();
  const next = ctx => { const t = pickTip(seen, { ...base, ...ctx }); if (t) seen.add(t); return t; };
  assert.equal(next({}), 'welcome');
  assert.equal(next({}), null, 'nothing twice');
  assert.equal(next({ phase: 'freeze' }), 'shop');
  assert.equal(next({ phase: 'live', carrier: true }), 'carry');
  assert.equal(next({ phase: 'live', team: 'lawmen', planted: true }), 'defuse');
  assert.equal(next({ phase: 'live', whiskey: 1, hp: 40 }), 'whiskey');
  assert.equal(next({ phase: 'live', alive: false }), 'dead');
  assert.equal(next({ phase: 'live', lasso: 1 }), 'lasso');
  assert.equal(next({ phase: 'live' }), 'fan');
  assert.equal(next({ phase: 'live' }), 'team');
  for (const id of seen) assert.ok(TIPS[id]?.length > 10, 'text for ' + id);
});

test('a cigarette: the smoker says the line to their team, one at a time, and never when dead', () => {
  const { game, a, b } = liveGame();
  game.drainEvents();
  game.smoke(a.id); game.smoke(a.id);                    // (the second press while lighting up does nothing)
  advance(game, 0.9);
  assert.deepEqual(events(game, 'smoke'), [{ type: 'smoke', only: a.team, id: a.id }]);
  advance(game, 10.1); game.drainEvents();
  game.smoke(a.id); advance(game, 0.9); assert.equal(events(game, 'smoke').length, 1);
  game.applyDamage(a, b, 999, false, 'revolver'); game.drainEvents();
  game.smoke(b.id); assert.equal(events(game, 'smoke').length, 0);
  assert.deepEqual(parseClientMessage(JSON.stringify({ t: 'smoke', n: 3 })), { t: 'smoke' });
});
