import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createStepper } from '../public/js/stepper.js';
import { TICK_DT, SILENT_USE_TICKS } from '../shared/constants.js';

// Runs the client's clock for `seconds`: a timer every half tick, and a drawn frame every `frameMs`.
function run(frameMs, timer, seconds = 3) {
  const times = []; let now = 0;
  const stepper = createStepper(() => times.push(now), TICK_DT);
  let frame = 0;
  for (now = 0; now <= seconds * 1000; now += 1) {
    const drawing = now >= frame; if (drawing) frame += frameMs;
    if (drawing || (timer && now % Math.round(TICK_DT * 500) === 0)) stepper.pump(now);
  }
  return { rate: times.length / seconds, longestGap: Math.max(...times.slice(1).map((t, i) => t - times[i])) };
}

test('input goes out 30 times a second however slowly the picture is drawn', () => {
  for (const frameMs of [16, 113, 400]) {
    const { rate, longestGap } = run(frameMs, true);
    assert.ok(Math.abs(rate - 30) < 1.5, `${frameMs} ms frames: ${rate} a second`);
    assert.ok(longestGap < 60, `${frameMs} ms frames: silent for ${longestGap} ms`);
  }
});
test('driven by the drawing alone, a slow picture would let go of E', () => {
  assert.ok(run(400, false).longestGap > SILENT_USE_TICKS * TICK_DT * 1000);
});
test('it reports how far it is into the next step, and waits while switched off', () => {
  let steps = 0;
  const stepper = createStepper(() => steps++, 0.1);
  stepper.pump(0);
  assert.ok(Math.abs(stepper.pump(50) - 0.5) < 1e-9); assert.equal(steps, 0);
  stepper.pump(130, false); assert.equal(steps, 0, 'switched off');
  stepper.pump(190); assert.equal(steps, 1, 'the time while off is not made up for');
});
test('after a long stall it does not fire a burst', () => {
  let steps = 0;
  const stepper = createStepper(() => steps++, TICK_DT);
  stepper.pump(0); stepper.pump(5000);
  assert.ok(steps <= 3, `${steps} steps`);
});
