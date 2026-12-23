// Where a mark goes: the first thing in the line of sight, as [x, y, z], or null in the open sky.
import { PING_RANGE } from './constants.js';
import { viewDir } from './physics.js';
import { rayWorld } from './raycast.js';

export function spotAhead(eye, yaw, pitch, boxes) {
  const dir = viewDir(yaw, pitch), ground = dir[1] < 0 ? eye[1] / -dir[1] : Infinity;
  const t = Math.min(ground, rayWorld(eye, dir, boxes, PING_RANGE));
  return t >= PING_RANGE ? null : eye.map((v, i) => v + dir[i] * t);
}
