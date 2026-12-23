// Phone controls, the arithmetic: what a thumb on the glass means. The buttons themselves are in touch-controls.js.
import { HORSE_SEAT, LOW_DROP } from '../../shared/constants.js';
import { rayWorld } from '../../shared/raycast.js';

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

const ASSIST_RANGE = 60;
// The settings' three levels: how fast the view turns while the crosshair is on an enemy (turn: 1 = as normal) and how wide that catching zone is
// (width: metres across at the enemy, so it grows with the distance the way the enemy's body does). mid is what the game always had.
export const ASSIST_LEVELS = Object.freeze({ off: null, mid: { turn: 0.45, width: 0.7 }, high: { turn: 0.18, width: 1.5 } });
export const assistLevel = v => (v === true ? 'mid' : v === false ? 'off' : Object.hasOwn(ASSIST_LEVELS, v) ? v : 'mid');   // an old settings file has true or false
// How fast a swipe turns the view: slower while the crosshair is on or next to an enemy you can see.
export function aimFriction(eye, yaw, pitch, targets, boxes, level = 'mid') {
  const assist = ASSIST_LEVELS[assistLevel(level)];
  if (!assist) return 1;
  const look = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  for (const p of targets) {
    if (!p.alive) continue;
    const to = [p.x - eye[0], p.y + 1.2 + (p.riding ? HORSE_SEAT : p.low ? -LOW_DROP : 0) - eye[1], p.z - eye[2]];
    const far = Math.hypot(...to);
    if (far < 0.5 || far > ASSIST_RANGE) continue;
    const dir = to.map(v => v / far), angle = Math.acos(Math.min(1, look[0] * dir[0] + look[1] * dir[1] + look[2] * dir[2]));
    if (angle <= Math.atan(assist.width / far) && rayWorld(eye, dir, boxes, far) >= far - 0.1) return assist.turn;
  }
  return 1;
}

// The game's messages name keys; a phone has buttons.
const TEXTS = [
  [/^Hold E to (plant|defuse)/, (_, what) => `Hold ${what.toUpperCase()}`],
  [/^E: take the /, 'TAKE: the '],
  [/^E: ride the horse.*$/, 'RIDE the horse'],
  [/ · E: leave it$/, ''],
  [/\(B: free guns\)/, '(🛒 free guns)'],
  [/press G$/, 'tap ⚔'],
  [/click for next/, 'tap for next'],
  [/\bT marks a spot/, '📍 marks a spot'],
  [/\bF to (fly|follow)/, '🕊 to $1'],
];
export const touchText = text => TEXTS.reduce((out, [from, to]) => out.replace(from, to), text);
