// Arcs round the crosshair that say where shots and boots are heard, for players without headphones (a phone's one speaker has no
// left or right). They tell no more than the ears of somebody with headphones: a direction, and roughly how near.
import { hitAngle } from './logic.js';

const KINDS = { shot: { reach: 60, life: 1.1 }, step: { reach: 14, life: 0.6 } };      // metres, seconds
const SAME = 0.3, MOST = 6;                       // two sounds closer together than this (radians) are one arc; arcs at once

export function createSoundArcs() {
  let arcs = [];
  const from = (me, pos) => Math.atan2(pos[0] - me[0], pos[2] - me[2]);
  return {
    // Something was heard at `pos` by somebody standing at `me`; `now` in milliseconds.
    note(kind, pos, now, me) {
      const k = KINDS[kind], far = Math.hypot(pos[0] - me[0], pos[2] - me[2]);
      if (far < 0.5 || far > k.reach) return;
      const side = from(me, pos), old = arcs.find(a => a.kind === kind && Math.abs(Math.atan2(Math.sin(a.side - side), Math.cos(a.side - side))) < SAME);
      const strength = 0.35 + 0.65 * (1 - far / k.reach);
      if (old) Object.assign(old, { pos, side, at: now, strength }); else arcs.push({ kind, pos, side, at: now, strength });
      if (arcs.length > MOST) arcs = arcs.sort((a, b) => a.at - b.at).slice(-MOST);
    },
    // What to draw now: [{ kind, angle (0 ahead, +PI/2 right), opacity }].
    view(now, yaw, me) {
      arcs = arcs.filter(a => now - a.at < KINDS[a.kind].life * 1000);
      return arcs.map(a => ({ kind: a.kind, angle: hitAngle(yaw, { x: me[0], z: me[2] }, a.pos), opacity: a.strength * (1 - (now - a.at) / (KINDS[a.kind].life * 1000)) }));
    },
    clear() { arcs = []; },
  };
}
