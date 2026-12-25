import { ABANDON_GRACE, BOMB_TIME, DEFUSE_TIME, FREEZE_TIME, INPUT_QUEUE_MAX, KILLS_TO_WIN, MATCH_END_TIME, MATCH_TIME, MAX_INPUTS_PER_TICK, STARVED_TICKS, BOT_SKILLS, CALM_SPREAD, FAN_INTERVAL, FAN_SPREAD, PHASE_RULES, RIDE_SPREAD, PLANT_TIME, ROUND_END_TIME, ROUND_TIME, ROUNDS_TO_WIN, SILENT_USE_TICKS, START_MONEY, TICK_DT } from '../shared/constants.js';
import { MAP } from '../shared/map.js';
import { MAPS } from '../shared/maps.js';
import { eyeHeight, movePlayer, quiet } from '../shared/physics.js';
import { moveSpread, WEAPONS, GATLING } from '../shared/weapons.js';
import { recordPositions, rewound } from './lagcomp.js';
import { blastKegs, shootKegs } from './kegs.js';
import { armShowdown, createShowdown, holdFire, resetShowdown, rewardShowdown, tickShowdown } from './showdown.js';
import { noteKill, resetWanted } from './wanted.js';
import { armCombos, atPeace, payBounties, resetCombos, tickCombos } from './combos.js';
import { BUTT, died, drinkPressed, hit as cigaretteHit, press as smoke, takeShortFuse, throwPressed, tickCigarettes } from './cigarette.js';
import { calmReady, resetHabit, restHabit, shake, smoking, steady, takeCalmShot, tickHabit } from './habit.js';
import { ember, resetBlaze, tickBlaze } from './blaze.js';
import { computeAwards, noteFeat, roundMvp, taleOf } from './awards.js';
import { BLAST, GUNSHOT, noise } from './hearing.js';
import { castVote } from './vote.js';
import { newBrain, thinkBot } from './bots.js';
import { finishDrink, startDrink } from './whiskey.js';
import { randomSpot } from './warmup.js';
import { dropGun, giveGun, tickDrops } from './drops.js';
import { createGatlings, gatlingOf, tickGatlings, toggleGatling } from './gatling.js';
import { createHorses, ducksOff, horseBoxes, horseOf, tickHorses, toggleHorse } from './horses.js';
import { createTrain, solidBoxes, tickTrain } from './train.js';
import { throwLasso, tickRopes } from './lasso.js';
import { challenge, duelDeath, duelTargets, falseStart, inDuel, resetDuel, tickDuel } from './duel.js';
import { assignBomb, createBomb, dropIfCarrier, resetBomb, tickBomb } from './bomb.js';
import { addMoney, roundPayout, tryBuy, tryUndo } from './economy.js';
import { explosionDamage, fireHitscan, fireMelee, stepDynamite } from './combat.js';
import { launch } from '../shared/throwing.js';
import { burst as burstMega, clearPinata, createPinata, megaDamage, soak, strikePinata, tickPinata } from './pinata.js';
import { clearHazards, openCloud, placeTrap, tickHazards } from './hazards.js';
import { splitPhones } from './lobby.js';
import { MODES } from '../shared/modes.js';
import { arena, armArena, giveUpSafety, gunGame, mayShop, safe, scoreKill, tickArena } from './modes.js';
import { consumeAmmo, finishReload, refillAmmo, resetLoadout, startReload, switchToSlot } from './player.js';
import { standingBoxes } from '../shared/standing.js';
import { addBot, addPlayer, dropPlayer, balanceTeams, evenOutBots, fallAsleep, kickPlayer, moveToTeam, nobodyHere, removeBot, removePlayer, shuffleTeams, spawn, spawnAll, switchTeam, teamCounts, tickAway, wakeUp } from './membership.js';

import { publicSnapshot, rosterOf, snapshotFor, spectatorSnapshot, worldSnapshot } from './views.js';

import { createRoundState, startMatch as roundsStart, stopMatch as roundsStop, tickRound } from './rounds.js';

const SWITCHES = ['deadCam', 'nightRounds', 'pinata'];      // settings that are on or off
const ZERO_KEYS = Object.freeze({ f: false, b: false, l: false, r: false, j: false });

export class Game {
  constructor({ config = {}, map = MAP, rng = Math.random } = {}) {
    this.cfg = { roundsToWin: ROUNDS_TO_WIN, freezeTime: FREEZE_TIME, roundTime: ROUND_TIME, roundEndTime: ROUND_END_TIME, matchEndTime: MATCH_END_TIME, plantTime: PLANT_TIME, defuseTime: DEFUSE_TIME, bombTime: BOMB_TIME, deadCam: true, nightRounds: true, pinata: true, botSkill: 'normal', mode: 'dynamite', killsToWin: KILLS_TO_WIN, matchTime: MATCH_TIME, ...config };
    this.map = map; this.rng = rng;
    this.vote = null;                                     // the ballot on what comes next (server/vote.js)
    this.brainRandom = rng === Math.random ? Math.random : () => rng();
    this.time = 0; this.tickCount = 0;
    this.rounds = createRoundState(this.cfg);
    this.players = new Map(); this.dynamites = new Map(); this.bomb = createBomb();
    this.showdown = createShowdown(); this.clouds = []; this.traps = []; this.blownKegs = new Set(); this.drops = new Map(); this.nextDropId = 1; this.duel = null; this.challenges = new Map();
    this.train = createTrain(); this.gatlings = createGatlings(map); this.horses = createHorses(map);
    resetCombos(this); resetBlaze(this); this.pinata = createPinata();
    this.departed = new Map(); this.kicked = new Set(); this.paused = false;
    this.events = []; this.rosterDirty = false; this.sharedSnapshot = null;
    this.skillByToken = null; this.kegsBackAt = 0;   // (token) => how good somebody was in earlier matches (server/index.js); when blown kegs are back in the warm-up
    this.onDeath = null;                          // (map id, victim, killer or null, weapon) in a match
    this.onMatchEnd = null;                       // (everyone who played, winning team)
    this.emptyFor = null;                         // seconds the match has been waiting for people to come back
    this.nextPlayerId = 1; this.nextDynId = 1;
  }
  // What can be bumped into right now: the map's boxes without the kegs that have blown (kept until that changes).
  get boxes() {
    const key = [...this.blownKegs].join();
    if (this.standingFor !== this.map || this.standingKey !== key) { this.standingFor = this.map; this.standingKey = key; this.standing = standingBoxes(this.map.boxes, [...this.blownKegs]); }
    return this.standing;
  }
  get phase() { return this.rounds.phase; }

  // ---- players ----
  teamCounts(only) { return teamCounts(this, only); }
  // The host sent somebody away: unlike a dropped connection, nothing is kept for them, and their browser may not come back until the match is over.
  kickPlayer(id) { return kickPlayer(this, id); }
  addPlayer(name, token, look, options) { return addPlayer(this, name, token, look, options); }
  addBot(team) { return addBot(this, team); }
  // Without an id: the newest bot of the larger team. Returns false if there is none.
  removeBot(id) { return removeBot(this, id); }
  removePlayer(id) { return removePlayer(this, id); }
  // The connection is gone, but the player may be back in a moment.
  dropPlayer(id) { return dropPlayer(this, id); }
  // The page is connected but has gone quiet, or speaks again (server/net.js).
  fallAsleep(id) { return fallAsleep(this, id); }
  wakeUp(id) { return wakeUp(this, id); }
  spawn(p, spot) { return spawn(this, p, spot); }
  queueInput(id, cmd) {
    const p = this.players.get(id);
    if (!p) return;
    p.inputQueue.push(cmd);
    while (p.inputQueue.length > INPUT_QUEUE_MAX) p.inputQueue.shift();
  }

  // ---- match ----
  startMatch() {
    if (this.phase !== 'lobby') return { ok: false, reason: 'not-in-lobby' };
    if (this.players.size === 0) return { ok: false, reason: 'no-players' };
    for (const p of splitPhones([...this.players.values()])) { this.events.push({ type: 'moved', id: p.id }); this.rosterDirty = true; }
    this.applyRoundEvents(roundsStart(this.rounds));
    if (nobodyHere(this) && [...this.players.values()].some(p => p.asleep)) this.emptyFor = 0;      // the host started it from another tab: it waits for him to look
    return { ok: true };
  }
  stopMatch() {
    if (this.phase !== 'lobby') this.applyRoundEvents(roundsStop(this.rounds));
  }
  setRoundsToWin(n) {
    if (!Number.isInteger(n) || n < 1 || n > 30) return { ok: false, reason: 'invalid' };
    this.cfg.roundsToWin = n; return { ok: true };
  }
  // Host-only settings from the admin page. All values are checked before any is applied.
  useMap(map) {
    if (map === this.map) return;
    this.map = map; clearPinata(this);
    this.dynamites.clear(); this.drops.clear(); clearHazards(this); this.blownKegs.clear(); resetDuel(this); resetBomb(this); resetCombos(this); resetBlaze(this);
    this.train = createTrain(); this.train.next += this.time; this.gatlings = createGatlings(map); this.horses = createHorses(map);
    for (const p of this.players.values()) { if (p.brain) p.brain = newBrain(); p.roped = null; resetLoadout(p); }
    spawnAll(this);
    this.rosterDirty = true;
  }
  setPaused(on) {
    this.paused = on === true && this.phase !== 'lobby';
    return { ok: true, paused: this.paused };
  }
  setConfig(changes) {
    for (const k of SWITCHES) if (changes?.[k] !== undefined && typeof changes[k] !== 'boolean') return { ok: false, reason: 'invalid' };
    if (changes?.botSkill !== undefined && !Object.hasOwn(BOT_SKILLS, changes.botSkill)) return { ok: false, reason: 'invalid' };
    const RANGES = { roundsToWin: [1, 30], roundTime: [30, 600], freezeTime: [3, 60], bombTime: [15, 120], killsToWin: [1, 200], matchTime: [60, 3600] };
    const wanted = Object.entries(RANGES).filter(([k]) => changes?.[k] !== undefined);
    if (wanted.some(([k, [lo, hi]]) => !Number.isInteger(changes[k]) || changes[k] < lo || changes[k] > hi)) return { ok: false, reason: 'invalid' };
    if (changes?.map !== undefined) {
      if (!Object.hasOwn(MAPS, changes.map)) return { ok: false, reason: 'invalid' };
      if (this.phase !== 'lobby') return { ok: false, reason: 'not-in-lobby' };
    }
    if (changes?.mode !== undefined) {
      if (!Object.hasOwn(MODES, changes.mode)) return { ok: false, reason: 'invalid' };
      if (this.phase !== 'lobby' && changes.mode !== this.cfg.mode) return { ok: false, reason: 'not-in-lobby' };
    }
    for (const [k] of wanted) this.cfg[k] = changes[k];
    if (changes?.mode !== undefined) this.cfg.mode = changes.mode;
    if (changes?.map !== undefined) this.useMap(MAPS[changes.map]);
    for (const k of SWITCHES) if (changes?.[k] !== undefined) this.cfg[k] = changes[k];
    if (changes?.botSkill !== undefined) this.cfg.botSkill = changes.botSkill;
    return { ok: true };
  }
  moveToTeam(id, team) { return moveToTeam(this, id, team); }
  shuffleTeams() { return shuffleTeams(this); }
  balanceTeams() { return balanceTeams(this); }
  skillOf(p) { return p.bot ? { easy: 0.6, normal: 1, hard: 1.5 }[this.cfg.botSkill] : this.skillByToken?.(p.token) ?? 1; }        // 1: somebody nobody knows
  buy(id, item) {
    const p = this.players.get(id);
    if (!p) return { ok: false, reason: 'unknown-player' };
    p.idle = 0;
    if (inDuel(this, p)) return { ok: false, reason: 'in-duel' };        // revolver and knife, nothing else
    return tryBuy(p, item, this.shopPhase(p));
  }
  undoBuy(id, item) {
    const p = this.players.get(id);
    if (!p) return { ok: false, reason: 'unknown-player' };
    p.idle = 0; return tryUndo(p, item, this.shopPhase(p));
  }
  // The shop keeps the hours of buy time also in the middle of a Team Deathmatch, and stays shut in a Gun Game.
  shopPhase(p) { return this.phase === 'lobby' ? 'lobby' : mayShop(this, p) ? 'freeze' : arena(this) ? 'live' : this.phase; }
  castVote(id, question, n) { castVote(this, id, question, n); }
  giveGun(id) { const p = this.players.get(id); if (p) giveGun(this, p); }
  switchTeam(id, team) { return switchTeam(this, id, team); }
  lasso(id) { const p = this.players.get(id); if (p) throwLasso(this, p); }
  challenge(id) { const p = this.players.get(id); if (p) challenge(this, p); }
  smoke(id) { const p = this.players.get(id); if (p) smoke(this, p); }
  drainEvents() { const e = this.events; this.events = []; return e; }
  roster() { this.rosterDirty = false; return rosterOf(this); }
  rosterList() { return rosterOf(this); }                // without marking the roster as sent
  publicSnapshot(viewer) { return publicSnapshot(this, viewer); }
  spectatorSnapshot() { return spectatorSnapshot(this); }
  snapshotFor(id) { return snapshotFor(this, id); }
  worldSnapshot() { return worldSnapshot(this); }
  // While one tick is sent to all, the part that is the same for everybody is built once. Nothing reads or changes the
  // game in between, so the copy cannot be stale; the encoder only reads from it. `send` gets a Map for what is already written.
  sendToAll(send) {
    this.sharedSnapshot = worldSnapshot(this);
    try { return send(new Map()); } finally { this.sharedSnapshot = null; }
  }
  applyRoundEvents(events) {
    for (const e of events) {
      if (e.type === 'matchStart' || (e.type === 'phase' && e.phase === 'lobby')) { this.departed.clear(); this.kicked.clear(); this.paused = false; this.emptyFor = null; }
      if (e.type === 'matchStart') {
        resetDuel(this);
        for (const p of this.players.values()) { if (p.brain) p.brain.boughtRound = null; p.money = START_MONEY; p.kills = 0; p.deaths = 0; p.plants = 0; p.defuses = 0; p.headshots = 0; p.kegKills = 0; p.pinatas = 0; p.shots = p.shotsHit = p.rounds = 0; p.step = 0; p.bestStreak = p.longest = 0; p.longestGun = null; p.safeUntil = p.shopUntil = 0; p.keepLoadout = false; p.used.clear(); resetLoadout(p); resetWanted(p); resetHabit(p); }
        this.rosterDirty = true;
      } else if (e.type === 'sidesSwapped') {
        resetDuel(this);
        const other = t => t === 'outlaws' ? 'lawmen' : 'outlaws';
        for (const p of this.players.values()) { p.team = other(p.team); p.money = START_MONEY; p.keepLoadout = false; p.used.clear(); resetLoadout(p); resetWanted(p); }
        for (const d of this.departed.values()) { d.team = other(d.team); d.money = START_MONEY; delete d.weapons; delete d.current; resetWanted(d); }
        this.rosterDirty = true;
      } else if (e.type === 'matchWon') {
        resetCombos(this);                                  // nothing hisses on into the end screen
        const gone = [...this.departed].map(([token, p]) => ({ headshots: 0, token, ...p }));
        e.awards = computeAwards([...this.players.values()]);
        e.tales = [...this.players.values()].filter(p => !p.bot).map(taleOf);
        if (this.rounds.hero) e.hero = this.rounds.hero;
        try { this.onMatchEnd?.([...this.players.values()].filter(p => !p.bot).concat(gone), e.team, arena(this) ? 0 : this.rounds.round); } catch (err) { console.error('match report failed', err); }
      } else if (e.type === 'roundWon') {
        for (const p of this.players.values()) if (p.away === null && !p.asleep) p.rounds++;       // the hall of fame counts a win by the rounds played
        e.mvp = roundMvp([...this.players.values()], e.team, e.reason);
        rewardShowdown(this, e.team);
        payBounties(this);
        for (const p of this.players.values()) addMoney(p, roundPayout(p.team === e.team, this.rounds.lossStreak[p.team]));
      } else if (e.type === 'phase' && e.phase === 'lobby') {
        this.dynamites.clear(); this.drops.clear(); clearHazards(this); this.gatlings = createGatlings(this.map); this.horses = createHorses(this.map);
        for (const p of [...this.players.values()]) if (p.away !== null) this.players.delete(p.id);       // the match he was held for is over
        for (const p of this.players.values()) { resetLoadout(p); resetWanted(p); }
        spawnAll(this);
        resetBomb(this); resetShowdown(this); this.blownKegs.clear(); resetCombos(this); resetBlaze(this);
        this.rosterDirty = true;
      } else if (e.type === 'phase' && e.phase === 'freeze') {
        this.dynamites.clear(); this.drops.clear(); clearHazards(this); this.gatlings = gunGame(this) ? [] : createGatlings(this.map); this.horses = createHorses(this.map);
        evenOutBots(this);
        for (const p of this.players.values()) {
          if (!p.alive && !p.keepLoadout) resetLoadout(p);
          p.keepLoadout = p.asleep && p.keepLoadout; p.bought = []; p.roundKills = 0; p.roundDamage = 0; p.roundJob = null;
          refillAmmo(p);
        }
        spawnAll(this);
        if (arena(this)) { resetBomb(this); armArena(this); } else assignBomb(this);
        resetShowdown(this); this.blownKegs.clear(); resetCombos(this); resetBlaze(this); restHabit(this);     // buy time counts as a rest
        this.rosterDirty = true;
      }
      this.events.push(e);
      if (e.type === 'phase' && e.phase === 'live') { if (!arena(this)) armShowdown(this); armCombos(this); }
    }
  }

  // ---- simulation ----
  tickWarmup() {
    for (const p of this.players.values()) if (!p.alive && !p.asleep) { resetLoadout(p); this.spawn(p, randomSpot(this, p)); this.rosterDirty = true; }
    if (this.blownKegs.size && this.time >= this.kegsBackAt) this.blownKegs.clear();
  }
  tick(dt = TICK_DT) {
    if (this.emptyFor !== null) {                       // nobody to play: wait, then give up (a pause stops that clock too)
      if (!this.paused && (this.emptyFor += dt) >= ABANDON_GRACE) this.stopMatch();
      return;
    }
    if (this.paused) {                                  // time stands still; inputs are acknowledged and dropped
      for (const p of this.players.values()) { if (p.inputQueue.length) p.lastSeq = p.inputQueue.at(-1).seq; p.inputQueue.length = 0; }
      return;
    }
    tickAway(this, dt);
    if (this.phase === 'lobby') this.tickWarmup(); else tickArena(this);
    for (const p of this.players.values()) if (p.bot) this.queueInput(p.id, thinkBot(this, p, dt));
    const rules = PHASE_RULES[this.phase];
    for (const p of this.players.values()) {
      if (p.alive) p.idle += dt;                        // the dead are only watching
      // One input is one tick of walking. A tick earns one input of credit (at most MAX_INPUTS_PER_TICK saved up), so a hiccup
      // is caught up with a short burst and a client that sends too much gains nothing. A silent tick is not simulated at all
      // (the client never predicted it) until the silence is long enough for the player to be left standing.
      p.inputCredit = Math.min((p.inputCredit ?? 0) + 1, MAX_INPUTS_PER_TICK);
      let n = 0;
      while (p.inputCredit >= 1 && p.inputQueue.length) { this.applyInput(p, p.inputQueue.shift(), rules); p.inputCredit--; n++; }
      if (n === 0) {
        p.silentTicks++;
        if (p.silentTicks > SILENT_USE_TICKS) p.using = false;
        if (p.alive && p.silentTicks > STARVED_TICKS) movePlayer(p, ZERO_KEYS, p.yaw, TICK_DT, this.boxes);
      } else p.silentTicks = 0;
      if (!p.inputQueue.length && n > 0) p.inputCredit = Math.min(p.inputCredit, 1);   // credit is for catching up, not for hoarding
    }
    for (const p of this.players.values()) if (p.fanning) this.fan(p, rules);
    for (const p of this.players.values()) { finishReload(p, this.time); finishDrink(this, p); }
    for (const [id, d] of this.dynamites) {
      stepDynamite(d, dt, this.boxes);
      const w = WEAPONS[d.kind] ?? BUTT;                   // (a flicked cigarette: server/cigarette.js)
      if (this.time >= d.explodeAt || (w.onImpact && d.stuck)) this.burst(id, d, w);
    }
    tickRopes(this);
    tickDuel(this);
    tickDrops(this);
    tickHazards(this);
    tickShowdown(this);                                  // before the bottles: one that is due now does not burst into a countdown
    tickCigarettes(this);
    tickHabit(this);
    tickBlaze(this);
    tickGatlings(this);
    tickHorses(this);
    tickTrain(this, dt);
    tickBomb(this, dt);
    tickShowdown(this);
    tickCombos(this);
    tickPinata(this);
    const alive = { outlaws: 0, lawmen: 0 };
    for (const p of this.players.values()) if (p.alive) alive[p.team]++;
    const objective = ['planted', 'exploded', 'defused'].includes(this.bomb.state) ? this.bomb.state : 'none';
    this.applyRoundEvents(tickRound(this.rounds, dt, alive, objective));
    this.time += dt; this.tickCount++;
    recordPositions(this);
  }
  applyInput(p, cmd, rules) {
    // Compared with the previous command, not with p.yaw: respawning turns the player without them doing anything.
    const touched = Object.values(cmd.keys).some(Boolean) || cmd.fire || cmd.reload || cmd.use || cmd.slot > 0 || cmd.yaw !== p.lastYaw || cmd.pitch !== p.lastPitch;
    if (touched) p.idle = 0;
    p.lastYaw = cmd.yaw; p.lastPitch = cmd.pitch;
    p.yaw = cmd.yaw; p.pitch = cmd.pitch; p.lastSeq = cmd.seq;
    p.fireHeld = cmd.fire === true; p.rightHeld = cmd.alt === true;
    const used = cmd.use === true && !p.useKey; p.useKey = cmd.use === true;
    if (!p.alive || p.roped) return;
    if (inDuel(this, p)) {                                              // either mouse button before DRAW is a false start
      if (!cmd.fire && !cmd.alt) p.holdover = false;
      else if (p.holdover) cmd = { ...cmd, fire: false, alt: false };
      else if (!this.duel.drawn) return falseStart(this, p);
    }
    if (used) {                                                           // E: off the horse, or onto the Gatling, or onto a horse
      if (horseOf(this, p)) toggleHorse(this, p);
      else { toggleGatling(this, p); if (!gatlingOf(this, p)) toggleHorse(this, p); }
    }
    const gatling = gatlingOf(this, p);
    if (gatling) {                                                        // behind the Gatling: look around and fire, nothing else
      p.using = p.aiming = p.sneaking = p.low = false; p.viewTime = cmd.at;
      movePlayer(p, ZERO_KEYS, p.yaw, TICK_DT, this.boxes);
      if (cmd.fire && rules.fire) this.fireGatling(p, gatling);
      return;
    }
    if (cmd.slot > 0 && switchToSlot(p, cmd.slot)) p.drinkUntil = 0;     // switching puts the bottle away
    if (cmd.drink && rules.move && !drinkPressed(this, p)) startDrink(this, p);     // while smoking: a burning bottle instead
    p.using = cmd.use === true && !p.riding; p.sneaking = quiet(cmd.keys) && !p.riding; p.low = cmd.keys.c === true && !p.riding && !inDuel(this, p); p.aiming = cmd.aim === true;
    p.aimedSince = p.aiming ? p.aimedSince ?? this.time : null;               // how long the sights have been up
    const before = p.riding ? { x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz, onGround: p.onGround } : null;
    const held = !rules.move || inDuel(this, p) || this.time < p.trappedUntil;        // duellists stand their ground, a bear trap holds fast
    movePlayer(p, held ? ZERO_KEYS : cmd.keys, p.yaw, TICK_DT, this.boxes);
    if (before && rules.move) ducksOff(this, p, before, cmd.keys, p.yaw, TICK_DT);
    if (cmd.reload && startReload(p, this.time)) this.events.push({ type: 'reload', id: p.id });
    p.viewTime = cmd.at;
    if (cmd.alt && !p.altHeld && rules.fire && WEAPONS[p.current]?.fan && p.reloadUntil === 0 && p.weapons[p.current]?.mag > 0) p.fanning = true;
    p.altHeld = cmd.alt === true;
    if (cmd.fire && !p.fanning && rules.fire && !(inDuel(this, p) && !this.duel.drawn)) this.tryFire(p);
  }
  // Fanning the hammer: the rest of the cylinder, fast and wild, until empty or interrupted.
  fan(p, rules) {
    const blocked = p.drinkUntil > 0 || holdFire(this);    // forget the click, do not fire by itself later
    if (!p.alive || !rules.fire || blocked || p.current !== 'revolver' || p.reloadUntil > 0 || !(p.weapons.revolver?.mag > 0)) { p.fanning = false; return; }
    this.tryFire(p, { extraSpread: FAN_SPREAD, interval: FAN_INTERVAL });
  }
  eye(p) { return [p.x, p.y + eyeHeight(p), p.z]; }
  fireGatling(p, gun) {
    if (this.time < p.nextFireAt || gun.rounds <= 0 || holdFire(this)) return;
    if (--gun.rounds <= 0) gun.coolUntil = this.time + GATLING.coolTime;
    p.nextFireAt = this.time + GATLING.interval; giveUpSafety(p);
    const origin = this.eye(p);
    const r = fireHitscan({ origin, yaw: p.yaw, pitch: p.pitch, weapon: GATLING, shooter: p, players: duelTargets(this, p, rewound(this, p.viewTime, p.rewindLimit)), boxes: [...solidBoxes(this), ...horseBoxes(this, p)], rng: this.rng });
    this.events.push({ type: 'shot', id: p.id, weapon: GATLING.id, from: origin, ends: r.ends }); noise(this, p, p, GUNSHOT); p.flashedAt = this.time;
    for (const h of r.hits) this.applyDamage(p, this.players.get(h.targetId), h.damage, h.headshot, GATLING.id);
    shootKegs(this, p, r.ends);
  }
  tryFire(p, { extraSpread = 0, interval = undefined } = {}) {
    let w = WEAPONS[p.current];
    if (p.lightUntil > 0 || holdFire(this)) return;                                       // lighting up: the gun is lowered
    if (this.time >= p.nextFireAt && throwPressed(this, p)) return;                      // a burning bottle in hand: away with it
    if (!w || this.time < p.nextFireAt || p.reloadUntil > 0 || p.drinkUntil > 0) return;
    const settled = !w.settle || this.time - (p.aimedSince ?? this.time) >= w.settle - 1e-9;
    if (p.aiming && settled && w.spread) w = { ...w, spread: w.spread * (w.aimSpread ?? 0.5) };                     // down the sights
    // Burning Habit (server/habit.js): the Dead Calm shot goes exactly where you aim (shotguns: half the spread); a lit
    // cigarette steadies the hand by the habit, a Last Smoke by its own; without one a habit shakes it.
    const deadCalm = w.kind === 'hitscan' && !extraSpread && calmReady(this, p);
    const calm = deadCalm ? (w.pellets > 1 ? 0.5 : 0) : smoking(this, p) ? steady(p) : this.time < (p.calmUntil ?? 0) ? CALM_SPREAD : shake(this, p), speed = Math.hypot(p.vx, p.vz);
    if (calm !== 1 && w.spread) w = { ...w, spread: w.spread * calm };
    const loose = (extraSpread + moveSpread(speed, p.onGround) + (p.riding && !w.saddle ? RIDE_SPREAD * (speed > 3.5 ? 2.5 : 1) : 0)) * calm;
    const args = { origin: this.eye(p), yaw: p.yaw, pitch: p.pitch, weapon: w, shooter: p, players: duelTargets(this, p, rewound(this, p.viewTime, p.rewindLimit)), boxes: w.kind === 'hitscan' ? [...solidBoxes(this), ...horseBoxes(this, p)] : solidBoxes(this), rng: this.rng, extraSpread: loose };
    if (w.kind === 'throw' || w.kind === 'trap') {
      const st = p.weapons[w.id]; if (!st || st.count <= 0) return;
      if (w.kind === 'trap' && !placeTrap(this, p, w)) return;            // only from solid ground
      st.count--; if (st.count <= 0) { delete p.weapons[w.id]; switchToSlot(p, 2); }
      p.nextFireAt = this.time + w.interval; giveUpSafety(p);
      if (w.kind === 'trap') return;
      const id = this.nextDynId++, short = w.effect === 'blast' ? takeShortFuse(p) : null;      // the stick of a combo is dynamite only
      this.dynamites.set(id, { id, kind: w.id, owner: p.id, team: p.team, ...launch(args.origin, p.yaw, p.pitch, w.throwSpeed), explodeAt: this.time + (short?.fuse ?? w.fuse), ...(short && { radius: short.radius, hurtsOwner: true }) });
      this.events.push({ type: 'throw', id: p.id });
      return;
    }
    if (w.kind === 'hitscan') {
      if (!consumeAmmo(p)) { if (startReload(p, this.time)) this.events.push({ type: 'reload', id: p.id }); return; }
    }
    p.nextFireAt = this.time + (interval ?? w.interval); giveUpSafety(p);
    const k = deadCalm ? takeCalmShot(this, p) : 1;
    const r = w.kind === 'melee' ? fireMelee(args) : fireHitscan(args);
    this.events.push({ type: 'shot', id: p.id, weapon: w.id, from: args.origin, ends: r.ends, ...(deadCalm && { calm: true }) });
    if (w.kind === 'hitscan' && !w.silent) { noise(this, p, p, GUNSHOT); p.flashedAt = this.time; }
    if (w.kind === 'hitscan' && this.phase === 'live') { p.shots++; if (r.hits.some(h => this.players.get(h.targetId)?.team !== p.team)) p.shotsHit++; }      // for the Sharpshooter
    for (const h of r.hits) this.applyDamage(p, this.players.get(h.targetId), Math.round(h.damage * k), h.headshot, w.id);
    if (w.kind === 'hitscan') shootKegs(this, p, r.ends); else if (!r.hits.length) strikePinata(this, p);
    if (w.autoReload && p.weapons[w.id]?.mag === 0 && startReload(p, this.time)) this.events.push({ type: 'reload', id: p.id });
  }
  // attacker is null for the big explosion; `from` is where the damage came from (for the hit-direction indicator).
  applyDamage(attacker, target, damage, headshot, weaponId, from = attacker && [attacker.x, attacker.y, attacker.z]) {
    if (!target || !target.alive || safe(this, target)) return;
    if (this.duel && inDuel(this, target) !== (!!attacker && inDuel(this, attacker))) return;     // a duel is between two
    if (attacker && atPeace(this, attacker, target)) return;                      // they smoked the peace pipe
    damage = megaDamage(this, attacker, weaponId, damage);
    if (attacker && attacker.team !== target.team) attacker.roundDamage += Math.min(damage, target.hp + (target.armor ?? 0));
    target.hp -= soak(target, damage);
    if (target.brain && attacker) target.brain.attacker = attacker.id;       // a bot turns on whoever hit it
    if (attacker && attacker !== target) { target.lastHitBy = attacker.id; target.lastHitAt = this.time; }      // (who gets a deadly cigarette's kill)
    this.events.push({ type: 'hit', attacker: attacker?.id ?? null, target: target.id, damage, headshot, from });
    if (target.hp > 0) { cigaretteHit(this, target, damage, attacker, weaponId); return; }
    died(this, target);                                                      // a cigarette or a burning bottle falls where they fall
    dropIfCarrier(this, target); dropGun(this, target);
    duelDeath(this, target);
    target.hp = 0; target.alive = false; target.deaths++;
    if (attacker) { attacker.kills++; addMoney(attacker, WEAPONS[weaponId]?.killReward ?? 300); }
    if (this.phase !== 'lobby') {
      noteKill(this, attacker, target); scoreKill(this, attacker, target, weaponId);
      if (attacker && attacker.team !== target.team) {       // for the awards
        attacker.roundKills++; noteFeat(attacker, target, weaponId);
        if (headshot) attacker.headshots++;
        if (weaponId === 'keg') attacker.kegKills++;
      }
    }
    this.rosterDirty = true;
    const recap = attacker?.x !== undefined && { dist: Math.round(Math.hypot(attacker.x - target.x, attacker.z - target.z)), killerHp: Math.max(0, attacker.hp) };
    this.events.push({ type: 'kill', killer: attacker?.id ?? null, victim: target.id, weapon: weaponId, headshot, ...recap });
    if (this.phase !== 'lobby') this.onDeath?.(this.map.id, target, attacker ?? null, weaponId);
    burstMega(this, target);                                                 // whoever was MEGA goes off where they fall
  }
  // The end of a thrown thing: a blast, or a cloud that stays.
  burst(id, d, w) {
    this.dynamites.delete(id);
    if (w.effect === 'ember') ember(this, [d.x, d.y, d.z], this.players.get(d.owner) ?? { id: d.owner, team: d.team });
    else if (w.effect === 'blast') this.explode(d);
    else openCloud(this, d, w);
  }
  explode(d) {
    const pos = [d.x, d.y, d.z];
    this.events.push({ type: 'explode', pos }); noise(this, d, d, BLAST);
    const owner = this.players.get(d.owner) ?? { id: d.owner, team: d.team, kills: 0, money: 0 };
    const blast = { ...WEAPONS.dynamite, radius: d.radius ?? WEAPONS.dynamite.radius };
    for (const hit of explosionDamage(pos, blast, [...this.players.values()], d.team)) {
      this.applyDamage(owner, this.players.get(hit.targetId), hit.damage, false, 'dynamite', pos);
    }
    const thrower = d.hurtsOwner && this.players.get(d.owner);        // a short-fused stick spares nobody who is too close
    if (thrower) for (const hit of explosionDamage(pos, blast, [thrower], null)) this.applyDamage(null, thrower, hit.damage, false, 'dynamite', pos);
    blastKegs(this, pos, blast.radius, this.players.get(d.owner) ?? null);
  }
}
