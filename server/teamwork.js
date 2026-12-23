// Pings and shouts (the cigarette is server/cigarette.js). Both carry `only: team`, so the network layer keeps them from the enemy.
import { PING_INTERVAL, SHOUT_INTERVAL } from '../shared/constants.js';
import { eyeHeight } from '../shared/physics.js';
import { spotAhead } from '../shared/marking.js';

const mayCall = (game, p) => !!p && p.alive && !game.paused;           // the dead must not give away positions

// The dead have one mark a round, for what they have seen while flying around. They send the place, since only their browser knows
// where they look; the living mark what is in front of their eyes, and that the server knows.
export const mayMark = (game, p) => p.alive || (game.phase === 'live' && p.markedRound !== game.rounds.round);
const MARK_TOP = 30;
function lastMark(game, p, at) {
  const s = game.map.size;
  if (game.paused || !at || !mayMark(game, p) || at[0] < s.minX || at[0] > s.maxX || at[2] < s.minZ || at[2] > s.maxZ || at[1] < 0 || at[1] > MARK_TOP) return;
  p.markedRound = game.rounds.round;
  game.events.push({ type: 'ping', only: p.team, id: p.id, pos: at, dead: true });
}

export function ping(game, id, at) {
  const p = game.players.get(id);
  if (p && !p.alive) return lastMark(game, p, at);
  if (!mayCall(game, p) || game.time < (p.nextPingAt ?? 0)) return;
  const pos = spotAhead([p.x, p.y + eyeHeight(p), p.z], p.yaw, p.pitch, game.boxes);
  if (!pos) return;                                                      // nothing there but sky
  p.nextPingAt = game.time + PING_INTERVAL;
  game.events.push({ type: 'ping', only: p.team, id, pos });
}

export function shout(game, id, n) {
  const p = game.players.get(id);
  if (!mayCall(game, p) || game.time < (p.nextShoutAt ?? 0)) return;
  p.nextShoutAt = game.time + SHOUT_INTERVAL;
  game.events.push({ type: 'shout', only: p.team, id, n });
}
