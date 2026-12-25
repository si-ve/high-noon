// Aim assist, on a phone: while the thumb is moving, the view goes along with part of the movement of an enemy near the crosshair. The rest is the
// thumb's work, the view never turns by itself, and it knows no more than the player sees. Arithmetic only; main.js feeds it at every picture.
import { HORSE_SEAT, LOW_DROP } from '../../shared/constants.js';
import { viewDir } from '../../shared/physics.js';
import { rayWorld, throughSmoke } from '../../shared/raycast.js';

// The settings' three levels. follow: the share of an enemy's movement that the view takes over. width: how far beside them it still works, in
// metres at the enemy, so it grows with the distance the way their body does. `npm run fairness` says what these numbers do to a duel against
// a mouse. No slowdown next to an enemy: the same in both directions it holds the thumb back, and on the way out only, shaking the thumb is enough to stay on them.
export const ASSIST_LEVELS = Object.freeze({ off: null, mid: Object.freeze({ follow: 0.4, width: 1 }), high: Object.freeze({ follow: 0.5, width: 1 }) });
export const assistLevel = v => (v === true ? 'mid' : v === false ? 'off' : Object.hasOwn(ASSIST_LEVELS, v) ? v : 'mid');   // an old settings file has true or false

const CHEST = 1.2, HEAD = 1.6;             // metres above the feet: an enemy counts as seen when one of the two is
const STEADY = 0.1;                        // seconds over which the thumb's speed is taken: one picture may bring two of its steps, the next none
const LEAST = 0.2;                         // the thumb has to go at least this share of the enemy's speed for all of the help, whichever way
const FASTEST = 30;                        // metres a second, two riders passing each other: whoever is quicker was put somewhere else

const bearing = to => [Math.atan2(-to[0], -to[2]), Math.atan2(to[1], Math.hypot(to[0], to[2]))];      // yaw and pitch of a direction

// How far the crosshair is beside this enemy, or Infinity: too far beside them, too far away, or not to be seen.
function beside(p, width, { eye, yaw, pitch, boxes, clouds, sight }) {
  const look = viewDir(yaw, pitch), lift = p.riding ? HORSE_SEAT : p.low ? -LOW_DROP : 0; let best = Infinity;
  for (const height of [CHEST, HEAD]) {
    const to = [p.x - eye[0], p.y + height + lift - eye[1], p.z - eye[2]], far = Math.hypot(...to), dir = to.map(v => v / far);
    const angle = Math.acos(Math.min(1, look[0] * dir[0] + look[1] * dir[1] + look[2] * dir[2]));
    if (far < 0.5 || far > sight || angle > Math.atan(width / far) || angle >= best) continue;
    if (rayWorld(eye, dir, boxes, far) >= far - 0.1 && !throughSmoke(clouds, eye, to.map((v, i) => v + eye[i]))) best = angle;
  }
  return best;
}

export function createAimAssist() {
  let held = null, speed = 0;              // whom it follows and where they were; how fast the thumb turns the view
  // Once for every picture. swiped: how far the thumb has turned the view since the last one. Answers how much further to turn it: [yaw, pitch].
  return (dt, scene) => {
    if (dt <= 0) return [0, 0];
    const { level, swiped, targets, eye } = scene, assist = ASSIST_LEVELS[assistLevel(level)], last = held; held = null;
    speed += (Math.hypot(...swiped) / dt - speed) * (1 - Math.exp(-dt / STEADY));
    if (!assist) return [0, 0];
    // The one it was following, or else the nearest to the crosshair.
    const near = targets.map(p => ({ p, off: p.alive ? beside(p, assist.width, scene) : Infinity })).filter(n => n.off < Infinity).sort((a, b) => a.off - b.off);
    const { p } = near.find(n => n.p.id === last?.id) ?? near[0] ?? {};
    if (!p) return [0, 0];
    // Measured at the same height whether they stand, duck or ride, so that ducking does not tug at the view.
    held = { id: p.id, to: [p.x - eye[0], p.y + CHEST - eye[1], p.z - eye[2]] };
    if (held.id !== last?.id || Math.hypot(...held.to.map((v, i) => v - last.to[i])) > FASTEST * dt) return [0, 0];
    const [yaw, pitch] = bearing(held.to), [oldYaw, oldPitch] = bearing(last.to), moved = [Math.atan2(Math.sin(yaw - oldYaw), Math.cos(yaw - oldYaw)), pitch - oldPitch];
    const pace = Math.hypot(...moved) / dt, share = pace ? assist.follow * Math.min(1, speed / (LEAST * pace)) : 0;
    return [moved[0] * share, moved[1] * share];
  };
}
