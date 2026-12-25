// Who is in the game: joining, bots, leaving, kicking, and putting somebody on their spawn point. Game keeps a thin method
// of each name, which calls these with itself.
import { AWAY_GRACE, CARRIER_IDLE, HATS, MAX_HP, SCARF_COLORS, TEAMS } from '../shared/constants.js';
import { overlapsAny, playerAabb, yawToward } from '../shared/physics.js';
import { floorUnder } from '../shared/throwing.js';
import { resetRound } from './combos.js';
import { cork, resetCigarette } from './cigarette.js';
import { QUIT_EVERY } from './habit.js';
import { BOT_NAMES, newBrain } from './bots.js';
import { choosePersona } from './persona.js';
import { resetDrink } from './whiskey.js';
import { assignBomb, dropIfCarrier } from './bomb.js';
import { canEven, canSwitch, isFull, pickTeam, sanitizeName, uniqueName } from './lobby.js';
import { endDuelFor } from './duel.js';
import { createPlayer, resetLoadout } from './player.js';
import { stopMatch as roundsStop } from './rounds.js';

export function teamCounts(game, only = _p => true) {
    const c = { outlaws: 0, lawmen: 0 };
    for (const p of game.players.values()) if (only(p)) c[p.team]++;
    return c;
}

// The host sent somebody away: unlike a dropped connection, nothing is kept for them, and their browser may not come back until the match is over.
export function kickPlayer(game, id) {
    const p = game.players.get(id);
    if (!p) return false;
    game.removePlayer(id);
    if (p.token) { game.kicked.add(p.token); game.departed.delete(p.token); }
    return true;
}

export function addPlayer(game, name, token, look, { touch = false } = {}) {
    if (token && game.kicked.has(token)) return { ok: false, reason: 'kicked' };
    const waiting = token && [...game.players.values()].find(p => p.token === token && p.away !== null);
    if (waiting) {                          // back within the grace: the same cowboy, where he stood
      Object.assign(waiting, { away: null, idle: 0, lastSeq: 0, touch }); waiting.inputQueue.length = 0;
      game.emptyFor = null; game.rosterDirty = true;
      return { ok: true, player: waiting, back: true };
    }
    if (isFull(game.players.size) && !game.removeBot()) return { ok: false, reason: 'server-full' };   // people before bots
    const taken = [...game.players.values()].map(p => p.name);
    const before = game.phase === 'lobby' ? null : game.departed.get(token);
    const p = createPlayer(game.nextPlayerId++, uniqueName(before?.name ?? sanitizeName(name), taken), before?.team ?? pickTeam(game.teamCounts(), game.teamCounts(p => p.touch), touch, game.teamCounts(p => !p.bot)));
    resetLoadout(p);
    p.token = token;
    p.hat = look?.hat ?? p.id % HATS; p.scarf = look?.scarf ?? p.id % SCARF_COLORS.length;
    if (before) {                           // back after a dropped connection: same money, score and, for survivors, guns
      game.departed.delete(token);
      const { name: _, team: __, weapons, current, ...kept } = before;
      Object.assign(p, kept);
      if (p.habitN > 0 && !Number.isFinite(p.quitAt)) p.quitAt = game.time + QUIT_EVERY;      // the cigarette he left with is long out
      if (weapons) Object.assign(p, { weapons, current, keepLoadout: game.phase !== 'freeze' });
    }
    p.touch = touch;                        // as it joined game time, not as before
    game.players.set(p.id, p);
    game.emptyFor = null;                   // somebody is here: play on
    // Joining in the lobby or during freeze time means you can play (and buy) right away; later joiners wait for the next freeze.
    if (game.phase === 'lobby' || game.phase === 'freeze') game.spawn(p);
    game.rosterDirty = true;
    return { ok: true, player: p, ...(before && { back: true }) };
}

export function addBot(game, team) {
    if (isFull(game.players.size)) return { ok: false, reason: 'server-full' };
    const taken = [...game.players.values()].map(p => p.name);
    const name = BOT_NAMES.map(n => `${n} (bot)`).find(n => !taken.includes(n)) ?? uniqueName('Bot', taken);
    const waiting = game.emptyFor;
    const r = game.addPlayer(name, undefined, { hat: game.nextPlayerId % HATS, scarf: game.nextPlayerId % SCARF_COLORS.length });
    if (!r.ok) return r;
    game.emptyFor = waiting;                // a bot does not count as somebody coming back
    r.player.name = name; r.player.bot = true; r.player.brain = newBrain();
    r.player.placed = TEAMS.includes(team);                  // the host wants it on this side
    if (TEAMS.includes(team) && team !== r.player.team) { r.player.team = team; if (r.player.alive) game.spawn(r.player); }
    r.player.persona = choosePersona(game, r.player.team);
    return r;
}

// Without an id: the newest bot of the larger team. Returns false if there is none.
export function removeBot(game, id) {
    const counts = game.teamCounts();
    const bot = id !== undefined ? game.players.get(id) : [...game.players.values()].filter(p => p.bot).sort((a, b) => counts[b.team] - counts[a.team] || b.id - a.id)[0];
    if (!bot?.bot) return false;
    game.removePlayer(bot.id);
    return true;
}

// The connection is gone, which on a phone is mostly a matter of seconds. In a round the cowboy stays where he stands, for
// anybody to shoot, until his player comes back or AWAY_GRACE is over (tickAway). The dynamite does not wait for him.
export function dropPlayer(game, id) {
    const p = game.players.get(id);
    if (!p) return;
    if (game.phase === 'lobby' || !p.alive || !p.token) return game.removePlayer(id);
    dropIfCarrier(game, p);
    Object.assign(p, { away: 0, using: false, fanning: false, fireHeld: false, idle: CARRIER_IDLE }); p.inputQueue.length = 0;
    game.rosterDirty = true;
    if (nobodyHere(game)) game.emptyFor = 0;
}
export function tickAway(game, dt) {
    for (const p of [...game.players.values()]) if (p.away !== null && (p.away += dt) >= AWAY_GRACE) game.removePlayer(p.id);
}
// The page is still connected but says nothing (server/net.js keeps the time): its cowboy leaves the round, though nobody gets a
// kill for it, and stays on the scoreboard with his score and guns. Nothing puts him on his feet again until the page speaks.
export function fallAsleep(game, id) {
    const p = game.players.get(id);
    if (!p || p.asleep || p.away !== null) return false;
    if (p.alive) { dropIfCarrier(game, p); endDuelFor(game, p); p.keepLoadout = true; }
    Object.assign(p, { asleep: true, alive: false, roped: null, using: false, fanning: false, fireHeld: false, idle: CARRIER_IDLE }); p.inputQueue.length = 0;
    game.rosterDirty = true;
    if (game.phase !== 'lobby' && nobodyHere(game)) game.emptyFor ??= 0;
    return true;
}
export function wakeUp(game, id) {
    const p = game.players.get(id);
    if (!p?.asleep) return false;
    Object.assign(p, { asleep: false, idle: 0 }); game.emptyFor = null; game.rosterDirty = true;
    if (game.phase === 'lobby' || game.phase === 'freeze') { p.keepLoadout = false; game.spawn(p); }
    game.events.push({ type: 'awake', onlyId: p.id, playing: p.alive });
    return true;
}
// Bots do not play on alone, and nobody is playing who is away or asleep.
export const nobodyHere = game => [...game.players.values()].every(p => p.bot || p.away !== null || p.asleep);

export function removePlayer(game, id) {
    const leaving = game.players.get(id);
    if (!leaving) return;
    dropIfCarrier(game, leaving);
    if (leaving.token && game.phase !== 'lobby') {
      const { name, team, money, kills, deaths, plants, defuses, headshots, kegKills, pinatas, shots, shotsHit, rounds, whiskey, lasso, used, weapons, current, alive, habitN, quitAt, wanted, streak, bountyBonus, step, bestStreak, longest, longestGun } = leaving;
      game.departed.set(leaving.token, { name, team, money, kills, deaths, plants, defuses, headshots, kegKills, pinatas, shots, shotsHit, rounds, used, habitN, quitAt, wanted, streak, bountyBonus, step, bestStreak, longest, longestGun, ...((alive || (leaving.asleep && leaving.keepLoadout)) && { weapons, current, whiskey, lasso }) });
    }
    game.players.delete(id);
    game.rosterDirty = true;
    const nobody = game.players.size === 0 || (!leaving.bot && nobodyHere(game));
    if (nobody && game.phase !== 'lobby') {
      if (game.departed.size || [...game.players.values()].some(p => p.away !== null || p.asleep)) game.emptyFor ??= 0;      // a Wi-Fi hiccup: keep the score and money for a while
      else game.applyRoundEvents(roundsStop(game.rounds));
    }
}

// A side has eight points. Everybody has the one of his number in the side; if somebody stands there, the next that is free, and
// when all are taken a clear spot beside one of them.
const APART = 0.8, BESIDE = [[1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1], [1.1, 1.1], [-1.1, 1.1], [1.1, -1.1], [-1.1, -1.1]];
function spawnPoint(game, p) {
    const list = game.map.spawns[p.team], side = [...game.players.values()].filter(q => q.team === p.team), first = side.indexOf(p);
    const free = ([x, , z]) => side.every(q => q === p || !q.alive || Math.hypot(q.x - x, q.z - z) >= APART);
    const inOrder = list.map((_, i) => list[(first + i) % list.length]);
    const clear = ([x, y, z]) => { const a = playerAabb(x, y + 0.01, z); return !overlapsAny(a.min, a.max, game.boxes) && Math.abs(floorUnder(x, y + 0.3, z, game.boxes) - y) < 0.05; };
    return inOrder.find(free) ?? BESIDE.flatMap(([dx, dz]) => inOrder.map(([x, y, z]) => [x + dx, y, z + dz])).find(s => free(s) && clear(s)) ?? inOrder[0];
}
// Everybody at once: where they stood before is in nobody's way.
export function spawnAll(game) {
    for (const p of game.players.values()) p.alive = false;
    for (const p of game.players.values()) game.spawn(p);
}

export function spawn(game, p, spot) {
    if (p.asleep) return;
    const s = spot ?? spawnPoint(game, p);
    Object.assign(p, { calmUntil: 0, trampledUntil: 0, trappedUntil: 0, aimedSince: null, blocked: 0, riding: false, low: false, x: s[0], y: s[1], z: s[2], vx: 0, vy: 0, vz: 0, onGround: true, alive: true, hp: MAX_HP, armor: 0, floaty: false, pitch: 0, nextFireAt: 0, reloadUntil: 0, using: false, sneaking: false, fanning: false, roped: null, history: [] });
    cork(p); resetDrink(p); resetRound(p); resetCigarette(p);           // (the habit stays: server/habit.js)
    p.yaw = yawToward(s[0], s[2], 0, 0);
    p.inputQueue.length = 0;
}

export function moveToTeam(game, id, team) {
    const p = game.players.get(id);
    if (!p) return { ok: false, reason: 'unknown-player' };
    if (!TEAMS.includes(team)) return { ok: false, reason: 'invalid' };
    if (game.phase !== 'lobby') return { ok: false, reason: 'not-in-lobby' };
    endDuelFor(game, p); p.team = team; p.chose = true; p.placed = true; game.spawn(p); game.rosterDirty = true;
    return { ok: true };
}

export function shuffleTeams(game) {
    if (game.phase !== 'lobby') return { ok: false, reason: 'not-in-lobby' };
    const mix = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(game.rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
    const all = [...game.players.values()];
    // Dealt one by one: first the phones, then the other people, then the bots, so that each kind ends up split.
    const list = [...mix(all.filter(p => p.touch)), ...mix(all.filter(p => !p.touch && !p.bot)), ...mix(all.filter(p => p.bot))];
    list.forEach((p, i) => { endDuelFor(game, p); p.team = TEAMS[i % 2]; p.chose = false; p.placed = false; });
    spawnAll(game);
    game.rosterDirty = true;
    return { ok: true };
}

// By what the hall of fame knows of everybody: the best first, each to the side that has fewer of their kind (phones, other
// people, bots), else to the one that is weaker so far.
export function balanceTeams(game) {
    if (game.phase !== 'lobby') return { ok: false, reason: 'not-in-lobby' };
    const strength = { outlaws: 0, lawmen: 0 }, count = { outlaws: 0, lawmen: 0 };
    for (const kind of [p => p.touch && !p.bot, p => !p.touch && !p.bot, p => p.bot]) {
      const own = { outlaws: 0, lawmen: 0 };
      for (const p of [...game.players.values()].filter(kind).sort((a, b) => game.skillOf(b) - game.skillOf(a))) {
        const [team] = [...TEAMS].sort((a, b) => own[a] - own[b] || count[a] - count[b] || strength[a] - strength[b]);
        endDuelFor(game, p); p.team = team; p.chose = !p.bot; p.placed = false; own[team]++; count[team]++; strength[team] += game.skillOf(p);
      }
    }
    evenOut(game, strength);
    spawnAll(game); game.rosterDirty = true;
    return { ok: true };
}
// One at a time was only a good start: swap two of a kind as long as that brings the sides closer.
function evenOut(game, strength) {
    const kind = p => (p.bot ? 'bot' : p.touch ? 'phone' : 'desk');
    for (let i = 0; i < 20; i++) {
      const gap = strength.outlaws - strength.lawmen, side = team => [...game.players.values()].filter(p => p.team === team); let best = null, left = Math.abs(gap) - 0.05;
      for (const a of side('outlaws')) for (const b of side('lawmen')) {
        const after = Math.abs(gap - 2 * (game.skillOf(a) - game.skillOf(b)));
        if (kind(a) === kind(b) && after < left) { left = after; best = [a, b]; }
      }
      if (!best) return;
      const [a, b] = best, moved = game.skillOf(a) - game.skillOf(b); a.team = 'lawmen'; b.team = 'outlaws'; strength.outlaws -= moved; strength.lawmen += moved;
    }
}

// In the warm-up, and in buy time to the smaller side (nobody should have to play out a match of two against four).
export function switchTeam(game, id, team) {
    const p = game.players.get(id), between = game.phase === 'freeze';
    if (!p) return { ok: false, reason: 'unknown-player' };
    if (game.phase !== 'lobby' && !between) return { ok: false, reason: 'not-now' };
    let swap = null;                        // a bot makes room by changing sides the other way
    if (!(between ? canEven : canSwitch)(game.teamCounts(), p.team, team)) {
      swap = p.team !== team && [...game.players.values()].find(q => q.bot && q.team === team);
      if (!swap) return { ok: false, reason: 'unbalanced' };
      swap.team = p.team;
    }
    endDuelFor(game, p); if (swap) endDuelFor(game, swap);
    p.chose = true;                         // the start of the match leaves them where they are
    p.team = team; game.spawn(p); if (swap) game.spawn(swap); game.rosterDirty = true;
    if (between && game.players.get(game.bomb.carrier)?.team !== 'outlaws') assignBomb(game);      // the dynamite does not change sides
    return { ok: true };
}

// Before a round: as long as one side has two more, one of its bots goes over. People stay where they are, and so do bots the host has put on a side.
export function evenOutBots(game) {
    for (;;) {
      const c = game.teamCounts(p => !p.asleep), from = c.outlaws > c.lawmen ? 'outlaws' : 'lawmen', to = from === 'outlaws' ? 'lawmen' : 'outlaws';
      const bot = canEven(c, from, to) && [...game.players.values()].findLast(p => p.bot && !p.placed && p.team === from);
      if (!bot) return;
      bot.team = to; game.rosterDirty = true;
    }
}
