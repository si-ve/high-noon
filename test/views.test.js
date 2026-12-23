import { test } from 'node:test'; import assert from 'node:assert/strict';
import { recordPositions, rewound } from '../server/lagcomp.js';
import { rosterOf, snapshotFor, spectatorSnapshot, worldSnapshot } from '../server/views.js';
import { keyRemap } from '../public/js/overlays.js';
import { MAX_REWIND } from '../shared/constants.js';
import { newGame, place } from './helpers.js';

test('rewound: a shot looks at where the target was, between two remembered positions', () => {
  const g = newGame(), a = g.addPlayer('A').player, b = g.addPlayer('B').player;
  place(b, 0, 0); g.time = 10; recordPositions(g);
  place(b, 4, 0); g.time = 10.2; recordPositions(g);
  g.time = 10.2;
  const at = viewTime => rewound(g, viewTime).find(p => p.id === b.id);
  assert.equal(at(10.1).x, 2, 'halfway');
  assert.equal(at(10.2).x, 4, 'no rewind for a shot of the present');
  assert.equal(at(Number.NaN).x, 4, 'nonsense means the present');
  assert.ok(a);
});

test('rewound: never further back than MAX_REWIND, whatever the client claims', () => {
  const g = newGame(), b = g.addPlayer('B').player;
  for (let k = 0; k <= 20; k++) { g.time = k * 0.1; place(b, k, 0); recordPositions(g); }
  g.time = 2.0;
  const x = rewound(g, 0).find(p => p.id === b.id).x;
  assert.ok(Math.abs(x - (2.0 - MAX_REWIND) * 10) < 1e-6, `looked back to x=${x}`);
});

test('the roster tells names, scores and money; the snapshot rows tell only what everybody may see', () => {
  const g = newGame(), a = g.addPlayer('Ann', 'secret-token').player; g.addPlayer('Ben');
  const row = rosterOf(g).find(r => r.name === 'Ann');
  assert.deepEqual(Object.keys(row).sort(), ['alive', 'deaths', 'defuses', 'id', 'kills', 'money', 'name', 'plants', 'team']);
  const world = worldSnapshot(g);
  assert.ok(world.players.every(p => !('money' in p) && !('hp' in p) && !('token' in p) && !('name' in p)));
  assert.ok(!JSON.stringify(world).includes('secret-token'));
  assert.equal(snapshotFor(g, a.id).me.money, a.money);
  assert.equal(snapshotFor(g, 9999), null);
});

test('the big screen never learns who carries the dynamite, nor does it get a "me"', () => {
  const g = newGame(); g.addPlayer('Ann'); g.addPlayer('Ben');
  const view = spectatorSnapshot(g);
  assert.equal(view.me, undefined);
  assert.ok(!('carrier' in (view.bomb ?? {})) || view.bomb.carrier == null);
});

test('keyRemap: a key moved to another action stands for the default key of that action, a key given away means nothing', () => {
  assert.deepEqual(keyRemap({}), {});
  const map = keyRemap({ forward: 'ArrowUp' });
  assert.equal(map.ArrowUp, 'KeyW');
  assert.equal(map.KeyW, 'Unbound');
});

test('reconnect: tries again with growing pauses, comes back once, and stops for a kick', async () => {
  const { createReconnect } = await import('../public/js/reconnect.js');
  const log = [], waits = [];
  let fails = 3;
  const r = createReconnect({
    connect: async () => { if (fails-- > 0) throw new Error('down'); return { id: 7 }; },
    onLost: () => log.push('lost'), onBack: c => log.push('back ' + c.id), onGiveUp: t => log.push('gave up: ' + t), finalText: 'final',
    wait: async ms => { waits.push(ms); },
  });
  await Promise.all([r.start(), r.start()]);          // a second call while trying does nothing
  assert.deepEqual(log, ['lost', 'back 7']);
  assert.deepEqual(waits, [300, 600, 1200, 1500], 'the pauses are short, grow and are capped');
  assert.equal(r.tries, null);
  const kicked = createReconnect({ connect: async () => { throw Object.assign(new Error('The host sent you away'), { reason: 'kicked' }); }, onLost() {}, onBack() { log.push('wrong'); }, onGiveUp: t => log.push(t), finalText: 'final', wait: async () => {} });
  await kicked.start();
  assert.equal(log.at(-1), 'The host sent you away'); assert.ok(!log.includes('wrong'));
  const hopeless = createReconnect({ connect: async () => { throw new Error('down'); }, onLost() {}, onBack() {}, onGiveUp: t => log.push(t), finalText: 'final', maxTries: 3, wait: async () => {} });
  await hopeless.start();
  assert.equal(log.at(-1), 'final'); assert.equal(hopeless.tries, Infinity);
});

test('reconnect: after giving up, retry() starts again, but never after a kick', async () => {
  const { createReconnect } = await import('../public/js/reconnect.js');
  let up = false; const log = [];
  const r = createReconnect({ connect: async () => { if (!up) throw new Error('down'); return { id: 9 }; }, onLost: () => log.push('lost'), onBack: c => log.push('back ' + c.id), onGiveUp: t => log.push(t), finalText: 'final', maxTries: 2, wait: async () => {} });
  await r.start();
  assert.equal(r.tries, Infinity);
  up = true;
  assert.equal(await r.retry(), true);
  assert.deepEqual(log, ['lost', 'final', 'lost', 'back 9']); assert.equal(r.tries, null);
  assert.equal(await r.retry(), false, 'nothing to retry while connected');
  const kicked = createReconnect({ connect: async () => { throw Object.assign(new Error('sent away'), { reason: 'kicked' }); }, onLost() {}, onBack() {}, onGiveUp() {}, finalText: 'final', wait: async () => {} });
  await kicked.start();
  assert.equal(await kicked.retry(), false);
  const sentAway = createReconnect({ connect: async () => ({}), onLost() {}, onBack() {}, onGiveUp() {}, finalText: 'final', wait: async () => {} });
  sentAway.giveUp('The host sent you away', { final: true });
  assert.equal(await sentAway.retry(), false);
});

test('reconnect: a nudge ends the pause at once, so a phone that just woke up does not sit out the wait', async () => {
  const { createReconnect } = await import('../public/js/reconnect.js');
  const log = [];
  const r = createReconnect({ connect: async () => ({ id: 5 }), onLost: () => log.push('lost'), onBack: c => log.push('back ' + c.id), onGiveUp: t => log.push(t), finalText: 'final', wait: () => new Promise(() => {}) });
  const run = r.start();
  assert.equal(await r.nudge(), true);
  await run;
  assert.deepEqual(log, ['lost', 'back 5']);
  assert.equal(await r.nudge(), false, 'nothing to nudge while connected');
});

test('reconnect: a nudge stops a try that hangs and starts the next one, without counting it', async () => {
  const { createReconnect } = await import('../public/js/reconnect.js');
  let t = 0, calls = 0; const log = [];
  const r = createReconnect({
    connect: ({ signal }) => (++calls === 1
      ? new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('stopped'), { reason: 'aborted' }))))
      : Promise.resolve({ id: 6 })),
    onLost() {}, onBack: c => log.push('back ' + c.id), onGiveUp: x => log.push(x), finalText: 'final', maxTries: 1, now: () => t, wait: async () => {},
  });
  const run = r.start();
  await new Promise(r => setImmediate(r));
  t = 5000;                                              // the try has been hanging for 5 s
  await r.nudge();
  await run;
  assert.equal(calls, 2); assert.deepEqual(log, ['back 6'], 'the stopped try used up none of the one try allowed');
});

test('reconnect: wake-up events arrive together, and only the first may stop a try that has just begun', async () => {
  const { createReconnect } = await import('../public/js/reconnect.js');
  let signal0 = null, release;
  const r = createReconnect({ connect: ({ signal }) => { signal0 = signal; return new Promise(res => { release = res; }); }, onLost() {}, onBack() {}, onGiveUp() {}, finalText: 'final', now: () => 100, wait: async () => {} });
  const run = r.start();
  await new Promise(r => setImmediate(r));
  await r.nudge(); await r.nudge(); await r.nudge();
  assert.equal(signal0.aborted, false, 'a try that began a moment ago is left to finish');
  release({ id: 1 }); await run;
});

test('reconnect: a nudge after giving up tries again', async () => {
  const { createReconnect } = await import('../public/js/reconnect.js');
  let up = false; const log = [];
  const r = createReconnect({ connect: async () => { if (!up) throw new Error('down'); return { id: 3 }; }, onLost() {}, onBack: c => log.push('back ' + c.id), onGiveUp: t => log.push(t), finalText: 'final', maxTries: 2, wait: async () => {} });
  await r.start(); up = true;
  assert.equal(await r.nudge(), true);
  assert.deepEqual(log, ['final', 'back 3']);
});

test('reconnect: a page that was too busy to run its own timer is not judged dead', async () => {
  const { stalled } = await import('../public/js/reconnect.js');
  assert.equal(stalled({ now: 10000, lastMessageAt: 0, graceUntil: 0, hidden: false, lastCheckAt: 9000 }), true, 'the check ran on time: judged');
  assert.equal(stalled({ now: 10000, lastMessageAt: 0, graceUntil: 0, hidden: false, lastCheckAt: 6000 }), false, 'the check itself was 4 s late: the messages are still queued');
});

test('reconnect: a connection that went silent counts as dead, but not while hidden or just back', async () => {
  const { stalled, STALL_MS } = await import('../public/js/reconnect.js');
  assert.equal(stalled({ now: 10000, lastMessageAt: 10000 - STALL_MS - 1, graceUntil: 0, hidden: false }), true);
  assert.equal(stalled({ now: 10000, lastMessageAt: 10000 - STALL_MS + 500, graceUntil: 0, hidden: false }), false);
  assert.equal(stalled({ now: 10000, lastMessageAt: 0, graceUntil: 0, hidden: true }), false, 'a hidden tab is not judged');
  assert.equal(stalled({ now: 10000, lastMessageAt: 0, graceUntil: 10500, hidden: false }), false, 'a tab that just came back gets a moment');
});

test('the smoker\'s sayings: all of them before any comes again, never twice in a row, and only ones that can play', async () => {
  const { createBag } = await import('../public/js/audio.js');
  const names = ['a', 'b', 'c', 'd'], bag = createBag(names);
  const got = Array.from({ length: 40 }, () => bag.next());
  for (let i = 0; i < 40; i += 4) assert.deepEqual([...got.slice(i, i + 4)].sort(), names, 'each round has every one once: ' + got.slice(i, i + 4));
  for (let i = 1; i < 40; i++) assert.notEqual(got[i], got[i - 1], 'twice in a row at ' + i);
  { const ahead = createBag(names), soon = ahead.peek(3); assert.equal(soon.length, 3); assert.deepEqual([ahead.next(), ahead.next(), ahead.next()], soon, 'peek tells what comes next, and takes nothing'); assert.equal(ahead.peek(9).length, 1, 'only what is left of this round'); ahead.next(); assert.equal(ahead.peek(2).length, 2, 'a new round is dealt ahead of time'); }
  const loading = createBag(names);
  assert.equal(loading.next(n => n === 'c'), 'c'); assert.equal(loading.next(() => false), null);
});

test('smoke drifts downwind, the way fire jumps (server/blaze.js spotFor moves along [cos w, 0, sin w])', async () => {
  const { windDrift } = await import('../public/js/logic.js');
  for (const w of [0, Math.PI / 2, 2.4, -1]) {
    const [dx, dz] = windDrift(w, 1, 1);
    assert.ok(Math.abs(dx - Math.cos(w)) < 1e-9 && Math.abs(dz - Math.sin(w)) < 1e-9, `wind ${w}`);
  }
  assert.deepEqual(windDrift(1.3, 0, 2), [0, 0], 'a puff just born has not moved');
  const [x, z] = windDrift(0.4, 0.5, 2); assert.ok(Math.abs(Math.hypot(x, z) - 1) < 1e-9, 'half-way with strength 2 is 1 m');
});

test('the ember of your own cigarette: steady while it burns, flaring when the Dead Calm shot is ready', async () => {
  const { emberGlow } = await import('../public/js/logic.js');
  assert.equal(emberGlow(false, 3), 1);
  for (const t of [0, 0.1, 0.37, 0.7, 2]) { const g = emberGlow(true, t); assert.ok(g >= 2.2 && g <= 3, `t ${t}: ${g}`); }
  assert.notEqual(emberGlow(true, 0), emberGlow(true, 0.05), 'it flickers');
});

test('each smoker keeps his own pitch of Christoph, so you can tell who lit up', async () => {
  const { voicePitch } = await import('../public/js/logic.js');
  assert.equal(voicePitch(7), voicePitch(7));
  assert.deepEqual([3, 4, 5].map(voicePitch), [1, 0.94, 1.06]);
});
