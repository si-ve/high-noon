// The Almighty Piñata: in a Team Deathmatch or a Gun Game a paper donkey hangs on neutral ground now and then. Only the knife breaks it,
// and the last of three to five strokes takes it all: armor, five times the damage, light feet. After half a minute, or when
// somebody gets them before, the holder goes off like the piñata.
import { MEGA_ARMOR, MEGA_DAMAGE, MEGA_TIME, PINATA_HANG } from '../shared/pinata.js';
import { yawToward, viewDir } from '../shared/physics.js';
import { rayWorld } from '../shared/raycast.js';
import { WEAPONS } from '../shared/weapons.js';
import { explosionDamage } from './combat.js';
import { BLAST, noise } from './hearing.js';
import { blastKegs } from './kegs.js';
import { arena, gunGame } from './modes.js';
import { navFor } from './navmap.js';
import { fresh } from './player.js';

export const FIRST = /** @type {[number, number]} */ ([45, 75]), NEXT = /** @type {[number, number]} */ ([90, 150]);            // seconds after the draw, and after the last one broke (a match is over in some four minutes)
export const HITS = [3, 5], BLAST_RADIUS = 9;
const BLAST_DAMAGE = 260, REACH = 0.7, FACING = 0.6;        // how far a blade reaches beyond its range; how straight one has to look at it
const NEUTRAL = 0.2, ROOM = 0.6, STEP = 0.5;                // difference of the ways to the two camps, as a share of the way between them; metres free all round; metres between two spots
const LOOT = ['evans', 'colts', 'dynamite', 'knife'];       // Team Deathmatch: the best of every slot
const BOT_WAIT = 12, BOT_NEAR = 30, BOT_REACH = 1.7, BOT_EVERY = 2;

export const createPinata = () => ({ up: null, holder: null, nextAt: null });
const between = (game, /** @type {number[]} */ [lo, hi]) => lo + game.rng() * (hi - lo);
const say = (game, what, more) => game.events.push({ type: 'pinata', what, ...more });

// ---- where it hangs ----
const camp = (map, team) => { const list = map.spawns[team]; return [0, 2].map(i => list.reduce((sum, s) => sum + s[i], 0) / list.length); };
// Every spot of a map that will do: about as far from one camp as from the other, with room all round, to be reached on foot from both.
// Under the open sky if there are any such. Worked out once a map, in buy time (tickPinata), since a large one takes a moment.
const spots = new WeakMap();
export function spotsOf(map) {
  if (spots.has(map)) return spots.get(map);
  const nav = navFor(map), rails = map.train, a = camp(map, 'outlaws'), b = camp(map, 'lawmen'), span = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
  const { minX, minZ, maxX } = map.size, wide = Math.round((maxX - minX) / STEP), cellOf = (x, z) => [Math.floor((x - minX) / STEP), Math.floor((z - minZ) / STEP)], at = (i, j) => [minX + (i + 0.5) * STEP, minZ + (j + 0.5) * STEP];
  const reached = new Set(), queue = [cellOf(map.spawns.outlaws[0][0], map.spawns.outlaws[0][2])], open = [], covered = [];
  for (let n = 0; n < queue.length; n++) {                   // everywhere one can walk to from the one camp (and so from the other)
    const [i, j] = queue[n], [x, z] = at(i, j), key = j * wide + i;
    if (reached.has(key) || (n > 0 && !nav.walkable(x, z))) continue;
    reached.add(key); queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    if (Math.abs(Math.hypot(x - a[0], z - a[1]) - Math.hypot(x - b[0], z - b[1])) / span >= NEUTRAL || (rails && Math.abs(z - rails.z) < rails.halfWidth + 1)) continue;
    if (![[0, 0], [ROOM, 0], [-ROOM, 0], [0, ROOM], [0, -ROOM]].every(([dx, dz]) => nav.walkable(x + dx, z + dz))) continue;
    (rayWorld([x, PINATA_HANG, z], [0, 1, 0], map.boxes, 30) < 30 ? covered : open).push({ x, z });
  }
  const found = open.length ? open : covered; spots.set(map, found); return found;
}
export const neutralSpot = game => { const list = spotsOf(game.map); return list[Math.floor(game.rng() * list.length)]; };
export function hangPinata(game, at = neutralSpot(game)) {
  if (!at) { game.pinata.nextAt = Infinity; return; }          // a map without neutral ground has none
  game.pinata.up = { hits: HITS[0] + Math.floor(game.rng() * (HITS[1] - HITS[0] + 1)), ...at, since: game.time }; game.pinata.nextAt = null;
  say(game, 'up', { pos: [at.x, PINATA_HANG, at.z] });
}

// ---- the strokes ----
// A stroke of the knife that met nobody.
export function strikePinata(game, p) {
  const { up } = game.pinata; if (!up) return;
  const eye = game.eye(p), to = [up.x - eye[0], PINATA_HANG - eye[1], up.z - eye[2]], far = Math.hypot(...to) || 0.01, look = viewDir(p.yaw, p.pitch), dir = to.map(v => v / far);
  if (far > WEAPONS.knife.range + REACH || dir.reduce((sum, v, i) => sum + v * look[i], 0) < FACING || rayWorld(eye, dir, game.boxes, far) < far - 0.05) return;
  const pos = [up.x, PINATA_HANG, up.z];
  if (--up.hits > 0) say(game, 'hit', { id: p.id, pos }); else { say(game, 'pop', { id: p.id, pos }); bless(game, p); }
}
function bless(game, p) {
  endMega(game);
  Object.assign(game.pinata, { up: null, holder: { id: p.id, until: game.time + MEGA_TIME }, nextAt: game.time + between(game, NEXT) });
  p.armor = MEGA_ARMOR; p.floaty = true; p.pinatas++;
  if (!gunGame(game)) { p.weapons = Object.fromEntries(LOOT.map(id => [id, fresh(id)])); p.current = LOOT[0]; p.bought = []; }
  p.reloadUntil = 0; p.fanning = false; game.rosterDirty = true;
}

// ---- MEGA ----
export const isMega = (game, p) => !!p && game.pinata.holder?.id === p.id;
// What a hit by `attacker` does: more with what a MEGA player carries, not with what stands about.
export const megaDamage = (game, attacker, weaponId, damage) => (isMega(game, attacker) && Object.hasOwn(WEAPONS, weaponId ?? '') ? damage * MEGA_DAMAGE : damage);
// The armor takes what it can; the rest is for the health.
export function soak(target, damage) { const taken = Math.min(target.armor ?? 0, damage); target.armor = (target.armor ?? 0) - taken; return damage - taken; }
function endMega(game) {
  const p = game.players.get(game.pinata.holder?.id); if (p) Object.assign(p, { armor: 0, floaty: false });
  game.pinata.holder = null;
}
// The holder goes off, dead or alive. The own side is spared, and nobody gets a point for the holder.
export function burst(game, p) {
  if (!isMega(game, p)) return;
  endMega(game);
  const pos = [p.x, p.y + 0.9, p.z]; say(game, 'boom', { id: p.id, pos }); noise(game, p, p, BLAST);
  for (const hit of explosionDamage(pos, { damage: BLAST_DAMAGE, radius: BLAST_RADIUS }, [...game.players.values()], p.team)) game.applyDamage(p, game.players.get(hit.targetId), hit.damage, false, 'pinata', pos);
  blastKegs(game, pos, BLAST_RADIUS, p);
  p.safeUntil = 0; game.applyDamage(null, p, p.hp, false, 'pinata', pos);
}

export function clearPinata(game) { endMega(game); Object.assign(game.pinata, createPinata()); }
export function tickPinata(game) {
  const it = game.pinata;
  if (arena(game) && game.phase === 'freeze' && game.cfg.pinata) spotsOf(game.map);
  if (!arena(game) || game.phase !== 'live') { if (it.up || it.holder || it.nextAt !== null) clearPinata(game); return; }
  if (it.holder) {
    const p = game.players.get(it.holder.id);
    if (!p?.alive) { endMega(game); say(game, 'end'); }     // gone, or asleep: no bang
    else if (game.time >= it.holder.until) burst(game, p);
  }
  if (!game.cfg.pinata) { if (it.up) say(game, 'gone'); it.up = it.nextAt = null; return; }
  if (it.up) return;
  if (it.nextAt === null) it.nextAt = game.time + between(game, FIRST);
  else if (game.time >= it.nextAt) hangPinata(game);
}

// For everybody: where it hangs, or who is MEGA and for how many seconds more.
export function pinataView(game) {
  const { up, holder } = game.pinata;
  return up ? { x: up.x, z: up.z } : holder ? { holder: holder.id, left: Math.ceil(holder.until - game.time - 1e-6) } : null;
}

// ---- bots ----
// Every other bot near by goes for it, once people have had their chance. Null: nothing to do with it; else where to go, and whether to strike now.
export function pinataFor(game, p) {
  const { up } = game.pinata; if (!up || p.id % 2 || game.time - up.since < BOT_WAIT) return null;
  const far = Math.hypot(p.x - up.x, p.z - up.z); if (far > BOT_NEAR) return null;
  if (far > BOT_REACH) return { to: [up.x, up.z] };
  const strike = game.time >= (p.brain.pinataAt ?? 0); if (strike && p.current === 'knife') p.brain.pinataAt = game.time + BOT_EVERY;
  return { to: [up.x, up.z], yaw: yawToward(p.x, p.z, up.x, up.z), strike };
}
