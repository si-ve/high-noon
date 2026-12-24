// Fires by itself, on a phone: the thumb that aims cannot press the trigger as well. It shoots where the player's own crosshair is on an
// enemy and never turns the view. All of it is arithmetic; main.js feeds it, and the server treats the shot like any other.
import { PHASE_RULES } from '../../shared/constants.js';
import { rayPlayer, rayWorld, throughSmoke } from '../../shared/raycast.js';
import { WEAPONS } from '../../shared/weapons.js';

const FARTHEST = 60, SHOULDERS = 0.7;      // metres; and how far a shot may stray, in metres, before it is wasted
const REACTION = 150;                      // ms on an enemy before the first shot: sweeping across somebody is not aiming at them

// How far away this gun is worth firing, the way it is held right now. loose: the spread from running, jumping or riding.
export function reachOf(weapon, { aiming, loose }) {
  if (weapon.falloff) return Math.min(FARTHEST, weapon.falloff[1] * 0.7);
  return Math.min(FARTHEST, weapon.range, SHOULDERS / (weapon.spread * (aiming ? weapon.aimSpread ?? 0.5 : 1) + loose || 1e-9));
}
// Is the crosshair on an enemy whom the player can see and the gun can reach?
export function onTarget({ eye, yaw, pitch, targets, boxes, clouds, reach }) {
  const look = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  return targets.some(p => {
    const t = p.alive ? rayPlayer(eye, look, p)?.t ?? Infinity : Infinity;
    return t <= reach && rayWorld(eye, look, boxes, t) >= t && !throughSmoke(clouds, eye, eye.map((v, i) => v + look[i] * t));
  });
}
// What a player has to do with their own thumb: throw, cut, and shoot in a duel or a showdown, where waiting is the point.
export const autoFireAllowed = ({ me, phase, dueling, holding }) => !!me?.alive && PHASE_RULES[phase].fire && !dueling && !holding && !(me.bottle > 0) && !me.gatling && WEAPONS[me.current]?.kind === 'hitscan';

// Called at every step with "is the crosshair on somebody": is the trigger down?
export function createAutoFire() {
  let since = null;
  return (on, now) => { since = on ? since ?? now : null; return on && now - since >= REACTION; };
}
