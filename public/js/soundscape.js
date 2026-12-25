// Where a sound comes from and what it is. Pure: audio.js turns the answers into noise.
import { SNEAK_FACTOR, TEAM_NAMES, WADE_FACTOR, WALK_SPEED } from '../../shared/constants.js';
import { inWater } from '../../shared/physics.js';

const HEAR_WHIZ = 1.5;       // metres
const HURT = 35;             // health below which the heart is heard

// Stereo position (-1 left … 1 right) and how far behind (0 … 1) `to` is for a listener at `from` looking along `yaw`.
export function locate(yaw, from, to) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], flat = Math.hypot(dx, dz), distance = Math.hypot(flat, dy);
  if (flat < 1e-6) return { pan: 0, behind: 0, distance };
  const right = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / flat, ahead = (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / flat;
  return { pan: right + 0, behind: Math.max(0, -ahead) + 0, distance };
}
// The point where a bullet went past `head`, or null if it did not come close (or stopped short).
export function nearMiss(from, end, head) {
  const d = [0, 1, 2].map(i => end[i] - from[i]), len2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  if (!len2) return null;
  const t = [0, 1, 2].reduce((sum, i) => sum + (head[i] - from[i]) * d[i], 0) / len2;
  if (t <= 0.02 || t >= 0.99) return null;
  const point = [0, 1, 2].map(i => from[i] + d[i] * t), distance = Math.hypot(...point.map((v, i) => v - head[i]));
  return distance < HEAR_WHIZ ? { point, distance } : null;
}
// Whether somebody going this fast (m/s) makes a noise: not while sneaking. In the water everything is slower.
export const stepsHeard = (speed, wet) => speed > WALK_SPEED * (1 + SNEAK_FACTOR) / 2 * (wet ? WADE_FACTOR : 1);
const touches = (p, b) => [0, 1, 2].every(i => p[i] >= b.min[i] - 0.05 && p[i] <= b.max[i] + 0.05);
export function materialAt(point, boxes) {
  const box = boxes.find(b => touches(point, b));
  if (box) return box.kind === 'keg' || box.kind === 'metal' ? 'metal' : box.kind === 'rock' ? 'stone' : 'wood';
  return point[1] > 0.06 ? null : inWater(boxes.water, point[0], point[2]) ? 'water' : 'sand';
}
// What the announcer says about an event, or null. view: { team, myId, phase, teams: Map(id → team), alive: Set(id) }.
export function announce(e, view) {
  switch (e.type) {
    case 'planted': return 'Dynamite planted!';
    case 'defused': return 'Dynamite defused!';
    case 'draw': return 'Draw!';
    case 'pinata': return e.what === 'up' ? 'The almighty piñata!' : e.what === 'pop' && e.id === view.myId ? 'Mega armor! Mega damage!' : null;
    case 'roundWon': return `${TEAM_NAMES[e.team]} win the round`;
    case 'matchWon': return `The ${TEAM_NAMES[e.team]} take the town!`;
    case 'kill': {
      if (view.phase !== 'live') return null;
      const team = view.teams.get(e.victim), left = [...view.alive].filter(id => id !== e.victim && view.teams.get(id) === team);
      if (left.length !== 1) return null;
      if (team !== view.team) return `One ${team === 'lawmen' ? 'lawman' : 'outlaw'} left`;
      return left[0] === view.myId ? 'You are the last one standing' : null;
    }
    default: return null;
  }
}
export const lowHealth = (hp, alive) => (alive && hp < HURT ? Math.min(1, (HURT - hp) / HURT) : 0);
