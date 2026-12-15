import {
  ABANDON_GRACE, BOMB_TIME, DEFUSE_TIME, EYE_HEIGHT, FREEZE_TIME, INPUT_QUEUE_MAX, MATCH_END_TIME, MAX_HP, MAX_INPUTS_PER_TICK, STARVED_TICKS,
  BOT_SKILLS, CALM_SPREAD, FAN_INTERVAL, FAN_SPREAD, HORSE_SEAT, PHASE_RULES, RIDE_SPREAD, PLANT_TIME, ROUND_END_TIME, ROUND_TIME, ROUNDS_TO_WIN, SILENT_USE_TICKS, START_MONEY, TEAMS, TICK_DT,
} from '../shared/constants.js';
import { MAP } from '../shared/map.js';
import { MAPS } from '../shared/maps.js';
import { yawToward, movePlayer } from '../shared/physics.js';
import { moveSpread, WEAPONS, GATLING } from '../shared/weapons.js';
import { recordPositions, rewound } from './lagcomp.js';
import { blastKegs, shootKegs } from './kegs.js';
import { armShowdown, createShowdown, holdFire, resetShowdown, rewardShowdown, showdownView, tickShowdown } from './showdown.js';
import { noteKill, resetWanted } from './wanted.js';
import { ping, shout, smoke } from './teamwork.js';
import { armCombos, atPeace, payBounties, resetCombos, resetRound, takeShortFuse, tickCombos } from './combos.js';
import { computeAwards } from './awards.js';
import { BOT_NAMES, newBrain, thinkBot } from './bots.js';
import { finishDrink, resetDrink, startDrink } from './whiskey.js';
import { randomSpot } from './warmup.js';
import { dropGun, dropsView, tickDrops } from './drops.js';
import { createGatlings, gatlingOf, gatlingView, tickGatlings, toggleGatling } from './gatling.js';
import { createHorses, ducksOff, horseBoxes, horseOf, horsesView, tickHorses, toggleHorse } from './horses.js';
import { createTrain, solidBoxes, tickTrain, trainSignal, trainView } from './train.js';
import { throwLasso, tickRopes } from './lasso.js';
import { challenge, duelDeath, endDuelFor, duelTargets, duelView, falseStart, inDuel, resetDuel, tickDuel } from './duel.js';
import { assignBomb, bombView, createBomb, dropIfCarrier, resetBomb, tickBomb } from './bomb.js';
import { addMoney, roundPayout, tryBuy } from './economy.js';
import { explosionDamage, fireHitscan, fireMelee, stepDynamite } from './combat.js';
import { launch } from '../shared/throwing.js';
import { clearHazards, cloudsView, openCloud, placeTrap, tickHazards, trapsView } from './hazards.js';
import { canSwitch, isFull, pickTeam, sanitizeName, splitPhones, uniqueName } from './lobby.js';
import {
  consumeAmmo, createPlayer, finishReload, refillAmmo, resetLoadout, startReload, switchToSlot,
} from './player.js';
import { standingBoxes } from '../shared/standing.js';
import { createRoundState, startMatch as roundsStart, stopMatch as roundsStop, tickRound } from './rounds.js';

const ZERO_KEYS = Object.freeze({ f: false, b: false, l: false, r: false, j: false });

export class Game {
  constructor({ config = {}, map = MAP, rng = Math.random } = {}) {
    this.cfg = { roundsToWin: ROUNDS_TO_WIN, freezeTime: FREEZE_TIME, roundTime: ROUND_TIME, roundEndTime: ROUND_END_TIME, matchEndTime: MATCH_END_TIME, plantTime: PLANT_TIME, defuseTime: DEFUSE_TIME, bombTime: BOMB_TIME, deadCam: true, botSkill: 'normal', ...config };
    this.map = map; this.rng = rng;
    this.brainRandom = rng === Math.random ? Math.random : () => rng();
    this.time = 0; this.tickCount = 0;
    this.rounds = createRoundState(this.cfg);
    this.players = new Map(); this.dynamites = new Map(); this.bomb = createBomb();
    this.showdown = createShowdown(); this.clouds = []; this.traps = []; this.blownKegs = new Set(); this.drops = new Map(); this.nextDropId = 1; this.duel = null; this.challenges = new Map();
    this.train = createTrain(); this.gatlings = createGatlings(map); this.horses = createHorses(map);
    resetCombos(this);
    this.departed = new Map(); this.kicked = new Set(); this.paused = false;
    this.events = []; this.rosterDirty = false; this.sharedSnapshot = null;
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
  teamCounts(only = () => true) {
    const c = { outlaws: 0, lawmen: 0 };
    for (const p of this.players.values()) if (only(p)) c[p.team]++;
    return c;
  }
  // The host sent somebody away: unlike a dropped connection, nothing is kept for them, and their browser may not come back until the match is over.
  kickPlayer(id) {
    const p = this.players.get(id);
    if (!p) return false;
    this.removePlayer(id);
    if (p.token) { this.kicked.add(p.token); this.departed.delete(p.token); }
    return true;
  }
  addPlayer(name, token, look, { touch = false } = {}) {
    if (token && this.kicked.has(token)) return { ok: false, reason: 'kicked' };
    if (isFull(this.players.size) && !this.removeBot()) return { ok: false, reason: 'server-full' };   // people before bots
    const taken = [...this.players.values()].map(p => p.name);
    const before = this.phase === 'lobby' ? null : this.departed.get(token);
    const p = createPlayer(this.nextPlayerId++, uniqueName(before?.name ?? sanitizeName(name), taken), before?.team ?? pickTeam(this.teamCounts(), this.teamCounts(p => p.touch), touch));
    resetLoadout(p);
    p.token = token;
    p.hat = look?.hat ?? p.id % 3; p.scarf = look?.scarf ?? p.id % 5;
    if (before) {                           // back after a dropped connection: same money, score and, for survivors, guns
      this.departed.delete(token);
      const { name: _, team: __, weapons, current, ...kept } = before;
      Object.assign(p, kept);
      if (weapons) Object.assign(p, { weapons, current, keepLoadout: this.phase !== 'freeze' });
    }
    p.touch = touch;                        // as it joined this time, not as before
    this.players.set(p.id, p);
    this.emptyFor = null;                   // somebody is here: play on
    // Joining in the lobby or during freeze time means you can play (and buy) right away; later joiners wait for the next freeze.
    if (this.phase === 'lobby' || this.phase === 'freeze') this.spawn(p);
    this.rosterDirty = true;
    return { ok: true, player: p };
  }
  addBot(team) {
    if (isFull(this.players.size)) return { ok: false, reason: 'server-full' };
    const taken = [...this.players.values()].map(p => p.name);
    const name = BOT_NAMES.map(n => `${n} (bot)`).find(n => !taken.includes(n)) ?? uniqueName('Bot', taken);
    const waiting = this.emptyFor;
    const r = this.addPlayer(name, undefined, { hat: this.nextPlayerId % 3, scarf: this.nextPlayerId % 5 });
    if (!r.ok) return r;
    this.emptyFor = waiting;                // a bot does not count as somebody coming back
    r.player.name = name; r.player.bot = true; r.player.brain = newBrain();
    if (TEAMS.includes(team) && team !== r.player.team) { r.player.team = team; if (r.player.alive) this.spawn(r.player); }
    return r;
  }
  // Without an id: the newest bot of the larger team. Returns false if there is none.
  removeBot(id) {
    const counts = this.teamCounts();
    const bot = id !== undefined ? this.players.get(id) : [...this.players.values()].filter(p => p.bot).sort((a, b) => counts[b.team] - counts[a.team] || b.id - a.id)[0];
    if (!bot?.bot) return false;
    this.removePlayer(bot.id);
    return true;
  }
  removePlayer(id) {
    const leaving = this.players.get(id);
    if (!leaving) return;
    dropIfCarrier(this, leaving);
    if (leaving.token && this.phase !== 'lobby') {
      const { name, team, money, kills, deaths, plants, defuses, headshots, kegKills, whiskey, lasso, used, weapons, current, alive } = leaving;
      this.departed.set(leaving.token, { name, team, money, kills, deaths, plants, defuses, headshots, kegKills, used, ...(alive && { weapons, current, whiskey, lasso }) });
    }
    this.players.delete(id);
    this.rosterDirty = true;
    const nobody = this.players.size === 0 || (!leaving.bot && [...this.players.values()].every(p => p.bot));     // bots do not play on alone
    if (nobody && this.phase !== 'lobby') {
      if (this.departed.size) this.emptyFor = 0;      // a Wi-Fi hiccup: keep the score and money for a while
      else this.applyRoundEvents(roundsStop(this.rounds));
    }
  }
  spawn(p, spot) {
    const list = this.map.spawns[p.team];
    const mates = [...this.players.values()].filter(q => q.team === p.team);
    const s = spot ?? list[mates.indexOf(p) % list.length];
    Object.assign(p, { nextPingAt: 0, nextShoutAt: 0, nextSmokeAt: 0, calmUntil: 0, nextCalmAt: 0, trampledUntil: 0, trappedUntil: 0, aimedSince: null, blocked: 0, riding: false, x: s[0], y: s[1], z: s[2], vx: 0, vy: 0, vz: 0, onGround: true, alive: true, hp: MAX_HP, pitch: 0, nextFireAt: 0, reloadUntil: 0, using: false, sneaking: false, fanning: false, roped: null, history: [] });
    resetDrink(p); resetRound(p);
    p.yaw = yawToward(s[0], s[2], 0, 0);
    p.inputQueue.length = 0;
  }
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
    this.map = map;
    this.dynamites.clear(); this.drops.clear(); clearHazards(this); this.blownKegs.clear(); resetDuel(this); resetBomb(this); resetCombos(this);
    this.train = createTrain(); this.train.next += this.time; this.gatlings = createGatlings(map); this.horses = createHorses(map);
    for (const p of this.players.values()) { if (p.brain) p.brain = newBrain(); p.roped = null; resetLoadout(p); this.spawn(p); }
    this.rosterDirty = true;
  }
  setPaused(on) {
    this.paused = on === true && this.phase !== 'lobby';
    return { ok: true, paused: this.paused };
  }
  setConfig(changes) {
    if (changes?.deadCam !== undefined && typeof changes.deadCam !== 'boolean') return { ok: false, reason: 'invalid' };
    if (changes?.botSkill !== undefined && !Object.hasOwn(BOT_SKILLS, changes.botSkill)) return { ok: false, reason: 'invalid' };
    const RANGES = { roundsToWin: [1, 30], roundTime: [30, 600], freezeTime: [3, 60], bombTime: [15, 120] };
    const wanted = Object.entries(RANGES).filter(([k]) => changes?.[k] !== undefined);
    if (wanted.some(([k, [lo, hi]]) => !Number.isInteger(changes[k]) || changes[k] < lo || changes[k] > hi)) return { ok: false, reason: 'invalid' };
    if (changes?.map !== undefined) {
      if (!Object.hasOwn(MAPS, changes.map)) return { ok: false, reason: 'invalid' };
      if (this.phase !== 'lobby') return { ok: false, reason: 'not-in-lobby' };
    }
    for (const [k] of wanted) this.cfg[k] = changes[k];
    if (changes?.map !== undefined) this.useMap(MAPS[changes.map]);
    if (changes?.deadCam !== undefined) this.cfg.deadCam = changes.deadCam;
    if (changes?.botSkill !== undefined) this.cfg.botSkill = changes.botSkill;
    return { ok: true };
  }
  moveToTeam(id, team) {
    const p = this.players.get(id);
    if (!p) return { ok: false, reason: 'unknown-player' };
    if (!TEAMS.includes(team)) return { ok: false, reason: 'invalid' };
    if (this.phase !== 'lobby') return { ok: false, reason: 'not-in-lobby' };
    endDuelFor(this, p); p.team = team; p.chose = true; this.spawn(p); this.rosterDirty = true;
    return { ok: true };
  }
  shuffleTeams() {
    if (this.phase !== 'lobby') return { ok: false, reason: 'not-in-lobby' };
    const mix = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
    const all = [...this.players.values()];
    // Dealt one by one: first the phones, then the other people, then the bots, so that each kind ends up split.
    const list = [...mix(all.filter(p => p.touch)), ...mix(all.filter(p => !p.touch && !p.bot)), ...mix(all.filter(p => p.bot))];
    list.forEach((p, i) => { endDuelFor(this, p); p.team = TEAMS[i % 2]; p.chose = false; });
    for (const p of list) this.spawn(p);
    this.rosterDirty = true;
    return { ok: true };
  }
  buy(id, item) {
    const p = this.players.get(id);
    if (!p) return { ok: false, reason: 'unknown-player' };
    p.idle = 0;
    if (inDuel(this, p)) return { ok: false, reason: 'in-duel' };        // revolver and knife, nothing else
    return tryBuy(p, item, this.phase);
  }
  switchTeam(id, team) {
    const p = this.players.get(id);
    if (!p) return { ok: false, reason: 'unknown-player' };
    if (this.phase !== 'lobby') return { ok: false, reason: 'not-in-lobby' };
    let swap = null;                        // a bot makes room by changing sides the other way
    if (!canSwitch(this.teamCounts(), p.team, team)) {
      swap = p.team !== team && [...this.players.values()].find(q => q.bot && q.team === team);
      if (!swap) return { ok: false, reason: 'unbalanced' };
      swap.team = p.team;
    }
    endDuelFor(this, p); if (swap) endDuelFor(this, swap);
    p.chose = true;                         // the start of the match leaves them where they are
    p.team = team; this.spawn(p); if (swap) this.spawn(swap); this.rosterDirty = true;
    return { ok: true };
  }
  ping(id) { ping(this, id); }
  lasso(id) { const p = this.players.get(id); if (p) throwLasso(this, p); }
  challenge(id) { const p = this.players.get(id); if (p) challenge(this, p); }
  shout(id, n) { shout(this, id, n); }
  smoke(id) { smoke(this, id); }
  drainEvents() { const e = this.events; this.events = []; return e; }
  roster() { this.rosterDirty = false; return this.rosterList(); }
  rosterList() {                                      // without marking the roster as sent
    return [...this.players.values()].map(p => ({ id: p.id, name: p.name, team: p.team, kills: p.kills, deaths: p.deaths, alive: p.alive, money: p.money, plants: p.plants, defuses: p.defuses, ...(p.bot && { bot: true }), ...(p.touch && { touch: true }) }));
  }
  // What everyone may see; `viewer` decides what is known about the dynamite.
  publicSnapshot(viewer) {
    return { ...(this.sharedSnapshot ?? this.worldSnapshot()), bomb: bombView(this, viewer) };
  }
  // While one tick is sent to all, the part that is the same for everybody is built once. Nothing reads or changes the
  // game in between, so the copy cannot be stale; the encoder only reads from it.
  sendToAll(send) {
    this.sharedSnapshot = this.worldSnapshot();
    try { return send(); } finally { this.sharedSnapshot = null; }
  }
  worldSnapshot() {
    const r = this.rounds;
    return {
      t: 'snap', map: this.map.id, tick: this.tickCount, time: this.time, paused: this.paused, deadCam: this.cfg.deadCam,
      phase: r.phase, timeLeft: Math.max(0, r.timeLeft), round: r.round, score: r.score, roundsToWin: this.cfg.roundsToWin,
      players: [...this.players.values()].map(p => ({
        id: p.id, team: p.team, alive: p.alive, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, weapon: gatlingOf(this, p) ? 'gatling' : p.current,
        wanted: p.wanted, hat: p.hat, scarf: p.scarf, riding: !!p.riding,
        moving: p.alive && !p.sneaking && p.onGround && (p.vx !== 0 || p.vz !== 0),
      })),
      dyn: [...this.dynamites.values()].map(d => ({ id: d.id, x: d.x, y: d.y, z: d.z, ...(d.kind !== 'dynamite' && { kind: d.kind }) })),
      clouds: cloudsView(this), traps: trapsView(this),
      drops: dropsView(this), duel: duelView(this), train: trainView(this), signal: trainSignal(this), gatlings: gatlingView(this), horses: horsesView(this),
      showdown: showdownView(this), kegs: [...this.blownKegs],
    };
  }
  // The big screen sees what the defenders see: never the carrier, never where the bundle was dropped.
  spectatorSnapshot() { return this.publicSnapshot({ id: null, team: 'lawmen' }); }
  snapshotFor(id) {
    const me = this.players.get(id);
    if (!me) return null;
    const gun = gatlingOf(this, me);
    return {
      ...this.publicSnapshot(me), ack: me.lastSeq,
      me: {
        id: me.id, team: me.team, alive: me.alive, hp: me.hp, money: me.money, current: me.current,
        weapons: JSON.parse(JSON.stringify(me.weapons)), reloading: me.reloadUntil > 0,
        whiskey: me.whiskey, lasso: me.lasso, roped: !!me.roped, trapped: this.time < me.trappedUntil, riding: !!me.riding, gallop: !!me.gallop, calm: Math.max(0, (me.calmUntil ?? 0) - this.time), gatling: gun && { rounds: gun.rounds, cooling: gun.rounds <= 0 }, drinking: me.drinkUntil > 0, tipsy: Math.max(0, me.tipsyUntil - this.time),
        x: me.x, y: me.y, z: me.z, vx: me.vx, vy: me.vy, vz: me.vz, onGround: me.onGround,
      },
    };
  }
  applyRoundEvents(events) {
    for (const e of events) {
      if (e.type === 'matchStart' || (e.type === 'phase' && e.phase === 'lobby')) { this.departed.clear(); this.kicked.clear(); this.paused = false; this.emptyFor = null; }
      if (e.type === 'matchStart') {
        resetDuel(this);
        for (const p of this.players.values()) { if (p.brain) p.brain.boughtRound = null; p.money = START_MONEY; p.kills = 0; p.deaths = 0; p.plants = 0; p.defuses = 0; p.headshots = 0; p.kegKills = 0; p.keepLoadout = false; p.used.clear(); resetLoadout(p); resetWanted(p); }
        this.rosterDirty = true;
      } else if (e.type === 'sidesSwapped') {
        resetDuel(this);
        const other = t => t === 'outlaws' ? 'lawmen' : 'outlaws';
        for (const p of this.players.values()) { p.team = other(p.team); p.money = START_MONEY; p.keepLoadout = false; p.used.clear(); resetLoadout(p); resetWanted(p); }
        for (const d of this.departed.values()) { d.team = other(d.team); d.money = START_MONEY; delete d.weapons; delete d.current; }
        this.rosterDirty = true;
      } else if (e.type === 'matchWon') {
        resetCombos(this);                                  // nothing hisses on into the end screen
        const gone = [...this.departed].map(([token, p]) => ({ headshots: 0, token, ...p }));
        e.awards = computeAwards([...this.players.values()]);
        try { this.onMatchEnd?.([...this.players.values()].filter(p => !p.bot).concat(gone), e.team); } catch (err) { console.error('match report failed', err); }
      } else if (e.type === 'roundWon') {
        rewardShowdown(this, e.team);
        payBounties(this);
        for (const p of this.players.values()) addMoney(p, roundPayout(p.team === e.team, this.rounds.lossStreak[p.team]));
      } else if (e.type === 'phase' && e.phase === 'lobby') {
        this.dynamites.clear(); this.drops.clear(); clearHazards(this); this.gatlings = createGatlings(this.map); this.horses = createHorses(this.map);
        for (const p of this.players.values()) { resetLoadout(p); resetWanted(p); this.spawn(p); }
        resetBomb(this); resetShowdown(this); this.blownKegs.clear(); resetCombos(this);
        this.rosterDirty = true;
      } else if (e.type === 'phase' && e.phase === 'freeze') {
        this.dynamites.clear(); this.drops.clear(); clearHazards(this); this.gatlings = createGatlings(this.map); this.horses = createHorses(this.map);
        for (const p of this.players.values()) {
          if (!p.alive && !p.keepLoadout) resetLoadout(p);
          p.keepLoadout = false;
          refillAmmo(p);
          this.spawn(p);
        }
        assignBomb(this); resetShowdown(this); this.blownKegs.clear(); resetCombos(this);
        this.rosterDirty = true;
      }
      this.events.push(e);
      if (e.type === 'phase' && e.phase === 'live') { armShowdown(this); armCombos(this); }
    }
  }

  // ---- simulation ----
  tickWarmup() {
    for (const p of this.players.values()) if (!p.alive) { resetLoadout(p); this.spawn(p, randomSpot(this, p)); this.rosterDirty = true; }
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
    if (this.phase === 'lobby') this.tickWarmup();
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
      const w = WEAPONS[d.kind];
      if (this.time >= d.explodeAt || (w.onImpact && d.stuck)) this.burst(id, d, w);
    }
    tickRopes(this);
    tickDuel(this);
    tickDrops(this);
    tickHazards(this);
    tickGatlings(this);
    tickHorses(this);
    tickTrain(this, dt);
    tickBomb(this, dt);
    tickShowdown(this);
    tickCombos(this);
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
      p.using = p.aiming = p.sneaking = false; p.viewTime = cmd.at;
      movePlayer(p, ZERO_KEYS, p.yaw, TICK_DT, this.boxes);
      if (cmd.fire && rules.fire) this.fireGatling(p, gatling);
      return;
    }
    if (cmd.slot > 0 && switchToSlot(p, cmd.slot)) p.drinkUntil = 0;     // switching puts the bottle away
    if (cmd.drink && rules.move) startDrink(this, p);
    p.using = cmd.use === true && !p.riding; p.sneaking = cmd.keys.walk === true && !p.riding; p.aiming = cmd.aim === true;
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
  eye(p) { return [p.x, p.y + EYE_HEIGHT + (p.riding ? HORSE_SEAT : 0), p.z]; }
  fireGatling(p, gun) {
    if (this.time < p.nextFireAt || gun.rounds <= 0 || holdFire(this)) return;
    if (--gun.rounds <= 0) gun.coolUntil = this.time + GATLING.coolTime;
    p.nextFireAt = this.time + GATLING.interval;
    const origin = this.eye(p);
    const r = fireHitscan({ origin, yaw: p.yaw, pitch: p.pitch, weapon: GATLING, shooter: p, players: duelTargets(this, p, rewound(this, p.viewTime)), boxes: [...solidBoxes(this), ...horseBoxes(this, p)], rng: this.rng });
    this.events.push({ type: 'shot', id: p.id, weapon: GATLING.id, from: origin, ends: r.ends });
    for (const h of r.hits) this.applyDamage(p, this.players.get(h.targetId), h.damage, h.headshot, GATLING.id);
    shootKegs(this, p, r.ends);
  }
  tryFire(p, { extraSpread = 0, interval } = {}) {
    let w = WEAPONS[p.current];
    if (!w || this.time < p.nextFireAt || p.reloadUntil > 0 || p.drinkUntil > 0 || holdFire(this)) return;
    const settled = !w.settle || this.time - (p.aimedSince ?? this.time) >= w.settle - 1e-9;
    if (p.aiming && settled && w.spread) w = { ...w, spread: w.spread * (w.aimSpread ?? 0.5) };                     // down the sights
    const calm = this.time < (p.calmUntil ?? 0) ? CALM_SPREAD : 1, speed = Math.hypot(p.vx, p.vz);          // a cigarette steadies the hand
    if (calm < 1 && w.spread) w = { ...w, spread: w.spread * calm };
    const loose = (extraSpread + moveSpread(speed, p.onGround) + (p.riding && !w.saddle ? RIDE_SPREAD * (speed > 3.5 ? 2.5 : 1) : 0)) * calm;
    const args = { origin: this.eye(p), yaw: p.yaw, pitch: p.pitch, weapon: w, shooter: p, players: duelTargets(this, p, rewound(this, p.viewTime)), boxes: w.kind === 'hitscan' ? [...solidBoxes(this), ...horseBoxes(this, p)] : solidBoxes(this), rng: this.rng, extraSpread: loose };
    if (w.kind === 'throw' || w.kind === 'trap') {
      const st = p.weapons[w.id]; if (!st || st.count <= 0) return;
      if (w.kind === 'trap' && !placeTrap(this, p, w)) return;            // only from solid ground
      st.count--; if (st.count <= 0) { delete p.weapons[w.id]; switchToSlot(p, 2); }
      p.nextFireAt = this.time + w.interval;
      if (w.kind === 'trap') return;
      const id = this.nextDynId++, short = w.effect === 'blast' ? takeShortFuse(p) : null;      // the stick of a combo is dynamite only
      this.dynamites.set(id, { id, kind: w.id, owner: p.id, team: p.team, ...launch(args.origin, p.yaw, p.pitch, w.throwSpeed), explodeAt: this.time + (short?.fuse ?? w.fuse), ...(short && { radius: short.radius, hurtsOwner: true }) });
      this.events.push({ type: 'throw', id: p.id });
      return;
    }
    if (w.kind === 'hitscan') {
      if (!consumeAmmo(p)) { if (startReload(p, this.time)) this.events.push({ type: 'reload', id: p.id }); return; }
    }
    p.nextFireAt = this.time + (interval ?? w.interval);
    const r = w.kind === 'melee' ? fireMelee(args) : fireHitscan(args);
    this.events.push({ type: 'shot', id: p.id, weapon: w.id, from: args.origin, ends: r.ends });
    for (const h of r.hits) this.applyDamage(p, this.players.get(h.targetId), h.damage, h.headshot, w.id);
    if (w.kind === 'hitscan') shootKegs(this, p, r.ends);
    if (w.autoReload && p.weapons[w.id]?.mag === 0 && startReload(p, this.time)) this.events.push({ type: 'reload', id: p.id });
  }
  // attacker is null for the big explosion; `from` is where the damage came from (for the hit-direction indicator).
  applyDamage(attacker, target, damage, headshot, weaponId, from = attacker && [attacker.x, attacker.y, attacker.z]) {
    if (!target || !target.alive) return;
    if (this.duel && inDuel(this, target) !== (!!attacker && inDuel(this, attacker))) return;     // a duel is between two
    if (attacker && atPeace(this, attacker, target)) return;                      // they smoked the peace pipe
    target.hp -= damage;
    if (target.brain && attacker) target.brain.attacker = attacker.id;       // a bot turns on whoever hit it
    this.events.push({ type: 'hit', attacker: attacker?.id ?? null, target: target.id, damage, headshot, from });
    if (target.hp > 0) return;
    dropIfCarrier(this, target); dropGun(this, target);
    duelDeath(this, target);
    target.hp = 0; target.alive = false; target.deaths++;
    if (attacker) { attacker.kills++; addMoney(attacker, WEAPONS[weaponId]?.killReward ?? 300); }
    if (this.phase !== 'lobby') {
      noteKill(this, attacker, target);
      if (attacker && attacker.team !== target.team) {       // for the awards
        if (headshot) attacker.headshots++;
        if (weaponId === 'keg') attacker.kegKills++;
      }
    }
    this.rosterDirty = true;
    const recap = attacker?.x !== undefined && { dist: Math.round(Math.hypot(attacker.x - target.x, attacker.z - target.z)), killerHp: Math.max(0, attacker.hp) };
    this.events.push({ type: 'kill', killer: attacker?.id ?? null, victim: target.id, weapon: weaponId, headshot, ...recap });
  }
  // The end of a thrown thing: a blast, or a cloud that stays.
  burst(id, d, w) {
    this.dynamites.delete(id);
    if (w.effect === 'blast') this.explode(d);
    else openCloud(this, d, w);
  }
  explode(d) {
    const pos = [d.x, d.y, d.z];
    this.events.push({ type: 'explode', pos });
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
