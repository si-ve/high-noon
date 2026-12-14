// How much the graphics may cost: three presets, the watch that steps down by itself when frames stay slow,
// and the frame-rate limit.
export const LEVELS = ['low', 'medium', 'high'];

// ratio: drawn pixels per CSS pixel. fancy: shadows and wood grain. post: the glow filter may be used.
export function preset(level, { touch = false, dpr = 1 } = {}) {
  if (level === 'high') return { ratio: Math.min(dpr, 2), fancy: true, post: true };
  if (level === 'medium') return { ratio: touch ? Math.min(dpr, 1.5) : Math.min(dpr, 1.5) * 0.8, fancy: !touch, post: false };
  return { ratio: touch ? Math.min(dpr, 1) : Math.min(dpr, 1) * 0.65, fancy: false, post: false };
}

const LOADING = 5000, SETTLE = 2000, WINDOW = 4000, STALL = 500, SLOW = 1000 / 45;

// Fed every drawn frame. Returns the lower level when the middle frame of a few seconds was too slow. It never steps
// back up: going back and forth would be worse than staying.
export function createAutoQuality(start) {
  let at = LEVELS.indexOf(start), cap = 0, from = null, times = [];
  return {
    level: () => LEVELS[at],
    setCap(limit) { cap = limit; times = []; },
    frame(ms, now) {
      from ??= now + LOADING;
      if (now < from) return null;
      if (ms > STALL) { times = []; from = now + SETTLE; return null; }          // a hidden tab, a loading hitch
      times.push(ms);
      if (now - from < WINDOW) return null;
      const middle = times.sort((a, b) => a - b)[times.length >> 1];
      times = []; from = now;
      if (at === 0 || middle <= (cap ? 1000 / cap * 1.35 : SLOW)) return null;
      from = now + SETTLE;
      return LEVELS[--at];
    },
  };
}

// Which of the screen's frames to draw so that no more than `cap` a second are (0: all of them).
export function createPacer() {
  let next = 0;
  return {
    due(now, cap) {
      if (!cap) { next = 0; return true; }
      const gap = 1000 / cap;
      if (next && now < next - 2) return false;                                  // 2 ms: screens are not exact
      next = !next || now - next > gap ? now + gap : next + gap;
      return true;
    },
  };
}
