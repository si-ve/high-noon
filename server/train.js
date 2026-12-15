// The steam train. With a `timetable` on the map's rails it keeps the round's time (first pass `first` s after the round goes live, then every
// `every` s, from alternate sides, a lamp `lamp` s ahead and the whistle `warn` s ahead); without one it runs as it always did. It runs through the back alley where the map has rails (map.train), now and then, from either side:
// it stops bullets like a wall and kills whoever stands in its way. game.train.x is its middle, or null while it is away.
import { overlapsAny, playerAabb } from '../shared/physics.js';

export const TRAIN_FIRST = 20, TRAIN_EVERY = 45, TRAIN_WARN = 3, TRAIN_SPEED = 14;

export const createTrain = () => ({ next: TRAIN_FIRST, dir: 1, x: null, warned: false, phase: null });
const inPlay = game => game.phase === 'lobby' || game.phase === 'live';
// The signal lamp on the tower: red from `lamp` s before a pass until it has left, and which way it will run.
export function trainSignal(game) {
  const plan = game.map.train?.timetable, t = game.train;
  if (!plan) return null;
  const red = t.x !== null || (inPlay(game) && t.next - game.time <= plan.lamp);
  return { lamp: red ? 'red' : 'green', dir: t.dir };
}

const trainBox = (line, x) => ({ min: [x - line.length / 2, 0, line.z - line.halfWidth], max: [x + line.length / 2, line.height, line.z + line.halfWidth], kind: 'train' });

export const solidBoxes = game => (game.train.x === null ? game.map.boxes : [...game.map.boxes, trainBox(game.map.train, game.train.x)]);
export const trainDue = game => game.train.warned || game.train.x !== null;
export const trainView = game => (game.train.x === null ? null : { x: game.train.x, dir: game.train.dir, speed: TRAIN_SPEED });

export function tickTrain(game, dt) {
  const line = game.map.train, t = game.train;
  if (!line) return;
  const plan = line.timetable, warn = plan?.warn ?? TRAIN_WARN, every = plan?.every ?? TRAIN_EVERY;
  if (plan && game.phase !== t.phase) { t.phase = game.phase; if (game.phase === 'live') { t.next = game.time + plan.first; t.warned = false; } }
  const reach = game.map.size.maxX + line.length / 2;          // fully out of town
  if (t.x === null) {
    if (plan && !inPlay(game)) return;
    if (!t.warned && game.time >= t.next - warn) { t.warned = true; game.events.push({ type: 'trainWhistle', dir: t.dir }); }
    if (game.time < t.next) return;
    t.x = -t.dir * reach;
    if (plan) t.next = game.time + every;               // the timetable counts from the start of a pass
  }
  t.x += t.dir * TRAIN_SPEED * dt;
  if (t.x * t.dir >= reach) { Object.assign(t, { x: null, warned: false, dir: -t.dir, next: plan ? t.next : game.time + every }); return; }
  if (game.phase !== 'lobby' && game.phase !== 'live') return;
  const box = trainBox(line, t.x);
  for (const p of game.players.values()) {
    if (!p.alive) continue;
    const body = playerAabb(p.x, p.y, p.z);
    if (overlapsAny(body.min, body.max, [box])) game.applyDamage(null, p, 1000, false, 'train');
  }
}
