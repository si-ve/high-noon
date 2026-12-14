import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startLoop } from '../server/loop.js';

const PERIOD = 1000 / 30;

// Timers that only wake on the system's tick, `tick` ms apart, and a clock that moves when something waits.
function clock(tick) {
  let t = 0, spun = 0;
  const due = [], at = (time, fn) => due.push({ time, fn });
  const boundary = from => Math.ceil(from / tick - 1e-9) * tick;           // the first tick that is not too early
  return {
    now: () => t,
    timer: (fn, ms) => at(boundary(t + Math.max(1, ms)), fn),
    spin: fn => { spun += 0.05; at(t + 0.05, fn); },
    jump: ms => { t += ms; },
    spunFor: () => spun,
    run(until) {
      while (due.length) {
        due.sort((a, b) => a.time - b.time);
        if (due[0].time > until) break;
        const next = due.shift(); t = Math.max(t, next.time); next.fn();
      }
    },
  };
}
const beats = (tick, seconds, busy = () => true) => {
  const c = clock(tick), times = [];
  const stop = startLoop(() => times.push(c.now()), PERIOD, { now: c.now, timer: c.timer, spin: c.spin, busy });
  c.run(seconds * 1000);
  return { c, times, stop, gaps: times.slice(1).map((v, i) => v - times[i]) };
};

test('steps come on an even beat although the timer only wakes every 15.6 ms', () => {
  const { times, gaps } = beats(15.6, 10);
  assert.ok(times.length >= 298 && times.length <= 300, `${times.length} steps in 10 s`);
  assert.ok(Math.max(...gaps) <= PERIOD + 0.5 && Math.min(...gaps) >= PERIOD - 0.5, `gaps ${Math.min(...gaps)}..${Math.max(...gaps)}`);
});

test('the waiting out costs less than half of one core', () => {
  assert.ok(beats(15.6, 10).c.spunFor() < 5000);
});

test('a system with fine timers hardly waits out at all', () => {
  const { c, gaps } = beats(1, 10);
  assert.ok(Math.max(...gaps) <= PERIOD + 0.5);
  assert.ok(c.spunFor() < 1500, `${c.spunFor()} ms spun`);
});

test('with nobody playing it only sleeps', () => {
  const { c, times } = beats(15.6, 10, () => false);
  assert.equal(c.spunFor(), 0); assert.ok(times.length >= 290, `${times.length} steps`);
});

test('after a long stall it does not race to catch up', () => {
  const { c, times } = beats(15.6, 1);
  const before = times.length;
  c.jump(5000); c.run(c.now() + 100);
  assert.ok(times.length - before <= 8, `${times.length - before} steps in 0.1 s`);
});

test('a step that throws does not end the loop, and stop does', () => {
  const c = clock(15.6); let n = 0; const errors = [];
  const stop = startLoop(() => { n++; if (n === 1) throw new Error('boom'); }, PERIOD, { now: c.now, timer: c.timer, spin: c.spin, onError: e => errors.push(e.message) });
  c.run(1000); assert.ok(n > 25); assert.deepEqual(errors, ['boom']);
  stop(); const after = n; c.run(c.now() + 1000); assert.equal(n, after);
});
