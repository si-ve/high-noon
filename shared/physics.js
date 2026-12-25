export function viewDir(yaw, pitch) {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}
export function yawToward(fromX, fromZ, toX, toZ) {
  return Math.atan2(-(toX - fromX), -(toZ - fromZ));
}

import { EYE_HEIGHT, GRAVITY, LIGHT_FEET, LOW_DROP, QUIET_PUSH, WADE_FACTOR, HOOKED_SPEED, HORSE_JUMP, HORSE_SEAT, HORSE_SPEED, JUMP_VELOCITY, PLAYER_HALF_WIDTH, PLAYER_HEIGHT, SNEAK_FACTOR, WALK_SPEED } from './constants.js';

const EPS = 1e-4;

export function playerAabb(x, y, z, height = PLAYER_HEIGHT) {
  return {
    min: [x - PLAYER_HALF_WIDTH, y, z - PLAYER_HALF_WIDTH],
    max: [x + PLAYER_HALF_WIDTH, y + height, z + PLAYER_HALF_WIDTH],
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

// Water a map may have: zones [x0, x1, z0, z1] (kept on the map's list of boxes as `boxes.water`).
export const inWater = (zones, x, z) => !!zones && zones.some(w => x > w[0] && x < w[1] && z > w[2] && z < w[3]);

// How high above his feet somebody's eyes are.
export const eyeHeight = p => EYE_HEIGHT - (p.low && !p.riding ? LOW_DROP : 0) + (p.riding ? HORSE_SEAT : 0);
// Which way the keys push: [forward, right]. A stick says it in numbers (x, y: 1 is a full push), keys are all or nothing.
const pushed = keys => !!(keys.x || keys.y);
export const pushOf = keys => (pushed(keys) ? [keys.y || 0, keys.x || 0] : [(keys.f ? 1 : 0) - (keys.b ? 1 : 0), (keys.r ? 1 : 0) - (keys.l ? 1 : 0)]);
// Walking that makes no sound: sneaking, crouching, or a light push of the stick.
export const quiet = keys => !!(keys.walk || keys.c) || (pushed(keys) && Math.hypot(keys.x || 0, keys.y || 0) <= QUIET_PUSH);

export function movePlayer(body, keys, yaw, dt, boxes) {
  const [fwd, side] = pushOf(keys);
  let wx = -Math.sin(yaw) * fwd + Math.cos(yaw) * side;
  let wz = -Math.cos(yaw) * fwd - Math.sin(yaw) * side;
  const len = Math.hypot(wx, wz);
  const tall = body.riding ? PLAYER_HEIGHT + HORSE_SEAT : PLAYER_HEIGHT;     // on horseback: faster, taller, a bigger jump
  const wet = body.y < 0.3 && inWater(boxes.water, body.x, body.z) ? WADE_FACTOR : 1;
  const push = pushed(keys) ? Math.min(1, len) : 1, slow = keys.walk || keys.c ? SNEAK_FACTOR : 1;
  const speed = (body.riding ? (body.gallop ? HOOKED_SPEED : HORSE_SPEED) * push : WALK_SPEED * Math.min(push, slow)) * wet;
  if (len > 0) { wx = wx / len * speed; wz = wz / len * speed; }
  body.vx = wx; body.vz = wz;
  if (keys.j && body.onGround) body.vy = (body.riding ? HORSE_JUMP : JUMP_VELOCITY) * (wet < 1 ? 0.7 : 1);
  const light = body.floaty && !body.riding;
  body.vy -= GRAVITY * (light ? LIGHT_FEET : 1) * dt;

  for (const axis of [0, 2]) {
    const k = axis === 0 ? 'x' : 'z', vk = axis === 0 ? 'vx' : 'vz';
    body[k] += body[vk] * dt;
    const a = playerAabb(body.x, body.y, body.z, tall);
    for (const b of boxes) {
      if (!overlap(a, b)) continue;
      body[k] = body[vk] > 0 ? b.min[axis] - PLAYER_HALF_WIDTH - EPS : b.max[axis] + PLAYER_HALF_WIDTH + EPS;
      body[vk] = 0;
      const a2 = playerAabb(body.x, body.y, body.z, tall); a.min = a2.min; a.max = a2.max;
    }
  }

  // From a roof light feet would clear the walls round the map (`boxes.size`: its edge).
  if (light && boxes.size) { const s = boxes.size, r = PLAYER_HALF_WIDTH + EPS; body.x = Math.max(s.minX + r, Math.min(s.maxX - r, body.x)); body.z = Math.max(s.minZ + r, Math.min(s.maxZ - r, body.z)); }

  body.y += body.vy * dt;
  body.onGround = false;
  const a = playerAabb(body.x, body.y, body.z, tall);
  for (const b of boxes) {
    if (!overlap(a, b)) continue;
    if (body.vy <= 0) { body.y = b.max[1]; body.onGround = true; }
    else body.y = b.min[1] - tall - EPS;
    body.vy = 0;
    const a2 = playerAabb(body.x, body.y, body.z, tall); a.min = a2.min; a.max = a2.max;
  }
  if (body.y <= 0) { body.y = 0; body.vy = 0; body.onGround = true; }
}
