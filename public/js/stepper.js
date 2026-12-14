// Runs `step` at a fixed rate, however often it is pumped. The game pumps it from a timer as well as from the drawing,
// so that a slow picture does not slow down what is sent to the server.
export function createStepper(step, tickDt, { maxGap = 0.1, maxSteps = 5 } = {}) {
  let last = null, acc = 0;
  return {
    // `now` in ms. Returns how far we are into the next step (0..1), for drawing in between.
    pump(now, active = true) {
      const dt = last === null ? 0 : Math.min(maxGap, (now - last) / 1000); last = now;
      if (!active) return acc / tickDt;
      acc += dt; let steps = 0;
      while (acc >= tickDt - 1e-9 && steps < maxSteps) { step(); acc -= tickDt; steps++; }
      if (steps === maxSteps) acc = 0;
      return acc / tickDt;
    },
  };
}
