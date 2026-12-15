import { TEAM_NAMES } from '../../shared/constants.js';
// Small pure helpers for the client (unit-tested in Node).
import { WEAPONS } from '../../shared/weapons.js';
import { predictThrow, trapSpot } from '../../shared/throwing.js';

export function nextSlot(weapons, current, dir) {
  const slots = Object.keys(weapons).map(id => WEAPONS[id].slot).sort((a, b) => a - b);
  const i = slots.indexOf(WEAPONS[current]?.slot);
  return slots[(i + dir + slots.length) % slots.length] ?? 0;
}

// Direction of incoming damage relative to where I look: 0 front, +PI/2 right, ±PI behind.
export function hitAngle(myYaw, me, from) {
  const toSource = Math.atan2(-(from[0] - me.x), -(from[2] - me.z));
  const d = myYaw - toSource;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

export function musicFor(screen, iWon = false) {
  switch (screen) {
    case 'menu': case 'lobby': return 'cowboys';
    case 'freeze': case 'roundEnd': return 'desert';
    case 'matchEnd': return iWon ? 'cowboys' : 'failure';
    default: return null;            // silent while fighting, so shots and footsteps stay audible
  }
}

// Mouse wheel and trackpad: every mouse notch is one step, one trackpad swipe (many small events) is one step.
export function wheelStep(state, deltaY, now) {
  const quiet = now - (state.seen ?? -1e9) > 180;
  state.seen = now;
  if (quiet) { state.sum = 0; state.done = false; }
  const notch = Math.abs(deltaY) >= 90;
  state.sum = (state.sum ?? 0) + deltaY;
  if (notch ? now - (state.stepped ?? -1e9) < 60 : state.done || Math.abs(state.sum) < 40) return 0;
  const dir = Math.sign(notch ? deltaY : state.sum);
  state.sum = 0; state.done = true; state.stepped = now;
  return dir;
}

// Which way the surface under a bullet hole faces, or null if the point is in thin air.
export function surfaceNormal(point, boxes, eps = 0.02) {
  for (const b of boxes) {
    if (![0, 1, 2].every(i => point[i] >= b.min[i] - eps && point[i] <= b.max[i] + eps)) continue;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(point[i] - b.min[i]) <= eps) return [0, 1, 2].map(k => (k === i ? -1 : 0));
      if (Math.abs(point[i] - b.max[i]) <= eps) return [0, 1, 2].map(k => (k === i ? 1 : 0));
    }
  }
  return point[1] <= eps ? [0, 1, 0] : null;
}
const STREAKS = ['', '', 'Double trouble!', 'Triple threat!', 'Gunslinger!', 'Legend of the West!'];
export const streakText = n => STREAKS[Math.min(n, STREAKS.length - 1)];
const HOURS = ['morning', 'noon', 'sunset', 'dusk'];
export const timeOfDay = round => (round > 0 ? HOURS[(round - 1) % HOURS.length] : 'noon');

export const awardText = a => `${a.title}: ${a.name} — ${a.value} ${a.unit}${a.value === 1 ? '' : 's'}`;
const ROUND_TEXT = {
  elimination: t => `${TEAM_NAMES[t]} win the round!`, timeout: t => `${TEAM_NAMES[t]} win the round! (time ran out)`,
  explosion: () => 'KABOOM! Outlaws win the round', defused: () => 'Dynamite defused – Lawmen win the round',
};
export const roundText = (reason, team) => ROUND_TEXT[reason](team);

// What the death screen says. `kill` is the event; killer is null for explosions, kegs without a shooter and the train.
export function deathRecap(kill, killer, weapon) {
  if (killer === null) return { keg: 'Blown up by a powder keg', train: 'Run over by the train', firebottle: 'Burnt in your own side’s fire', beartrap: 'Caught in a bear trap' }[kill.weapon] ?? 'Blown up by the dynamite';
  const far = kill.dist === undefined ? '' : ` · ${kill.dist} m away · they had ${kill.killerHp} health left`;
  return `Killed by ${killer} with ${weapon}${kill.headshot ? ' (headshot)' : ''}${far}`;
}
// What the helper shows for the thing in your hand: the flight of a throw, the spot for a trap, or nothing.
export function throwPreview({ alive, current, weapons }, eye, { yaw, pitch }, body, boxes) {
  const w = WEAPONS[current];
  if (!alive || !(weapons[current]?.count > 0)) return null;
  if (w?.kind === 'trap') return { spot: trapSpot(body, yaw, boxes), radius: w.radius };
  return w?.kind === 'throw' ? { ...predictThrow(eye, yaw, pitch, w, boxes), radius: w.radius } : null;
}
// Which picture of the loaded rounds the HUD draws: a cylinder, a few fat shells, or a row of cartridges.
export function ammoStyle(id) {
  if (id === 'revolver' || id === 'walker') return 'revolver';
  const w = WEAPONS[id];
  return w.pellets > 1 ? 'shotgun' : w.mag >= 10 ? 'rifle many' : 'rifle';
}
