// Whom a player is looking at: the one closest to the middle of the view, within reach and not behind a wall or smoke.
import { rayWorld } from '../shared/raycast.js';
import { viewDir } from '../shared/physics.js';
import { smoked } from './hazards.js';

export function lookedAt(game, p, range, cone, fits = _q => true) {
  const eye = game.eye(p), dir = viewDir(p.yaw, p.pitch), solid = game.boxes.filter(b => !b.thin);
  let best = null, bestAngle = cone;
  for (const q of game.players.values()) {
    if (q === p || !q.alive || !fits(q)) continue;
    const to = [q.x - eye[0], q.y + 1.1 - eye[1], q.z - eye[2]], far = Math.hypot(...to);
    if (far > range || far < 0.01) continue;
    const unit = to.map(v => v / far), angle = Math.acos(Math.min(1, unit[0] * dir[0] + unit[1] * dir[1] + unit[2] * dir[2]));
    if (angle < bestAngle && rayWorld(eye, unit, solid, far) >= far - 0.01 && !smoked(game, eye, [q.x, q.y + 1.1, q.z])) { best = q; bestAngle = angle; }
  }
  return best;
}
