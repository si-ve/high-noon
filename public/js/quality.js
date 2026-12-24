// How much the graphics may cost: three presets, the watch that steps down by itself when frames stay slow,
// and the frame-rate limit.
export const LEVELS = ['low', 'medium', 'high'];

// ratio: drawn pixels per CSS pixel. fancy: shadows. art: the painted pictures on the town, the sand and the guns (a phone keeps them at medium:
// they cost a texture lookup, no more draw calls). people: cowboys and horses near by throw a real shadow, which means painting the shadows anew all the time. post: the glow filter may be used. fire: the share of a fire's flames that is drawn
// (hazardview.js); they lie over each other many times, which is what a phone is slow at.
export function preset(level, { touch = false, dpr = 1 } = {}) {
  if (level === 'high') return { ratio: Math.min(dpr, 2), fancy: true, art: true, post: true, fire: 1, people: !touch };
  if (level === 'medium') return { ratio: touch ? Math.min(dpr, 1.5) : Math.min(dpr, 1.5) * 0.8, fancy: !touch, art: true, post: false, fire: 0.6, people: false };
  return { ratio: touch ? Math.min(dpr, 1) : Math.min(dpr, 1) * 0.65, fancy: false, art: false, post: false, fire: 0.35, people: false };
}

const LOADING = 5000, SETTLE = 2000, WINDOW = 4000, STALL = 500, SLOW = 1000 / 45;

// Fed every drawn frame. Returns the lower level when the middle frame of a few seconds was too slow. It never steps
// back up: going back and forth would be worse than staying. It also never goes below `floor` (medium): low strips the painted
// look and the shadows, and that is the player's call to make in the settings, not something to happen to them mid-match.
export function createAutoQuality(start, floor = 'medium') {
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
      if (at <= LEVELS.indexOf(floor) || middle <= (cap ? 1000 / cap * 1.35 : SLOW)) return null;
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

const SCALES = [1, 0.9, 0.8, 0.7, 0.6], QUICK = 1200, CALM = 8000, PATIENCE = 120000, HELD = 6000;
// How sharp the picture is, as a share of what the preset draws: a little less as soon as a fight makes the frames slow, and back
// when it is over. This is tried before anything is taken out of the picture. Nobody can tell from a steady 60 how much room there
// is above, so a step up is a try; when one does not hold, the next waits twice as long.
export function createResolution() {
  let at = 0, cap = 0, times = [], since = null, smooth = null, wait = CALM, raisedAt = -Infinity, from = null;
  const settle = now => { times = []; since = now; smooth = now; };
  return {
    scale: () => SCALES[at],
    spent: () => at === SCALES.length - 1,
    reset() { at = 0; times = []; since = smooth = null; wait = CALM; },
    setCap(limit) { cap = limit; times = []; since = smooth = null; },
    // Fed every drawn frame; returns the new scale when it changes.
    frame(ms, now) {
      from ??= now + LOADING / 2;
      if (now < from) return null;
      since ??= now; smooth ??= now;
      if (ms > STALL) { settle(now); return null; }
      times.push(ms);
      if (now - since < QUICK) return null;
      const middle = times.sort((a, b) => a - b)[times.length >> 1], usual = cap ? 1000 / cap : 1000 / 60; times = []; since = now;
      if (middle > usual * 1.15) {
        smooth = now;
        if (at === SCALES.length - 1) return null;
        if (now - raisedAt < HELD) wait = Math.min(PATIENCE, wait * 2);
        return SCALES[++at];
      }
      if (at === 0 || now - smooth < wait) return null;
      smooth = raisedAt = now; return SCALES[--at];
    },
  };
}
