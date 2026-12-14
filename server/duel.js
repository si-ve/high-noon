// Quick-draw duels in the warm-up: challenge somebody, stand ten paces apart, shoot after DRAW and not before.
import { DUEL_RANGE, EYE_HEIGHT } from '../shared/constants.js';
import { yawToward } from '../shared/physics.js';
import { lookedAt } from './aim.js';
import { resetLoadout } from './player.js';

const OPEN_FOR = 8, DRAW_AFTER = 3, GIVE_UP = 10, ASK_AGAIN = 2;
const SPOTS = [[-23, -5.5], [-11, -5.5]];

export const inDuel = (game, p) => !!game.duel && (game.duel.a === p.id || game.duel.b === p.id);
const rival = (game, p) => game.players.get(game.duel.a === p.id ? game.duel.b : game.duel.a);
export const duelView = game => (game.duel ? { a: game.duel.a, b: game.duel.b, drawn: game.duel.drawn } : null);
export function resetDuel(game) { game.duel = null; game.challenges.clear(); }

// Who a bullet of `p` may hit: a duellist only the rival (team or not), everybody else only non-duellists.
export function duelTargets(game, p, players) {
  if (!game.duel) return players;
  if (!inDuel(game, p)) return players.filter(q => !inDuel(game, q));
  const other = rival(game, p)?.id;
  return players.filter(q => q.id === other).map(q => ({ id: q.id, team: 'duel', alive: q.alive, x: q.x, y: q.y, z: q.z }));
}

// Teams are being changed: the duel is off and both may walk again.
export function endDuelFor(game, p) { if (inDuel(game, p)) finish(game, null, null, 'left'); }
// The duel key: answers an open challenge, otherwise challenges whoever is in view.
export function challenge(game, p) {
  if (game.phase !== 'lobby' || !p.alive || game.duel) return;
  const call = game.challenges.get(p.id), other = call && game.players.get(call.from);
  if (other?.alive && call.until >= game.time) return start(game, other, p);
  if (game.time < (p.challengeAt ?? 0)) return;                    // every challenge rings a bell for somebody: not over and over
  const target = lookedAt(game, p, DUEL_RANGE, 0.25);
  if (!target) return;
  const open = game.challenges.get(target.id);
  if (open?.from === p.id && open.until >= game.time) return;
  p.challengeAt = game.time + ASK_AGAIN;
  game.challenges.set(target.id, { from: p.id, until: game.time + OPEN_FOR, botAt: target.bot ? game.time + 1 : null });
  game.events.push({ type: 'challenge', from: p.id, to: target.id });
}
function start(game, a, b) {
  const spots = game.map.duel ?? SPOTS;
  for (const gun of game.gatlings) if (gun.by === a.id || gun.by === b.id) gun.by = null;
  [a, b].forEach((p, i) => {
    p.holdover = p.fireHeld || p.rightHeld;                        // a button already down counts only once it has been let go
    resetLoadout(p); p.roped = null;
    game.spawn(p, [spots[i][0], 0, spots[i][1]]);
    p.yaw = yawToward(...spots[i], ...spots[1 - i]);
  });
  game.challenges.clear();
  game.duel = { a: a.id, b: b.id, drawAt: game.time + DRAW_AFTER + game.rng() * 2, drawn: false, drawnAt: 0 };
  game.rosterDirty = true;
  game.events.push({ type: 'duel', a: a.id, b: b.id });
}
function finish(game, winner, loser, reason) {
  game.duel = null;
  game.events.push({ type: 'duelOver', winner: winner?.id ?? null, loser: loser?.id ?? null, reason });
}
// A duellist went down.
export function duelDeath(game, p) { if (inDuel(game, p)) finish(game, rival(game, p), p, 'shot'); }
// Pressed the trigger before DRAW: lost.
export function falseStart(game, p) {
  const winner = rival(game, p);
  finish(game, winner, p, 'early');
  game.applyDamage(winner, p, 999, false, 'revolver');
}
export function tickDuel(game) {
  for (const [id, call] of game.challenges) {
    const bot = call.botAt !== null && game.time >= call.botAt && game.players.get(id);
    if (bot) { call.botAt = null; challenge(game, bot); break; }
  }
  const d = game.duel;
  if (!d) return;
  if (game.phase !== 'lobby') { game.duel = null; return; }
  const a = game.players.get(d.a), b = game.players.get(d.b);
  if (!a || !b) return finish(game, a ?? b, null, 'left');
  if (!d.drawn && game.time >= d.drawAt) { d.drawn = true; d.drawnAt = game.time; game.events.push({ type: 'duelDraw', a: d.a, b: d.b }); }
  else if (d.drawn && game.time >= d.drawnAt + GIVE_UP) finish(game, null, null, 'timeout');
}
// A bot in a duel: looks at its rival and shoots a human moment after DRAW.
export function botDuelInput(game, p) {
  const other = rival(game, p), d = game.duel, flat = other ? Math.hypot(other.x - p.x, other.z - p.z) : 1;
  return {
    seq: p.lastSeq + 1, keys: { f: false, b: false, l: false, r: false, j: false, walk: false },
    yaw: other ? yawToward(p.x, p.z, other.x, other.z) : p.yaw, pitch: other ? Math.atan2(other.y + 1.1 - (p.y + EYE_HEIGHT), flat) : 0,
    fire: d.drawn && game.time >= d.drawnAt + 0.6 + (p.id % 3) * 0.2, alt: false, reload: false, slot: 0, use: false, drink: false,
  };
}
