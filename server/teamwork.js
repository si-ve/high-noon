// Pings, shouts and cigarettes. All carry `only: team`, so the network layer keeps them from the enemy.
import { EYE_HEIGHT, PING_INTERVAL, CALM_EVERY, CALM_TIME, HORSE_REACH, PING_RANGE, SHOUT_INTERVAL, SMOKE_INTERVAL } from '../shared/constants.js';
import { viewDir } from '../shared/physics.js';
import { rayWorld } from '../shared/raycast.js';
import { feedHorse, fizzle, lightUp, puff, soaked } from './combos.js';

const mayCall = (game, p) => !!p && p.alive && !game.paused;           // the dead must not give away positions

export function ping(game, id) {
  const p = game.players.get(id);
  if (!mayCall(game, p) || game.time < (p.nextPingAt ?? 0)) return;
  const eye = [p.x, p.y + EYE_HEIGHT, p.z], dir = viewDir(p.yaw, p.pitch);
  const ground = dir[1] < 0 ? eye[1] / -dir[1] : Infinity;
  const t = Math.min(ground, rayWorld(eye, dir, game.map.boxes, PING_RANGE));
  if (t >= PING_RANGE) return;                                           // nothing there but sky
  p.nextPingAt = game.time + PING_INTERVAL;
  game.events.push({ type: 'ping', only: p.team, id, pos: eye.map((v, i) => v + dir[i] * t) });
}

export function shout(game, id, n) {
  const p = game.players.get(id);
  if (!mayCall(game, p) || game.time < (p.nextShoutAt ?? 0)) return;
  p.nextShoutAt = game.time + SHOUT_INTERVAL;
  game.events.push({ type: 'shout', only: p.team, id, n });
}

// A cigarette: the smoker says their line, puffs for a while and, if they know how, sets something off (combos.js).
export function smoke(game, id) {
  const p = game.players.get(id);
  if (!mayCall(game, p) || game.time < (p.nextSmokeAt ?? 0)) return;
  p.nextSmokeAt = game.time + SMOKE_INTERVAL;
  if (fizzle(game, p)) return;
  // Standing by a horse, the cigarette goes to the horse (the nearest one).
  let horse = -1, best = HORSE_REACH;
  if (!p.riding) (game.horses ?? []).forEach((h, i) => { const d = Math.hypot(p.x - h.x, p.z - h.z); if (d <= best && Math.abs(p.y - h.y) < 0.8) { best = d; horse = i; } });
  if (horse >= 0) { game.events.push({ type: 'smoke', only: p.team, id, horse }); feedHorse(game, p, horse); return; }
  const wet = soaked(game, p);
  if (!wet && game.time >= (p.nextCalmAt ?? 0)) { p.calmUntil = game.time + CALM_TIME; p.nextCalmAt = game.time + CALM_EVERY; }     // their own cigarette steadies the hand
  game.events.push({ type: 'smoke', only: p.team, id });
  puff(game, p);
  if (!wet) lightUp(game, p);
}
