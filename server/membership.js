// Who is in the game: joining, bots, leaving, kicking, and putting somebody on their spawn point. Game keeps a thin method
// of each name, which calls these with itself.
import { MAX_HP, TEAMS } from '../shared/constants.js';
import { yawToward } from '../shared/physics.js';
import { resetRound } from './combos.js';
import { resetCigarette } from './cigarette.js';
import { BOT_NAMES, newBrain } from './bots.js';
import { resetDrink } from './whiskey.js';
import { dropIfCarrier } from './bomb.js';
import { canSwitch, isFull, pickTeam, sanitizeName, uniqueName } from './lobby.js';
import { endDuelFor } from './duel.js';
import { createPlayer, resetLoadout } from './player.js';
import { stopMatch as roundsStop } from './rounds.js';

export function teamCounts(game, only = () => true) {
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
    if (isFull(game.players.size) && !game.removeBot()) return { ok: false, reason: 'server-full' };   // people before bots
    const taken = [...game.players.values()].map(p => p.name);
    const before = game.phase === 'lobby' ? null : game.departed.get(token);
    const p = createPlayer(game.nextPlayerId++, uniqueName(before?.name ?? sanitizeName(name), taken), before?.team ?? pickTeam(game.teamCounts(), game.teamCounts(p => p.touch), touch));
    resetLoadout(p);
    p.token = token;
    p.hat = look?.hat ?? p.id % 3; p.scarf = look?.scarf ?? p.id % 5;
    if (before) {                           // back after a dropped connection: same money, score and, for survivors, guns
      game.departed.delete(token);
      const { name: _, team: __, weapons, current, ...kept } = before;
      Object.assign(p, kept);
      if (weapons) Object.assign(p, { weapons, current, keepLoadout: game.phase !== 'freeze' });
    }
    p.touch = touch;                        // as it joined game time, not as before
    game.players.set(p.id, p);
    game.emptyFor = null;                   // somebody is here: play on
    // Joining in the lobby or during freeze time means you can play (and buy) right away; later joiners wait for the next freeze.
    if (game.phase === 'lobby' || game.phase === 'freeze') game.spawn(p);
    game.rosterDirty = true;
    return { ok: true, player: p };
}

export function addBot(game, team) {
    if (isFull(game.players.size)) return { ok: false, reason: 'server-full' };
    const taken = [...game.players.values()].map(p => p.name);
    const name = BOT_NAMES.map(n => `${n} (bot)`).find(n => !taken.includes(n)) ?? uniqueName('Bot', taken);
    const waiting = game.emptyFor;
    const r = game.addPlayer(name, undefined, { hat: game.nextPlayerId % 3, scarf: game.nextPlayerId % 5 });
    if (!r.ok) return r;
    game.emptyFor = waiting;                // a bot does not count as somebody coming back
    r.player.name = name; r.player.bot = true; r.player.brain = newBrain();
    if (TEAMS.includes(team) && team !== r.player.team) { r.player.team = team; if (r.player.alive) game.spawn(r.player); }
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

export function removePlayer(game, id) {
    const leaving = game.players.get(id);
    if (!leaving) return;
    dropIfCarrier(game, leaving);
    if (leaving.token && game.phase !== 'lobby') {
      const { name, team, money, kills, deaths, plants, defuses, headshots, kegKills, whiskey, lasso, used, weapons, current, alive } = leaving;
      game.departed.set(leaving.token, { name, team, money, kills, deaths, plants, defuses, headshots, kegKills, used, ...(alive && { weapons, current, whiskey, lasso }) });
    }
    game.players.delete(id);
    game.rosterDirty = true;
    const nobody = game.players.size === 0 || (!leaving.bot && [...game.players.values()].every(p => p.bot));     // bots do not play on alone
    if (nobody && game.phase !== 'lobby') {
      if (game.departed.size) game.emptyFor = 0;      // a Wi-Fi hiccup: keep the score and money for a while
      else game.applyRoundEvents(roundsStop(game.rounds));
    }
}

export function spawn(game, p, spot) {
    const list = game.map.spawns[p.team];
    const mates = [...game.players.values()].filter(q => q.team === p.team);
    const s = spot ?? list[mates.indexOf(p) % list.length];
    Object.assign(p, { nextPingAt: 0, nextShoutAt: 0, calmUntil: 0, trampledUntil: 0, trappedUntil: 0, aimedSince: null, blocked: 0, riding: false, x: s[0], y: s[1], z: s[2], vx: 0, vy: 0, vz: 0, onGround: true, alive: true, hp: MAX_HP, pitch: 0, nextFireAt: 0, reloadUntil: 0, using: false, sneaking: false, fanning: false, roped: null, history: [] });
    resetDrink(p); resetRound(p); resetCigarette(p);           // (the habit stays: server/habit.js)
    p.yaw = yawToward(s[0], s[2], 0, 0);
    p.inputQueue.length = 0;
}

export function moveToTeam(game, id, team) {
    const p = game.players.get(id);
    if (!p) return { ok: false, reason: 'unknown-player' };
    if (!TEAMS.includes(team)) return { ok: false, reason: 'invalid' };
    if (game.phase !== 'lobby') return { ok: false, reason: 'not-in-lobby' };
    endDuelFor(game, p); p.team = team; p.chose = true; game.spawn(p); game.rosterDirty = true;
    return { ok: true };
}

export function shuffleTeams(game) {
    if (game.phase !== 'lobby') return { ok: false, reason: 'not-in-lobby' };
    const mix = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(game.rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
    const all = [...game.players.values()];
    // Dealt one by one: first the phones, then the other people, then the bots, so that each kind ends up split.
    const list = [...mix(all.filter(p => p.touch)), ...mix(all.filter(p => !p.touch && !p.bot)), ...mix(all.filter(p => p.bot))];
    list.forEach((p, i) => { endDuelFor(game, p); p.team = TEAMS[i % 2]; p.chose = false; });
    for (const p of list) game.spawn(p);
    game.rosterDirty = true;
    return { ok: true };
}

export function switchTeam(game, id, team) {
    const p = game.players.get(id);
    if (!p) return { ok: false, reason: 'unknown-player' };
    if (game.phase !== 'lobby') return { ok: false, reason: 'not-in-lobby' };
    let swap = null;                        // a bot makes room by changing sides the other way
    if (!canSwitch(game.teamCounts(), p.team, team)) {
      swap = p.team !== team && [...game.players.values()].find(q => q.bot && q.team === team);
      if (!swap) return { ok: false, reason: 'unbalanced' };
      swap.team = p.team;
    }
    endDuelFor(game, p); if (swap) endDuelFor(game, swap);
    p.chose = true;                         // the start of the match leaves them where they are
    p.team = team; game.spawn(p); if (swap) game.spawn(swap); game.rosterDirty = true;
    return { ok: true };
}
