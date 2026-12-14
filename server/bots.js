// Computer players. A bot produces the same input commands a browser would, so every game rule applies to it unchanged.
import { DEFUSE_RANGE, EYE_HEIGHT } from '../shared/constants.js';
import { yawToward } from '../shared/physics.js';
import { rayWorld } from '../shared/raycast.js';
import { WEAPONS } from '../shared/weapons.js';
import { navFor } from './navmap.js';
import { botDuelInput, inDuel } from './duel.js';
import { solidBoxes, trainDue } from './train.js';

export const BOT_NAMES = ['Billy', 'Jesse', 'Calamity', 'Doc', 'Wyatt', 'Annie', 'Butch', 'Sundance', 'Belle', 'Hank', 'Clem', 'Rosie', 'Dusty', 'Slim', 'Tex', 'Mae'];
const SIGHT = 50, HALF_VIEW = 1.4, TURN_RATE = 7;
const FIGHT_RANGE = { rifle: 45, revolver: 26, shotgun: 12, knife: 2 };    // farther than this they close in first
const BUSY_RANGE = 14;                                                     // planting and defusing come before distant enemies
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const newBrain = () => ({ seq: 0, memory: null, seen: null, target: null, reactAt: 0, lookAt: 0, errAt: 0, errYaw: 0, errPitch: 0, shotAt: 0, path: null, goal: null, planAt: 0, wander: null, wanderAt: 0, checkAt: 0, last: null, jump: false, boughtRound: -1, attacker: null });

function visible(game, p, q) {
  const eye = [p.x, p.y + EYE_HEIGHT, p.z];
  return [1.2, 1.65].some(h => {
    const d = [q.x - eye[0], q.y + h - eye[1], q.z - eye[2]], len = Math.hypot(...d);
    return len < 0.1 || rayWorld(eye, d.map(v => v / len), solidBoxes(game), len) >= len - 0.05;
  });
}
// The nearest enemy the bot can actually see: in front of it, close by, or the one who just shot it.
function spot(game, p) {
  if (game.phase === 'lobby') return null;                // no fighting during the warm-up
  let best = null, bestD = SIGHT;
  for (const q of game.players.values()) {
    if (q.team === p.team || !q.alive) continue;
    const d = flat(p, q);
    if (d >= bestD) continue;
    const inView = Math.abs(turnTo(p.yaw, yawToward(p.x, p.z, q.x, q.z))) < HALF_VIEW;
    if (!(inView || d < 7 || p.brain.attacker === q.id)) continue;
    if (visible(game, p, q)) { best = q; bestD = d; }
  }
  return best;
}
// Where the bot wants to be, and whether it holds E once there.
function objective(game, p, nav) {
  const b = game.brainRandom, bomb = game.bomb, site = game.map.site, brain = p.brain;
  const around = (x, z, r) => {
    if (brain.wander && game.time < brain.wanderAt && Math.hypot(brain.wander[0] - x, brain.wander[1] - z) <= r + 1) return brain.wander;
    for (let i = 0; i < 12; i++) {
      const a = b() * Math.PI * 2, d = Math.sqrt(b()) * r, spot = [x + Math.cos(a) * d, z + Math.sin(a) * d];
      if (nav.walkable(...spot)) { brain.wander = spot; brain.wanderAt = game.time + 5 + b() * 6; return spot; }
    }
    return [x, z];
  };
  if (game.phase === 'lobby' || !site) return { to: around(0, 0, 30) };
  if (p.team === 'outlaws') {
    if (bomb.state === 'carried' && bomb.carrier === p.id) {
      const inside = flat(p, site) <= site.radius * 0.7;
      return inside ? { to: [p.x, p.z], hold: true } : { to: [site.x, site.z - site.radius * 0.55] };
    }
    if (bomb.state === 'dropped') return { to: [bomb.x, bomb.z] };
    if (bomb.state === 'planted') return { to: around(bomb.x, bomb.z, 10) };
    const carrier = game.players.get(bomb.carrier);
    return { to: around(carrier?.x ?? site.x, carrier?.z ?? site.z, 6) };
  }
  if (bomb.state === 'planted') {
    const d = flat(p, bomb);
    return d <= DEFUSE_RANGE * 0.8 ? { to: [p.x, p.z], hold: true } : { to: [bomb.x, bomb.z] };
  }
  return { to: around(site.x, site.z, site.radius + 5) };
}
function walk(game, p, cmd, nav, to) {
  const brain = p.brain;
  if (Math.hypot(to[0] - p.x, to[1] - p.z) < 0.4) return;
  if (!brain.path?.length || !brain.goal || Math.hypot(to[0] - brain.goal[0], to[1] - brain.goal[1]) > 1.5 || game.time >= brain.planAt) {
    brain.path = nav.path([p.x, p.z], to); brain.goal = to; brain.planAt = game.time + 3;
  }
  while (brain.path?.length > 1 && Math.hypot(brain.path[0][0] - p.x, brain.path[0][1] - p.z) < 0.35) brain.path.shift();
  const next = brain.path?.[0];
  if (!next) return;
  cmd.yaw = yawToward(p.x, p.z, next[0], next[1]); cmd.pitch = 0; cmd.keys.f = true;
  if (game.time >= brain.checkAt) {                       // stuck on a corner or a comrade: hop and plan again
    brain.jump = !!brain.last && Math.hypot(p.x - brain.last[0], p.z - brain.last[1]) < 0.4;
    if (brain.jump) brain.path = null;
    brain.last = [p.x, p.z]; brain.checkAt = game.time + 1;
  }
  cmd.keys.j = brain.jump;
}
function aim(game, p, cmd, enemy, dt) {
  const brain = p.brain, rng = game.brainRandom, d = flat(p, enemy);
  if (brain.target !== enemy.id) { brain.target = enemy.id; brain.reactAt = game.time + 0.35 + rng() * 0.35; brain.errAt = 0; }
  if (game.time >= brain.errAt) { const miss = 0.045 * (1 + d / 60); brain.errYaw = (rng() - 0.5) * miss; brain.errPitch = (rng() - 0.5) * miss; brain.errAt = game.time + 0.35; }
  const want = yawToward(p.x, p.z, enemy.x, enemy.z) + brain.errYaw;
  const turn = turnTo(p.yaw, want), max = TURN_RATE * dt;
  cmd.yaw = p.yaw + Math.max(-max, Math.min(max, turn));
  cmd.pitch = Math.atan2(enemy.y + 1.15 - (p.y + EYE_HEIGHT), d) + brain.errPitch;
  const w = WEAPONS[p.current];
  if (game.time >= brain.reactAt && Math.abs(turn) < 0.12 && game.time >= brain.shotAt && d <= (w?.range ?? 0)) {
    cmd.fire = true; brain.shotAt = game.time + (w?.interval ?? 0.5) + rng() * 0.3;
  }
}
function chooseWeapon(p, cmd) {
  const loaded = id => { const w = p.weapons[id]; return !!w && (w.mag > 0 || w.reserve > 0); };
  const best = ['rifle', 'shotgun', 'revolver'].find(loaded) ?? 'knife';
  if (p.current !== best) cmd.slot = WEAPONS[best].slot;
}

export function thinkBot(game, p, dt) {
  if (inDuel(game, p)) return botDuelInput(game, p);
  const brain = p.brain, nav = navFor(game.map);
  p.idle = 0;                                             // a bot is never "away from keyboard"
  const cmd = { seq: ++brain.seq, keys: { f: false, b: false, l: false, r: false, j: false, walk: false }, yaw: p.yaw, pitch: p.pitch, fire: false, alt: false, reload: false, slot: 0, use: false, drink: false };
  if (!p.alive) { brain.path = null; brain.target = null; brain.attacker = null; return cmd; }
  if (game.phase === 'freeze') {
    if (brain.boughtRound !== game.rounds.round) {
      brain.boughtRound = game.rounds.round;
      if (!p.weapons.rifle && !p.weapons.shotgun && !game.buy(p.id, 'rifle').ok) game.buy(p.id, 'shotgun');
      if (p.money >= 1000) game.buy(p.id, 'whiskey');
      game.rosterDirty = true;
    }
    brain.path = null; return cmd;
  }
  const rails = game.map.train;
  if (rails && trainDue(game) && p.y < rails.height && Math.abs(p.z - rails.z) < rails.halfWidth + 1.2) {     // off the track, to the town side
    brain.path = null; cmd.yaw = yawToward(p.x, p.z, p.x, rails.z + rails.halfWidth + 1.2); cmd.pitch = 0; cmd.keys.f = true; return cmd;
  }
  chooseWeapon(p, cmd);
  if (game.time >= brain.lookAt) { brain.seen = spot(game, p)?.id ?? null; brain.lookAt = game.time + 0.15; }
  const enemy = brain.seen === null ? null : game.players.get(brain.seen);
  const goal = objective(game, p, nav), bomb = game.bomb;
  const busy = bomb.carrier === p.id || (bomb.state === 'planted' && p.team === 'lawmen');    // on a mission
  if (enemy?.alive) {
    brain.memory = { x: enemy.x, z: enemy.z, until: game.time + 5 };
    const d = flat(p, enemy), fight = d <= (busy ? BUSY_RANGE : FIGHT_RANGE[p.current] ?? 0);
    if (fight) { aim(game, p, cmd, enemy, dt); return cmd; }
    brain.target = null;
  } else brain.target = null;
  // Not fighting: get on with it. Those without a mission go where they last saw an enemy.
  const chase = !busy && brain.memory && game.time < brain.memory.until && game.phase !== 'lobby';
  if (goal.hold) cmd.use = true; else walk(game, p, cmd, nav, chase ? [brain.memory.x, brain.memory.z] : goal.to);
  const gun = p.weapons[p.current];
  if (gun && gun.reserve > 0 && gun.mag < (WEAPONS[p.current].mag ?? 0) / 2 && !goal.hold) cmd.reload = true;
  if (p.whiskey > 0 && p.hp <= 50 && !goal.hold && !enemy) cmd.drink = true;
  return cmd;
}
