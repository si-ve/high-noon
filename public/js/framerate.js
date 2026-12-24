// How smoothly the game runs here, for the host: every ten seconds the frames a second, and the same for its slow moments
// (one frame in twenty took at least that long).
const EVERY = 10000, ELSEWHERE = 1000;

export function createFrameReport() {
  let since = null, times = [];
  return {
    // Fed every drawn frame; returns { fps, low } when it is time to tell.
    frame(ms, now) {
      if (since === null || ms > ELSEWHERE) { since = now; times = []; return null; }       // another app was in front
      times.push(ms);
      if (now - since < EVERY) return null;
      const sorted = times.sort((a, b) => a - b), slow = sorted[Math.floor(sorted.length * 0.95)];
      const told = { fps: Math.round(times.length * 1000 / (now - since)), low: Math.round(1000 / slow) };
      since = now; times = []; return told;
    },
  };
}
