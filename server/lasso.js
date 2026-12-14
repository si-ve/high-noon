// The lasso: one throw per purchase. Whoever it catches is dragged towards the thrower and cannot shoot.
import { LASSO_RANGE, LASSO_TIME, PHASE_RULES, TICK_DT } from '../shared/constants.js';
import { movePlayer, viewDir, yawToward } from '../shared/physics.js';
import { lookedAt } from './aim.js';
import { inDuel } from './duel.js';
import { holdFire } from './showdown.js';

const PULL = Object.freeze({ f: true, b: false, l: false, r: false, j: false }), STAND = Object.freeze({ ...PULL, f: false });

export function throwLasso(game, p) {
  if (game.paused || !p.alive || !(p.lasso > 0) || !PHASE_RULES[game.phase].fire || p.drinkUntil > 0 || p.roped || inDuel(game, p) || holdFire(game)) return;
  p.lasso = 0;
  const target = lookedAt(game, p, LASSO_RANGE, 0.2, q => q.team !== p.team && !inDuel(game, q));
  const eye = game.eye(p), dir = viewDir(p.yaw, p.pitch);
  const end = target ? [target.x, target.y + 1.1, target.z] : eye.map((v, i) => v + dir[i] * LASSO_RANGE);
  game.events.push({ type: 'lasso', id: p.id, target: target?.id ?? null, end });
  if (target) Object.assign(target, { roped: { by: p.id, until: game.time + LASSO_TIME }, fanning: false, drinkUntil: 0, using: false });
}
export function tickRopes(game) {
  for (const p of game.players.values()) {
    if (!p.roped) continue;
    const by = game.players.get(p.roped.by);
    if (!p.alive || !by?.alive || game.time >= p.roped.until || !PHASE_RULES[game.phase].move) { p.roped = null; continue; }
    if (Math.hypot(by.x - p.x, by.z - p.z) > 2) movePlayer(p, PULL, yawToward(p.x, p.z, by.x, by.z), TICK_DT * 1.5, game.map.boxes);
    else movePlayer(p, STAND, p.yaw, TICK_DT, game.map.boxes);       // close enough: still comes down if caught in the air
  }
}
