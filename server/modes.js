// Team Deathmatch and Gun Game (shared/modes.js): one long fight instead of rounds. The dead stand up again somewhere quiet, the
// score is made of kills, and there is no dynamite to plant.
import { rayWorld } from '../shared/raycast.js';
import { EYE_HEIGHT, PHASE_RULES } from '../shared/constants.js';
import { LADDER, gunAt, isArena } from '../shared/modes.js';
import { inDuel } from './duel.js';
import { navFor } from './navmap.js';
import { fresh, resetLoadout } from './player.js';

export const RESPAWN_TIME = 3;          // seconds from the fall to standing up
export const PROTECT_TIME = 2;          // nobody can hurt you for this long, unless you fire
export const SHOP_TIME = 10;            // Team Deathmatch: the shop after standing up
const PURSE = 2000;                     // Team Deathmatch: nobody stands up with less, enough for a shotgun or a carbine
const SPOTS = 24, FAR = 35, SEEN = 60;

export const arena = game => isArena(game.cfg.mode);
export const gunGame = game => game.cfg.mode === 'gungame';
const fighting = game => arena(game) && game.phase === 'live';

// ---- the guns of a Gun Game ----
// Nothing but the gun of the step and the knife; the gun in hand is loaded as usual, but there is always more to load it with.
export function fitGun(p) {
  const gun = gunAt(p.step ?? 0).id;
  if (!p.weapons[gun] || Object.keys(p.weapons).some(id => id !== gun && id !== 'knife')) {
    p.weapons = { knife: fresh('knife'), [gun]: fresh(gun) }; p.current = gun; p.reloadUntil = 0; p.fanning = false;
  }
  const st = p.weapons[gun]; if (st.reserve !== undefined) st.reserve = gunAt(p.step ?? 0).reserve;
}

// ---- standing up again ----
const sees = (game, q, x, z) => {
  const from = [q.x, q.y + EYE_HEIGHT, q.z], to = [x - from[0], 1.2 - from[1], z - from[2]], far = Math.hypot(...to);
  return far < 0.1 || rayWorld(from, to.map(v => v / far), game.boxes, far) >= far - 0.05;
};
// [x, y, z] of an open spot far from every enemy and out of their sight, as good as a couple of dozen tries find one.
export function respawnSpot(game, p) {
  const nav = navFor(game.map), { minX, maxX, minZ, maxZ } = game.map.size, rails = game.map.train;
  const others = [...game.players.values()].filter(q => q !== p && q.alive), enemies = others.filter(q => q.team !== p.team);
  let best, worth = -Infinity;
  for (let i = 0, found = 0; found < SPOTS && i < SPOTS * 5; i++) {
    const x = minX + game.rng() * (maxX - minX), z = minZ + game.rng() * (maxZ - minZ);
    if (!nav.walkable(x, z) || (rails && Math.abs(z - rails.z) < rails.halfWidth + 0.5) || others.some(q => Math.hypot(q.x - x, q.z - z) < 1)) continue;
    found++;
    const room = Math.min(FAR, ...enemies.map(q => Math.hypot(q.x - x, q.z - z)));
    if (room <= worth) continue;                                    // the rays only for what could be better
    const value = room - (enemies.some(q => Math.hypot(q.x - x, q.z - z) < SEEN && sees(game, q, x, z)) ? FAR / 2 : 0);
    if (value > worth) { best = [x, 0, z]; worth = value; }
  }
  return best;
}
function standUp(game, p) {
  resetLoadout(p); p.step ??= 0; p.respawnAt = null;
  if (gunGame(game)) fitGun(p); else p.money = Math.max(p.money, PURSE);
  game.spawn(p, respawnSpot(game, p));
  p.safeUntil = game.time + PROTECT_TIME; p.shopUntil = game.time + SHOP_TIME; game.rosterDirty = true;
}
// Everybody at the start of the match, when they are already on their feet.
export function armArena(game) {
  if (!arena(game)) return;
  for (const p of game.players.values()) { p.respawnAt = null; if (gunGame(game)) fitGun(p); else p.money = Math.max(p.money, PURSE); }
}
export function tickArena(game) {
  if (!arena(game)) return;
  if (gunGame(game) && ['freeze', 'live'].includes(game.phase)) for (const p of game.players.values()) if (p.alive) fitGun(p);
  if (!fighting(game)) return;
  if (game.blownKegs.size && game.time >= game.kegsBackAt && clearOfKegs(game)) game.blownKegs.clear();
  for (const p of game.players.values()) if (!p.alive && !p.asleep && game.time >= (p.respawnAt ?? 0)) standUp(game, p);
}
// A keg must not come back around somebody who stands in its place.
const clearOfKegs = game => game.map.boxes.filter(b => b.kind === 'keg').every(b => [...game.players.values()].every(p => !p.alive || p.x < b.min[0] - 0.5 || p.x > b.max[0] + 0.5 || p.z < b.min[2] - 0.5 || p.z > b.max[2] + 0.5));

export const safe = (game, p) => p.alive && game.time < (p.safeUntil ?? 0);
export const giveUpSafety = p => { p.safeUntil = 0; };
// How long somebody who has just fallen waits; null where the dead stay dead.
export const waitToStand = (game, p) => (fighting(game) && !p.alive ? Math.max(0, (p.respawnAt ?? 0) - game.time) : null);

// May this one buy right now? Apart from the usual times, for a moment after standing up in a Team Deathmatch.
export function mayShop(game, p) {
  if (!p.alive || inDuel(game, p)) return false;
  if (game.phase === 'lobby') return true;
  if (gunGame(game)) return false;
  return !!PHASE_RULES[game.phase].buy || (fighting(game) && game.time < (p.shopUntil ?? 0));
}

// ---- the score ----
const best = (game, team) => [...game.players.values()].filter(p => p.team === team).reduce((a, p) => (!a || (p.step ?? 0) > (a.step ?? 0) ? p : a), null);
// Called for every death; killer is null when the town itself did it.
export function scoreKill(game, killer, victim, weapon) {
  if (!fighting(game)) return;
  victim.respawnAt = game.time + RESPAWN_TIME;
  if (!killer || killer.team === victim.team) return;
  const score = game.rounds.score;
  if (!gunGame(game)) { score[killer.team]++; return; }
  const knife = weapon === 'knife';
  if (!knife && weapon !== gunAt(killer.step ?? 0).id) return;
  killer.step = (killer.step ?? 0) + 1;
  if (knife && victim.step > 0) victim.step--;
  if (killer.step >= LADDER.length) game.rounds.hero = { id: killer.id, name: killer.name };
  else if (killer.alive) fitGun(killer);
  game.events.push({ type: 'gunstep', id: killer.id, step: killer.step, ...(knife && { from: victim.id }) });
  for (const team of ['outlaws', 'lawmen']) score[team] = Math.max(best(game, team)?.step ?? 0, team === killer.team ? killer.step : 0);
}
export const targetOf = cfg => (cfg.mode === 'gungame' ? LADDER.length : cfg.mode === 'deathmatch' ? cfg.killsToWin : cfg.roundsToWin);
