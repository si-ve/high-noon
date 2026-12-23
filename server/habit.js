// Burning Habit, part 2: the cigarette is habit-forming. Every cigarette lit adds one to p.habitN; the habit sets the price of
// the next one, how steady it makes the hand, and how badly the hand shakes without one.
//
//   in the habit  level         price  steady hand  Dead Calm        without one
//   0-2           Casual        0      x0.7         after 3 s        nothing
//   3-4           Smoker        5      x0.6         +10 %            the hand shakes x1.2
//   5-6           Hooked        10     x0.5         +20 %            x1.4, and a loud cough every 8-15 s
//   7+            Chain smoker  15     x0.4         +30 %, 1.5 s     x1.7, coughs, and careless ash may start a fire
//
// 20 s without one: one less. A new round: two less (a new match: none). The price is paid in full and can kill; an enemy
// who hurt the smoker in the last 5 s gets that kill.
import { CALM_AFTER, CALM_BONUS, HABIT_PRICE, HABIT_SHAKE, HABIT_STEADY, habitLevel } from '../shared/constants.js';

export const QUIT_EVERY = 20, ROUND_REST = 2, CREDIT_WINDOW = 5;
const COUGH_MIN = 8, COUGH_MAX = 15, ASH_ODDS = 0.25;

const level = p => habitLevel(p.habitN ?? 0);
export const price = p => HABIT_PRICE[level(p)];
export const steady = p => HABIT_STEADY[level(p)];
export const smoking = (game, p) => p.smokeUntil > game.time;
// The hand without a cigarette: 1 while smoking, otherwise the withdrawal.
export const shake = (game, p) => (smoking(game, p) ? 1 : HABIT_SHAKE[level(p)]);

export function resetHabit(p) { Object.assign(p, { habitN: 0, quitAt: Infinity, nextCoughAt: 0 }); }

// The price of the next cigarette. Returns whether the smoker still lives.
export function pay(game, p) {
  const cost = price(p);
  if (cost <= 0) return p.alive;
  const foe = game.players.get(p.lastHitBy);
  const by = foe && foe !== p && foe.team !== p.team && game.time - (p.lastHitAt ?? -Infinity) <= CREDIT_WINDOW ? foe : null;
  game.applyDamage(by, p, cost, false, 'cigarette', [p.x, p.y, p.z]);
  return p.alive;
}
// One more in the habit (a cigarette was lit). A Chain smoker may drop hot ash at their feet.
export function lit(game, p, ember) {
  if (level(p) >= 3 && game.rng() < (game.ashOdds ?? ASH_ODDS)) ember(game, [p.x, p.y, p.z], p);
  p.habitN = (p.habitN ?? 0) + 1;
  p.quitAt = Infinity; p.calmShotUsed = false;
}
// The cigarette is out: quitting starts.
export function out(game, p) { p.quitAt = game.time + QUIT_EVERY; }

export const calmReady = (game, p) => smoking(game, p) && !p.calmShotUsed && game.time - p.litAt >= CALM_AFTER[level(p)] - 1e-9;
// Takes the Dead Calm shot: its damage factor (1 to 1.3), or 0 when there is none.
export function takeCalmShot(game, p) {
  if (!calmReady(game, p)) return 0;
  p.calmShotUsed = true; return 1 + CALM_BONUS[level(p)];
}

export function tickHabit(game) {
  for (const p of game.players.values()) {
    if (!(p.habitN > 0)) continue;
    if (!smoking(game, p) && game.time >= p.quitAt) { p.habitN--; p.quitAt = p.habitN > 0 ? game.time + QUIT_EVERY : Infinity; }
    if (!p.alive || level(p) < 2 || smoking(game, p)) continue;
    if (game.time >= p.nextCoughAt) {                       // a coughing fit everybody near hears, even while sneaking
      if (p.nextCoughAt > 0) game.events.push({ type: 'cough', id: p.id });
      p.nextCoughAt = game.time + COUGH_MIN + game.rng() * (COUGH_MAX - COUGH_MIN);
    }
  }
}
// Buy time counts as a rest, and quitting goes on from there (everybody's cigarette is out by then).
export function restHabit(game) {
  for (const p of [...game.players.values(), ...game.departed.values()]) { p.habitN = Math.max(0, (p.habitN ?? 0) - ROUND_REST); p.quitAt = p.habitN > 0 ? game.time + QUIT_EVERY : Infinity; }
}
