import { test } from 'node:test'; import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server/index.js';
import { parseClientMessage } from '../shared/protocol.js';
import { liveGame, advance } from './helpers.js';
import { pickTip, TIPS, TOUCH_TIPS } from '../public/js/tips.js';
import { guideContent } from '../public/js/calls.js';
import { createDecoder } from '../shared/wire.js';

const events = (game, type) => game.events.filter(e => e.type === type);

test('over the network only teammates are told of a smoker', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {} });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const join = name => new Promise(resolve => {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`), got = [], decode = createDecoder();
    ws.on('message', d => { const m = decode(JSON.parse(d.toString())); if (m.t === 'welcome') got.team = m.team; if (m.t === 'snap') got.push(...m.ev.filter(e => e.type === 'smoke')); });
    ws.on('open', () => { ws.send(JSON.stringify({ t: 'join', name })); resolve({ ws, got }); });
  });
  try {
    const one = await join('one'), two = await join('two'), three = await join('three');
    await sleep(200);
    assert.notEqual(one.got.team, two.got.team); assert.equal(one.got.team, three.got.team);
    one.ws.send(JSON.stringify({ t: 'smoke' })); await sleep(1500);
    assert.equal(one.got.length, 1); assert.equal(three.got.length, 1); assert.equal(two.got.length, 0, 'the enemy must not be told');
  } finally { await srv.close(); }
});
test('marks and shouts are gone: nobody used them', () => {
  for (const m of [{ t: 'ping' }, { t: 'ping', at: [1, 2, 3] }, { t: 'shout', n: 1 }]) assert.equal(parseClientMessage(JSON.stringify(m)), null);
  const guide = JSON.stringify([guideContent(false), guideContent(true), TIPS, TOUCH_TIPS]); assert.ok(!/mark(s|ed)? a spot|shout|📍|📢/i.test(guide), 'nothing speaks of them any more');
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
  assert.equal(next({ phase: 'live' }), 'smoke');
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
