import { START_MONEY } from '../shared/constants.js';
import { WEAPONS } from '../shared/weapons.js';

export function createPlayer(id, name, team) {
  return {
    id, name, team, alive: false, hp: 0,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true, yaw: 0, pitch: 0,
    money: START_MONEY, bought: [], roundKills: 0, roundDamage: 0, roundJob: null, weapons: {}, current: 'revolver', reloadUntil: 0, nextFireAt: 0,
    kills: 0, deaths: 0, plants: 0, headshots: 0, kegKills: 0, pinatas: 0, armor: 0, floaty: false, shots: 0, shotsHit: 0, rounds: 0, whiskey: 0, drinkUntil: 0, tipsyUntil: 0, lasso: 0, roped: null, fireHeld: false, streak: 0, bestStreak: 0, longest: 0, longestGun: null, wanted: false, used: new Set(), defuses: 0, away: null, asleep: false, inputQueue: [], lastSeq: 0,
    habitN: 0, quitAt: Infinity, nextCoughAt: 0, lightUntil: 0, smokeUntil: 0, litAt: 0, molotovUntil: 0, calmShotUsed: false, burnUntil: 0, burnBy: null,
    keys: { f: false, b: false, l: false, r: false, j: false }, using: false, sneaking: false, low: false, silentTicks: 0, idle: 0, lastYaw: 0, lastPitch: 0,
  };
}
export const fresh = id => {
  const w = WEAPONS[id];
  if (w.kind === 'hitscan') return { mag: w.mag, reserve: w.reserve };
  if (w.kind === 'throw' || w.kind === 'trap') return { count: 1 };
  return {};
};
export function resetLoadout(p) {
  p.weapons = { knife: fresh('knife'), revolver: fresh('revolver') };
  p.current = 'revolver'; p.reloadUntil = 0; p.whiskey = 0; p.lasso = 0; p.molotovUntil = 0; p.bought = [];
}
export function refillAmmo(p) {
  for (const id of Object.keys(p.weapons)) if (WEAPONS[id].kind === 'hitscan') p.weapons[id] = fresh(id);
  p.reloadUntil = 0;
}
export function giveWeapon(p, id) {
  const slot = WEAPONS[id].slot;
  for (const o of Object.keys(p.weapons)) if (WEAPONS[o].slot === slot) delete p.weapons[o];
  p.weapons[id] = fresh(id); p.current = id; p.reloadUntil = 0;
}
export function switchToSlot(p, slot) {
  const id = Object.keys(p.weapons).find(o => WEAPONS[o].slot === slot);
  if (!id) return false;
  p.current = id; p.reloadUntil = 0; return true;
}
export function startReload(p, now) {
  const w = WEAPONS[p.current], st = p.weapons[p.current];
  if (!w || w.kind !== 'hitscan' || !st || st.mag >= w.mag || st.reserve <= 0 || p.reloadUntil > 0) return false;
  p.reloadUntil = now + w.reloadTime; return true;
}
export function finishReload(p, now) {
  if (p.reloadUntil <= 0 || now < p.reloadUntil) return;
  const w = WEAPONS[p.current], st = p.weapons[p.current]; p.reloadUntil = 0;
  if (!w || !st || w.kind !== 'hitscan') return;
  const n = Math.min(w.mag - st.mag, st.reserve); st.mag += n; st.reserve -= n;
}
export function consumeAmmo(p) {
  const st = p.weapons[p.current];
  if (!st || st.mag === undefined || st.mag <= 0) return false;
  st.mag--; return true;
}
