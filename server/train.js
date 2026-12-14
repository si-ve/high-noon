// The steam train. It runs through the back alley where the map has rails (map.train), now and then, from either side:
// it stops bullets like a wall and kills whoever stands in its way. game.train.x is its middle, or null while it is away.
import { overlapsAny, playerAabb } from '../shared/physics.js';

export const TRAIN_FIRST = 20, TRAIN_EVERY = 45, TRAIN_WARN = 3, TRAIN_SPEED = 14;

export const createTrain = () => ({ next: TRAIN_FIRST, dir: 1, x: null, warned: false });

const trainBox = (line, x) => ({ min: [x - line.length / 2, 0, line.z - line.halfWidth], max: [x + line.length / 2, line.height, line.z + line.halfWidth], kind: 'train' });

export const solidBoxes = game => (game.train.x === null ? game.map.boxes : [...game.map.boxes, trainBox(game.map.train, game.train.x)]);
export const trainDue = game => game.train.warned || game.train.x !== null;
export const trainView = game => (game.train.x === null ? null : { x: game.train.x, dir: game.train.dir, speed: TRAIN_SPEED });

export function tickTrain(game, dt) {
  const line = game.map.train, t = game.train;
  if (!line) return;
  const reach = game.map.size.maxX + line.length / 2;          // fully out of town
  if (t.x === null) {
    if (!t.warned && game.time >= t.next - TRAIN_WARN) { t.warned = true; game.events.push({ type: 'trainWhistle', dir: t.dir }); }
    if (game.time < t.next) return;
    t.x = -t.dir * reach;
  }
  t.x += t.dir * TRAIN_SPEED * dt;
  if (t.x * t.dir >= reach) { Object.assign(t, { x: null, warned: false, dir: -t.dir, next: game.time + TRAIN_EVERY }); return; }
  if (game.phase !== 'lobby' && game.phase !== 'live') return;
  const box = trainBox(line, t.x);
  for (const p of game.players.values()) {
    if (!p.alive) continue;
    const body = playerAabb(p.x, p.y, p.z);
    if (overlapsAny(body.min, body.max, [box])) game.applyDamage(null, p, 1000, false, 'train');
  }
}
