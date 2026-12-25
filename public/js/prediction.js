import { TICK_DT } from '../../shared/constants.js';
import { movePlayer } from '../../shared/physics.js';

const ZERO = Object.freeze({ f: false, b: false, l: false, r: false, j: false });
const MAX_PENDING = 120;

// Client-side prediction of the local player using the same movePlayer() as the server.
export function createPredictor() {
  const body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true };
  const pending = [];
  return {
    body, pending,
    apply(cmd, { boxes, canMove }) {
      pending.push(cmd); if (pending.length > MAX_PENDING) pending.shift();
      movePlayer(body, canMove ? cmd.keys : ZERO, cmd.yaw, TICK_DT, boxes);
    },
    reconcile(me, ack, { boxes, canMove }) {
      const before = { x: body.x, y: body.y, z: body.z };
      while (pending.length && pending[0].seq <= ack) pending.shift();
      Object.assign(body, { x: me.x, y: me.y, z: me.z, vx: me.vx, vy: me.vy, vz: me.vz, onGround: me.onGround, riding: !!me.riding, gallop: !!me.gallop, floaty: !!me.floaty });
      for (const cmd of pending) movePlayer(body, canMove ? cmd.keys : ZERO, cmd.yaw, TICK_DT, boxes);
      return { dx: body.x - before.x, dy: body.y - before.y, dz: body.z - before.z };
    },
  };
}
