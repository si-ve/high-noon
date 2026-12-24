import { standingBoxes } from '../../shared/standing.js';
import { connect } from './net.js';
import { installDebug } from './debug.js';
import { createEventHandler } from './events.js';
import { createReconnect, outdated, stalled, RECONNECT_TRY_MS } from './reconnect.js';
import { createWakeKeeper } from './wakelock.js';
import { installReporter } from './report.js';
import { createRenderer } from './renderer.js';
import { LEVELS, createAutoQuality, createPacer, createResolution, preset } from './quality.js';
import { createStepper } from './stepper.js';
import { createInterpolator } from './interpolation.js';
import { createInput } from './input.js';
import { createPredictor } from './prediction.js';
import { createHud } from './hud.js';
import { createBuyMenu } from './buymenu.js';
import { createAudio } from './audio.js';
import { createMusic } from './music.js';
import { createMinimap } from './minimap.js';
import { createEndScreen, createSettings, keyRemap } from './overlays.js';
import { createFreeCam } from './freecam.js';
import { createLookPicker } from './lookpicker.js';
import { createCalls, SHOUTS } from './calls.js';
import { createTips } from './tips.js';
import { chooseSpectateTarget, nextTarget } from './spectate.js';
import { awayText, connectionNote, habitNote, mayChangeSides, musicFor, nextSlot, reconnectText, smokeLabel, swayOf, throwPreview } from './logic.js';
import { timeOfDay } from '../../shared/hours.js';
import { createRecoil } from './recoil.js';
import { aimFriction, assistLevel, isTouchMode, needsHomeScreen, touchText } from './touch.js';
import { createTouchControls } from './touch-controls.js';
import { prompts } from './prompts.js';
import { locate, lowHealth, stepsHeard } from './soundscape.js';
import { createSoundArcs } from './soundarcs.js';
import { mapById } from '../../shared/maps.js';
import { exactInput, packInput } from '../../shared/input.js';
import { createKillcam } from './killcam.js';
import { modeGoal, modeObjective } from './modes.js';
import { EYE_HEIGHT, HORSE_SEAT, LOW_DROP, PHASE_RULES, TICK_DT, WALK_SPEED } from '../../shared/constants.js';
import { eyeHeight, inWater } from '../../shared/physics.js';
import { LONG_GUNS, moveSpread, WEAPONS } from '../../shared/weapons.js';
import { spotAhead } from '../../shared/marking.js';

const $ = id => document.getElementById(id);
const VERSION = document.querySelector('meta[name=version]')?.content ?? '';
installReporter(VERSION);
const TOUCH = isTouchMode(location.search, matchMedia('(pointer: coarse)').matches);      // a phone or tablet
document.body.classList.toggle('touch', TOUCH);
$('homescreen').hidden = !needsHomeScreen(navigator.userAgent, navigator.standalone || matchMedia('(display-mode: standalone)').matches);
const renderer = createRenderer($('game'));
let level = mapById('gulch');
let walls = level.boxes;                                   // what can be bumped into: the map without the kegs that have blown                                   // the map in play; the server says which
renderer.buildMap(level);
const interp = createInterpolator();
const input = createInput($('game'), { touch: TOUCH });
const predictor = createPredictor();
const hud = createHud(TOUCH ? { say: touchText } : {});
const audio = createAudio();
audio.setAmbient(level.ambient);
const music = createMusic(audio.context);
let minimap = createMinimap($('minimap'), level);
const endScreen = createEndScreen($('endscreen'), { touch: TOUCH, onVote: n => vote(n) });
function vote(n) { if (S.snap?.vote?.maps[n]) { S.myVote = n; S.conn.send({ t: 'vote', n }); } }        // which map next
const freecam = createFreeCam();
const recoil = createRecoil(), soundArcs = createSoundArcs();
const lookPicker = createLookPicker($('look'));
const calls = createCalls({ menu: $('shouts'), chat: $('chat'), guide: $('guide'), touch: TOUCH, onPick: n => input.press(`Digit${n}`) });
const tips = createTips($('tip'), { touch: TOUCH });
// An open shop frees the mouse for clicking, and takes it back when it closes.
const buyMenu = createBuyMenu($('buymenu'), {
  onBuy: item => S.conn?.send({ t: 'buy', item }),
  onUndo: item => S.conn?.send({ t: 'unbuy', item }),
  onOpenChange: open => {
    $('hud').classList.toggle('shopping', open);
    if (open && input.locked()) { S.relock = true; input.unlock(); }
    else if (!open && S.relock) { S.relock = false; input.lock(); }
  },
});
// Graphics: the setting picks a preset; 'auto' starts as high as the device usually manages and steps down if it stutters, but never to low
// (that is only for a player who picks it).
let qualityFromUrl = new URLSearchParams(location.search).get('quality'), savedQuality = null;    // ?quality=high: for measuring and testing
const newAuto = () => createAutoQuality(TOUCH ? 'medium' : 'high');
let auto = newAuto(), chosenQuality = null, fpsCap = 0; const sharpness = createResolution();
function applyGraphics(v) {
  savedQuality ??= v.quality;
  if (v.quality !== savedQuality || !LEVELS.includes(qualityFromUrl)) qualityFromUrl = null;      // the menu has the last word
  const chosen = qualityFromUrl ?? v.quality;
  if (chosen !== chosenQuality) { chosenQuality = chosen; auto = newAuto(); sharpness.reset(); }
  if (v.fpsCap !== fpsCap) { fpsCap = v.fpsCap; auto.setCap(fpsCap); sharpness.setCap(fpsCap); }
  const p = preset(chosen === 'auto' ? auto.level() : chosen, { touch: TOUCH, dpr: window.devicePixelRatio || 1 });
  renderer.setResolution(p.ratio * sharpness.scale()); renderer.setFancy(p.fancy); renderer.setLiveShadows(p.people); renderer.setPainted(p.art); renderer.setPost(p.post && v.post); renderer.setFireDetail(p.fire);
}
let hudFromUrl = new URLSearchParams(location.search).get('hud');
const settings = createSettings($('settings'), {
  touch: TOUCH,
  onChange: v => {
    input.setTouchSensitivity(v.touchSens); $('touch').style.setProperty('--touch-scale', v.touchSize);
    input.setSensitivity(v.sensitivity); audio.setVolume(v.sfx); audio.setAnnouncer(v.announcer); music.setVolume(v.music); applyGraphics(v);
    input.setBindings(keyRemap(v.keys)); $('fps').hidden = !v.fps;
    renderer.setFov(v.fov); renderer.setCalm(v.calm);
    renderer.setTeamColors(v.colors === 'safe'); document.body.classList.toggle('safe-colors', v.colors === 'safe'); $('hud').style.setProperty('--text', v.textSize);
    hud.setStyle(hudFromUrl ?? v.hud); hudFromUrl = null;                 // the address picks the look once; after that the settings do
  },
  onResume: () => input.lock(),
});
addEventListener('resize', () => renderer.resize());

const S = {
  conn: null, id: null, team: null, name: null, snap: null, roster: [], phase: 'lobby', connected: false, stopping: false, lastAlive: false,
  prevPos: null, spectateId: null, view: { yaw: 0, pitch: 0 }, lastLook: { yaw: 0, pitch: 0 }, camYaw: 0, tabDown: false, cam: [0, 0, 0], stepTimers: new Map(), flashUntil: 0, fuseTimer: 0, lastSnapAt: 0, matchWinner: null, streak: 0, lastKillAt: -1e9, pings: new Map(), rtt: {},
};

const WARMUP_TEXT = 'Warm-up – waiting for the host (B: free guns)';
const BUY_ERRORS = {
  'no-money': 'Not enough money', 'slot-taken': 'You already carry one of that kind', 'already-owned': 'You already carry that',
  'not-buy-time': 'Buying is only possible during buy time and warm-up', 'not-alive': 'You are dead', 'unknown-item': 'Unknown item', 'in-duel': 'Not during a duel', 'not-bought-now': 'Only what you bought just now goes back',
};
const nameOf = id => S.roster.find(p => p.id === id)?.name ?? '?';
const weaponName = id => ({ bomb: 'Dynamite bundle', keg: 'Powder keg', gatling: 'Gatling gun', train: 'Train', horse: 'Horse', cigarette: 'Cigarette 🚬', fire: 'Fire 🔥', flame: 'Fire breath 🔥' }[id] ?? WEAPONS[id]?.name ?? id);
const longGun = me => LONG_GUNS.some(id => me.weapons[id]);
const dist = p => Math.hypot(p[0] - S.cam[0], p[1] - S.cam[1], p[2] - S.cam[2]);
const heard = p => locate(S.camYaw, S.cam, p);      // which side a sound comes from
// The sound of something a player does: at their place, or right here if it is you.
function soundAt(id, play) {
  if (id === S.id) { play(0); return; }
  const p = S.snap?.players.find(q => q.id === id);
  if (p) play(dist([p.x, p.y + 1.6, p.z]), heard([p.x, p.y + 1.6, p.z]));
}
// An arc on the side a sound of the other side comes from (your own side is on the map already).
function hearFrom(kind, pos, id) {
  if (!settings.values().arcs || !S.snap?.me.alive || S.snap.players.find(p => p.id === id)?.team === S.team) return;
  soundArcs.note(kind, pos, performance.now(), S.cam);
}
function useMap(id) {
  if (id === level.id) return;
  level = mapById(id); walls = level.boxes;
  renderer.buildMap(level); minimap = createMinimap($('minimap'), level); audio.setAmbient(level.ambient); freecam.setBounds(level.size);
  S.pings.clear();
}
function announcerView() {
  const players = S.snap?.players ?? [];
  return { team: S.team, myId: S.id, phase: S.phase, teams: new Map(players.map(p => [p.id, p.team])), alive: new Set(players.filter(p => p.alive).map(p => p.id)) };
}
const updateMusic = () => music.play(musicFor(S.connected ? S.phase : 'menu', S.matchWinner === S.team));

function updateTeamButton() {
  renderer.setSleeve(S.team);
  const b = $('team-switch'), other = S.team === 'outlaws' ? 'Lawmen' : 'Outlaws';
  b.hidden = !mayChangeSides(S.roster, S.id, S.phase); b.textContent = `Switch to ${other}${TOUCH ? '' : ' (M)'}`;
}
function requestTeamSwitch() {
  if (!mayChangeSides(S.roster, S.id, S.phase) || !S.conn) return;
  S.conn.send({ t: 'team', team: S.team === 'outlaws' ? 'lawmen' : 'outlaws' });
}
const dueling = () => !!S.snap?.duel && (S.snap.duel.a === S.id || S.snap.duel.b === S.id);
const canMove = () => !!S.snap?.me.alive && !S.snap.paused && PHASE_RULES[S.phase].move && !S.snap.me.roped && !S.snap.me.trapped && !S.snap.me.gatling && !dueling();
// C aims any gun; the right mouse button does too, except on the revolver, where it fans the hammer.
function aiming() {
  const me = S.snap?.me;
  if (!me?.alive || me.reloading || me.drinking || !WEAPONS[me.current] || WEAPONS[me.current].kind !== 'hitscan') return false;
  return input.aimKey() || (!WEAPONS[me.current].fan && input.aiming());
}
const canFly = () => !!S.snap && !S.snap.me.alive && S.phase !== 'lobby' && S.snap.deadCam;

const killcam = createKillcam();
function replayShot(e) {
  const first = e.ends[0] ?? e.from, far = Math.hypot(...[0, 1, 2].map(i => first[i] - e.from[i])) || 1, muzzle = [0, 1, 2].map(i => e.from[i] + (first[i] - e.from[i]) / far * 0.7 - (i === 1 ? 0.25 : 0));
  renderer.flashAt(muzzle, WEAPONS[e.weapon]?.smoke); for (const end of e.ends) renderer.tracer(muzzle, end);
}
// Made on the first event, when everything it needs exists.
let handleEvent = e => {
  handleEvent = createEventHandler({ renderer, input, predictor, hud, audio, endScreen, recoil, calls, killcam, S, nameOf, weaponName, dist, heard, soundAt, hearFrom, announcerView, updateMusic, aiming,
    wantsKillcam: () => settings.values().killcam && S.snap?.deadCam && (S.phase === 'live' || S.phase === 'roundEnd'),
    subtitle: (text, seconds) => { if (settings.values().subtitles) hud.subtitle(text, seconds); },
    get level() { return level; }, get walls() { return walls; } });
  handleEvent(e);
};

function onSnap(snap) {
  const prevPhase = S.phase, wasAlive = S.lastAlive, prevTeam = S.team;
  S.snap = snap; S.phase = snap.phase; S.lastAlive = snap.me.alive; S.team = snap.me.team; S.lastSnapAt = performance.now();
  interp.push(snap.time * 1000, snap.players, performance.now());
  useMap(snap.map);
  renderer.syncDynamites(snap.dyn); renderer.syncClouds(snap.clouds, snap.time); renderer.syncTraps(snap.traps); renderer.syncDrops(snap.drops); renderer.setTrain(snap.train); renderer.setSignal(snap.signal);
  renderer.setKegs(snap.kegs); renderer.setWind(snap.wind); walls = standingBoxes(level.boxes, snap.kegs);
  $('game').classList.toggle('showdown', !!snap.showdown);
  const corr = predictor.reconcile(snap.me, snap.ack, { boxes: walls, canMove: canMove() });
  // Keep the camera interpolation continuous: shift the previous position by the correction; only snap on teleports (respawn, big error).
  if (S.prevPos && Math.hypot(corr.dx, corr.dy, corr.dz) < 1 && snap.me.alive && wasAlive) { S.prevPos.x += corr.dx; S.prevPos.y += corr.dy; S.prevPos.z += corr.dz; }
  else S.prevPos = { x: predictor.body.x, y: predictor.body.y, z: predictor.body.z };
  if (snap.me.alive && (!wasAlive || (prevPhase !== 'freeze' && snap.phase === 'freeze'))) {
    const mine = snap.players.find(p => p.id === S.id); if (mine) input.setLook(mine.yaw, 0);   // face the middle of the map
    hud.setDeathInfo('');
  }
  const wasShut = S.shopOpen === false; S.shopOpen = !!snap.me.shop;
  if (wasShut && S.shopOpen && snap.phase === 'live' && snap.me.alive) hud.center(TOUCH ? 'Back on your feet – 🛒 opens the shop for a moment' : 'Back on your feet – B opens the shop for a moment', 2.5);
  buyMenu.update(snap.me.money, snap.phase === 'lobby' ? 'lobby' : S.shopOpen ? 'freeze' : 'live', [...Object.keys(snap.me.weapons), ...(snap.me.whiskey ? ['whiskey'] : []), ...(snap.me.lasso ? ['lasso'] : [])], snap.me.bought);     // first, so the shop knows the phase before it opens
  if (prevPhase !== snap.phase) {
    if (snap.phase === 'freeze' || snap.phase === 'lobby') { renderer.clearRound(); S.pings.clear(); }
    renderer.setTimeOfDay(snap.dark ? 'night' : timeOfDay(snap.phase === 'lobby' ? 0 : snap.round));
    if (snap.dark && snap.phase === 'freeze') hud.center('Night falls – a muzzle flash gives you away', 4);
    hud.setBaseMessage(snap.phase === 'lobby' ? WARMUP_TEXT : '');
    if (snap.phase === 'lobby') { hud.center(WARMUP_TEXT); hud.setDeathInfo(''); }     // drop any leftover round message
    updateTeamButton();
    if (snap.phase === 'freeze' && snap.me.shop) buyMenu.open();
    updateMusic();
  }
  if (prevTeam !== S.team) updateTeamButton();     // the host moved or shuffled us
  for (const e of snap.ev) handleEvent(e);
}

// This page is older than the server's files: load it again (the server holds the place in the round for a moment).
const RELOADED = 'highnoon-reloaded-for';
function reloadIfOld(c) {
  let before = null; try { before = sessionStorage.getItem(RELOADED); } catch { return false; }
  if (!outdated(VERSION, c.version, before)) return false;
  sessionStorage.setItem(RELOADED, c.version); S.connected = false; location.reload();
  return true;
}
try { if (VERSION && sessionStorage.getItem(RELOADED) === VERSION) { $('join-error').textContent = 'The game was updated. Ride in again!'; sessionStorage.removeItem(RELOADED); } } catch {}

const wake = TOUCH ? createWakeKeeper() : null;
let joining = false;
async function join(name) {
  if (joining || S.connected) return;           // a double click must not make two cowboys
  joining = true;
  audio.unlock(); music.unlock();
  // A phone plays full screen and sideways, where the browser allows it (an iPhone does not).
  if (TOUCH) fullScreen();
  $('join-error').textContent = '';
  try { S.conn = await connect(name, lookPicker.value(), { touch: TOUCH }); }
  catch (err) { $('join-error').textContent = err.message; throw err; }
  finally { joining = false; }
  if (reloadIfOld(S.conn)) return;
  wake?.keep();
  S.typedName = name;
  const c = S.conn;
  Object.assign(S, { id: c.id, team: c.team, name: c.name, connected: true, stopping: false, lastSnapAt: performance.now() });
  try { localStorage.setItem('highnoon-name', name.trim() || c.name); } catch {}     // what was typed, without any "(2)"
  $('join').hidden = true; $('hud').hidden = false;
  listen(c);
  hud.setBaseMessage(WARMUP_TEXT); updateTeamButton(); updateMusic();
}

function fullScreen() { document.documentElement.requestFullscreen?.()?.then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); }

// Everything a connection tells us. Used for the first one and for each one after a drop.
function listen(c) {
  c.on('snap', onSnap);
  c.on('roster', m => { S.roster = m.players; updateTeamButton(); });
  c.on('pings', m => { S.rtt = m.ms; });
  c.on('teamResult', m => {
    if (m.ok) { S.team = m.team; updateTeamButton(); }
    else hud.center(m.reason === 'unbalanced' ? 'Teams would be unbalanced' : 'Cannot switch teams now', 2);
  });
  c.on('buyResult', m => { if (!m.ok) hud.center(BUY_ERRORS[m.reason] ?? 'Cannot buy that', 2); });
  c.on('bye', () => { S.stopping = true; });                     // the host is restarting the server
  c.on('close', ev => { S.connected = false; S.awaySince = c.lastMessageAt; $('netwarn').hidden = false; if (ev.code === 4000) giveUp('The host sent you away from this match.', { final: true }); else reconnect(); });
}
const reconnector = createReconnect({
  connect: ({ signal }) => connect(S.typedName ?? S.name, lookPicker.value(), { touch: TOUCH, signal, timeoutMs: RECONNECT_TRY_MS }),
  onLost: () => { $('netwarn').classList.remove('slow'); $('netwarn').textContent = reconnectText(0, S); },
  onTry: n => { $('netwarn').textContent = reconnectText(n, S); },
  onBack: c => { if (reloadIfOld(c)) return; S.conn = c; Object.assign(S, { id: c.id, team: c.team, name: c.name, connected: true, stopping: false, lastSnapAt: performance.now(), snap: null }); listen(c); $('netwarn').hidden = true; wake?.keep(); S.stopping = false; const away = awayText((performance.now() - S.awaySince) / 1000); if (away) hud.center(away, 3); },
  onGiveUp: text => { wake?.release(); $('netwarn').classList.remove('slow'); $('netwarn').hidden = false; $('netwarn').textContent = text; },
  finalText: TOUCH ? 'Connection lost – tap to rejoin' : 'Connection lost – press F5 to rejoin',
});
const { giveUp, start: reconnect } = reconnector;
// A phone that slept, or Wi-Fi that changed, can leave a dead socket the browser still calls open: drop it once it has gone
// silent, and try again right away when the page comes back or the network returns, instead of waiting for a reload.
let graceUntil = 0, lastCheckAt = performance.now();
setInterval(() => {
  const now = performance.now(), before = lastCheckAt; lastCheckAt = now;
  if (S.connected && S.conn && stalled({ now, lastMessageAt: S.conn.lastMessageAt, graceUntil, hidden: document.hidden, lastCheckAt: before })) S.conn.drop();
}, 1000);
const comeBack = () => { graceUntil = performance.now() + 1500; reconnector.nudge(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) comeBack(); });
addEventListener('online', comeBack);
addEventListener('focus', comeBack);
addEventListener('pageshow', ev => { if (ev.persisted) comeBack(); });

input.onKey((code, isDown) => {
  if (!S.connected) return false;
  if (code === 'Tab') { S.tabDown = isDown; return isDown; }
  if (!isDown) return false;
  const digit = /^Digit(\d)$/.exec(code);
  if (digit && calls.menuOpen() && Number(digit[1]) >= 1 && Number(digit[1]) <= SHOUTS.length) {
    S.conn.send({ t: 'shout', n: Number(digit[1]) }); calls.closeMenu(); return true;
  }
  if (digit && endScreen.isOpen() && S.snap?.vote) { vote(Number(digit[1]) - 1); return true; }
  if (digit && buyMenu.handleDigit(Number(digit[1]))) return true;
  // The Esc that released the mouse opened the panel; only a later one closes it.
  if (code === 'Escape' && settings.isOpen() && performance.now() - settingsOpenedAt > 250) { settings.close(); return true; }
  if (code === 'Escape' && buyMenu.isOpen()) { buyMenu.close(); return true; }
  if (code === 'Escape' && calls.guideOpen()) { calls.closeGuide(); return true; }
  if (code === 'Escape' && calls.menuOpen()) { calls.closeMenu(); return true; }
  if (endScreen.isOpen() && (code === 'Enter' || code === 'Escape' || code === 'Space')) { endScreen.hide(); return true; }
  if (code === 'KeyM') { requestTeamSwitch(); return true; }
  // KeyY as well: on a German keyboard the key labelled Z sits there.
  if (code === 'KeyZ' || code === 'KeyY') { if (S.snap?.me.alive) S.conn.send({ t: 'smoke' }); return true; }
  if (code === 'KeyT' || code === 'MouseMiddle') {
    if (S.snap?.me.alive) S.conn.send({ t: 'ping' });
    else if (S.snap?.me.mark) { const at = spotAhead(S.cam, S.view.yaw, S.view.pitch, walls); if (at) S.conn.send({ t: 'ping', at }); }      // the dead: one a round, where they look
    return true;
  }
  if (code === 'KeyV') { if (S.snap?.me.alive) calls.toggleMenu(); return true; }
  if (code === 'KeyH') { calls.toggleGuide(); return true; }
  if (code === 'F9') { settings.set('fps', !settings.values().fps); return true; }
  if (code === 'F8') { const next = hud.nextStyle(); settings.set('hud', next); hud.center(`HUD: ${next}`, 1.5); return true; }
  if (code === 'KeyG') {                       // a duel in the warm-up, otherwise your long gun for a comrade
    if (!S.snap?.me.alive) return true;
    if (S.phase === 'lobby') S.conn.send({ t: 'duel' }); else if (longGun(S.snap.me)) S.conn.send({ t: 'give' }); else hud.center('You have no long gun to give away', 2);
    return true;
  }
  if (code === 'KeyX') { if (S.snap?.me.alive) { if (S.snap.me.lasso) S.conn.send({ t: 'lasso' }); else hud.center('No lasso – buy one with B', 2); } return true; }
  if (code === 'KeyF') { if (canFly()) freecam.toggle(S.cam); else if (S.snap?.me.alive && !S.snap.me.riding) input.toggleCrouch(); return true; }
  if (code === 'KeyO') { settings.toggle(); if (settings.isOpen()) input.unlock(); else input.lock(); return true; }
  if (code === 'KeyB') {
    if (S.snap?.me.shop) buyMenu.toggle(); else hud.center(S.snap?.mode === 'gungame' ? 'Nothing is sold in a Gun Game – every kill gives the next gun' : BUY_ERRORS['not-buy-time'], 2);
    return true;
  }
  return false;
});
// Quick notches step on from the slot just asked for, not from the (delayed) server answer.
let wanted = { slot: 0, until: 0 };
input.onWheel(dir => {
  const me = S.snap?.me; if (!me?.alive) return;
  const current = performance.now() < wanted.until ? Object.keys(me.weapons).find(id => WEAPONS[id].slot === wanted.slot) ?? me.current : me.current;
  wanted = { slot: nextSlot(me.weapons, current, dir), until: performance.now() + 400 };
  input.selectSlot(wanted.slot);
});
// Releasing the mouse with Esc opens the settings; capturing it again closes them.
let wasLocked = false, settingsOpenedAt = 0;
document.addEventListener('pointerlockchange', () => {
  if (input.locked()) settings.close(); else if (wasLocked && S.connected && !endScreen.isOpen() && !buyMenu.isOpen() && !S.relock) { settings.open(); settingsOpenedAt = performance.now(); }
  wasLocked = input.locked();
});
const spectateNext = () => { if (killcam.on()) { killcam.stop(); return; } if (S.snap && !S.snap.me.alive && S.phase !== 'lobby') S.spectateId = nextTarget(S.snap.players, S.team, S.id, S.spectateId); };
$('game').addEventListener('click', spectateNext);
// Aim assist on a phone: the view slows on an enemy in the crosshair.
let frames = 0, frictionAt = { frame: -1, value: 1 };      // a swipe can send several moves a frame: one answer per frame is enough
function friction() {
  if (frictionAt.frame === frames) return frictionAt.value;
  frictionAt = { frame: frames, value: frictionNow() };
  return frictionAt.value;
}
function frictionNow() {
  const level = assistLevel(settings.values().assist);
  if (level === 'off' || !S.snap?.me.alive) return 1;
  const teams = new Map(S.snap.players.map(p => [p.id, p.team])), look = input.look();
  const enemies = [...interp.sample(performance.now())].filter(([id]) => id !== S.id && teams.get(id) !== S.team).map(([, p]) => p);
  return aimFriction(S.cam, look.yaw, look.pitch, enemies, walls, level);
}
const controls = TOUCH ? createTouchControls($('touch'), { input, slots: $('weapons'), onTap: spectateNext, friction }) : null;
if (TOUCH) {
  document.addEventListener('visibilitychange', () => { if (document.hidden) controls.release(); });
  // A locked phone drops the connection: a tap tries again (the server knows this browser), a reload if that is all that is left.
  $('netwarn').addEventListener('click', async () => { if (reconnector.tries === Infinity && !(await reconnector.retry())) location.reload(); else reconnector.nudge(); });
}
// Browsers only allow sound after a first click or key press: start the menu music then.
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { audio.unlock(); music.unlock(); updateMusic(); }, { once: true });
// A phone call or a locked screen stops all sound on a phone; the next tap brings it back.
// A reload, a reconnect or a trip to another app leaves full screen, and a phone only lets a tap ask for it again: so every tap
// in the game does, when it is needed.
if (TOUCH) addEventListener('pointerup', () => { audio.unlock(); if (S.conn && !document.fullscreenElement) fullScreen(); });

// ---- main loop: fixed 30 Hz input/prediction steps, render every animation frame ----
let last = performance.now(), seq = 0;
function step() {
  const b = predictor.body; S.prevPos = { x: b.x, y: b.y, z: b.z };
  if (!S.snap.me.alive || S.snap.me.riding) input.stand();
  const cmd = exactInput({ seq: ++seq, ...input.sample(), aim: aiming(), at: interp.renderTime(performance.now()) });
  S.conn.send(packInput(cmd));
  if (S.snap.me.alive) predictor.apply(cmd, { boxes: walls, canMove: canMove() });
}

const indoors = p => !!p && level.interiors.some(r => p.x >= r.min[0] && p.x <= r.max[0] && p.z >= r.min[2] && p.z <= r.max[2]);
let chugIn = 0;
function chug(dt) {
  const t = S.snap?.train;
  if (!t || (chugIn -= dt) > 0) return;
  chugIn = 0.22;
  const at = [t.x, 1, level.train.z]; audio.chug(dist(at), heard(at));
}
function playAmbientSounds(dt, me, others, bomb) {
  audio.ambient(dt, S.cam);
  const walkers = [...others].filter(([id, q]) => id !== S.id && q.alive && q.moving).map(([id, q]) => [id, dist([q.x, q.y + 1, q.z])]);
  const b = predictor.body, speed = Math.hypot(b.vx, b.vz);
  const mounted = id => (id === S.id ? me.riding : others.get(id)?.riding);
  const wading = who => who.y < 0.3 && inWater(level.boxes.water, who.x, who.z);
  if (me.alive && b.onGround && stepsHeard(speed, wading(b))) walkers.push([S.id, 0]);      // sneaking is silent
  for (const [id, d] of walkers) {
    const left = (S.stepTimers.get(id) ?? 0) - dt;
    if (left <= 0) {
      const who = id === S.id ? predictor.body : others.get(id);
      const place = id === S.id ? undefined : heard([who.x, who.y, who.z]);
      if (wading(who)) { audio.splash(d, place); renderer.splash(who.x, who.z, mounted(id) ? 1.6 : 1); } else audio.footstep(d, indoors(who), place);
      if (id === S.id) { if (!mounted(id)) audio.spur(); } else hearFrom('step', [who.x, who.y, who.z], id);
      S.stepTimers.set(id, mounted(id) ? (S.hoof = !S.hoof) ? 0.11 : 0.24 : 0.4);            // hooves: da-dum, da-dum
    } else S.stepTimers.set(id, left);
  }
  if (bomb.state === 'planted') {
    S.fuseTimer -= dt;
    if (S.fuseTimer <= 0) { const urgent = bomb.timeLeft < 10; audio.fuse(urgent, bomb.x === undefined ? 0 : dist([bomb.x, bomb.y, bomb.z])); S.fuseTimer = urgent ? 0.4 : 1; }
  }
}

// Input is sampled and sent at the server's rate, by a timer: a laptop that draws slowly must not also steer slowly.
const stepper = createStepper(step, TICK_DT);
const advance = () => stepper.pump(performance.now(), S.connected && !!S.snap && !document.hidden);      // a hidden tab stays quiet
setInterval(advance, TICK_DT * 500);
// Frames per second in the corner (F9 hides it), averaged over half a second.
let fpsFrames = 0, fpsSince = performance.now();
function countFrame(now) {
  fpsFrames++;
  if (now - fpsSince < 500) return;
  if (!$('fps').hidden) $('fps').textContent = `${Math.round(fpsFrames * 1000 / (now - fpsSince))} FPS${S.connected && S.rtt[S.id] !== undefined ? ` · ${S.rtt[S.id]} ms` : ''}`;
  fpsFrames = 0; fpsSince = now;
}

const pacer = createPacer();
function frame(now) {
  frames++;
  requestAnimationFrame(frame);
  if (!pacer.due(now, fpsCap)) return;
  countFrame(now);
  if (chosenQuality === 'auto' && S.connected && !document.hidden) {
    // First fewer pixels, which hardly show in a fight; only when that is used up, the simpler picture.
    if (sharpness.frame(now - last, now)) applyGraphics(settings.values());
    const lower = sharpness.spent() ? auto.frame(now - last, now) : null;
    if (lower) { sharpness.reset(); applyGraphics(settings.values()); hud.center(`Graphics lowered to ${lower} to keep it smooth (see settings)`, 3); }
  }
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const between = advance();
  if (S.connected && S.snap) {
    const note = connectionNote({ silentMs: now - S.lastSnapAt, ping: S.rtt[S.id] }), bar = $('netwarn');
    bar.hidden = !note; if (note) { bar.classList.toggle('slow', note.slow); if (bar.textContent !== note.text) bar.textContent = note.text; }
  }
  let others = interp.sample(now);
  const me = S.snap?.me;
  if (freecam.on && !canFly()) freecam.stop();
  // How you died, from the other side (killcam.js). Not where the host lets the dead see nothing but their own side.
  if (me) {
    const mine = S.snap.players.find(p => p.id === S.id), all = new Map(others); if (mine) all.set(S.id, me.alive ? { ...mine, ...{ x: predictor.body.x, y: predictor.body.y, z: predictor.body.z }, ...input.look() } : mine);
    killcam.note(now, all);
    if (me.alive || freecam.on || S.phase === 'lobby' || S.phase === 'freeze' || S.phase === 'matchEnd') killcam.stop();
  }
  const replay = killcam.view(now);
  if (replay) { others = replay.players; for (const s of replay.shots) replayShot(s); }
  if (!!replay !== !!S.replaying) { S.replaying = !!replay; renderer.jumpCut(); $('hud').classList.toggle('replay', S.replaying); }
  const watching = replay ? replay.killer : me && !me.alive && S.phase !== 'lobby' && !freecam.on ? chooseSpectateTarget(S.snap.players, S.team, S.id, S.spectateId) : null;
  if (!replay) S.spectateId = watching;
  renderer.syncPlayers(others, replay ? null : S.id, watching, { myTeam: S.team, nameOf });
  renderer.setGatlings(S.snap?.gatlings, id => (id === S.id ? input.look() : others.get(id)));
  chug(dt);
  renderer.setBomb(S.snap?.bomb);
  const sights = aiming(), scope = sights ? WEAPONS[me.current] : null, zoomed = !!scope?.scope;      // two rifles have one to look through
  renderer.setZoom(zoomed ? scope.zoom : sights ? 56 : null); input.setZoomFactor(zoomed ? scope.zoom / 80 : sights ? 0.7 : 1);
  if (!zoomed) S.scopedAt = null; else S.scopedAt ??= now;
  $('hud').classList.toggle('settling', zoomed && now - S.scopedAt < (scope.settle ?? 0) * 1000);    // not true yet
  if (me?.alive) input.addPitch(recoil.update(dt, input.takeMousePitch())); else input.takeMousePitch();
  let spectating = '';
  if (me && me.alive) {
    const b = predictor.body, p = S.prevPos ?? b, f = between, look = input.look();
    const seat = me.riding ? HORSE_SEAT : 0; S.seat = (S.seat ?? 0) + (seat - (S.seat ?? 0)) * Math.min(1, dt * 10);        // swing up into the saddle
    const low = input.crouched() && !me.riding && !me.gatling && !dueling() ? LOW_DROP : 0; S.low = (S.low ?? 0) + (low - (S.low ?? 0)) * Math.min(1, dt * 14);      // down on the haunches
    S.cam = [p.x + (b.x - p.x) * f, p.y + (b.y - p.y) * f + EYE_HEIGHT + S.seat - S.low, p.z + (b.z - p.z) * f];
    renderer.setSway(swayOf(me));                                    // whiskey, or a smoker's shaking hands
    renderer.setCamera(S.cam[0], S.cam[1], S.cam[2], look.yaw, look.pitch); S.camYaw = look.yaw; S.view = look;
    renderer.setViewModel(me.gatling ? null : me.drinking ? 'bottle' : me.current);
    const w = WEAPONS[me.current], turn = dt > 0 ? Math.atan2(Math.sin(look.yaw - S.lastLook.yaw), Math.cos(look.yaw - S.lastLook.yaw)) / dt : 0;
    renderer.setViewState({
      reloading: me.reloading, reloadTime: w?.reloadTime, rounds: w?.mag ? w.mag - (me.weapons[me.current]?.mag ?? 0) : 0,
      moving: b.onGround ? Math.min(1, Math.hypot(b.vx, b.vz) / WALK_SPEED) : 0, yawRate: turn, pitchRate: dt > 0 ? (look.pitch - S.lastLook.pitch) / dt : 0, aiming: sights,
      cigarette: { lit: me.smoke > 0, flare: !!me.deadCalm },
    });
    S.lastLook = look;
    renderer.setPreview(throwPreview(me, S.cam, look, b, walls), [Math.cos(look.yaw), 0, -Math.sin(look.yaw)]);
  } else {
    renderer.setPreview(null);
    renderer.setViewModel(null); renderer.setSway(0);
    const t = watching != null ? others.get(watching) : null;
    if (freecam.on && canFly()) {
      const look = input.look(); S.cam = freecam.move(input.moveKeys(), look.yaw, look.pitch, dt);
      renderer.setCamera(S.cam[0], S.cam[1], S.cam[2], look.yaw, look.pitch); S.camYaw = look.yaw; S.view = look; spectating = 'Free camera – F to follow your team again';
    } else if (t) { const ey = t.y + eyeHeight(t); S.cam = [t.x, ey, t.z]; S.camYaw = t.yaw; S.view = t; renderer.setCamera(t.x, ey, t.z, t.yaw, t.pitch); spectating = replay ? `How ${nameOf(watching)} got you – ${TOUCH ? 'tap' : 'click'} to skip` : `Spectating ${nameOf(watching)} – click for next${S.snap.deadCam && S.phase !== 'lobby' ? ', F to fly' : ''}`; }
    else {
      const o = level.overview; S.cam = o.pos; S.view = o; renderer.setCamera(o.pos[0], o.pos[1], o.pos[2], o.yaw, o.pitch);
      if (me && S.phase !== 'lobby') spectating = me.standIn == null ? 'Waiting for the next round' : 'Back in a moment…';
      else if (me && !me.alive) spectating = 'Back in a moment…';
    }
    if (me?.mark && spectating) spectating += ' · T marks a spot, once';
  }
  renderer.setHorses(S.snap?.horses, id => (id === S.id ? (me?.alive ? { x: S.cam[0], y: S.cam[1] - EYE_HEIGHT - (S.seat ?? 0), z: S.cam[2], yaw: input.look().yaw, onGround: predictor.body.onGround, duck: Math.max(aiming() ? 1 : 0, Math.min(1, (-input.look().pitch - 0.08) / 0.4)) } : null) : others.get(id) ?? null), dt);
  if (me) {
    hud.habit(habitNote(me));
    if (S.wasRiding && !me.riding && me.alive && S.phase !== 'freeze' && performance.now() - (S.usedAt ?? 0) > 700) hud.center('Too low for a rider – you got off', 2.5);
    S.wasRiding = me.riding; if (input.using()) S.usedAt = performance.now();
    const bomb = S.snap.bomb;
    const here = prompts({ me, bomb, snap: S.snap, body: predictor.body, level, phase: S.phase, nameOf });
    playAmbientSounds(dt, me, others, bomb);
    audio.heartbeat(dt, lowHealth(me.hp, me.alive));
    // While your cigarette burns you keep drawing on it; the first drag comes after the long one that lit it.
    if (me.alive && me.smoke > 0) { if ((S.dragIn -= dt) <= 0) { S.dragIn = 3.2 + Math.random(); audio.drag(0); } } else S.dragIn = 6.5;
    const body = predictor.body;
    hud.update({
      spread: moveSpread(Math.hypot(body.vx, body.vz), body.onGround),
      alive: me.alive, hp: me.hp, team: me.team, current: me.current, weapons: me.weapons, money: me.money, phase: S.phase,
      timeLeft: S.snap.timeLeft, fuse: bomb.state === 'planted' && S.phase === 'live' ? bomb.timeLeft : null, goal: modeGoal({ ...S.snap, step: me.step }),
      score: S.snap.score, reloading: me.reloading, zoomed, progress: me.alive ? bomb.progress : 0, objective: here.objective || modeObjective({ mode: S.snap.mode, phase: S.phase, me }), prompt: here.prompt,
      whiskey: me.whiskey, lasso: me.lasso, drinking: me.drinking,
    });
    hud.fade(dt); hud.heard(me.alive ? soundArcs.view(now, S.camYaw, S.cam) : []);
    controls?.update({
      alive: me.alive, use: here.use, current: me.current, lasso: me.lasso, whiskey: me.whiskey, lobby: S.phase === 'lobby', smoke: smokeLabel(me), bottle: me.bottle > 0,
      shop: me.shop, canFly: canFly(), aiming: input.aimKey(), scores: S.tabDown, mark: me.mark, longGun: longGun(me),
    });
    tips.update(dt, { shop: me.shop, lasso: me.lasso, phase: S.phase, alive: me.alive, team: me.team, current: me.current, hp: me.hp, whiskey: me.whiskey, carrier: !!bomb.mine, planted: bomb.state === 'planted', deadCam: S.snap.deadCam });
    for (const [id, p] of S.pings) if (performance.now() >= p.until) S.pings.delete(id);
    if (!S.snap.vote) S.myVote = null; endScreen.vote(S.snap.vote, S.myVote);
    hud.setSpectating(endScreen.isOpen() ? '' : spectating);
    $('paused').hidden = !S.snap.paused;
    hud.showScoreboard(S.tabDown && !endScreen.isOpen(), S.roster.map(p => ({ ...p, ping: S.rtt[p.id] })), S.snap.score, S.team);
    const duel = S.snap.showdown?.ids;
    minimap.draw({ safeColors: settings.values().colors === 'safe', wind: S.snap.wind ?? null, train: S.snap.train, me: { ...predictor.body, alive: me.alive }, myYaw: input.look().yaw, myId: S.id, myTeam: S.team, others, bomb, kegs: S.snap.kegs, pings: [...S.pings.values()], horses: (S.snap.horses ?? []).filter(h => h.by === null), enemies: performance.now() < S.flashUntil, rival: duel?.includes(S.id) ? duel.find(id => id !== S.id) : null });
  }
  $('smokescreen').style.opacity = renderer.smokeAt(S.cam ?? [0, 0, 0]) * 0.96;
  renderer.render(dt);
}
requestAnimationFrame(frame);

$('team-switch').addEventListener('click', requestTeamSwitch);
// A clicked button must not keep the focus, or Space (jump) would press it again.
$('hud').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
addEventListener('beforeunload', e => { if (S.connected) { e.preventDefault(); e.returnValue = ''; } });   // Ctrl+W / reload mid-match asks first
// Everything is here: the button that counted the loading (index.html) is ready.
Object.assign($('join-btn'), { disabled: false, textContent: 'Ride in' });
$('join-btn').addEventListener('click', () => join($('name').value).catch(() => {}));
$('name').addEventListener('keydown', e => { if (e.key === 'Enter') $('join-btn').click(); });
try { $('name').value = localStorage.getItem('highnoon-name') ?? ''; } catch {}
updateMusic();

// The test hooks (scripted input, invented events) are for the host's own machine; a phone cannot switch them on by
// adding ?debug to the address.
if (new URLSearchParams(location.search).has('debug') && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
  installDebug({
    state: () => ({
      connected: S.connected, id: S.id, team: S.team, phase: S.phase, look: input.look(), me: S.snap?.me ?? null, bomb: S.snap?.bomb ?? null,
      predicted: { x: predictor.body.x, y: predictor.body.y, z: predictor.body.z }, eye: S.cam?.[1],
      render: renderer.stats(), quality: chosenQuality === 'auto' ? auto.level() : chosenQuality,
      hud: Object.fromEntries([['health', 'hp'], ['money', 'money'], ['ammo', 'ammo'], ['timer', 'timer'], ['score', 'score'], ['center', 'center'], ['spectating', 'spectating'],
        ['chat', 'chat'], ['tip', 'tip'], ['streak', 'streak'], ['combo', 'combo'], ['habit', 'calm'], ['subtitle', 'subtitle'], ['whiskey', 'whiskey'], ['poster', 'poster'], ['badge', 'team-badge'], ['round', 'round'], ['objective', 'objective'], ['prompt', 'prompt'], ['death', 'deathinfo']].map(([k, id]) => [k, $(id).textContent])),
      said: audio.said, buyMenuOpen: buyMenu.isOpen(), killFeed: hud.killFeedLines(), endScreenOpen: endScreen.isOpen(), settingsOpen: settings.isOpen(), guideOpen: calls.guideOpen(), shoutsOpen: calls.menuOpen(), music: music.state(),
    }),
    join: name => join(name), dropConnection: () => S.conn?.close(), setOverride: o => input.setOverride(o), key: code => input.press(code), feed: events => events.forEach(handleEvent),
  });
}
