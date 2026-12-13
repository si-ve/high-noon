export function viewDir(yaw, pitch) {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}
export function yawToward(fromX, fromZ, toX, toZ) {
  return Math.atan2(-(toX - fromX), -(toZ - fromZ));
}

import { GRAVITY, JUMP_VELOCITY, PLAYER_HALF_WIDTH, PLAYER_HEIGHT, SNEAK_FACTOR, WALK_SPEED } from './constants.js';

const EPS = 1e-4;

export function playerAabb(x, y, z) {
  return {
    min: [x - PLAYER_HALF_WIDTH, y, z - PLAYER_HALF_WIDTH],
    max: [x + PLAYER_HALF_WIDTH, y + PLAYER_HEIGHT, z + PLAYER_HALF_WIDTH],
  };
}
function overlap(a, b) {
  return a.min[0] < b.max[0] && a.max[0] > b.min[0] &&
    a.min[1] < b.max[1] && a.max[1] > b.min[1] &&
    a.min[2] < b.max[2] && a.max[2] > b.min[2];
}
export function overlapsAny(min, max, boxes) {
  const a = { min, max };
  for (const b of boxes) if (overlap(a, b)) return true;
  return false;
}

export function movePlayer(body, keys, yaw, dt, boxes) {
  const fwd = (keys.f ? 1 : 0) - (keys.b ? 1 : 0);
  const side = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
  let wx = -Math.sin(yaw) * fwd + Math.cos(yaw) * side;
  let wz = -Math.cos(yaw) * fwd - Math.sin(yaw) * side;
  const len = Math.hypot(wx, wz);
  const speed = keys.walk ? WALK_SPEED * SNEAK_FACTOR : WALK_SPEED;
  if (len > 0) { wx = wx / len * speed; wz = wz / len * speed; }
  body.vx = wx; body.vz = wz;
  if (keys.j && body.onGround) body.vy = JUMP_VELOCITY;
  body.vy -= GRAVITY * dt;

  for (const axis of [0, 2]) {
    const k = axis === 0 ? 'x' : 'z', vk = axis === 0 ? 'vx' : 'vz';
    body[k] += body[vk] * dt;
    const a = playerAabb(body.x, body.y, body.z);
    for (const b of boxes) {
      if (!overlap(a, b)) continue;
      body[k] = body[vk] > 0 ? b.min[axis] - PLAYER_HALF_WIDTH - EPS : b.max[axis] + PLAYER_HALF_WIDTH + EPS;
      body[vk] = 0;
      const a2 = playerAabb(body.x, body.y, body.z); a.min = a2.min; a.max = a2.max;
    }
  }

  body.y += body.vy * dt;
  body.onGround = false;
  const a = playerAabb(body.x, body.y, body.z);
  for (const b of boxes) {
    if (!overlap(a, b)) continue;
    if (body.vy <= 0) { body.y = b.max[1]; body.onGround = true; }
    else body.y = b.min[1] - PLAYER_HEIGHT - EPS;
    body.vy = 0;
    const a2 = playerAabb(body.x, body.y, body.z); a.min = a2.min; a.max = a2.max;
  }
  if (body.y <= 0) { body.y = 0; body.vy = 0; body.onGround = true; }
}
