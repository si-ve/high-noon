// Lag compensation: remember where everyone was, so a shot can be checked against what the shooter saw.
import { MAX_REWIND } from '../shared/constants.js';

const KEEP = 1;      // seconds of history

export function recordPositions(game) {
  for (const p of game.players.values()) {
    const h = (p.history ??= []);
    h.push({ t: game.time, x: p.x, y: p.y, z: p.z, low: p.low });
    while (h.length > 2 && h[0].t < game.time - KEEP) h.shift();
  }
}

function positionAt(history, t) {
  let i = history.length - 1;
  while (i > 0 && history[i - 1].t >= t) i--;
  const b = history[i], a = history[i - 1];
  if (!a || b.t <= t) return b;
  const f = (t - a.t) / (b.t - a.t);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, low: b.low };
}

// Everyone as the shooter saw them at `viewTime` (server seconds), limited to MAX_REWIND into the past.
export function rewound(game, viewTime) {
  const players = [...game.players.values()];
  if (!Number.isFinite(viewTime) || viewTime >= game.time) return players;
  const t = Math.max(viewTime, game.time - MAX_REWIND);
  return players.map(p => {
    if (!p.history?.length) return p;
    const at = positionAt(p.history, t);
    return { id: p.id, team: p.team, alive: p.alive, riding: p.riding, low: at.low, x: at.x, y: at.y, z: at.z };
  });
}
