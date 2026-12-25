// How strong is each gun? A shooting range inside the real game, so spread, headshots, reloads and the tick rate are
// the game's own. Only the shooter is made up: how well they aim, how much of the kick they pull down and how long
// they need for the first shot. Run with `npm run balance`.
//   npm run balance -- --trials 1000     more shots, steadier numbers
import { pathToFileURL } from 'node:url';
import { Game } from '../server/game.js';
import { finishReload } from '../server/player.js';
import { createRecoil } from '../public/js/recoil.js';
import { EYE_HEIGHT, TICK_DT } from '../shared/constants.js';
import { WEAPONS } from '../shared/weapons.js';

export const GUNS = Object.keys(WEAPONS).filter(id => WEAPONS[id].kind === 'hitscan');
export const DISTANCES = [3, 8, 15, 30, 50];
export const WEIGHTS = [0.15, 0.25, 0.3, 0.2, 0.1];                  // how often a fight happens at each distance
const SKILLS = [['beginner', 0.045], ['average', 0.028], ['good', 0.016]];    // aim error per axis, radians
const GIVE_UP = 12, PULL_DOWN = 0.65;                          // seconds; share of the kick a player takes back
const CHEST = 1.15, HEAD = 1.6;

export const RANGE = {
  size: { minX: -200, maxX: 200, minZ: -200, maxZ: 200 }, boxes: [],
  spawns: { outlaws: [[0, 0, 0]], lawmen: [[0, 0, -10]] }, overview: { pos: [0, 40, 30], yaw: 0, pitch: -1 },
};
export function random(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Seconds until the target is dead, or Infinity.
function trial({ game, a, b, rng }, id, distance, sigma, height, sights) {
  const w = WEAPONS[id], gauss = () => Math.sqrt(-2 * Math.log(rng() || 1e-9)) * Math.cos(2 * Math.PI * rng());
  // A scope is slow to bring up and hard to keep on a man at arm's length.
  const zoomed = !!w.scope && sights, error = sigma * (zoomed && distance < 10 ? 2.5 : zoomed ? w.zoom / 45 : sights ? 0.85 : 1);      // more glass, finer aim
  Object.assign(a, { x: 0, y: 0, z: 0, nextFireAt: 0, reloadUntil: 0, aiming: sights, aimedSince: sights ? game.time + 0.2 : null, current: id, weapons: { [id]: { mag: w.mag, reserve: 999 } }, vx: 0, vz: 0, onGround: true, fanning: false });
  Object.assign(b, { x: 0, y: 0, z: -distance, hp: 100, alive: true });
  // First shot: react, then for a scope find the man in it and let it settle.
  const start = game.time, ready = start + 0.2 + rng() * 0.2 + (zoomed ? 0.25 + (w.settle ?? 0) : sights ? 0.1 : 0), recoil = createRecoil();
  let climb = 0;
  while (b.alive && game.time - start < GIVE_UP) {
    game.time += TICK_DT;
    finishReload(a, game.time);
    climb = Math.max(0, climb + recoil.update(TICK_DT, 0) * (1 - PULL_DOWN));
    if (a.reloadUntil > 0 && sights) a.aimedSince = a.reloadUntil;          // the sights drop while reloading
    if (game.time < ready || game.time < a.nextFireAt || a.reloadUntil > 0 || (sights && w.settle && game.time - a.aimedSince < w.settle)) continue;
    a.yaw = gauss() * error;
    a.pitch = Math.atan2(height - EYE_HEIGHT, distance) + gauss() * error + climb;
    const loaded = a.weapons[id].mag;
    game.tryFire(a);
    if (a.weapons[id].mag !== loaded || a.reloadUntil > 0) recoil.shot(id, { aim: sights });
  }
  game.events.length = 0;
  return b.alive ? Infinity : game.time - start;
}

const median = list => [...list].sort((x, y) => x - y)[list.length >> 1];
// times[gun][distance][skill]: sorted kill times. Head or chest, sights or hip: whatever serves that gun best there.
export function measure({ trials = 300, seed = 7, guns = GUNS } = {}) {
  const rng = random(seed), game = new Game({ map: RANGE, rng });
  const a = game.addPlayer('A').player, b = game.addPlayer('B').player;
  game.time = 1;
  const times = {};
  for (const id of guns) {
    times[id] = DISTANCES.map(d => SKILLS.map(([, sigma]) => {
      const runs = [CHEST, HEAD].flatMap(height => [false, true].map(sights => Array.from({ length: trials }, () => trial({ game, a, b, rng }, id, d, sigma, height, sights)).sort((x, y) => x - y)));
      return runs.reduce((best, run) => (median(run) < median(best) || (median(run) === median(best) && average(run.map(t => Math.min(t, GIVE_UP))) < average(best.map(t => Math.min(t, GIVE_UP)))) ? run : best));
    }));
  }
  return times;
}
// Chance that the first one dies later: two shooters who start together.
function beats(mine, theirs) {
  let score = 0;
  for (let i = 0, lo = 0, hi = 0; i < mine.length; i++) {
    const t = mine[i];
    while (lo < theirs.length && theirs[lo] < t) lo++;
    while (hi < theirs.length && theirs[hi] <= t) hi++;
    score += (theirs.length - hi) + (hi - lo) / 2;
  }
  return score / (mine.length * theirs.length);
}
const average = list => list.reduce((s, v) => s + v, 0) / list.length;
export function judge(times) {
  const guns = Object.keys(times);
  const win = (x, y, d) => average(SKILLS.map((_, s) => beats(times[x][d][s], times[y][d][s])));
  const byDistance = Object.fromEntries(guns.map(id => [id, DISTANCES.map((_, d) => average(guns.filter(o => o !== id).map(o => win(id, o, d))))]));
  const overall = Object.fromEntries(guns.map(id => [id, byDistance[id].reduce((s, v, d) => s + v * WEIGHTS[d], 0)]));
  const overRevolver = Object.fromEntries(guns.map(id => [id, DISTANCES.map((_, d) => (times.revolver ? win(id, 'revolver', d) : 0.5))]));
  return { byDistance, overall, overRevolver };
}
// What the numbers must look like. Returns the complaints.
export function complaints({ byDistance, overall, overRevolver }) {
  const out = [], guns = Object.keys(overall), pct = v => `${Math.round(v * 100)} %`;
  const slotGuns = slot => guns.filter(id => WEAPONS[id].slot === slot);
  const best = DISTANCES.map((_, d) => guns.reduce((x, y) => (byDistance[y][d] > byDistance[x][d] ? y : x)));
  for (const id of guns) {
    const w = WEAPONS[id], crowns = best.filter(x => x === id).length;
    if (crowns > 3) out.push(`${id} is the best gun at ${crowns} of ${DISTANCES.length} distances`);
    if (w.price > 0 && Math.max(...overRevolver[id]) < 0.6) out.push(`${id} ($${w.price}) never clearly beats the free revolver (best ${pct(Math.max(...overRevolver[id]))})`);
    // Its own place: somewhere it is among the two best of its slot. The cheapest of a slot need not be (it only has to
    // beat the revolver), and the bow has silence instead.
    const cheapest = !slotGuns(w.slot).some(o => WEAPONS[o].price > 0 && WEAPONS[o].price < w.price);
    if (w.price > 0 && !cheapest && !w.silent && !DISTANCES.some((_, d) => slotGuns(w.slot).filter(o => byDistance[o][d] > byDistance[id][d]).length < 2)) out.push(`${id} has no distance where it is among the two best of its slot`);
    for (const o of slotGuns(w.slot)) if (WEAPONS[o].price >= w.price * 1.5 && w.price > 0 && overall[o] < overall[id] - 0.05) out.push(`${o} ($${WEAPONS[o].price}) is weaker overall than ${id} ($${w.price}): ${pct(overall[o])} < ${pct(overall[id])}`);
  }
  const strongestSide = Math.max(...slotGuns(2).map(id => overall[id])), longs = slotGuns(1);
  if (longs.length && average(longs.map(id => overall[id])) < strongestSide - 0.05) out.push('the long guns are on average weaker than the best sidearm');
  return out;
}

function report(times) {
  const { byDistance, overall, overRevolver } = judge(times);
  const guns = Object.keys(times).sort((x, y) => WEAPONS[x].slot - WEAPONS[y].slot || WEAPONS[x].price - WEAPONS[y].price);
  const head = ['gun'.padEnd(10), 'price', ...DISTANCES.map(d => `${d} m`.padStart(6))];
  const row = (id, cells) => [id.padEnd(10), String(WEAPONS[id].price).padStart(5), ...cells.map(c => c.padStart(6))].join(' ');
  console.log('\nSeconds to kill (average player, median)\n' + head.join(' '));
  for (const id of guns) console.log(row(id, times[id].map(t => (Number.isFinite(median(t[1])) ? median(t[1]).toFixed(2) : '–'))));
  console.log('\nDuels won against all other guns, %\n' + [...head, 'overall'].join(' '));
  for (const id of guns) console.log(row(id, [...byDistance[id], overall[id]].map(v => String(Math.round(v * 100)))));
  console.log('\nDuels won against the free revolver, %\n' + head.join(' '));
  for (const id of guns.filter(g => g !== 'revolver')) console.log(row(id, overRevolver[id].map(v => String(Math.round(v * 100)))));
  const list = complaints({ byDistance, overall, overRevolver });
  console.log(list.length ? `\n${list.length} complaint(s):\n- ${list.join('\n- ')}` : '\nBalanced: no complaints.');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const at = process.argv.indexOf('--trials');
  report(measure({ trials: at > 0 ? Number(process.argv[at + 1]) : 400 }));
}
