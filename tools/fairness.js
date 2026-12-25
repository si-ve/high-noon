// Is the help on a phone fair? Duels in the real game: somebody with a thumb on the glass against somebody with a mouse who is just as good.
// Movement, spread, damage, tick rate, the late picture of the enemy and the help itself are the game's own code. Only the two people are made
// up: eyes that are late, hands that are slow and shake, a thumb more than a mouse. The rules it checks (F1 to F5 and F8) and what came out are in
// docs/superpowers/specs/2026-12-25-follow-aim-design.md. Run with `npm run fairness`.
//   npm run fairness -- --trials 2000     more duels, steadier numbers
import { pathToFileURL } from 'node:url';
import { Game } from '../server/game.js';
import { rewound } from '../server/lagcomp.js';
import { createAimAssist } from '../public/js/aimassist.js';
import { createAutoFire, onTarget, reachOf } from '../public/js/autofire.js';
import { createRecoil } from '../public/js/recoil.js';
import { EYE_HEIGHT, INTERP_DELAY_MS, TICK_DT, WALK_SPEED } from '../shared/constants.js';
import { viewDir } from '../shared/physics.js';
import { moveSpread, WEAPONS } from '../shared/weapons.js';
import { DISTANCES, random, RANGE, WEIGHTS } from './balance.js';

// late: seconds from the screen to the hand. quick: how much of what is missing the hand makes up for in a second. shake: how far off its speed is
// (a share of it, so a quick swipe shakes more). blur: radians by which the eye misjudges the middle of somebody. lag: seconds until the hand has
// its speed. click: seconds until a finger is on the trigger; keeps: how many bodies beside somebody it still holds it. fastest: radians a second.
// reach, lift: a thumb runs out of glass after so many radians, and is then in the air for so long.
export const HANDS = {
  mouse: { late: 0.17, quick: 4.8, shake: 0.18, blur: 0.003, lag: 0.04, click: 0.07, keeps: 2, fastest: 12, reach: Infinity, lift: 0 },      // 3.8 bits a second at pointing, as in studies
  thumb: { late: 0.18, quick: 4.8, shake: 0.18, blur: 0.003, lag: 0.05, click: 0.2, keeps: 4, fastest: 8, reach: 0.6, lift: 0.14 },         // the best that fits the first game night
  clumsy: { late: 0.2, quick: 2.9, shake: 0.32, blur: 0.006, lag: 0.05, click: 0.2, keeps: 4, fastest: 8, reach: 0.6, lift: 0.14 },         // two thirds of a mouse at pointing
};
export const SKILLS = { weak: 1.9, average: 1, strong: 0.55 };      // how shaky, and with it how slow and how late, somebody is
const TIMING = 0.05;                                                // seconds by which an average finger misses the moment at which somebody crosses the crosshair
// What people fight with at each distance: guns that reach that far, down the sights from SIGHTS metres on.
export const GUNS = { 3: ['revolver', 'colts', 'carbine', 'evans', 'shotgun', 'sawedoff'], 8: ['revolver', 'walker', 'colts', 'carbine', 'evans', 'shotgun'], 15: ['revolver', 'walker', 'colts', 'carbine', 'evans', 'rifle'], 30: ['revolver', 'walker', 'carbine', 'evans', 'rifle'], 50: ['walker', 'carbine', 'rifle'] };
const FRAME = TICK_DT / 2, GLANCE = 0.1, CHEST = 1.15, HEAD = 1.6, SIGHTS = 25, LIMIT = 12;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), LATE = INTERP_DELAY_MS / 1000;
const bell = rng => Math.sqrt(-2 * Math.log(rng() || 1e-9)) * Math.cos(2 * Math.PI * rng());

// Eyes and a hand. Things down the sights are bigger and the view turns more finely, for both (zoom).
function createPerson({ hand, skill = 'average', rng, zoom }) {
  const s = SKILLS[skill], h = { ...(HANDS[hand] ?? hand) }, gauss = () => bell(rng);
  h.late *= s ** 0.3; h.quick /= s ** 0.7; h.shake *= s; h.blur *= s * zoom; h.click *= s ** 0.5; h.fastest *= zoom; h.reach *= zoom;
  const past = [], notice = h.late + (0.03 + rng() * 0.25) * s ** 0.5, wander = (v, dt, over) => v.map(x => x * Math.exp(-dt / over) + gauss() * Math.sqrt(1 - Math.exp(-2 * dt / over)));
  let felt = [0, 0], speed = [0, 0], shake = [gauss(), gauss()], blur = [gauss(), gauss()], put = 0, lifted = 0, guess = null, since = null, gain = 1;
  const at = t => { let i = past.length - 1; while (i > 0 && past[i].t > t) i--; return past[i]; };
  return {
    height: rng() < 0.3 ? HEAD : CHEST,
    // off: how far the enemy is from the crosshair on the screen, [yaw, pitch]. Answers how far the hand turns the view (without help).
    turn(t, off) {
      past.push({ t, off, felt }); if (past.length > 40) past.shift();
      shake = wander(shake, FRAME, 0.12); blur = wander(blur, FRAME, 0.3); guess = null;
      if (t < notice) return [0, 0];
      // What they see is old. They know how far their own hand has come since, and guess that the enemy has kept going.
      const a = at(t - h.late), b = at(t - h.late - GLANCE), over = Math.max(a.t - b.t, 1e-3);
      const drift = [0, 1].map(i => (a.t > b.t ? (a.off[i] - b.off[i] + a.felt[i] - b.felt[i]) / over : 0));
      guess = [0, 1].map(i => a.off[i] + drift[i] * h.late - (felt[i] - a.felt[i]) + blur[i] * h.blur);
      if (t < lifted) { speed = [0, 0]; return [0, 0]; }
      const want = guess.map((v, i) => (drift[i] + h.quick * v) / Math.sqrt(gain)), cap = Math.min(1, h.fastest / (Math.hypot(...want) || 1));
      speed = speed.map((v, i) => v + (want[i] * cap - v) * (1 - Math.exp(-FRAME / h.lag)));
      const fast = Math.hypot(...speed), [x, y] = speed.map(v => v / (fast || 1)), [along, aside] = [shake[0] * h.shake * fast, shake[1] * h.shake * fast / 2];
      const step = [(speed[0] + x * along - y * aside) * FRAME, (speed[1] + y * along + x * aside) * FRAME];
      put += step[0]; if (Math.abs(put) > h.reach) { put = 0; lifted = t + h.lift; }
      return step;
    },
    // What the view did for it. Somebody whose view turns slower next to an enemy notices, and makes up for part of it with a bigger swipe.
    felt(swiped, slow) { felt = felt.map((v, i) => v + swiped[i]); gain += (slow - gain) * (1 - Math.exp(-FRAME / 0.2)); },
    // Their own finger on the trigger: from when they think that they are on the enemy until they are far off.
    pulls(t, far) {
      const on = guess && [0.3, 0.5].every((size, i) => Math.abs(guess[i]) < Math.atan(size / far) * (since === null ? 1.2 : h.keeps));
      since = on ? since ?? t : null; return on && t - since >= h.click;
    },
  };
}
// Left and right, now and then a stop: the same habit for everybody.
function createFeet(rng) {
  let until = 0, keys = {};
  return t => {
    if (t >= until) { until = t + 0.35 + rng() * 1.1; const way = rng() < 0.5 ? 'l' : 'r', v = rng(); keys = v < 0.3 ? {} : v < 0.45 ? { [way]: true, walk: true } : { [way]: true }; }
    return { ...keys };
  };
}

// The help a phone gives. night: as it was on the first game night, slower next to an enemy whichever way the thumb goes, and no gun that fires by itself.
const nightSlow = ({ eye, yaw, pitch, targets: [foe] }) => {
  const to = [foe.x - eye[0], foe.y + 1.2 - eye[1], foe.z - eye[2]], far = Math.hypot(...to), look = viewDir(yaw, pitch);
  return Math.acos(Math.min(1, (to[0] * look[0] + to[1] * look[1] + to[2] * look[2]) / far)) <= Math.atan(0.7 / far) ? 0.45 : 1;
};
const help = level => () => { const assist = createAimAssist(); return { slow: () => 1, more: scene => assist(FRAME, { ...scene, level }), fires: createAutoFire() }; };
export const HELPS = { none: () => ({ slow: () => 1, more: () => [0, 0], fires: null }), night: () => ({ slow: nightSlow, more: () => [0, 0], fires: null }), off: help('off'), mid: help('mid'), high: help('high') };

function reset(p, gun, z) {
  Object.assign(p, { x: 0, y: 0, z, vx: 0, vy: 0, vz: 0, onGround: true, hp: 100, alive: true, current: gun, weapons: { [gun]: { mag: WEAPONS[gun].mag, reserve: 999 } }, nextFireAt: 0, reloadUntil: 0, aimedSince: null, history: [], inputQueue: [], inputCredit: 0, safeUntil: 0 });
}
const drawn = (game, p, now) => ({ ...rewound(game, now - LATE).find(q => q.id === p.id) });      // where somebody else sees this player

// One duel. sides: two of { hand, skill, help, only }; only: 'rests' never touches the glass, 'shakes' aims for a second and then just shakes the thumb.
// Answers the index of whoever lived, or null when time ran out.
export function duel({ game, rng }, sides, { gun, distance }) {
  const w = WEAPONS[gun], sights = distance >= SIGHTS, zoom = !sights ? 1 : w.scope ? w.zoom / 80 : 0.7, bodies = [...game.players.values()], order = rng() < 0.5 ? [0, 1] : [1, 0];
  const fighters = sides.map((side, i) => {
    const p = bodies[order[i]], up = order[i] ? 1 : -1; reset(p, gun, -up * distance / 2);
    const yaw = (up > 0 ? Math.PI : 0) + (rng() < 0.5 ? -1 : 1) * (5 + rng() * 40) * Math.PI / 180;       // they come upon each other: 5 to 45 degrees beside the crosshair
    return { ...side, p, yaw, pitch: 0, person: createPerson({ ...side, rng, zoom }), feet: createFeet(rng), aid: (side.aid ?? HELPS[side.help ?? 'none'])(), recoil: createRecoil(), mag: w.mag, fire: false };
  });
  const start = game.time; let seq = 0;
  while (game.time - start < LIMIT) {
    const at = game.time - LATE, before = fighters.map(f => [f.p.x, f.p.y, f.p.z]);
    for (const f of fighters) game.queueInput(f.p.id, { seq: ++seq, keys: f.feet(game.time - start), yaw: f.yaw, pitch: f.pitch, fire: f.fire, aim: sights, at });
    game.tick(TICK_DT); game.events.length = 0;
    const dead = fighters.findIndex(f => !f.p.alive); if (dead >= 0) return 1 - dead;
    for (const f of fighters) { const { mag } = f.p.weapons[gun]; if (mag < f.mag) f.recoil.shot(gun, { aim: sights }); f.mag = mag; }
    for (const part of [0.5, 1]) {                                   // two pictures for every step, as on a screen with 60 a second
      const now = game.time - (1 - part) * TICK_DT, t = now - start;
      fighters.forEach((f, i) => {
        const foe = drawn(game, fighters[1 - i].p, now), eye = [f.p.x, f.p.y, f.p.z].map((v, k) => before[i][k] * (1 - part) + v * part + (k === 1 ? EYE_HEIGHT : 0));
        const to = [foe.x - eye[0], foe.y + f.person.height - eye[1], foe.z - eye[2]], far = Math.hypot(...to), off = [wrap(Math.atan2(-to[0], -to[2]) - f.yaw), Math.atan2(to[1], Math.hypot(to[0], to[2])) - f.pitch];
        const scene = { eye, targets: [foe], boxes: [], clouds: [], sight: 60 }, aimed = f.person.turn(t, off);
        const hand = f.only === 'rests' ? [0, 0] : f.only === 'shakes' && t > 1.2 ? [Math.sign(Math.sin(2 * Math.PI * 4 * t)) * 0.26 / distance * 8 * FRAME, 0] : aimed;
        const slow = f.aid.slow({ ...scene, yaw: f.yaw, pitch: f.pitch }), swiped = hand.map(v => v * slow); f.person.felt(swiped, slow);
        f.yaw += swiped[0]; f.pitch += swiped[1] + f.recoil.update(FRAME, swiped[1]);
        const more = f.aid.more({ ...scene, yaw: f.yaw, pitch: f.pitch, swiped }); f.yaw += more[0]; f.pitch += more[1];
        if (part < 1) return;
        const reach = reachOf(w, { aiming: sights, loose: moveSpread(Math.hypot(f.p.vx, f.p.vz), f.p.onGround) });
        f.fire = f.aid.fires ? f.aid.fires(onTarget({ ...scene, yaw: f.yaw, pitch: f.pitch, reach }), now * 1000) : f.person.pulls(t, far);
      });
    }
  }
  return null;
}
export function createWorld(seed = 11) { const rng = random(seed), game = new Game({ map: RANGE, rng }); game.addPlayer('A'); game.addPlayer('B'); game.time = 1; return { game, rng }; }
// How often the first one lives, by distance; a duel without an end counts half.
export const winRates = (world, first, second, trials) => DISTANCES.map(distance => {
  let won = 0; for (let i = 0; i < trials; i++) { const alive = duel(world, [first, second], { gun: GUNS[distance][i % GUNS[distance].length], distance }); won += alive === 0 ? 1 : alive === null ? 0.5 : 0; }
  return won / trials;
});
export const overall = rates => rates.reduce((sum, v, i) => sum + v * WEIGHTS[i], 0);

// Somebody runs across a crosshair that is held still beside a corner. How often are they hit? A mouse waits for the moment, a phone's gun fires by itself.
export function corner({ game, rng }, { fires = createAutoFire, mouse = false, gun = 'revolver', distance = 10, trials }) {
  const [a, b] = game.players.values(), pitch = Math.atan2(CHEST - EYE_HEIGHT, distance), reach = reachOf(WEAPONS[gun], { aiming: false, loose: 0 }); let hits = 0;
  for (let i = 0; i < trials; i++) {
    reset(a, gun, 0); reset(b, gun, -distance); b.x = -2 - rng() * 0.2; let seq = 0, shot = false;
    const start = game.time, pulled = start - b.x / WALK_SPEED + LATE + bell(rng) * TIMING, auto = fires();
    while (game.time - start < 1) {
      const now = game.time, on = onTarget({ eye: [0, EYE_HEIGHT, 0], yaw: 0, pitch, targets: [drawn(game, b, now)], boxes: [], clouds: [], reach }), fire = mouse ? !shot && now >= pulled : auto(on, now * 1000);
      shot ||= fire; seq++;
      game.queueInput(a.id, { seq, keys: {}, yaw: 0, pitch, fire, at: now - LATE }); game.queueInput(b.id, { seq, keys: { r: true }, yaw: 0, pitch: 0, fire: false, at: now - LATE });
      game.tick(TICK_DT); game.events.length = 0;
    }
    if (b.hp < 100) hits++;
  }
  return hits / trials;
}

const LEVELS = ['mid', 'high'], KINDS = ['thumb', 'clumsy'], byKey = (keys, of) => Object.fromEntries(keys.map(k => [k, of(k)]));
// off: the gun fires by itself, but the view does not go along, so that one sees what following brings.
export function measure({ trials = 300, seed = 11, kinds = KINDS } = {}) {
  const world = createWorld(seed), mouse = skill => ({ hand: 'mouse', skill }), rates = (first, second) => winRates(world, first, second, trials);
  return {
    trials, night: byKey(kinds, hand => rates({ hand, help: 'night' }, mouse('average'))),
    phone: byKey(kinds, hand => byKey(['off', ...LEVELS], level => byKey(Object.keys(SKILLS), skill => rates({ hand, skill, help: level }, mouse(skill))))),
    lazy: byKey(LEVELS, level => byKey(['rests', 'shakes'], only => rates({ hand: 'thumb', help: level, only }, mouse('average')))),
    skill: byKey(LEVELS, level => rates({ hand: 'thumb', skill: 'strong', help: level }, { hand: 'thumb', help: level })),
    corner: { phone: corner(world, { trials: trials * 2 }), mouse: corner(world, { mouse: true, trials: trials * 2 }) },
  };
}
// The rules, written down before anything was measured; only F8 came later, when shaking the thumb turned out to be a way around aiming.
// Few duels leave room for chance: the limits give way by two and a half times its spread.
export function complaints({ trials, phone, lazy, skill, corner: held }) {
  const out = [], pct = v => `${Math.round(v * 100)} %`, once = Math.sqrt(0.25 / trials), all = once * Math.hypot(...WEIGHTS), over = (value, limit, spread, text) => { if (value > limit + 2.5 * spread) out.push(`${text}: ${pct(value)}, at most ${pct(limit)}`); };
  for (const [hand, levels] of Object.entries(phone)) for (const [level, skills] of Object.entries(levels)) for (const [who, rates] of Object.entries(skills)) {
    over(overall(rates), 0.5, all, `F1 a ${who} ${hand} at ${level} beats a mouse`); rates.forEach((v, i) => over(v, 0.55, once, `F1 a ${who} ${hand} at ${level} beats a mouse at ${DISTANCES[i]} m`));
  }
  if (phone.thumb) over(1 - overall(phone.thumb.mid.average), 0.65, all, 'F2 an average thumb at mid loses to a mouse');
  for (const [level, { rests, shakes }] of Object.entries(lazy)) { over(overall(rests), 0.1, all, `F3 a thumb that rests wins at ${level}`); over(overall(shakes), 0.15, all, `F8 a thumb that only shakes wins at ${level}`); }
  for (const [level, rates] of Object.entries(skill)) over(1 - overall(rates), 0.4, all, `F4 a strong thumb loses to an average one at ${level}`);
  over(held.phone, held.mouse, once, 'F5 a phone with a still crosshair hits a runner at a corner');
  return out;
}

function report(m) {
  const pct = v => String(Math.round(v * 100)).padStart(4), row = (name, rates) => console.log(`${name.padEnd(46)}${rates.map(pct).join('')}  ${pct(overall(rates))}`);
  console.log(`\nDuels a phone wins against a mouse, %${' '.repeat(9)}${DISTANCES.map(d => `${d}m`.padStart(4)).join('')}   all`);
  for (const [hand, rates] of Object.entries(m.night)) row(`${hand}, average, as on the first game night`, rates);
  for (const [hand, levels] of Object.entries(m.phone)) for (const [level, skills] of Object.entries(levels)) for (const [skill, rates] of Object.entries(skills)) row(`${hand}, ${skill}, ${level}`, rates);
  for (const [level, ways] of Object.entries(m.lazy)) for (const [only, rates] of Object.entries(ways)) row(`thumb that ${only}, ${level}`, rates);
  console.log('\nA strong thumb against an average one'); for (const [level, rates] of Object.entries(m.skill)) row(level, rates);
  console.log(`\nHits on somebody who runs across a still crosshair: phone ${pct(m.corner.phone)} %, mouse ${pct(m.corner.mouse)} %`);
  const list = complaints(m); console.log(list.length ? `\n${list.length} complaint(s):\n- ${list.join('\n- ')}` : '\nFair: no complaints.');
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const at = process.argv.indexOf('--trials'); report(measure({ trials: at > 0 ? Number(process.argv[at + 1]) : 400 }));
}
