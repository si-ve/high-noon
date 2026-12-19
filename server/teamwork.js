// Pings and shouts (the cigarette is server/cigarette.js). Both carry `only: team`, so the network layer keeps them from the enemy.
import { EYE_HEIGHT, PING_INTERVAL, PING_RANGE, SHOUT_INTERVAL } from '../shared/constants.js';
import { viewDir } from '../shared/physics.js';
import { rayWorld } from '../shared/raycast.js';

const mayCall = (game, p) => !!p && p.alive && !game.paused;           // the dead must not give away positions

export function ping(game, id) {
  const p = game.players.get(id);
  if (!mayCall(game, p) || game.time < (p.nextPingAt ?? 0)) return;
  const eye = [p.x, p.y + EYE_HEIGHT, p.z], dir = viewDir(p.yaw, p.pitch);
  const ground = dir[1] < 0 ? eye[1] / -dir[1] : Infinity;
  const t = Math.min(ground, rayWorld(eye, dir, game.boxes, PING_RANGE));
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
