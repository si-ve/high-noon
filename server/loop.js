// Runs `step` every `period` ms on an even beat. A timer alone is only as good as the system's tick (15.6 ms on
// Windows), which sends the updates out in pairs and pauses. So: sleep while a sleep cannot overshoot, then wait
// out the rest in short turns of the event loop, which still handles the network in between.
import { performance } from 'node:perf_hooks';

const MAX_SLEEP = 16, MIN_SLEEP = 1.5, BEHIND = 5;

export function startLoop(step, period, { now = () => performance.now(), timer = setTimeout, spin = setImmediate, busy = () => true, onError = err => console.error('tick error', err) } = {}) {
  let due = now() + period, nap = MAX_SLEEP, stopped = false;           // nap: how long the shortest sleep really takes here
  function wait() {
    if (stopped) return;
    const left = due - now();
    if (left <= 0) {
      try { step(); } catch (err) { onError(err); }
      due += period;
      if (now() - due > period * BEHIND) due = now() + period;          // the computer slept: do not race to catch up
      if (due > now()) wait(); else spin(wait);                        // still behind: the network gets a turn first
    } else if (!busy()) timer(wait, left);                              // nobody is waiting for it: no need to be exact
    else if (left <= nap) spin(wait);
    else {
      const from = now();
      timer(() => { nap = Math.min(MAX_SLEEP, Math.max(MIN_SLEEP, now() - from + 0.5, nap * 0.9)); wait(); }, 1);
    }
  }
  wait();
  return () => { stopped = true; };
}
