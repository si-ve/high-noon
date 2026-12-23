// The dynamite bundle objective: one outlaw carries it, plants it at the map site, lawmen defuse it or it explodes.
import {
  BOMB_DAMAGE, BOMB_RADIUS, CARRIER_IDLE, DEFUSE_RANGE, DEFUSE_REWARD, PICKUP_RANGE, PLANT_REWARD,
} from '../shared/constants.js';
import { rayWorld } from '../shared/raycast.js';
import { plantSpot } from '../shared/sites.js';
import { walksAway } from './combos.js';
import { addMoney } from './economy.js';
import { blastKegs } from './kegs.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const still = p => p.vx === 0 && p.vz === 0 && p.onGround;

export function createBomb() {
  return { state: 'none', carrier: null, site: null, x: 0, y: 0, z: 0, explodeAt: 0, progress: 0, actor: null };
}
function clear(b) { Object.assign(b, { state: 'none', carrier: null, site: null, x: 0, y: 0, z: 0, explodeAt: 0, progress: 0, actor: null }); }

export function resetBomb(game) { clear(game.bomb); }

export function assignBomb(game) {
  const b = game.bomb; clear(b);
  const outlaws = [...game.players.values()].filter(p => p.team === 'outlaws' && p.alive);
  if (!outlaws.length) return;
  const active = outlaws.filter(p => p.idle < CARRIER_IDLE);
  b.state = 'carried'; b.carrier = pick(game, preferPeople(active.length ? active : outlaws)).id;
}
// The objective is the fun part: bots only carry it when no person can.
const preferPeople = list => { const people = list.filter(p => !p.bot); return people.length ? people : list; };
const pick = (game, list) => list[Math.floor(game.rng() * list.length)];

// A carrier who has walked off (or left the tab in the background) must not take the objective out of the round.
function handOverIfAbsent(game) {
  const b = game.bomb, carrier = game.players.get(b.carrier);
  if (!carrier || carrier.idle < CARRIER_IDLE) return;
  const active = [...game.players.values()].filter(p => p.team === 'outlaws' && p.alive && p.idle < CARRIER_IDLE);
  if (active.length) { b.carrier = pick(game, preferPeople(active)).id; b.actor = null; b.progress = 0; }
}

// Call when a player dies or leaves (before the player object is discarded).
export function dropIfCarrier(game, p) {
  const b = game.bomb;
  if (b.actor === p.id) { b.actor = null; b.progress = 0; }
  if (b.state !== 'carried' || b.carrier !== p.id) return;
  const above = p.y + 0.01, floor = above - rayWorld([p.x, above, p.z], [0, -1, 0], game.boxes, above);      // shot mid-jump: it lands, it does not hang
  Object.assign(b, { state: 'dropped', carrier: null, x: p.x, y: Math.max(0, Math.round(floor * 100) / 100), z: p.z, progress: 0 });
}

const siteOf = (game, p) => plantSpot(game.map, p.x, p.z);

// Advances the hold-to-act timer for `candidate`; returns true when it completes.
function channel(b, candidate, needed, dt) {
  if (!candidate) { b.actor = null; b.progress = 0; return false; }
  if (b.actor !== candidate.id) { b.actor = candidate.id; b.progress = 0; }
  b.progress += dt / needed;
  return b.progress >= 1 - 1e-9;
}

export function tickBomb(game, dt) {
  const b = game.bomb, phase = game.phase;
  if (b.state === 'dropped') {
    for (const p of game.players.values()) {
      if (p.alive && p.away === null && p.team === 'outlaws' && flat(p, b) <= PICKUP_RANGE && Math.abs(p.y - b.y) < 1.5) { b.state = 'carried'; b.carrier = p.id; break; }
    }
  }
  if (b.state === 'carried' && phase === 'live') {
    handOverIfAbsent(game);
    const p = game.players.get(b.carrier);
    const planting = p && p.alive && p.using && still(p) && siteOf(game, p) ? p : null;
    if (channel(b, planting, game.cfg.plantTime, dt)) {
      const site = siteOf(game, p);
      Object.assign(b, { state: 'planted', carrier: null, site: site.id, x: p.x, y: p.y, z: p.z, explodeAt: game.time + game.cfg.bombTime, progress: 0, actor: null });
      addMoney(p, PLANT_REWARD); p.plants++; p.roundJob = 'planted'; game.rosterDirty = true;
      game.events.push({ type: 'planted', id: p.id, pos: [b.x, b.y, b.z], site: site.id, name: game.map.sites ? site.name : null });
    }
    return;
  }
  if (b.state !== 'planted') return;
  if (phase === 'live') {
    const can = p => p && p.alive && p.team === 'lawmen' && p.using && still(p) && flat(p, b) <= DEFUSE_RANGE && Math.abs(p.y - b.y) < 1.5;
    const current = game.players.get(b.actor);
    const defuser = can(current) ? current : [...game.players.values()].find(can);
    if (channel(b, defuser, game.cfg.defuseTime, dt)) {
      b.state = 'defused'; b.progress = 0; b.actor = null;
      addMoney(defuser, DEFUSE_REWARD); defuser.defuses++; defuser.roundJob = 'defused'; game.rosterDirty = true;
      game.events.push({ type: 'defused', id: defuser.id });
      return;
    }
  }
  // The round is already decided: bring the explosion forward so it happens before everyone respawns.
  if (phase === 'roundEnd' || phase === 'matchEnd') b.explodeAt = Math.min(b.explodeAt, game.time + game.cfg.roundEndTime * 0.6);
  if (game.time >= b.explodeAt) explode(game);
}

function explode(game) {
  const b = game.bomb;
  b.state = 'exploded'; b.progress = 0; b.actor = null;
  game.events.push({ type: 'bombExplode', pos: [b.x, b.y, b.z] });
  blastKegs(game, [b.x, b.y, b.z], BOMB_RADIUS, null);
  for (const p of [...game.players.values()]) {
    if (!p.alive) continue;
    const d = Math.hypot(p.x - b.x, p.y + 0.9 - b.y, p.z - b.z);
    const damage = Math.round(BOMB_DAMAGE * (1 - d / BOMB_RADIUS));
    if (damage > 0 && !walksAway(game, p, b)) game.applyDamage(null, p, damage, false, 'bomb', [b.x, b.y, b.z]);
  }
}

// What `viewer` may know: only outlaws learn who carries the bundle or where it was dropped.
export function bombView(game, viewer) {
  const b = game.bomb, outlaw = viewer.team === 'outlaws';
  const hidden = !outlaw && (b.state === 'carried' || b.state === 'dropped');
  const view = {
    state: hidden ? 'carried' : b.state,
    carrier: outlaw ? b.carrier : null,
    mine: b.state === 'carried' && b.carrier === viewer.id,
    progress: b.actor === viewer.id ? b.progress : 0,
  };
  if (!hidden && (b.state === 'dropped' || b.state === 'planted')) Object.assign(view, { x: b.x, y: b.y, z: b.z });
  if (b.state === 'planted') Object.assign(view, { timeLeft: Math.max(0, b.explodeAt - game.time), site: b.site });
  return view;
}
