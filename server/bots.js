// Computer players. A bot produces the same input commands a browser would, so every game rule applies to it unchanged.
import { BOT_SKILLS, DEFUSE_RANGE, EYE_HEIGHT, HABIT_PRICE, HORSE_SEAT, LASSO_RANGE, LIGHT_TIME, LOW_DROP, SMOKE_TIME, habitLevel } from '../shared/constants.js';
import { eyeHeight, yawToward } from '../shared/physics.js';
import { rayWorld } from '../shared/raycast.js';
import { predictThrow } from '../shared/throwing.js';
import { LONG_GUNS, WEAPONS } from '../shared/weapons.js';
import { plantSpot, sitesOf } from '../shared/sites.js';
import { navFor } from './navmap.js';
import { botDuelInput, inDuel } from './duel.js';
import { solidBoxes, trainDue } from './train.js';
import { smoked } from './hazards.js';
import { holdFire } from './showdown.js';
import { arena, mayShop } from './modes.js';
import { pinataFor } from './pinata.js';
import { personaOf } from './persona.js';
import { alarm, farNoise, hissing, listen } from './hearing.js';
import { isDark, NIGHT_SIGHT } from '../shared/hours.js';

export const BOT_NAMES = ['Billy', 'Jesse', 'Calamity', 'Doc', 'Wyatt', 'Annie', 'Butch', 'Sundance', 'Belle', 'Hank', 'Clem', 'Rosie', 'Dusty', 'Slim', 'Tex', 'Mae'];
const SIGHT = 50, FLASH_SEEN = 1.2, HALF_VIEW = 1.4, TURN_RATE = 7;
// Farther than this they close in first.
const FIGHT_RANGE = { buffalo: 50, rifle: 45, carbine: 35, evans: 30, shotgun: 12, walker: 30, revolver: 26, bow: 25, colts: 22, sawedoff: 10, knife: 2 };
const BEST_FIRST = ['buffalo', 'rifle', 'evans', 'carbine', 'shotgun', 'walker', 'colts', 'bow', 'sawedoff', 'revolver'];
const SIDEARMS = ['walker', 'colts', 'bow', 'sawedoff'], EXTRAS = ['lasso', 'dynamite', 'firebottle', 'smokepot', 'beartrap'];
const LOBBED = ['dynamite', 'firebottle', 'smokepot'];
const BUSY_RANGE = 14;                                                     // planting and defusing come before distant enemies
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const HORSE_NEAR = 14, RIDE_WORTH = 16, MOUNT_AT = 1.5;                    // a horse this close is worth fetching for a trip this long
const HEAD_RANGE = 22, CHEST = 1.15, HEAD = 1.62;                          // a hard bot tries for the head this near
const CROUCH_FROM = 14, CROUCH_ODDS = 0.35;                                // from here on some shoot crouched
const PUSH_FROM = 20;                                                       // farther off a rusher stands still to shoot, like everybody
const drop = p => (p.low && !p.riding ? LOW_DROP : 0);
const seat = p => (p.riding ? HORSE_SEAT : 0);
const lobPitch = d => 0.12 + d * 0.012;                                    // how much higher to throw to land at distance d

// ---- how a bot smokes ----
// Every other bot by name is a heavy smoker: lights the next one soon after the last, in buy time too, whenever it is not fighting and keeps 60 health after the price (below that it drinks first), and
// with whiskey on it fights with burning bottles. The others are defensive: only the free cigarettes, and a Smoke Pot for fire
// close by or when badly hurt. No bot takes a drink while smoking (that would be a burning bottle).
export function smokerOf(p) {
  if (!p.brain.smoker) { const i = BOT_NAMES.findIndex(n => p.name.startsWith(n)); p.brain.smoker = (i < 0 ? p.name.length : i) % 2 ? 'defensive' : 'heavy'; }
  return p.brain.smoker;
}
const smoking = (game, p) => p.smokeUntil > game.time;
const HEAVY_PAUSE = [0.5, 1], DEFENSIVE_PAUSE = [6, 6], BOTTLE_RANGE = [6, 14], POT_FIRE = 7, POT_HURT = 40;
// A heavy smoker stays in the fight: never below 60 health for a cigarette. A burning bottle goes at somebody 4-16 m off, never closer.
export const HEAVY_FLOOR = 60, BOTTLE_MIN = 4, BOTTLE_MAX = 16;
function lightUp(game, p) {
  const brain = p.brain, heavy = smokerOf(p) === 'heavy', cost = HABIT_PRICE[habitLevel(p.habitN ?? 0)];
  if (!(game.phase === 'live' || (heavy && game.phase === 'freeze')) || p.lightUntil > 0 || smoking(game, p) || p.drinkUntil > 0 || p.molotovUntil > 0 || game.time < (brain.smokeAt ?? 0)) return;
  if (heavy ? p.hp - cost < HEAVY_FLOOR : cost > 0) return;
  const [least, more] = heavy ? HEAVY_PAUSE : DEFENSIVE_PAUSE;
  brain.smokeAt = game.time + LIGHT_TIME + SMOKE_TIME + least + game.brainRandom() * more;
  game.smoke(p.id);
}
// A defensive smoker's Smoke Pot: onto a fire close by, or at its own feet when badly hurt with an enemy in sight.
function smokePot(game, p, cmd, enemy) {
  if (smokerOf(p) !== 'defensive' || !p.weapons.smokepot || p.riding || game.phase !== 'live' || game.time < (p.brain.potAt ?? 0)) return;
  const fire = game.clouds.filter(c => c.kind === 'fire').map(c => ({ c, d: flat(p, c) })).filter(f => f.d < POT_FIRE).sort((a, b) => a.d - b.d)[0];
  if (fire) { cmd.yaw = yawToward(p.x, p.z, fire.c.x, fire.c.z); cmd.pitch = Math.atan2(-EYE_HEIGHT, fire.d) + lobPitch(fire.d); }
  else if (enemy?.alive && p.hp < POT_HURT) cmd.pitch = -1.3;
  else return;
  cmd.slot = WEAPONS.smokepot.slot; cmd.fire = true; p.brain.potAt = game.time + 1.5;
}

export const newBrain = () => ({ seq: 0, memory: null, seen: null, target: null, reactAt: 0, lookAt: 0, errAt: 0, errYaw: 0, errPitch: 0, shotAt: 0, path: null, goal: null, planAt: 0, wander: null, wanderAt: 0, checkAt: 0, last: null, jump: false, boughtRound: -1, attacker: null });

function visible(game, p, q, eye = [p.x, p.y + eyeHeight(p), p.z]) {
  return [1.2, 1.65].map(h => h - drop(q)).some(h => {
    const d = [q.x - eye[0], q.y + seat(q) + h - eye[1], q.z - eye[2]], len = Math.hypot(...d);
    if (smoked(game, eye, [q.x, q.y + seat(q) + h, q.z])) return false;
    return len < 0.1 || rayWorld(eye, d.map(v => v / len), solidBoxes(game), len) >= len - 0.05;
  });
}
// How far off a bot makes somebody out: half as far in the dark, unless a muzzle flash has just shown where they are.
export const sightOf = (game, q) => (isDark({ ...game.cfg, round: game.rounds.round, phase: game.phase }) && !(game.time - q.flashedAt < FLASH_SEEN) ? NIGHT_SIGHT : SIGHT);
// The nearest enemy the bot can actually see: in front of it, close by, or the one who just shot it.
function spot(game, p) {
  if (game.phase === 'lobby') return null;                // no fighting during the warm-up
  let best = null, bestD = SIGHT;
  for (const q of game.players.values()) {
    if (q.team === p.team || !q.alive) continue;
    const d = flat(p, q);
    if (d >= bestD || d > sightOf(game, q)) continue;
    const inView = Math.abs(turnTo(p.yaw, yawToward(p.x, p.z, q.x, q.z))) < HALF_VIEW;
    if (!(inView || d < 7 || p.brain.attacker === q.id)) continue;
    if (visible(game, p, q)) { best = q; bestD = d; }
  }
  return best;
}
// The site the Outlaws go for this round: picked once per round, for everybody, from the game's own random numbers.
const plans = new WeakMap();
export function plannedSite(game) {
  const sites = sitesOf(game.map), round = game.rounds.round, plan = plans.get(game);
  if (plan?.round === round && plan.map === game.map.id) return sites[plan.i];
  const i = Math.min(sites.length - 1, Math.floor(game.brainRandom() * sites.length));
  plans.set(game, { round, map: game.map.id, i }); return sites[i];
}
// Where a Lawman stands guard until the dynamite is down: the Lawmen take the sites in turn, then the Crossing between them. Whoever is left over (four men, three posts)
// takes the next post along each round, so one site is not always the one with two guards.
export function guardPost(game, p) {
  const sites = sitesOf(game.map), mates = [...game.players.values()].filter(q => q.team === p.team).map(q => q.id).sort((a, b) => a - b);
  const slot = (mates.indexOf(p.id) + game.rounds.round) % (sites.length > 1 ? sites.length + 1 : 1);
  return sites[slot] ?? { x: 0, z: 6, radius: 4 };
}
// Without rounds there is no place to be but where the others are: somewhere round an enemy, and after a while round another.
const HUNT_FOR = 9, HUNT_ROUND = 10;
function hunt(game, p, around) {
  const brain = p.brain, prey = game.players.get(brain.prey);
  if (!prey?.alive || prey.team === p.team || game.time >= (brain.huntUntil ?? 0)) {
    const list = [...game.players.values()].filter(q => q.alive && q.team !== p.team);
    if (!list.length) return around(0, 0, 25);
    const next = list[Math.floor(game.brainRandom() * list.length)]; brain.prey = next.id; brain.huntUntil = game.time + HUNT_FOR; brain.huntAt = [next.x, next.z];
  }
  return around(...brain.huntAt, HUNT_ROUND);
}
// Where the bot wants to be, and whether it holds E once there.
function objective(game, p, nav) {
  const b = game.brainRandom, bomb = game.bomb, brain = p.brain, site = sitesOf(game.map).length ? plannedSite(game) : null;
  const around = (x, z, r) => {
    if (brain.wander && game.time < brain.wanderAt && Math.hypot(brain.wander[0] - x, brain.wander[1] - z) <= r + 1) return brain.wander;
    for (let i = 0; i < 12; i++) {
      const a = b() * Math.PI * 2, d = Math.sqrt(b()) * r, spot = [x + Math.cos(a) * d, z + Math.sin(a) * d];
      if (nav.walkable(...spot)) { brain.wander = spot; brain.wanderAt = game.time + 5 + b() * 6; return spot; }
    }
    return [x, z];
  };
  if (game.phase === 'live' && arena(game)) return { to: hunt(game, p, around) };
  if (game.phase === 'lobby' || !site) return { to: around(0, 0, 30) };
  if (p.team === 'outlaws') {
    if (bomb.state === 'carried' && bomb.carrier === p.id) {
      const inside = flat(p, site) <= site.radius * 0.7 && plantSpot(game.map, p.x, p.z) !== null;     // the rails are inside the ring but no place to plant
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
  const post = guardPost(game, p);
  return { to: around(post.x, post.z, post.radius + 5) };
}
function walk(game, p, cmd, nav, to) {
  const brain = p.brain;
  if (Math.hypot(to[0] - p.x, to[1] - p.z) < 0.4) return;
  if (!brain.path?.length || !brain.goal || Math.hypot(to[0] - brain.goal[0], to[1] - brain.goal[1]) > 1.5 || game.time >= brain.planAt) {
    brain.path = nav.path([p.x, p.z], to); brain.goal = to; brain.planAt = game.time + 3;
  }
  const reach = p.riding ? 0.8 : 0.35;                    // a horse covers a third of a metre every tick
  while (brain.path?.length > 1 && Math.hypot(brain.path[0][0] - p.x, brain.path[0][1] - p.z) < reach) brain.path.shift();
  const next = brain.path?.[0];
  if (!next) return;
  cmd.yaw = yawToward(p.x, p.z, next[0], next[1]); cmd.pitch = 0; cmd.keys.f = true;
  if (game.time >= brain.checkAt) {                       // stuck on a corner or a comrade: hop and plan again
    brain.jump = !!brain.last && Math.hypot(p.x - brain.last[0], p.z - brain.last[1]) < 0.4;
    if (brain.jump) brain.path = null;
    brain.stuck = brain.jump ? (brain.stuck ?? 0) + 1 : 0;
    brain.last = [p.x, p.z]; brain.checkAt = game.time + 1;
  }
  cmd.keys.j = brain.jump;
}
function aim(game, p, cmd, enemy, dt, busy) {
  const brain = p.brain, rng = game.brainRandom, d = flat(p, enemy);
  const skill = BOT_SKILLS[game.cfg.botSkill] ?? BOT_SKILLS.normal;
  if (brain.target !== enemy.id) { brain.target = enemy.id; brain.reactAt = game.time + (0.35 + rng() * 0.35) * skill.react; brain.errAt = 0; brain.crouch = d > CROUCH_FROM && !p.riding && rng() < CROUCH_ODDS * personaOf(p).crouch; }
  if (game.time >= brain.errAt) { const miss = 0.045 * (1 + d / 60) * skill.miss; brain.errYaw = (rng() - 0.5) * miss; brain.errPitch = (rng() - 0.5) * miss; brain.errAt = game.time + 0.35; brain.high = !!skill.head && d <= HEAD_RANGE && rng() < skill.head;
    brain.clearLow = brain.crouch && visible(game, p, enemy, [p.x, p.y + EYE_HEIGHT - LOW_DROP, p.z]); }          // not behind something it could not see over
  const want = yawToward(p.x, p.z, enemy.x, enemy.z) + brain.errYaw;
  const turn = turnTo(p.yaw, want), max = TURN_RATE * dt;
  cmd.yaw = p.yaw + Math.max(-max, Math.min(max, turn));
  cmd.keys.c = !!brain.crouch && !!brain.clearLow && d > CROUCH_FROM && !p.riding && p.molotovUntil <= 0;
  cmd.pitch = Math.atan2(enemy.y + seat(enemy) + (brain.high ? HEAD : CHEST) - drop(enemy) - (p.y + eyeHeight({ riding: p.riding, low: cmd.keys.c })), d) + brain.errPitch;
  const kind = personaOf(p);                                                             // at them, or away from them, while shooting
  if (!busy && !p.riding && Math.abs(turn) < 0.5) { if (d > kind.push && kind.push && d < PUSH_FROM) cmd.keys.f = true; else if (d < kind.near) cmd.keys.b = true; }
  if (cmd.keys.f || cmd.keys.b) { cmd.keys.c = false; cmd.keys.walk = true; }             // slowly: whoever runs shoots wide
  if (WEAPONS[p.current]?.scope && WEAPONS[p.current].settle) cmd.aim = true;            // useless from the hip
  const w = WEAPONS[p.current], ready = game.time >= brain.reactAt && Math.abs(turn) < 0.12 && game.time >= brain.shotAt;
  if (p.molotovUntil > 0) { if (ready && d >= BOTTLE_MIN && d <= BOTTLE_MAX) { cmd.pitch += lobPitch(d); cmd.fire = true; brain.shotAt = game.time + 1.2; } return; }     // away with the burning bottle
  if (smokerOf(p) === 'heavy' && smoking(game, p) && p.whiskey > 0 && !p.drinkUntil && d >= BOTTLE_RANGE[0] && d <= BOTTLE_RANGE[1]) { cmd.drink = true; return; }
  if (ready && p.lasso > 0 && d <= LASSO_RANGE * 0.85 && !enemy.roped) { game.lasso(p.id); brain.shotAt = game.time + 0.4; return; }       // rope them in, then shoot
  const lob = LOBBED.find(id => p.weapons[id] && (id !== 'smokepot' || busy));         // smoke only to get on with a job
  if (ready && lob && d > 8 && d < 17 && !p.riding) {                                  // lobbed over the distance
    cmd.slot = WEAPONS[lob].slot; cmd.pitch += 0.12 + d * 0.012; cmd.fire = true; brain.shotAt = game.time + 1.2; return;
  }
  if (ready && d <= (w?.range ?? 0)) {
    cmd.fire = true; brain.shotAt = game.time + (w?.interval ?? 0.5) + rng() * 0.3;
  }
}
// A free horse worth walking to: close by, nobody else after it, and the trip ahead long enough. Gives up after a while.
function horseFor(game, p, nav, to) {
  const brain = p.brain;
  if (game.time < (brain.noHorseUntil ?? 0) || Math.hypot(to[0] - p.x, to[1] - p.z) < RIDE_WORTH) { brain.horse = null; return null; }
  const taken = new Set([...game.players.values()].filter(q => q !== p && q.alive && q.brain?.horse != null).map(q => q.brain.horse));
  let best = null, bestD = HORSE_NEAR;
  game.horses.forEach((h, i) => {
    const d = flat(p, h);
    if (h.by === null && !taken.has(i) && d < bestD && Math.abs(h.y - p.y) < 0.8 && nav.walkable(h.x, h.z)) { best = i; bestD = d; }
  });
  if (best === null) { brain.horse = null; return null; }
  if (brain.horse !== best) { brain.horse = best; brain.horseSince = game.time; }
  if (game.time - brain.horseSince > 8) { brain.horse = null; brain.noHorseUntil = game.time + 15; return null; }      // cannot get to it
  return game.horses[best];
}
const northSouth = map => { const [a, b] = [map.spawns.outlaws[0], map.spawns.lawmen[0]]; return Math.abs(a[2] - b[2]) > Math.abs(a[0] - b[0]) && sitesOf(map).length > 1; };
// Not everybody takes the main street: each round a bot picks the north alley, the middle or the south alley, and goes
// round the houses on that side before it turns in towards where it is needed.
function flank(game, p, nav, to) {
  const brain = p.brain, round = game.rounds.round;
  if (brain.laneRound !== round || brain.laneLife !== (arena(game) ? p.deaths : 0)) {
    brain.laneRound = round; brain.laneLife = arena(game) ? p.deaths : 0; brain.vias = [];
    const r = game.brainRandom(), ways = personaOf(p).lanes, side = ways === 'middle' ? 0 : ways === 'round' ? (r < 0.5 ? -1 : 1) : r < 0.34 ? -1 : r < 0.67 ? 0 : 1, size = game.map.size;
    const lane = side !== 0 && game.map.lanes?.[side < 0 ? 0 : 1];
    if (lane !== undefined && lane !== false) {                            // a map that names its ways round: over that bridge
      const cx = game.map.creek?.bend(lane) ?? 0, own = Math.sign(p.x) || 1, vias = [[cx + own * 22, lane], [cx, lane], [cx - own * 14, lane]];
      if (vias.every(v => nav.walkable(...v)) && nav.path([p.x, p.z], vias[0])) brain.vias = vias;
    } else if (side !== 0 && northSouth(game.map)) {                       // the teams start north and south: the ways round are the outer lanes, which lead to the sites
      const { x } = side < 0 ? sitesOf(game.map)[0] : sitesOf(game.map).at(-1);
      for (const aside of [0, -2, 2, -4, 4, -6, 6]) {
        const own = [x + aside, p.z * 0.65], mid = [x + aside, p.z * 0.4];
        if (nav.walkable(...own) && nav.walkable(...mid) && nav.path([p.x, p.z], own) && nav.path(own, mid)) { brain.vias = [own, mid]; break; }
      }
    } else if (side !== 0 && size) {
      const edge = side < 0 ? size.minZ : size.maxZ;
      for (const inset of [4.5, 3.5, 5.5, 2.5, 7]) {                 // the alley behind the houses, wherever it is clear
        const z = edge - side * inset, own = [p.x * 0.6, z], mid = [0, z];
        if (nav.walkable(...own) && nav.walkable(...mid) && nav.path([p.x, p.z], own) && nav.path(own, mid)) { brain.vias = [own, mid]; break; }
      }
    }
  }
  while (brain.vias?.length && Math.hypot(brain.vias[0][0] - p.x, brain.vias[0][1] - p.z) < 3) brain.vias.shift();
  if (!brain.vias?.length || Math.hypot(to[0] - p.x, to[1] - p.z) < 10) { brain.vias = []; return to; }      // nearly there: straight in
  return brain.vias[0];
}
// One press of E (a bot that holds the key down would only ever press it once).
const press = (brain, cmd) => { cmd.use = !brain.pressed; };

function chooseWeapon(p, cmd) {
  const loaded = id => { const w = p.weapons[id]; return !!w && (w.mag > 0 || w.reserve > 0); };
  const best = BEST_FIRST.find(loaded) ?? 'knife';
  if (p.current !== best) cmd.slot = WEAPONS[best].slot;
}
// Mostly the rifle, now and then something else; without money for a long gun a better sidearm. Then whiskey and a toy.
function shop(game, p) {
  const long = () => LONG_GUNS.some(id => p.weapons[id]), pick = list => list[Math.floor(game.brainRandom() * list.length)];
  if (!long()) {
    const mood = game.brainRandom(), own = personaOf(p).guns, wishes = own && mood >= 0.1 && mood < 0.8 ? own : mood < 0.1 ? ['buffalo', 'rifle'] : mood > 0.75 ? ['evans', 'rifle'] : ['rifle'];
    [...wishes, 'shotgun', 'carbine'].some(id => game.buy(p.id, id).ok);
  }
  if (!long()) game.buy(p.id, pick(SIDEARMS));
  if (smokerOf(p) === 'heavy' && p.money >= 600) game.buy(p.id, 'whiskey');          // for the burning bottles
  if (smokerOf(p) === 'defensive' && p.money >= 600 && !p.weapons.smokepot) game.buy(p.id, 'smokepot');
  if (p.money >= 1000) game.buy(p.id, 'whiskey');
  if (p.money >= 900 && game.brainRandom() < 0.5) game.buy(p.id, pick(EXTRAS));
}
// A guard near the middle with nothing better to do sets his trap there.
function setTrap(game, p, cmd) {
  const site = sitesOf(game.map).find(x => flat(p, x) <= x.radius + 6), mine = p.team === 'lawmen' ? game.bomb.state !== 'planted' : game.bomb.state === 'planted';
  if (!mine || game.phase !== 'live' || !site || !p.weapons.beartrap || p.riding || !p.onGround) return;
  cmd.slot = WEAPONS.beartrap.slot; cmd.fire = true;
}
// The patch of fire this spot is in, if any.
const fireAt = (game, x, z) => game.clouds.find(c => c.kind === 'fire' && Math.hypot(x - c.x, z - c.z) < c.r + 0.3);

// A heading for a burning bottle that must go now: the first of a few (where it looks, then round about) whose fire lands
// clear of the bot and everybody else; with none clear, the one that lands farthest from anybody.
function clearThrow(game, p, yaw, pitch) {
  const w = WEAPONS.firebottle, eye = game.eye(p), people = [...game.players.values()].filter(q => q.alive);
  let best = yaw, room = -1;
  for (const turn of [0, Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, 3 * Math.PI / 4, -3 * Math.PI / 4]) {
    const { end } = predictThrow(eye, yaw + turn, pitch, w, game.boxes);
    const gap = Math.min(...people.map(q => Math.hypot(q.x - end[0], q.z - end[2])));
    if (gap > w.radius + 0.5) return yaw + turn;
    if (gap > room) { room = gap; best = yaw + turn; }
  }
  return best;
}
export function thinkBot(game, p, dt) {
  if (inDuel(game, p)) return botDuelInput(game, p);
  const cmd = think(game, p, dt);
  if (p.alive && p.molotovUntil > 0 && p.molotovUntil - game.time < 1) {    // before it bursts in the hand: away with it, where it hurts nobody
    cmd.pitch = Math.max(cmd.pitch, 0.3); cmd.yaw = clearThrow(game, p, cmd.yaw, cmd.pitch); cmd.fire = true;
  }
  if (smoking(game, p) && !p.molotovUntil && !(smokerOf(p) === 'heavy' && p.brain.target !== null)) cmd.drink = false;
  if (holdFire(game)) cmd.drink = false;                    // nobody wants to be tipsy at the draw
  return cmd;
}
function think(game, p, dt) {
  const brain = p.brain, nav = navFor(game.map);
  p.idle = 0;                                             // a bot is never "away from keyboard"
  const cmd = { seq: ++brain.seq, keys: { f: false, b: false, l: false, r: false, j: false, walk: false }, yaw: p.yaw, pitch: p.pitch, fire: false, alt: false, reload: false, slot: 0, use: false, drink: false };
  if (!p.alive) { brain.path = null; brain.target = null; brain.attacker = null; return cmd; }
  if (game.phase === 'freeze') {
    if (brain.boughtRound !== game.rounds.round) {
      brain.boughtRound = game.rounds.round;
      shop(game, p);
      game.rosterDirty = true;
    }
    if (smokerOf(p) === 'heavy' && game.rounds.timeLeft > LIGHT_TIME + 1) lightUp(game, p);          // one while shopping, lit before the draw
    brain.path = null; return cmd;
  }
  if (arena(game) && game.phase === 'live' && brain.boughtLife !== p.deaths && mayShop(game, p)) { brain.boughtLife = p.deaths; shop(game, p); }
  const rails = game.map.train;
  if (rails && trainDue(game) && p.y < rails.height && Math.abs(p.z - rails.z) < rails.halfWidth + 1.2) {     // off the track, to the nearer side
    const side = p.z < rails.z ? -1 : 1;
    brain.path = null; cmd.yaw = yawToward(p.x, p.z, p.x, rails.z + side * (rails.halfWidth + 1.2)); cmd.pitch = 0; cmd.keys.f = true; return cmd;
  }
  const flames = fireAt(game, p.x, p.z);
  if (p.alive) smokePot(game, p, cmd, brain.seen === null ? null : game.players.get(brain.seen));
  if (cmd.fire) return cmd;
  if (flames) { brain.path = null; cmd.yaw = yawToward(flames.x, flames.z, p.x, p.z); cmd.pitch = 0; cmd.keys.f = true; return cmd; }     // out of the fire first
  const stick = hissing(game, p);
  if (stick) { brain.path = null; cmd.yaw = yawToward(stick.x, stick.z, p.x, p.z); cmd.pitch = 0; cmd.keys.f = true; return cmd; }        // away from the dynamite
  chooseWeapon(p, cmd);
  if (game.time >= brain.lookAt) { brain.seen = spot(game, p)?.id ?? null; brain.lookAt = game.time + 0.15; listen(game, p); }
  const enemy = brain.seen === null ? null : game.players.get(brain.seen);
  const goal = objective(game, p, nav), bomb = game.bomb;
  const busy = bomb.carrier === p.id || (bomb.state === 'planted' && p.team === 'lawmen');    // on a mission
  if (enemy?.alive) {
    brain.memory = { x: enemy.x, z: enemy.z, until: game.time + personaOf(p).chase };
    const d = flat(p, enemy), throwing = arena(game) && p.current === 'knife' && LOBBED.some(id => p.weapons[id]) && game.time >= brain.shotAt - 0.3;      // a Gun Game's dynamite: from a distance
    const fight = d <= (busy ? BUSY_RANGE : Math.max((FIGHT_RANGE[p.current] ?? 0) * personaOf(p).reach, throwing ? 17 : 0));
    if (fight) { aim(game, p, cmd, enemy, dt, busy); return cmd; }
    brain.target = null;
  } else {
    brain.target = null;
    const there = busy ? null : alarm(game, p);             // a noise close by: go and see
    if (there) brain.memory = { ...there, until: game.time + 5 };
  }
  const party = enemy?.alive ? null : pinataFor(game, p);
  if (party) {                                             // a piñata near by
    if (party.yaw === undefined) { walk(game, p, cmd, nav, party.to); return cmd; }
    Object.assign(cmd, { yaw: party.yaw, pitch: 0, slot: WEAPONS.knife.slot, fire: party.strike }); return cmd;
  }
  // Not fighting: get on with it. Those without a mission go where they last saw an enemy.
  const chase = !busy && brain.memory && game.time < brain.memory.until && game.phase !== 'lobby';
  const to = chase ? [brain.memory.x, brain.memory.z] : game.phase === 'live' && !goal.hold ? flank(game, p, nav, goal.to) : goal.to;
  if (p.riding) {
    brain.horse = null;
    const jammed = (brain.stuck ?? 0) >= 2;                // a rider is too tall for doorways
    if (goal.hold || jammed) { press(brain, cmd); if (jammed) { brain.noHorseUntil = game.time + 20; brain.stuck = 0; } }      // planting and defusing are done on foot
    else walk(game, p, cmd, nav, to);
  } else {
    const horse = goal.hold ? null : horseFor(game, p, nav, to);
    if (goal.hold) cmd.use = true;
    else if (!horse) walk(game, p, cmd, nav, to);
    else if (flat(p, horse) <= MOUNT_AT && p.onGround) press(brain, cmd);
    else walk(game, p, cmd, nav, [horse.x, horse.z]);
  }
  brain.pressed = cmd.use && !goal.hold;
  const far = !cmd.keys.f && !enemy && !cmd.use && farNoise(game, p);
  if (far) { const turn = turnTo(p.yaw, yawToward(p.x, p.z, far.x, far.z)), most = TURN_RATE * dt; cmd.yaw = p.yaw + Math.max(-most, Math.min(most, turn)); }       // standing still: look that way
  if (cmd.keys.f && fireAt(game, p.x - Math.sin(cmd.yaw), p.z - Math.cos(cmd.yaw))) cmd.keys.f = false;      // and wait rather than walk in
  const quarry = personaOf(p).sneaks && !p.riding && !busy && brain.memory && game.time < brain.memory.until && flat(p, brain.memory) < personaOf(p).sneaks;
  if (cmd.keys.f && quarry) cmd.keys.walk = true;          // no sound on the last steps
  setTrap(game, p, cmd);                                   // only reached while not fighting
  const gun = p.weapons[p.current];
  if (gun && gun.reserve > 0 && gun.mag < (WEAPONS[p.current].mag ?? 0) / 2 && !goal.hold) cmd.reload = true;
  if (p.whiskey > 0 && p.hp <= (smokerOf(p) === 'heavy' ? HEAVY_FLOOR : 50) && !goal.hold && !enemy && !smoking(game, p)) cmd.drink = true;
  if ((!enemy || smokerOf(p) === 'heavy') && !goal.hold && !cmd.fire) lightUp(game, p);       // a quiet moment (a heavy smoker: any moment out of a fight)
  return cmd;
}
