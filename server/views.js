// What the players and the big screen are told: the roster, and the snapshot of the world that goes out every tick.
// (Game keeps thin methods of the same names, which call these.)
import { bombView } from './bomb.js';
import { duelView } from './duel.js';
import { dropsView } from './drops.js';
import { gatlingOf, gatlingView } from './gatling.js';
import { cloudsView, trapsView } from './hazards.js';
import { horsesView } from './horses.js';
import { showdownView } from './showdown.js';
import { trainSignal, trainView } from './train.js';
import { windOf } from './blaze.js';
import { calmReady } from './habit.js';
import { voteView } from './vote.js';
import { isMega, pinataView } from './pinata.js';
import { isDark } from '../shared/hours.js';
import { arena, gunGame, mayShop, safe, targetOf, waitToStand } from './modes.js';

export const rosterOf = game => [...game.players.values()].map(p => ({
  id: p.id, name: p.name, team: p.team, kills: p.kills, deaths: p.deaths, alive: p.alive, money: p.money, plants: p.plants, defuses: p.defuses,
  ...(gunGame(game) && { step: p.step ?? 0 }), ...(p.bot && { bot: true }), ...(p.touch && { touch: true }), ...(p.away !== null && { away: true }), ...(p.asleep && { asleep: true }),
}));

// The part that is the same for everybody.
export function worldSnapshot(game) {
  const r = game.rounds;
  return {
    t: 'snap', map: game.map.id, tick: game.tickCount, time: game.time, paused: game.paused, deadCam: game.cfg.deadCam,
    dark: isDark({ ...game.cfg, round: r.round, phase: r.phase }),
    phase: r.phase, timeLeft: Math.max(0, r.timeLeft), round: r.round, score: r.score, roundsToWin: game.cfg.roundsToWin, mode: game.cfg.mode, target: targetOf(game.cfg),
    players: [...game.players.values()].map(p => ({
      id: p.id, team: p.team, alive: p.alive, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, weapon: gatlingOf(game, p) ? 'gatling' : p.current,
      wanted: p.wanted, hat: p.hat, scarf: p.scarf, riding: !!p.riding,
      ...(p.alive && p.burnUntil > game.time && { burning: true }), ...(p.alive && p.smokeUntil > game.time && { smoking: true }),      // (Burning Habit)
      ...(p.alive && p.low && { low: true }), ...(safe(game, p) && { safe: true }), ...(p.alive && isMega(game, p) && { mega: true }),
      moving: p.alive && !p.sneaking && p.onGround && (p.vx !== 0 || p.vz !== 0),
    })),
    dyn: [...game.dynamites.values()].map(d => ({ id: d.id, x: d.x, y: d.y, z: d.z, ...(d.kind !== 'dynamite' && { kind: d.kind }) })),
    clouds: cloudsView(game),
    drops: dropsView(game), duel: duelView(game), train: trainView(game), signal: trainSignal(game), gatlings: gatlingView(game), horses: horsesView(game),
    showdown: showdownView(game), vote: voteView(game), pinata: pinataView(game), kegs: [...game.blownKegs], wind: Math.round(windOf(game) * 100) / 100,
  };
}

// What everyone may see; `viewer` decides what is known about the dynamite and the bear traps.
export const publicSnapshot = (game, viewer) => ({ ...(game.sharedSnapshot ?? worldSnapshot(game)), traps: trapsView(game, viewer), bomb: bombView(game, viewer) });

// The big screen sees what the defenders see: never the carrier, never where the bundle was dropped.
export const spectatorSnapshot = game => publicSnapshot(game, { id: null, team: 'lawmen' });

export function snapshotFor(game, id) {
  const me = game.players.get(id);
  if (!me) return null;
  const gun = gatlingOf(game, me);
  return {
    ...publicSnapshot(game, me), ack: me.lastSeq,
    me: {
      id: me.id, team: me.team, alive: me.alive, hp: me.hp, armor: me.armor, floaty: me.floaty, money: me.money, current: me.current,
      weapons: game.sharedSnapshot ? me.weapons : structuredClone(me.weapons),          // (on the way out it is only read)
      reloading: me.reloadUntil > 0,
      whiskey: me.whiskey, lasso: me.lasso, roped: !!me.roped, trapped: game.time < me.trappedUntil, riding: !!me.riding, gallop: !!me.gallop, calm: Math.max(0, (me.calmUntil ?? 0) - game.time), gatling: gun && { rounds: gun.rounds, cooling: gun.rounds <= 0 }, drinking: me.drinkUntil > 0, tipsy: Math.max(0, me.tipsyUntil - game.time),
      habit: me.habitN, lighting: me.lightUntil > 0, smoke: Math.max(0, me.smokeUntil - game.time), deadCalm: calmReady(game, me), bottle: Math.max(0, me.molotovUntil - game.time), burning: me.burnUntil > game.time,      // Burning Habit
      shop: mayShop(game, me), ...(arena(game) && { step: me.step ?? 0, standIn: waitToStand(game, me) }),
      bought: game.phase === 'freeze' || (arena(game) && mayShop(game, me)) ? me.bought.map(b => b.id) : [],
      x: me.x, y: me.y, z: me.z, vx: me.vx, vy: me.vy, vz: me.vz, onGround: me.onGround,
    },
  };
}
