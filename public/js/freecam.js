// Dead players can fly around the town and watch (if the host allows it).
import { MAP } from '../../shared/map.js';

const SPEED = 12;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createFreeCam() {
  let on = false, x = 0, y = 8, z = 0, size = MAP.size;
  return {
    get on() { return on; },
    toggle(from) { on = !on; if (on) { x = from[0]; y = from[1] + 2; z = from[2]; } return on; },
    stop() { on = false; },
    setBounds(s) { size = s; },
    // Fly along the view direction with WASD, up with Space, down with Shift.
    move(keys, yaw, pitch, dt) {
      const forward = (keys.f ? 1 : 0) - (keys.b ? 1 : 0), side = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), step = SPEED * dt;
      x += (-Math.sin(yaw) * Math.cos(pitch) * forward + Math.cos(yaw) * side) * step;
      z += (-Math.cos(yaw) * Math.cos(pitch) * forward - Math.sin(yaw) * side) * step;
      y += (Math.sin(pitch) * forward + (keys.j ? 1 : 0) - (keys.walk ? 1 : 0)) * step;
      x = clamp(x, size.minX, size.maxX); y = clamp(y, 0.6, 30); z = clamp(z, size.minZ, size.maxZ);
      return [x, y, z];
    },
  };
}
