import { test } from 'node:test'; import assert from 'node:assert/strict';
import { cmd, place, advance, liveGame } from './helpers.js';
import { MAX_REWIND, TICK_DT } from '../shared/constants.js';
import { moveSpread } from '../shared/weapons.js';
import { parseClientMessage } from '../shared/protocol.js';
import { createInterpolator } from '../public/js/interpolation.js';
import { wheelStep } from '../public/js/logic.js';

let seq = 100;
const send = (g, p, o) => { g.queueInput(p.id, cmd(++seq, o)); g.tick(); };
const shots = g => g.events.filter(e => e.type === 'shot');

// b stands 10 m in front of a, then steps 2 m sideways.
function sidestep() {
  const x = liveGame(), { game: g, a, b } = x;
  advance(g, 0.1); const seen = g.time;          // what a's screen still shows
  place(b, 2, -10); advance(g, 0.1); g.drainEvents();
  return { ...x, seen };
}
test('a shot hits what the shooter saw on screen, not where the target is by now', () => {
  const { game: g, a, b, seen } = sidestep();
  send(g, a, { fire: true }); assert.equal(b.hp, 100, 'without a view time the old spot is empty');
  advance(g, 0.5); a.nextFireAt = 0; place(b, 0, -10); advance(g, 0.1); const then = g.time; place(b, 2, -10); advance(g, 0.1);
  send(g, a, { fire: true, at: then }); assert.ok(b.hp < 100, 'rewound hit');
});
test('the server rewinds at most MAX_REWIND, so nobody can shoot far into the past', () => {
  const { game: g, a, b, seen } = sidestep();
  advance(g, MAX_REWIND + 0.3); send(g, a, { fire: true, at: seen });
  assert.equal(b.hp, 100);
});
test('running and jumping spread the shot; standing and sneaking do not', () => {
  assert.equal(moveSpread(0, true), 0); assert.equal(moveSpread(2.4, true), 0);
  assert.ok(moveSpread(5.5, true) >= 0.02); assert.ok(moveSpread(0, false) > moveSpread(5.5, true));
});
test('fan the hammer: one press empties the revolver quickly, without pressing again', () => {
  const { game: g, a } = liveGame(); g.drainEvents();
  send(g, a, { alt: true }); for (let i = 0; i < Math.round(1.2 / TICK_DT); i++) send(g, a, { alt: true });
  assert.equal(shots(g).length, 6); assert.equal(a.weapons.revolver.mag, 0);
  send(g, a, { reload: true, alt: true }); advance(g, 3); send(g, a, { alt: true });
  assert.equal(shots(g).length, 6, 'holding the button through a reload does not fan again');
  send(g, a, {}); send(g, a, { alt: true }); assert.equal(shots(g).length, 7, 'a new press fans again');
});
test('input carries the view time and the second fire button', () => {
  const m = parseClientMessage(JSON.stringify({ t: 'input', seq: 1, yaw: 0, pitch: 0, keys: {}, alt: true, at: 12.5 }));
  assert.equal(m.alt, true); assert.equal(m.at, 12.5);
  assert.equal('at' in parseClientMessage(JSON.stringify({ t: 'input', seq: 1, yaw: 0, pitch: 0, at: 'soon' })), false);
});
test('the interpolator says which server moment is on screen', () => {
  const i = createInterpolator(100);
  for (let k = 0; k <= 10; k++) i.push(1000 + k * 50, [], 5000 + k * 50);
  assert.ok(Math.abs(i.renderTime(5500) - 1.4) < 0.01);
});
test('mouse wheel notches each switch once; one trackpad swipe switches once', () => {
  const state = {}; const feed = (list) => list.map(([t, dy]) => wheelStep(state, dy, t)).filter(Boolean);
  assert.deepEqual(feed([[1000, 100], [1100, 100], [1200, -100]]), [1, 1, -1]);
  assert.deepEqual(feed(Array.from({ length: 60 }, (_, i) => [3000 + i * 16, 12])), [1]);
});
