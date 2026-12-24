// Long guns stay where their owner fell. Walk over one to take it if you carry none; E swaps.
import { DEFUSE_RANGE, PHASE_RULES, PICKUP_RANGE } from '../shared/constants.js';
import { plantSpot } from '../shared/sites.js';
import { rayWorld } from '../shared/raycast.js';
import { LONG_GUNS } from '../shared/weapons.js';
import { viewDir, yawToward } from '../shared/physics.js';
import { inDuel } from './duel.js';
import { gatlingOf } from './gatling.js';
import { arena, gunGame } from './modes.js';

const GIVE_PHASES = ['freeze', 'live', 'roundEnd'];
const WARMUP_LIFE = 20;          // seconds; in a match of rounds they stay until the next one

const carried = p => LONG_GUNS.find(w => p.weapons[w]);
const near = (p, d) => Math.hypot(p.x - d.x, p.z - d.z) <= PICKUP_RANGE && Math.abs(p.y - d.y) < 1.5;

// Also called when somebody dies: their long gun (with the rounds in it) falls where they are.
export function dropGun(game, p, at = p) {
  const weapon = carried(p);
  if (!weapon || gunGame(game)) return;                  // (in a Gun Game a gun is earned, not found)
  const id = game.nextDropId++, state = p.weapons[weapon];
  delete p.weapons[weapon]; p.bought = p.bought.filter(b => b.id !== weapon);
  if (p.current === weapon) { p.current = 'revolver'; p.reloadUntil = 0; }
  const above = p.y + 0.01, floor = above - rayWorld([at.x, above, at.z], [0, -1, 0], game.boxes, above);    // shot mid-jump: it falls
  game.drops.set(id, { id, weapon, state, x: at.x, y: Math.max(0, Math.round(floor * 100) / 100), z: at.z, from: at === p ? null : p.id, until: game.phase === 'lobby' || arena(game) ? game.time + WARMUP_LIFE : Infinity });
}
// G: the long gun goes to the comrade you look at if he has none, and otherwise lands two metres ahead.
const GIVE_RANGE = 8, GIVE_ANGLE = 0.35, THROW_AHEAD = 2.2;
export function giveGun(game, p) {
  const weapon = carried(p);
  if (!weapon || gunGame(game) || !p.alive || game.paused || !GIVE_PHASES.includes(game.phase) || gatlingOf(game, p) || p.roped) return;
  const eye = game.eye(p), clear = q => { const to = [q.x - eye[0], q.y + 1.2 - eye[1], q.z - eye[2]], far = Math.hypot(...to); return rayWorld(eye, to.map(v => v / far), game.boxes, far) >= far - 0.05; };
  const off = q => { const turn = yawToward(p.x, p.z, q.x, q.z) - p.yaw; return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))); };
  const mate = [...game.players.values()].filter(q => q !== p && q.alive && q.team === p.team && !carried(q) && !gatlingOf(game, q) && Math.hypot(q.x - p.x, q.z - p.z) <= GIVE_RANGE && off(q) < GIVE_ANGLE && clear(q))
    .sort((a, b) => off(a) - off(b))[0];
  if (mate) {
    dropGun(game, p, { x: mate.x, z: mate.z });
    const drop = [...game.drops.values()].at(-1); take(game, mate, drop);
    game.events.push({ type: 'gift', only: p.team, id: p.id, to: mate.id, weapon });
  } else {
    const dir = viewDir(p.yaw, 0), reach = Math.max(0, Math.min(THROW_AHEAD, rayWorld([p.x, p.y + 0.5, p.z], dir, game.boxes, THROW_AHEAD + 0.3) - 0.3));
    dropGun(game, p, { x: p.x + dir[0] * reach, z: p.z + dir[2] * reach });
  }
}
function take(game, p, drop) {
  game.drops.delete(drop.id);
  p.weapons[drop.weapon] = drop.state; p.current = drop.weapon; p.reloadUntil = 0; p.drinkUntil = 0;
  game.events.push({ type: 'pickup', id: p.id, weapon: drop.weapon });
}
// Here E means plant or defuse, so it does not also swap guns.
function atTheBundle(game, p) {
  const b = game.bomb;
  if (b.state === 'planted') return p.team === 'lawmen' && Math.hypot(p.x - b.x, p.z - b.z) <= DEFUSE_RANGE;
  return b.state === 'carried' && b.carrier === p.id && !!plantSpot(game.map, p.x, p.z);
}
export function tickDrops(game) {
  for (const d of game.drops.values()) {
    if (game.time >= d.until) game.drops.delete(d.id);
    const giver = game.players.get(d.from);              // whoever threw it down does not pick it up by standing there
    if (d.from !== null && (!giver || Math.hypot(giver.x - d.x, giver.z - d.z) > PICKUP_RANGE + 0.3)) d.from = null;
  }
  for (const p of game.players.values()) {
    const pressed = p.using && !p.useHeld; p.useHeld = p.using;
    if (!p.alive || !game.drops.size || !PHASE_RULES[game.phase].move || inDuel(game, p)) continue;
    const drop = [...game.drops.values()].find(d => near(p, d));
    if (!drop) continue;
    if (!carried(p)) { if (drop.from !== p.id || pressed) take(game, p, drop); }
    else if (pressed && !atTheBundle(game, p)) { dropGun(game, p); take(game, p, drop); }
  }
}
export const dropsView = game => [...game.drops.values()].map(({ id, weapon, x, y, z }) => ({ id, weapon, x, y, z }));
