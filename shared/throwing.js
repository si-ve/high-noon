// How a thrown thing flies and where a bear trap goes down. The server moves them with this, and the browser draws the
// helper with the very same steps, so the dotted line is where it really lands.
import { GRAVITY, TICK_DT } from './constants.js';
import { viewDir } from './physics.js';
import { rayWorld } from './raycast.js';

const TRAP_REACH = 1.2;
const inside = (x, y, z, b) => x > b.min[0] && x < b.max[0] && y > b.min[1] && y < b.max[1] && z > b.min[2] && z < b.max[2];

export function launch(origin, yaw, pitch, speed) {
  const [dx, dy, dz] = viewDir(yaw, pitch);
  return { x: origin[0], y: origin[1], z: origin[2], vx: dx * speed, vy: dy * speed, vz: dz * speed, stuck: false };
}
// One step. It stays where it first touches something.
export function stepThrown(d, dt, boxes) {
  if (d.stuck) return;
  d.vy -= GRAVITY * dt;
  const nx = d.x + d.vx * dt, ny = d.y + d.vy * dt, nz = d.z + d.vz * dt;
  if (ny < 0.05 || boxes.some(b => inside(nx, ny, nz, b))) {
    d.stuck = true; d.vx = d.vy = d.vz = 0; return;
  }
  d.x = nx; d.y = ny; d.z = nz;
}
// The ground under a point: where flames and smoke settle.
export function floorUnder(x, y, z, boxes) {
  const above = y + 0.01;
  return Math.max(0, above - rayWorld([x, above, z], [0, -1, 0], boxes, above));
}
// The flight of `weapon` thrown from `origin`: points along the way, the end, and whether that end is in mid-air.
export function predictThrow(origin, yaw, pitch, weapon, boxes) {
  const d = launch(origin, yaw, pitch, weapon.throwSpeed), points = [[d.x, d.y, d.z]];
  for (let t = 0; t < weapon.fuse && !d.stuck; t += TICK_DT) {
    stepThrown(d, TICK_DT, boxes);
    if (!d.stuck) points.push([d.x, d.y, d.z]);
  }
  const end = weapon.onImpact ? [d.x, floorUnder(d.x, d.y, d.z, boxes), d.z] : [d.x, d.y, d.z];
  return { points, end, airburst: !d.stuck };
}
// Where a trap would be set: a step ahead on the ground, or short of a wall.
export function trapSpot(body, yaw, boxes) {
  const dir = viewDir(yaw, 0), from = [body.x, body.y + 0.3, body.z];
  const reach = Math.max(0, Math.min(TRAP_REACH, rayWorld(from, dir, boxes, TRAP_REACH + 0.3) - 0.3));
  const x = body.x + dir[0] * reach, z = body.z + dir[2] * reach;
  return [x, floorUnder(x, body.y + 0.3, z, boxes), z];
}
