// Phone controls, the arithmetic: what a thumb on the glass means. The buttons themselves are in touch-controls.js.

// A finger as the main pointer means a phone or tablet; a laptop with a touch screen stays a laptop. ?touch=1 / 0 overrules.
export function isTouchMode(search, coarsePointer) {
  const forced = new URLSearchParams(search).get('touch');
  return forced === null ? coarsePointer : forced !== '0';
}

// An iPhone's browser cannot go full screen, and its bars take a quarter of the height. A page opened from the home screen has none.
export const needsHomeScreen = (userAgent, standalone) => /iPhone|iPod/.test(userAgent) && !standalone;

const DEAD = 0.18, FULL = 0.9, STRAIGHT = 0.12;            // shares of the stick's radius: a resting thumb, and where it is a full run; nearly straight is straight

// Offset of the thumb from the middle of the stick (screen pixels, y down) as a push: x to the right, y forward, 1 is a full run.
// Two decimals, because the page and the server must work with the very same numbers. Nothing while the thumb rests.
export function stickPush(dx, dy, radius) {
  const length = Math.hypot(dx, dy);
  if (length < radius * DEAD) return {};
  const push = Math.min(1, length / (radius * FULL)); let x = dx / length, y = -dy / length;
  if (Math.abs(x) < STRAIGHT) { x = 0; y = Math.sign(y); } else if (Math.abs(y) < STRAIGHT) { y = 0; x = Math.sign(x); }
  const two = v => Math.round(v * push * 100) / 100 || 0;
  return { x: two(x), y: two(y) };
}
// Dragged far up and let go: keep running (PUBG's sprint lock).
export const runLocks = (dx, dy, radius) => dy < -1.7 * radius && Math.abs(dx) < radius;

// The game's messages name keys; a phone has buttons.
const TEXTS = [
  [/^Hold E to (plant|defuse)/, (_, what) => `Hold ${what.toUpperCase()}`],
  [/^E: take the /, 'TAKE: the '],
  [/^E: ride the horse.*$/, 'RIDE the horse'],
  [/ · E: leave it$/, ''],
  [/\(B: free guns\)/, '(🛒 free guns)'],
  [/press G$/, 'tap ⚔'],
  [/^Take the knife \(3\)/, 'Tap the knife'],
  [/^Strike the piñata/, '🔥 Strike the piñata'],
  [/click for next/, 'tap for next'],
  [/\bF to (fly|follow)/, '🕊 to $1'],
];
export const touchText = text => TEXTS.reduce((out, [from, to]) => out.replace(from, to), text);
