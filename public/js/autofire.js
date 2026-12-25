// Fires by itself, on a phone: the thumb that aims cannot press the trigger as well. It shoots where the player's own crosshair is on an
// enemy and never turns the view. All of it is arithmetic; main.js feeds it, and the server treats the shot like any other.
import { PHASE_RULES } from '../../shared/constants.js';
import { rayPlayer, rayWorld, throughSmoke } from '../../shared/raycast.js';
import { WEAPONS } from '../../shared/weapons.js';

export const FARTHEST = 60;                // metres: farther off a phone does not help at all
const SHOULDERS = 0.7;                     // metres a shot may stray before it is wasted
const REACTION = 150;                      // ms on an enemy before the first shot: sweeping across somebody is not aiming at them. With 60 a phone hits nearly everybody who runs past a corner (npm run fairness)
const GAP = 100;                           // ms off the enemy that do not start the wait again: hands shake, and a post may be in between

// How far away this gun is worth firing, the way it is held right now. loose: the spread from running, jumping or riding; sight: how far one sees.
export function reachOf(weapon, { aiming, loose, sight = FARTHEST }) {
  if (weapon.falloff) return Math.min(sight, weapon.falloff[1] * 0.7);
  return Math.min(sight, weapon.range, SHOULDERS / (weapon.spread * (aiming ? weapon.aimSpread ?? 0.5 : 1) + loose || 1e-9));
}
// Is the crosshair on an enemy whom the player can see and the gun can reach?
export function onTarget({ eye, yaw, pitch, targets, boxes, clouds, reach }) {
  const look = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  return targets.some(p => {
    const t = p.alive ? rayPlayer(eye, look, p)?.t ?? Infinity : Infinity;
    return t <= reach && rayWorld(eye, look, boxes, t) >= t && !throughSmoke(clouds, eye, eye.map((v, i) => v + look[i] * t));
  });
}
// What a player has to do with their own thumb: throw, cut, and shoot in a duel or a showdown, where waiting is the point. And the first shot after
// standing up again: for a moment nobody can hurt them, and a shot ends that (server/modes.js).
export const autoFireAllowed = ({ me, phase, dueling, holding, safe = false }) => !!me?.alive && PHASE_RULES[phase].fire && !dueling && !holding && !safe && !(me.bottle > 0) && !me.gatling && WEAPONS[me.current]?.kind === 'hitscan';

// Called at every step with "is the crosshair on somebody": is the trigger down? reset(): while something forbids it to fire, the wait does not run.
export function createAutoFire(wait = REACTION) {
  let since = null, seen = 0;
  const fires = (on, now) => {
    if (on) { if (since === null || now - seen > GAP) since = now; seen = now; }
    return on && now - since >= wait;
  };
  return Object.assign(fires, { reset() { since = null; } });
}
