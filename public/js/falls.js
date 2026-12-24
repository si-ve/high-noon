// How a dead cowboy goes down: away from the shot, and not always in the same way. Pure numbers; renderer.js moves the body.
const QUARTER = Math.PI / 2;
// time: seconds until he lies; kneel: seconds on the way to his knees first; slide: metres he is thrown
export const FALLS = { tip: { time: 0.5, kneel: 0, slide: 0 }, snap: { time: 0.32, kneel: 0, slide: 0 }, thrown: { time: 0.42, kneel: 0, slide: 0.55 }, knees: { time: 0.55, kneel: 0.45, slide: 0 } };
const HEAVY = 75, KNEEL_SHARE = 0.4, KNEEL_DROP = 0.4;
// at: where he stood; from: where the shot came from, or null; roll: a number from 0 to 1 that chooses.
export function fallOf({ at, yaw, from, damage = 0, headshot = false, roll = Math.random() }) {
  const dx = from ? at.x - from[0] : 0, dz = from ? at.z - from[2] : 0, len = Math.hypot(dx, dz);
  const kind = headshot ? 'snap' : damage >= HEAVY ? 'thrown' : roll < KNEEL_SHARE ? 'knees' : 'tip';
  return { kind, way: len > 0.01 ? [dx / len, dz / len] : [-Math.sin(yaw), -Math.cos(yaw)] };      // nobody shot him: forward
}
const smooth = t => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
// `age` seconds after his death: turned by `tip` round the level `axis`, `sink` metres lower, knees bent 0..1, moved by `slide` [x, z].
export function fallPose({ kind, way: [x, z] }, age) {
  const { time, kneel, slide } = FALLS[kind], f = Math.max(0, Math.min(1, (age - kneel) / time)), down = kneel ? smooth(age / kneel * 1.5) * (1 - f) : 0, far = slide * Math.sqrt(Math.min(1, age / time));
  return { axis: [z, 0, -x], tip: QUARTER * f * f, sink: KNEEL_DROP * down, knees: down, slide: [x * far, z * far] };
}
